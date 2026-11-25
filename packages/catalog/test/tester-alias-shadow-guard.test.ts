import { describe, expect, it } from "vitest";
import { issueCodes, validateDashboard, validateWidget, type SourceSchema } from "../src/index.js";

/*
 * Black-box tests written by the tester from openspec/changes/alias-shadow-guard (dashboard-validation) only.
 * Fixture schema, public API. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const col = (name: string, type: "number" | "text" | "timestamp" = "text") => ({ name, type });
const SCHEMA: SourceSchema = {
  sources: {
    shop: {
      tables: [
        // card_id is hidden: it is not in the schema
        {
          name: "orders",
          columns: [
            col("id", "number"),
            col("customer_id", "number"),
            col("region", "text"),
            col("amount", "number"),
            col("created_at", "timestamp"),
          ],
        },
        {
          name: "customers",
          columns: [col("id", "number"), col("name"), col("region_id", "number")],
        },
        { name: "regions", columns: [col("id", "number"), col("market")] },
        {
          name: "mixed",
          columns: [col("ID", "number"), col("CustomerID", "number"), col("Amount", "number")],
        },
      ],
      relations: [
        { name: "orders_customer_fk", from: "orders", to: "customers" },
        { name: "orders_region_fk", from: "orders", to: "regions" },
      ],
    },
  },
};

const widget = (query: Record<string, unknown>) => ({
  id: "w",
  component: "BarChart",
  props: { title: "t" },
  query: {
    source: "shop",
    table: "orders",
    measures: [{ agg: "count", alias: "n" }],
    dimensions: [{ field: "region", alias: "region" }],
    filters: [],
    orderBy: [],
    limit: 10,
    ...query,
  },
  layout: { col: 0, row: 0, w: 6, h: 4 },
  confidence: 0.9,
  assumptions: ["Counts orders."],
});
const dash = (w: unknown) => ({ version: 2, title: "D", widgets: [w] });
const strict = (w: unknown) => validateDashboard(dash(w), { schema: SCHEMA, requireReason: true });
const errs = (r: Any): Any[] => (r.ok ? [] : r.errors);
const shadow = (r: Any) => errs(r).filter((e) => e.code === "alias_shadows_column");
const joined = { joins: [{ table: "customers" }] };

describe("alias_shadows_column: the measured answer", () => {
  const w = widget({ ...joined, dimensions: [{ field: "id", alias: "customer_id" }] });

  it("the code is in issueCodes", () => {
    expect(issueCodes).toContain("alias_shadows_column");
  });

  it("is the only error, at the alias, with received and a message naming both columns", () => {
    const r = strict(w);
    expect(r.ok).toBe(false);
    const e = errs(r);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({
      code: "alias_shadows_column",
      path: "/widgets/0/query/dimensions/0/alias",
      received: "customer_id",
    });
    expect(e[0].message).toContain("orders.id");
    expect(e[0].message).toContain("customer_id");
    expect(e[0].message.length).toBeLessThanOrEqual(300);
  });

  it("validateWidget gives it too, at the widget path", () => {
    const r = validateWidget(w, { schema: SCHEMA, requireReason: true }) as Any;
    expect(r.ok).toBe(false);
    expect(shadow(r)).toHaveLength(1);
    expect(shadow(r)[0].path).toBe("/query/dimensions/0/alias");
  });

  it("the fix of the spec (customers.id as customer_id) validates", () => {
    expect(
      strict(
        widget({
          ...joined,
          dimensions: [{ table: "customers", field: "id", alias: "customer_id" }],
        }),
      ).ok,
    ).toBe(true);
  });
});

describe("alias_shadows_column: honest and cross-table aliases pass", () => {
  it("orders.customer_id as customer_id (its own field)", () => {
    const r = strict(widget({ dimensions: [{ field: "customer_id", alias: "customer_id" }] }));
    expect(shadow(r)).toHaveLength(0);
    expect(r.ok).toBe(true);
  });
  it("customers.name as customer", () => {
    expect(
      shadow(
        strict(
          widget({
            ...joined,
            dimensions: [{ table: "customers", field: "name", alias: "customer" }],
          }),
        ),
      ),
    ).toHaveLength(0);
  });
  it("regions.market as region while the base table has a region column", () => {
    const r = strict(
      widget({
        joins: [{ table: "regions" }],
        dimensions: [{ table: "regions", field: "market", alias: "region" }],
      }),
    );
    expect(shadow(r)).toHaveLength(0);
    expect(r.ok).toBe(true);
  });
  it("a count with no field aliased id", () => {
    const r = strict({
      ...widget({ measures: [{ agg: "count", alias: "id" }], dimensions: [], limit: 1 }),
      component: "KpiCard",
      props: { title: "t" },
      layout: { col: 0, row: 0, w: 3, h: 2 },
    });
    expect(shadow(r)).toHaveLength(0);
    expect(JSON.stringify(errs(r))).toBe("[]");
  });
  it("a count with no field aliased as another column of the table", () => {
    expect(shadow(strict(widget({ measures: [{ agg: "count", alias: "amount" }] })))).toHaveLength(
      0,
    );
  });
  it("a measure with a field aliased as itself", () => {
    expect(
      shadow(strict(widget({ measures: [{ agg: "sum", field: "amount", alias: "amount" }] }))),
    ).toHaveLength(0);
  });
});

describe("alias_shadows_column: a measure is checked too", () => {
  it("count(id) as customer_id on orders", () => {
    const e = errs(
      strict(widget({ measures: [{ agg: "count", field: "id", alias: "customer_id" }] })),
    );
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({
      code: "alias_shadows_column",
      path: "/widgets/0/query/measures/0/alias",
      received: "customer_id",
    });
  });
  it("sum(amount) as created_at", () => {
    const e = shadow(
      strict(widget({ measures: [{ agg: "sum", field: "amount", alias: "created_at" }] })),
    );
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/query/measures/0/alias");
  });
  it("a joined measure is checked against the table it reads", () => {
    const hit = shadow(
      strict(
        widget({
          ...joined,
          measures: [{ agg: "max", table: "customers", field: "id", alias: "name" }],
        }),
      ),
    );
    expect(hit).toHaveLength(1);
    expect(hit[0].message).toContain("customers.id");
    // customer_id is a column of orders, not of customers: not named
    expect(
      shadow(
        strict(
          widget({
            ...joined,
            measures: [{ agg: "max", table: "customers", field: "id", alias: "customer_id" }],
          }),
        ),
      ),
    ).toHaveLength(0);
  });
  it("the index k is kept: the second dimension", () => {
    const e = shadow(
      strict(
        widget({
          dimensions: [
            { field: "region", alias: "region" },
            { field: "id", alias: "amount" },
          ],
        }),
      ),
    );
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/query/dimensions/1/alias");
  });
});

describe("alias_shadows_column: case-insensitive", () => {
  const q = (field: string) =>
    widget({ table: "mixed", dimensions: [{ field, alias: "customerid" }] });
  it("ID as customerid gives it (CustomerID is another column)", () => {
    const e = shadow(strict(q("ID")));
    expect(e).toHaveLength(1);
    expect(e[0].path).toBe("/widgets/0/query/dimensions/0/alias");
  });
  it("CustomerID as customerid does not (the same column)", () => {
    expect(shadow(strict(q("CustomerID")))).toHaveLength(0);
  });
});

describe("alias_shadows_column: a hidden column is not named", () => {
  it("orders.id as card_id: no issue, no message names card_id as a column", () => {
    const r = strict(widget({ dimensions: [{ field: "id", alias: "card_id" }] }));
    expect(shadow(r)).toHaveLength(0);
    expect(r.ok).toBe(true);
    for (const e of errs(r)) expect(e.message).not.toContain("card_id");
  });
  it("the message of a real hit never names a column that is not in the schema", () => {
    const e = shadow(strict(widget({ dimensions: [{ field: "id", alias: "customer_id" }] })));
    expect(e[0].message).not.toContain("card_id");
  });
});

describe("alias_shadows_column: stored documents are unchanged", () => {
  const w = widget({ ...joined, dimensions: [{ field: "id", alias: "customer_id" }] });
  it("without requireReason there is no issue and the result is ok", () => {
    for (const opts of [{ schema: SCHEMA }, { schema: SCHEMA, requireReason: false }]) {
      const r = validateDashboard(dash(w), opts as Any);
      expect(shadow(r)).toHaveLength(0);
      expect(r.ok).toBe(true);
    }
  });
  it("validateWidget without requireReason has none either", () => {
    expect(shadow(validateWidget(w, { schema: SCHEMA }) as Any)).toHaveLength(0);
  });
  it("without a schema there is none, with or without requireReason", () => {
    expect(shadow(validateDashboard(dash(w), {}))).toHaveLength(0);
  });
});
