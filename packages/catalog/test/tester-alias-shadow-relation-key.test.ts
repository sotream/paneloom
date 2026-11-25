import { describe, expect, it } from "vitest";
import { validateDashboard, type SourceSchema } from "../src/index.js";

/* Black-box tests from openspec/changes/alias-shadow-relation-key (dashboard-validation) only. Fixture schema, public API. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const col = (name: string, type: "number" | "text" = "text") => ({ name, type });
const SCHEMA: SourceSchema = {
  sources: {
    shop: {
      tables: [
        {
          name: "orders",
          columns: [
            col("id", "number"),
            col("customer_id", "number"),
            col("vendor_id", "number"),
            col("status"),
            col("amount", "number"),
          ],
        },
        { name: "customers", columns: [col("id", "number"), col("name")] },
        // no id column
        { name: "vendors", columns: [col("vname")] },
        { name: "suppliers", columns: [col("id", "number"), col("name"), col("country")] },
        { name: "addresses", columns: [col("id", "number"), col("country"), col("city")] },
        { name: "metrics", columns: [col("id", "number"), col("host"), col("cluster")] },
        { name: "mixed", columns: [col("ID", "number"), col("CustomerID", "number")] },
      ],
      relations: [
        { name: "orders_customer_fk", from: "orders", to: "customers" },
        { name: "orders_vendor_fk", from: "orders", to: "vendors" },
      ],
    },
  },
};

const widget = (table: string, query: Record<string, unknown>) => ({
  id: "w",
  component: "BarChart",
  props: { title: "t" },
  query: {
    source: "shop",
    table,
    measures: [{ agg: "count", alias: "n" }],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 10,
    ...query,
  },
  layout: { col: 0, row: 0, w: 6, h: 4 },
  confidence: 0.9,
  assumptions: ["Counts."],
});
const shadow = (w: unknown): Any[] => {
  const r = validateDashboard(
    { version: 2, title: "D", widgets: [w] },
    {
      schema: SCHEMA,
      requireReason: true,
    },
  ) as Any;
  return r.ok ? [] : r.errors.filter((e: Any) => e.code === "alias_shadows_column");
};
const dim = (table: string, d: Record<string, unknown>, joins: string[] = []) =>
  shadow(widget(table, { joins: joins.map((t) => ({ table: t })), dimensions: [d] }));

const KEY_MSG =
  'This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".';
const OLD = "pick an alias";

describe("relation key shadow", () => {
  it("a dimension gets exactly the relation-key message, no rename branch", () => {
    const e = dim("orders", { field: "id", alias: "customer_id" }, ["customers"]);
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/query/dimensions/0/alias");
    expect(e[0].message).toBe(KEY_MSG);
    expect(e[0].message).not.toContain("else");
    expect(e[0].message).not.toContain(OLD);
  });
  it("a measure says 'This reads' with the same fix", () => {
    const e = shadow(
      widget("orders", {
        joins: [{ table: "customers" }],
        measures: [{ agg: "count", field: "id", alias: "customer_id" }],
      }),
    );
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/query/measures/0/alias");
    expect(e[0].message).toBe(KEY_MSG.replace("This groups by", "This reads"));
    expect(e[0].message.startsWith("This reads orders.id.")).toBe(true);
  });
  it("a target without an id column gives only the field branch", () => {
    const e = dim("orders", { field: "id", alias: "vendor_id" }, ["vendors"]);
    expect(e).toHaveLength(1);
    expect(e[0].message).toBe('This groups by orders.id. For the vendor use "field": "vendor_id".');
    expect(e[0].message).not.toContain('"table"');
  });
  it("the message stays under 300", () => {
    expect(
      dim("orders", { field: "id", alias: "customer_id" }, ["customers"])[0].message.length,
    ).toBeLessThanOrEqual(300);
  });
});

describe("non-key shadows keep the old message", () => {
  it.each([
    ["suppliers", { field: "name", alias: "country" }, "suppliers.name"],
    ["metrics", { field: "host", alias: "cluster" }, "metrics.host"],
    ["addresses", { field: "country", alias: "city" }, "addresses.country"],
    ["orders", { field: "id", alias: "status" }, "orders.id"],
  ])("%s %j", (table, d, ref) => {
    const e = dim(table, d);
    expect(e).toHaveLength(1);
    expect(e[0].message).toContain(OLD);
    expect(e[0].message).toContain(ref);
    expect(e[0].message).not.toContain("For the ");
  });
  it("CustomerID-style (no _id) keeps the old message", () => {
    const e = dim("mixed", { field: "ID", alias: "customerid" });
    expect(e).toHaveLength(1);
    expect(e[0].message).toContain(OLD);
  });
  it("the old message is the one of alias-shadow-guard", () => {
    const m = dim("orders", { field: "id", alias: "status" })[0].message;
    expect(m).toContain('The alias "status" is the name of another column of orders');
  });
});
