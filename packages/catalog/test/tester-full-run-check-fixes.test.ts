import { describe, expect, it } from "vitest";
import { validateDashboard, type SourceSchema } from "../src/index.js";

/* Black-box tests from openspec/changes/full-run-check-fixes (dashboard-validation): the self-join exemption of alias_shadows_column
 * and the unknown_key message for assumptions inside props. Fixtures rebuilt from the scenario text; public API only. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const col = (name: string, type: "number" | "text" = "text") => ({ name, type });
const SCHEMA: SourceSchema = {
  sources: {
    shop: {
      tables: [
        {
          name: "orders",
          columns: [col("id", "number"), col("customer_id", "number"), col("amount", "number")],
        },
        { name: "customers", columns: [col("id", "number"), col("name")] },
        {
          name: "employees",
          columns: [
            col("id", "number"),
            col("name"),
            col("department_id", "number"),
            col("manager_id", "number"),
          ],
        },
      ],
      relations: [
        { name: "orders_customer_fk", from: "orders", to: "customers" },
        { name: "employees_manager_fk", from: "employees", to: "employees" },
      ],
    },
    crm: { tables: [{ name: "leads", columns: [col("id", "number"), col("stage")] }] },
  },
};
const OPTS = { schema: SCHEMA, requireReason: true };

const headcount = (
  dims: unknown[],
  join: Record<string, unknown> = { table: "employees", as: "manager" },
) => ({
  version: 2,
  title: "Headcount per manager",
  widgets: [
    {
      id: "headcount",
      component: "DataTable",
      props: {
        title: "Headcount per manager",
        columns: [
          { field: "manager_id", label: "Manager id", type: "number", priority: 1 },
          { field: "manager_name", label: "Manager", type: "text", priority: 1 },
          { field: "headcount", label: "Headcount", type: "number", priority: 1 },
        ],
        sort: { field: "headcount", direction: "desc" },
      },
      query: {
        source: "shop",
        table: "employees",
        joins: [join],
        measures: [{ agg: "count", field: "id", alias: "headcount" }],
        dimensions: dims,
        filters: [],
        orderBy: [{ by: "headcount", dir: "desc" }],
        limit: 50,
      },
      layout: { col: 0, row: 0, w: 8, h: 6 },
      confidence: 0.9,
      assumptions: ["Each employee counts once under the manager in manager_id."],
    },
  ],
});
const NAME = { table: "manager", field: "name", alias: "manager_name" };
const shadows = (d: unknown): Any[] => {
  const r = validateDashboard(d, OPTS) as Any;
  return r.ok ? [] : r.errors.filter((e: Any) => e.code === "alias_shadows_column");
};

describe("the self-join of the billed run", () => {
  it("manager.id as manager_id with the manager name is valid", () => {
    const r = validateDashboard(
      headcount([{ table: "manager", field: "id", alias: "manager_id" }, NAME]),
      OPTS,
    ) as Any;
    expect(r.errors ?? []).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it("the join name is compared lowercased", () => {
    const d = headcount([{ table: "Manager", field: "ID", alias: "MANAGER_ID" }, NAME]);
    expect(shadows(d)).toEqual([]);
  });
});

describe("near misses of the self-join still fail", () => {
  it.each([
    [
      "another alias of the join id (department_id)",
      [{ table: "manager", field: "id", alias: "department_id" }, NAME],
      undefined,
    ],
    [
      "manager.name as manager_id",
      [{ table: "manager", field: "name", alias: "manager_id" }],
      undefined,
    ],
    [
      "a join named boss, aliased manager_id",
      [
        { table: "boss", field: "id", alias: "manager_id" },
        { table: "boss", field: "name", alias: "manager_name" },
      ],
      { table: "employees", as: "boss" },
    ],
  ])("%s", (_n, dims, join) => {
    const e = shadows(headcount(dims as never, join));
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/query/dimensions/0/alias");
  });
  it("a join named boss and aliased boss_id is the exempt case", () => {
    const d = headcount(
      [
        { table: "boss", field: "id", alias: "boss_id" },
        { table: "boss", field: "name", alias: "manager_name" },
      ],
      { table: "employees", as: "boss" },
    );
    expect(shadows(d)).toEqual([]);
  });
});

describe("the original bug still fails", () => {
  const orders = (dim: unknown) => ({
    version: 2,
    title: "T",
    widgets: [
      {
        id: "w",
        component: "BarChart",
        props: { title: "t" },
        query: {
          source: "shop",
          table: "orders",
          joins: [{ table: "customers" }],
          measures: [{ agg: "count", alias: "n" }],
          dimensions: [dim],
          filters: [],
          orderBy: [],
          limit: 10,
        },
        layout: { col: 0, row: 0, w: 6, h: 4 },
        confidence: 0.9,
        assumptions: ["Counts."],
      },
    ],
  });
  it("orders.id as customer_id (no table) gives the relation-key message", () => {
    const e = shadows(orders({ field: "id", alias: "customer_id" }));
    expect(e).toHaveLength(1);
    expect(e[0].message).toBe(
      'This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".',
    );
  });
});

describe("assumptions inside props", () => {
  const kpi = (props: Record<string, unknown>) => ({
    version: 2,
    title: "Leads",
    widgets: [
      {
        id: "leads-total",
        component: "KpiCard",
        props,
        query: {
          source: "crm",
          table: "leads",
          measures: [{ agg: "count", field: "id", alias: "n" }],
          dimensions: [],
          filters: [],
          orderBy: [],
          limit: 1,
        },
        layout: { col: 0, row: 0, w: 3, h: 2 },
        confidence: 0.9,
      },
    ],
  });
  const BASE = {
    title: "Number of leads",
    format: "number",
    decimals: 0,
    variant: "default",
    polarity: "neutral",
  };
  const unknown = (d: unknown): Any[] => {
    const r = validateDashboard(d, OPTS) as Any;
    return r.ok ? [] : r.errors.filter((e: Any) => e.code === "unknown_key");
  };
  it("the answer of the billed run gets the move message, code and path unchanged", () => {
    const e = unknown(
      kpi({
        ...BASE,
        assumptions: ["Counts every lead in the leads table by its id, which is unique."],
      }),
    );
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/props/assumptions");
    expect(e[0].message).toBe(
      'Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".',
    );
  });
  it("another unknown key in props keeps the old message", () => {
    const e = unknown(kpi({ ...BASE, colour: "red" }));
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/props/colour");
    expect(e[0].message).toBe('Unknown key "colour".');
  });
  it("assumptions deeper than props keeps the old message", () => {
    const d = headcount([{ table: "manager", field: "id", alias: "manager_id" }, NAME]);
    (d.widgets[0]!.props.columns[0] as Any).assumptions = ["x"];
    const e = unknown(d);
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/props/columns/0/assumptions");
    expect(e[0].message).toBe('Unknown key "assumptions".');
  });
});
