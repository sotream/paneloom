// security: a hidden column is never read through a join, by any reference, and a hidden key column removes the relation
import { describe, expect, it } from "vitest";
import { DataError, createPostgresAdapter, type Schema } from "../src/index.js";
import { JOIN_SCHEMA, jq } from "./join-fixtures.js";

const adapter = createPostgresAdapter();
const fails = (spec: unknown, schema: Schema = JOIN_SCHEMA): DataError => {
  try {
    adapter.compile(spec, schema);
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    return e as DataError;
  }
  throw new Error("expected compile to throw");
};
const hide = (table: string, column: string, schema: Schema = JOIN_SCHEMA): Schema => ({
  ...schema,
  tables: schema.tables.map((t) => (t.name !== table ? t : { ...t, columns: t.columns.map((c) => (c.name === column ? { ...c, redacted: true as const } : c)) })),
});
const count = { agg: "count", alias: "n" };

describe("hidden columns of a joined table", () => {
  const join = { joins: [{ table: "customers" }] };
  it.each([
    ["a dimension", jq({ ...join, dimensions: [{ field: "card_id", table: "customers", alias: "a" }] }), "/dimensions/0/field"],
    ["a measure", jq({ ...join, measures: [{ agg: "count_distinct", field: "card_id", table: "customers", alias: "a" }] }), "/measures/0/field"],
    ["a count of the column", jq({ ...join, measures: [{ agg: "count", field: "card_id", table: "customers", alias: "a" }] }), "/measures/0/field"],
    ["a condition", jq({ ...join, measures: [count], filters: [{ field: "card_id", table: "customers", op: "is_null" }] }), "/filters/0/field"],
  ])("%s is column_hidden", (_n, spec, path) => {
    const e = fails(spec);
    expect({ code: e.code, path: e.path }).toEqual({ code: "column_hidden", path });
    expect(JSON.stringify([e.message, e.toJSON()])).not.toContain("card_id");
  });
  it("the same name in the base table is not hidden by the joined table's flag, and the alias does not evade it", () => {
    // `card_id` is a column of orders too; only customers.card_id is hidden
    const both: Schema = { ...JOIN_SCHEMA, tables: JOIN_SCHEMA.tables.map((t) => (t.name === "orders" ? { ...t, columns: [...t.columns, { name: "card_id", type: "text" as const, nativeType: "text", nullable: false }] } : t)) };
    expect(adapter.compile(jq({ ...join, dimensions: [{ field: "card_id", alias: "a" }] }), both).sql).toContain('"orders"."card_id"');
    for (const as of ["c", "customers", "card"]) {
      const e = fails(jq({ joins: [{ table: "customers", as }], dimensions: [{ field: "card_id", table: as, alias: "a" }] }), both);
      expect(e).toMatchObject({ code: "column_hidden", path: "/dimensions/0/field" });
    }
  });
  it("a column hidden in the base table is still hidden when the query joins", () => {
    const s = hide("orders", "amount");
    expect(fails(jq({ ...join, measures: [{ agg: "sum", field: "amount", alias: "a" }] }), s)).toMatchObject({ code: "column_hidden", path: "/measures/0/field" });
    expect(fails(jq({ ...join, measures: [{ agg: "sum", field: "amount", table: "orders", alias: "a" }] }), s)).toMatchObject({ code: "column_hidden" });
  });
});

describe("a hidden key column removes the relation", () => {
  const want = (e: DataError) => {
    expect({ code: e.code, path: e.path }).toEqual({ code: "join_no_relation", path: "/joins/0" });
    expect(JSON.stringify([e.message, e.toJSON(), e.details])).not.toMatch(/customer_id|orders_customer_fk|hidden/i);
  };
  it("a hidden key on the child side", () => want(fails(jq({ joins: [{ table: "customers" }], measures: [count] }), hide("orders", "customer_id"))));
  it("a hidden key on the parent side", () => want(fails(jq({ joins: [{ table: "customers" }], measures: [count] }), hide("customers", "id"))));
  it("one hidden column of a composite key", () => want(fails(jq({ table: "comments", joins: [{ table: "docs" }], measures: [count] }), hide("docs", "rev"))));
  it("the relation can still be named with via and stays absent", () =>
    want(fails(jq({ joins: [{ table: "customers", via: "orders_customer_fk" }], measures: [count] }), hide("orders", "customer_id"))));
});
