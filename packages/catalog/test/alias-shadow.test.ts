import { describe, expect, it } from "vitest";
import { validateDashboard, validateWidget, type Relation, type SourceSchema } from "../src/index.js";
import { EXAMPLE, clone, withWidgets } from "./helpers.js";

const col = (name: string, type: "number" | "text" | "date" = "text") => ({ name, type });
const rel = (name: string, from: string, to: string): Relation => ({ name, from, to });
const SHOP: SourceSchema = {
  sources: {
    shop: {
      tables: [
        { name: "orders", columns: [col("id", "number"), col("customer_id", "number"), col("amount", "number"), col("region"), col("created_at", "date")] },
        { name: "customers", columns: [col("id", "number"), col("name"), col("region")] },
        { name: "regions", columns: [col("id", "number"), col("market"), col("region")] },
      ],
      relations: [rel("orders_customer_fk", "orders", "customers"), rel("customers_region_fk", "customers", "regions")],
    },
  },
};
const CASE_SCHEMA: SourceSchema = { sources: { shop: { tables: [{ name: "orders", columns: [col("ID", "number"), col("CustomerID", "number")] }] } } };

const widget = (query: Record<string, unknown>) => ({
  id: "w1",
  component: "BarChart",
  props: { title: "Orders" },
  query: { source: "shop", table: "orders", joins: [], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [], filters: [], orderBy: [], limit: 10, ...query },
  layout: { col: 0, row: 0, w: 6, h: 4 },
  confidence: 0.9,
});
const issues = (w: unknown, schema: SourceSchema = SHOP) => {
  const r = validateWidget(w, { schema, requireReason: true });
  return r.ok ? [] : r.errors;
};
const shadow = (w: unknown, schema?: SourceSchema) => issues(w, schema).filter((e) => e.code === "alias_shadows_column");
const joined = (dim: Record<string, unknown>, measures?: unknown[]) =>
  widget({ joins: [{ table: "customers" }], dimensions: [dim], ...(measures ? { measures } : {}) });

describe("alias_shadows_column", () => {
  it("the measured answer: orders.id as customer_id, joined to customers, is refused at the alias", () => {
    const errs = shadow(joined({ field: "id", alias: "customer_id" }));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ code: "alias_shadows_column", path: "/query/dimensions/0/alias", received: "customer_id" });
    expect(errs[0]!.message).toContain("orders.id");
    expect(errs[0]!.message).toContain("customer_id");
    expect(errs[0]!.message).toBe('This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".');
  });

  it("the honest answer, the joined table's own id, passes", () => {
    expect(shadow(joined({ table: "customers", field: "id", alias: "customer_id" }))).toEqual([]);
  });

  it("a measure with a field is checked at its alias", () => {
    const errs = shadow(widget({ dimensions: [], measures: [{ agg: "count", field: "id", alias: "customer_id" }] }));
    expect(errs).toMatchObject([{ path: "/query/measures/0/alias", received: "customer_id" }]);
    expect(errs[0]!.message).toContain("orders.id");
  });

  it("the alias equal to its own field is the honest name", () => {
    expect(shadow(widget({ dimensions: [{ field: "amount", alias: "amount" }], measures: [] }))).toEqual([]);
    expect(shadow(widget({ dimensions: [{ field: "customer_id", alias: "customer_id" }], measures: [] }))).toEqual([]);
  });

  it("a count with no field has nothing to contradict", () => {
    expect(shadow(widget({ dimensions: [], measures: [{ agg: "count", alias: "id" }] }))).toEqual([]);
  });

  it("an alias that names a column of another table of the query is not refused", () => {
    // regions has a column "region"; the base orders also has one: "market" is a column of regions only
    expect(shadow(joined({ table: "regions", field: "market", alias: "region" }))).toEqual([]);
    expect(shadow(joined({ table: "customers", field: "name", alias: "customer" }))).toEqual([]);
  });

  it("case-insensitive: ID as customerid is refused against CustomerID, the lowercased pair", () => {
    expect(shadow(widget({ dimensions: [{ field: "ID", alias: "customerid" }], measures: [] }), CASE_SCHEMA)).toHaveLength(1);
    expect(shadow(widget({ dimensions: [{ field: "CustomerID", alias: "customerid" }], measures: [] }), CASE_SCHEMA)).toEqual([]);
  });

  it("a hidden column is not in the schema, so it is not named", () => {
    const hidden: SourceSchema = { sources: { shop: { tables: [{ name: "orders", columns: [col("id", "number")] }] } } };
    const errs = shadow(widget({ dimensions: [{ field: "id", alias: "card_id" }], measures: [] }), hidden);
    expect(errs).toEqual([]);
    expect(JSON.stringify(issues(widget({ dimensions: [{ field: "id", alias: "card_id" }], measures: [] }), hidden))).not.toContain("card_id\\\"");
  });

  it("a Filter's dimension is checked too", () => {
    const f = { id: "f1", component: "Filter", props: { label: "Customer", control: "select" }, query: { source: "shop", table: "orders", measures: [], dimensions: [{ field: "id", alias: "customer_id" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 0, w: 3, h: 1 }, confidence: 0.9 };
    expect(shadow(f)).toHaveLength(1);
  });

  it("without requireReason (stored documents, HTTP) nothing is reported", () => {
    const doc = withWidgets(clone(joined({ field: "id", alias: "customer_id" })));
    const r = validateDashboard(doc, { schema: SHOP });
    expect(r.ok ? [] : r.errors.filter((e) => e.code === "alias_shadows_column")).toEqual([]);
    expect(validateWidget(joined({ field: "id", alias: "customer_id" }), { schema: SHOP }).ok).toBe(true);
  });

  it("the dashboard's own example still validates with requireReason", () => {
    expect(validateDashboard(EXAMPLE, { schema: undefined, requireReason: true }).ok).toBe(true);
  });
});
