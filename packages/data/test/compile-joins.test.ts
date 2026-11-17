import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect, createMysqlAdapter, createPostgresAdapter, type Schema } from "../src/index.js";
import { JOIN_SCHEMA, jq } from "./join-fixtures.js";

const pg = createPostgresAdapter();
const my = createMysqlAdapter();
const compile = (spec: unknown, schema: Schema = JOIN_SCHEMA, options = {}) => pg.compile(spec, schema, options);
const fails = (spec: unknown, schema: Schema = JOIN_SCHEMA, options = {}): DataError => {
  try {
    compile(spec, schema, options);
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    return e as DataError;
  }
  throw new Error("expected compile to throw");
};
const sum = { agg: "sum", field: "amount", alias: "revenue" };

describe("Join SQL", () => {
  it("one join: columns are qualified and the join is a LEFT JOIN", () => {
    const c = compile(jq({ joins: [{ table: "customers" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], measures: [sum], orderBy: [{ by: "revenue", dir: "desc" }] }));
    expect(c.sql).toBe(
      'SELECT "customers"."region" AS "region", sum("orders"."amount") AS "revenue" FROM "fx"."orders" LEFT JOIN "fx"."customers" AS "customers" ON "orders"."customer_id" = "customers"."id" GROUP BY 1 ORDER BY "revenue" DESC NULLS LAST LIMIT $1',
    );
    expect(c.params).toEqual([10]);
    expect(c.columns.map((x) => x.alias)).toEqual(["region", "revenue"]);
  });
  it("the same query for MySQL, with backticks", () => {
    const c = my.compile(jq({ joins: [{ table: "customers" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], measures: [sum] }), JOIN_SCHEMA);
    expect(c.sql).toBe("SELECT `customers`.`region` AS `region`, sum(`orders`.`amount`) AS `revenue` FROM `fx`.`orders` LEFT JOIN `fx`.`customers` AS `customers` ON `orders`.`customer_id` = `customers`.`id` GROUP BY 1 LIMIT 10");
    expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
  });
  it("without joins the columns stay unqualified, with or without a table reference to the base", () => {
    const base = jq({ dimensions: [{ field: "billing_id", alias: "b" }], measures: [sum] });
    const withRef = jq({ dimensions: [{ field: "billing_id", table: "orders", alias: "b" }], measures: [sum] });
    expect(compile(base).sql).toBe('SELECT "billing_id" AS "b", sum("amount") AS "revenue" FROM "fx"."orders" GROUP BY 1 LIMIT $1');
    expect(compile(withRef).sql).toBe(compile(base).sql);
    expect(compile({ ...base, joins: [] }).sql).toBe(compile(base).sql);
  });
  it("two names for one table", () => {
    const c = compile(jq({ joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }], dimensions: [{ field: "city", table: "billing", alias: "b" }, { field: "city", table: "shipping", alias: "s" }], measures: [sum] }));
    expect(c.sql).toContain('LEFT JOIN "fx"."addresses" AS "billing" ON "orders"."billing_id" = "billing"."id" LEFT JOIN "fx"."addresses" AS "shipping" ON "orders"."shipping_id" = "shipping"."id"');
    expect(c.sql).toContain('SELECT "billing"."city" AS "b", "shipping"."city" AS "s"');
    expect(c.sql).not.toMatch(/_fk/);
  });
  it("a chain: the second join hangs on the first by its name, in any listed order", () => {
    const want = 'FROM "fx"."orders" LEFT JOIN "fx"."customers" AS "customers" ON "orders"."customer_id" = "customers"."id" LEFT JOIN "fx"."regions" AS "regions" ON "customers"."region_id" = "regions"."id"';
    for (const joins of [[{ table: "customers" }, { table: "regions" }], [{ table: "regions" }, { table: "customers" }]])
      expect(compile(jq({ joins, dimensions: [{ field: "name", table: "regions", alias: "r" }], measures: [sum] })).sql).toContain(want);
  });
  it("a composite key is one ON of both pairs, in constraint order", () => {
    const c = compile(jq({ table: "comments", joins: [{ table: "docs" }], dimensions: [{ field: "title", table: "docs", alias: "t" }], measures: [{ agg: "count", alias: "n" }] }));
    expect(c.sql).toContain('LEFT JOIN "fx"."docs" AS "docs" ON "comments"."doc" = "docs"."doc" AND "comments"."rev" = "docs"."rev"');
  });
  it("a self join under another name", () => {
    const c = compile(jq({ table: "customers", joins: [{ table: "customers", as: "referrer" }], dimensions: [{ field: "name", table: "referrer", alias: "r" }], measures: [{ agg: "count", alias: "n" }] }));
    expect(c.sql).toContain('FROM "fx"."customers" LEFT JOIN "fx"."customers" AS "referrer" ON "customers"."referrer_id" = "referrer"."id"');
  });
  it("conditions on any table sit in WHERE, in listed order, never in ON", () => {
    const c = compile(jq({
      joins: [{ table: "customers" }],
      measures: [{ agg: "count", alias: "n" }],
      filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }, { field: "amount", op: "gt", value: 5 }, { field: "name", table: "customers", op: "is_null" }],
    }));
    expect(c.sql).toContain('ON "orders"."customer_id" = "customers"."id" WHERE "customers"."region" = $1 AND "orders"."amount" > $2 AND "customers"."name" IS NULL LIMIT $3');
    expect(c.params).toEqual(["EU", 5, 10]);
  });
  it("buckets, enum order, count_distinct and ILIKE use the referenced table's column", () => {
    const c = compile(jq({
      joins: [{ table: "customers" }, { table: "regions" }],
      dimensions: [{ field: "born", table: "customers", alias: "b", bucket: "year" }, { field: "kind", table: "regions", alias: "k" }],
      measures: [{ agg: "count_distinct", field: "id", table: "customers", alias: "n" }],
      filters: [{ field: "name", table: "customers", op: "contains", value: "an" }],
    }));
    expect(c.sql).toContain('date_trunc($1::text, "customers"."born") AS "b", "regions"."kind" AS "k", count(DISTINCT "customers"."id") AS "n"');
    expect(c.sql).toContain('"customers"."name" ILIKE $2');
    expect(c.columns.find((x) => x.alias === "k")?.enumOrder).toEqual(["south", "north"]);
  });
  it("a column of the same name in two tables is the one the reference names", () => {
    const c = compile(jq({ joins: [{ table: "customers" }], dimensions: [{ field: "id", alias: "a" }, { field: "id", table: "customers", alias: "b" }] }));
    expect(c.sql).toContain('SELECT "orders"."id" AS "a", "customers"."id" AS "b" FROM');
  });
  it("the compiled text passes the SQL check of its dialect", () => {
    const specs = [
      jq({ joins: [{ table: "customers" }, { table: "regions" }, { table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }], dimensions: [{ field: "name", table: "regions", alias: "r" }], measures: [sum] }),
      jq({ table: "comments", joins: [{ table: "docs" }], measures: [{ agg: "count", alias: "n" }] }),
    ];
    for (const spec of specs) {
      expect(() => assertSingleSelect(compile(spec).sql, "postgres")).not.toThrow();
      expect(() => assertSingleSelect(my.compile(spec, JOIN_SCHEMA).sql, "mysql")).not.toThrow();
    }
  });
});

describe("Join errors", () => {
  const one = { joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }] };
  it.each([
    ["no relation", jq({ joins: [{ table: "docs" }], measures: [{ agg: "count", alias: "n" }] }), "join_no_relation", "/joins/0"],
    ["ambiguous", jq({ joins: [{ table: "addresses" }], measures: [{ agg: "count", alias: "n" }] }), "join_ambiguous", "/joins/0"],
    ["fan-out", jq({ table: "customers", joins: [{ table: "orders" }], measures: [{ agg: "count", alias: "n" }] }), "join_fan_out", "/joins/0"],
    ["a name used twice", jq({ joins: [{ table: "customers" }, { table: "customers" }], measures: [{ agg: "count", alias: "n" }] }), "join_alias", "/joins/1"],
    ["an alias that is the base table", jq({ joins: [{ table: "customers", as: "orders" }], measures: [{ agg: "count", alias: "n" }] }), "join_alias", "/joins/0"],
    ["an unknown joined table", jq({ joins: [{ table: "nope" }], measures: [{ agg: "count", alias: "n" }] }), "unknown_table", "/joins/0/table"],
    ["a reference to a table not joined", jq({ ...one, joins: [], dimensions: [{ field: "name", table: "customers", alias: "a" }] }), "unknown_table", "/dimensions/0/table"],
    ["an unknown column of a joined table", jq({ ...one, dimensions: [{ field: "amount", table: "customers", alias: "a" }] }), "unknown_column", "/dimensions/0/field"],
    ["a type mismatch on a joined column", jq({ ...one, measures: [{ agg: "sum", field: "name", table: "customers", alias: "a" }] }), "type_mismatch", "/measures/0/field"],
  ])("%s", (_n, spec, code, path) => {
    const e = fails(spec);
    expect({ code: e.code, path: e.path }).toEqual({ code, path });
  });
  it("maxJoins lowers the limit and 0 turns joins off", () => {
    const two = jq({ joins: [{ table: "customers" }, { table: "regions" }], measures: [{ agg: "count", alias: "n" }] });
    expect(compile(two, JOIN_SCHEMA, { maxJoins: 2 }).sql).toContain("LEFT JOIN");
    expect(fails(two, JOIN_SCHEMA, { maxJoins: 1 })).toMatchObject({ code: "join_limit", path: "/joins" });
    expect(fails(two, JOIN_SCHEMA, { maxJoins: 0 })).toMatchObject({ code: "join_disabled", path: "/joins" });
    expect(compile(jq({ measures: [{ agg: "count", alias: "n" }] }), JOIN_SCHEMA, { maxJoins: 0 }).sql).not.toContain("JOIN");
    expect(() => compile(two, JOIN_SCHEMA, { maxJoins: 5 })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
  });
  it("a fifth join is an invalid query, and the join problem comes before a column problem", () => {
    const five = jq({ joins: Array.from({ length: 5 }, (_, i) => ({ table: "customers", as: `c${i}` })), measures: [{ agg: "count", alias: "n" }] });
    expect(fails(five)).toMatchObject({ code: "invalid_query", path: "/joins" });
    expect(fails(jq({ joins: [{ table: "docs" }], dimensions: [{ field: "nope", alias: "a" }] }))).toMatchObject({ code: "join_no_relation" });
  });
  it("a relation the schema lists but its tables do not support does not exist", () => {
    const stray: Schema = { ...JOIN_SCHEMA, relations: [...JOIN_SCHEMA.relations!, { name: "ghost", from: "orders", to: "ghosts", columns: [{ from: "id", to: "id" }], childIndexed: true }, { name: "badkey", from: "orders", to: "docs", columns: [{ from: "nope", to: "doc" }], childIndexed: true }] };
    expect(fails(jq({ joins: [{ table: "docs" }], measures: [{ agg: "count", alias: "n" }] }), stray)).toMatchObject({ code: "join_no_relation" });
  });
  it("an error names no relation, no hidden column and no table the query did not name", () => {
    const hidden = fails(jq({ joins: [{ table: "customers" }], dimensions: [{ field: "card_id", table: "customers", alias: "c" }] }));
    expect(hidden).toMatchObject({ code: "column_hidden", path: "/dimensions/0/field" });
    for (const spec of [jq({ joins: [{ table: "addresses" }] , measures: [{ agg: "count", alias: "n" }] }), jq({ table: "customers", joins: [{ table: "orders" }], measures: [{ agg: "count", alias: "n" }] }), jq({ joins: [{ table: "docs" }], measures: [{ agg: "count", alias: "n" }] })]) {
      const e = fails(spec);
      expect(JSON.stringify([e.message, e.toJSON(), e.details])).not.toMatch(/_fk|billing|shipping|card_id|regions|comments/);
    }
  });
});

describe("Hostile names", () => {
  // security: every identifier of the statement comes from the introspected schema or a pattern-checked `as`, quoted with its quote doubled; a relation name and `via` are never written
  const hostile: Schema = {
    namespace: 'na"me`s',
    truncated: false,
    tables: [
      { name: 'x" JOIN y ON 1=1 --', kind: "table", columns: [{ name: 'a"b', type: "number", nativeType: "int", nullable: false }, { name: "k`1", type: "number", nativeType: "int", nullable: false }] },
      { name: "p`q\"r", kind: "table", columns: [{ name: "id", type: "number", nativeType: "int", nullable: false }, { name: "t; DROP TABLE x", type: "text", nativeType: "text", nullable: false }] },
    ],
    relations: [{ name: "c\"; DROP TABLE x --`", from: 'x" JOIN y ON 1=1 --', to: "p`q\"r", columns: [{ from: "k`1", to: "id" }], childIndexed: true }],
  };
  const spec = {
    source: "x", table: 'x" JOIN y ON 1=1 --', joins: [{ table: "p`q\"r", via: "c\"; DROP TABLE x --`" }],
    measures: [{ agg: "sum", field: 'a"b', alias: "s" }], dimensions: [{ field: "t; DROP TABLE x", table: "p`q\"r", alias: "t" }], filters: [], orderBy: [], limit: 5,
  };
  it("Postgres: quotes doubled, one statement the check accepts, no relation name or via in the text", () => {
    const c = pg.compile(spec, hostile);
    expect(c.sql).toBe(
      'SELECT "p`q""r"."t; DROP TABLE x" AS "t", sum("x"" JOIN y ON 1=1 --"."a""b") AS "s" FROM "na""me`s"."x"" JOIN y ON 1=1 --" LEFT JOIN "na""me`s"."p`q""r" AS "p`q""r" ON "x"" JOIN y ON 1=1 --"."k`1" = "p`q""r"."id" GROUP BY 1 LIMIT $1',
    );
    expect(() => assertSingleSelect(c.sql, "postgres")).not.toThrow();
    expect(c.sql).not.toContain("c\"\"; DROP");
  });
  it("MySQL: backticks doubled, and the check accepts it", () => {
    const c = my.compile(spec, hostile);
    expect(c.sql).toContain("FROM `na\"me``s`.`x\" JOIN y ON 1=1 --` LEFT JOIN `na\"me``s`.`p``q\"r` AS `p``q\"r` ON `x\" JOIN y ON 1=1 --`.`k``1` = `p``q\"r`.`id`");
    expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
    expect(c.sql).not.toContain("DROP TABLE x --`");
  });
  it("an `as` that is not an alias is refused by the schema, a hostile via only matches a name", () => {
    for (const as of ['c"d', "c`d", "c d", "C", "a".repeat(64), "x;--"])
      expect(fails({ ...spec, joins: [{ table: "p`q\"r", as }] }, hostile)).toMatchObject({ code: "invalid_query", path: "/joins/0/as" });
    expect(fails({ ...spec, joins: [{ table: "p`q\"r", via: "nope\"; DROP" }] }, hostile)).toMatchObject({ code: "join_no_relation", path: "/joins/0" });
    expect(fails({ ...spec, joins: [{ table: "p`q\"r", on: "1=1" }] }, hostile)).toMatchObject({ code: "invalid_query", path: "/joins/0/on" });
  });
});
