import { describe, expect, it } from "vitest";
import { assertSingleSelect, createMysqlAdapter, createPostgresAdapter, DataError } from "../src/index.js";
import type { Schema } from "../src/index.js";

/*
 * Black-box tests of the join SQL and the join form of the SQL check, written by the tester from openspec/changes/fk-joins
 * (query-compiler, query-joins) only. Schemas and relations are made by hand (relation introspection is a later PR).
 * A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const pg = createPostgresAdapter();
const my = createMysqlAdapter();
const col = (name: string, type = "number", extra: Record<string, unknown> = {}) => ({ name, type, nativeType: type === "number" ? "integer" : type === "text" ? "text" : "timestamp", nullable: true, ...extra });
const table = (name: string, columns: Any[]) => ({ name, kind: "table" as const, columns });
const rel = (name: string, from: string, to: string, pairs: [string, string][]) => ({ name, from, to, columns: pairs.map(([f, t]) => ({ from: f, to: t })), childIndexed: false });

const SCHEMA: Schema = {
  namespace: "fx",
  truncated: false,
  tables: [
    table("orders", [col("id"), col("customer_id"), col("amount"), col("billing_id"), col("shipping_id"), col("created_at", "timestamp"), col("card_id"), col("a1"), col("a2")]),
    table("customers", [col("id"), col("region", "text"), col("region_id"), col("created_at", "timestamp"), col("tax_id", "text", { redacted: true }), col("email", "text", { redacted: true })]),
    table("regions", [col("id"), col("name", "text")]),
    table("addresses", [col("id"), col("city", "text")]),
    table("cards", [col("id"), col("brand", "text")]),
    table("pairs", [col("x"), col("y"), col("label", "text")]),
    table("order_items", [col("id"), col("order_id"), col("qty")]),
  ] as Any,
  relations: [
    rel("orders_customer_fk", "orders", "customers", [["customer_id", "id"]]),
    rel("customers_region_fk", "customers", "regions", [["region_id", "id"]]),
    rel("orders_billing_fk", "orders", "addresses", [["billing_id", "id"]]),
    rel("orders_shipping_fk", "orders", "addresses", [["shipping_id", "id"]]),
    rel("orders_pair_fk", "orders", "pairs", [["a1", "x"], ["a2", "y"]]),
    rel("order_items_order_fk", "order_items", "orders", [["order_id", "id"]]),
  ],
};
const Q = (o: Record<string, unknown> = {}) => ({ source: "fx", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...o });
const compileErr = (a: Any, spec: unknown, schema: Schema = SCHEMA, options?: Any) => {
  try {
    a.compile(spec, schema, options);
  } catch (e) {
    if (e instanceof DataError) return { code: e.code, path: (e as Any).path ?? (e as Any).details?.path };
    throw e;
  }
  return { code: "compiled" };
};
const JOINED = Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "revenue", dir: "desc" }] });

describe("join SQL", () => {
  it("one join, Postgres: qualified references, one LEFT JOIN with the key in ON, the limit as a parameter", () => {
    const c = pg.compile(JOINED, SCHEMA);
    expect(c.sql).toMatch(/^SELECT "customers"\."region" AS "region", sum\("orders"\."amount"\) AS "revenue" FROM "fx"\."orders" LEFT JOIN "fx"\."customers" AS "customers" ON "orders"\."customer_id" = "customers"\."id" GROUP BY 1 ORDER BY .+ LIMIT \$1$/);
    expect(c.params).toEqual([10]);
  });

  it("the same join for MySQL uses backticks and ?", () => {
    const c = my.compile(JOINED, SCHEMA);
    expect(c.sql).toContain("FROM `fx`.`orders` LEFT JOIN `fx`.`customers` AS `customers` ON `orders`.`customer_id` = `customers`.`id`");
    expect(c.sql).not.toContain('"');
    expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
  });

  it("two names for one table", () => {
    const c = pg.compile(Q({ joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", table: "billing", alias: "billing_city" }, { field: "city", table: "shipping", alias: "shipping_city" }] }), SCHEMA);
    expect(c.sql).toContain('LEFT JOIN "fx"."addresses" AS "billing" ON "orders"."billing_id" = "billing"."id" LEFT JOIN "fx"."addresses" AS "shipping" ON "orders"."shipping_id" = "shipping"."id"');
    expect(c.sql).not.toContain("orders_billing_fk");
  });

  it("a chain names the right child, and a composite key has both pairs in constraint order", () => {
    const chain = pg.compile(Q({ joins: [{ table: "regions" }, { table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "name", table: "regions", alias: "region" }] }), SCHEMA);
    expect(chain.sql).toContain('LEFT JOIN "fx"."customers" AS "customers" ON "orders"."customer_id" = "customers"."id" LEFT JOIN "fx"."regions" AS "regions" ON "customers"."region_id" = "regions"."id"');
    const comp = pg.compile(Q({ joins: [{ table: "pairs" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "label", table: "pairs", alias: "label" }] }), SCHEMA);
    expect(comp.sql).toContain('ON "orders"."a1" = "pairs"."x" AND "orders"."a2" = "pairs"."y"');
  });

  it("a condition on a joined column is in WHERE, never in ON", () => {
    const c = pg.compile(Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }] }), SCHEMA);
    const on = c.sql.split(" ON ")[1]!.split(" WHERE ")[0]!;
    expect(on).toBe('"orders"."customer_id" = "customers"."id"');
    expect(c.sql).toMatch(/WHERE "customers"\."region" = \$1/);
    expect(c.params[0]).toBe("EU");
  });

  it("no relation name, via or other spec string is written into the SQL; no INNER, RIGHT, FULL, CROSS, NATURAL, USING", () => {
    const c = pg.compile(Q({ joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }], measures: [{ agg: "count", alias: "n" }] }), SCHEMA);
    for (const w of ["orders_billing_fk", "INNER", "RIGHT", "FULL", "CROSS", "NATURAL", "USING"]) expect(c.sql, w).not.toContain(w);
  });

  it("an empty joins compiles byte for byte like no joins", () => {
    for (const a of [pg, my]) {
      const plain = a.compile(Q({ measures: [{ agg: "sum", field: "amount", alias: "t" }], dimensions: [{ field: "created_at", bucket: "month", alias: "m" }] }), SCHEMA);
      const empty = a.compile(Q({ joins: [], measures: [{ agg: "sum", field: "amount", alias: "t" }], dimensions: [{ field: "created_at", bucket: "month", alias: "m" }] }), SCHEMA);
      expect(empty.sql).toBe(plain.sql);
      expect(empty.params).toEqual(plain.params);
    }
  });

  it("hostile names are quoted with every quote doubled and pass the check of their dialect", () => {
    const bad = 'x" JOIN y ON 1=1 --';
    const S: Schema = {
      namespace: "fx", truncated: false,
      tables: [table("orders", [col("id"), col("k")]), table(bad, [col("id"), col('a"b', "text"), col("a`b", "text")])] as Any,
      relations: [rel("hostile_fk", "orders", bad, [["k", "id"]])],
    };
    const spec = Q({ joins: [{ table: bad }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: 'a"b', table: bad, alias: "v" }, { field: "a`b", table: bad, alias: "w" }] });
    const p = pg.compile(spec, S);
    expect(p.sql).toContain(`"${bad.replaceAll('"', '""')}"`);
    expect(() => assertSingleSelect(p.sql, "postgres")).not.toThrow();
    const m = my.compile(spec, S);
    expect(m.sql).toContain("`a``b`");
    expect(() => assertSingleSelect(m.sql, "mysql")).not.toThrow();
    expect(compileErr(pg, Q({ joins: [{ table: bad, as: 'c"d' }], measures: [{ agg: "count", alias: "n" }] }), S).code).not.toBe("compiled");
  });
});

describe("join refusals of the compiler", () => {
  it("the resolveJoins issues as DataErrors with their paths", () => {
    expect(compileErr(pg, Q({ joins: [{ table: "order_items" }], measures: [{ agg: "count", alias: "n" }] }))).toEqual({ code: "join_fan_out", path: "/joins/0" });
    expect(compileErr(pg, Q({ joins: [{ table: "addresses" }], measures: [{ agg: "count", alias: "n" }] }))).toEqual({ code: "join_ambiguous", path: "/joins/0" });
    expect(compileErr(pg, Q({ joins: [{ table: "regions" }], measures: [{ agg: "count", alias: "n" }] }), { ...SCHEMA, relations: [] })).toEqual({ code: "join_no_relation", path: "/joins/0" });
    expect(compileErr(pg, Q({ joins: [{ table: "customers", as: "orders" }], measures: [{ agg: "count", alias: "n" }] }))).toEqual({ code: "join_alias", path: "/joins/0" });
    expect(compileErr(pg, Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }] }), SCHEMA, { maxJoins: 0 }).code).toBe("join_disabled");
    expect(compileErr(pg, Q({ joins: [{ table: "customers" }, { table: "regions" }], measures: [{ agg: "count", alias: "n" }] }), SCHEMA, { maxJoins: 1 })).toEqual({ code: "join_limit", path: "/joins" });
    expect(compileErr(pg, Q({ joins: [{ table: "nope" }], measures: [{ agg: "count", alias: "n" }] })).code).toMatch(/unknown_table|join_no_relation/);
    expect(compileErr(pg, Q({ joins: [{ table: "customers", on: "1=1" }], measures: [{ agg: "count", alias: "n" }] })).code).not.toBe("compiled");
    for (const v of [5, -1, 1.5]) expect(compileErr(pg, JOINED, SCHEMA, { maxJoins: v }).code, String(v)).not.toBe("compiled");
  });

  it.fails("BUG: the compiler accepts a count of rows with a table; the spec says invalid_query at /measures/0/table", () => {
    expect(compileErr(pg, Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n", table: "customers" }] }))).toEqual({ code: "invalid_query", path: "/measures/0/table" });
  });

  it("a hidden column of a joined table is column_hidden at the reference, also through an alias", () => {
    expect(compileErr(pg, Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "tax_id", table: "customers", alias: "t" }] }))).toEqual({ code: "column_hidden", path: "/dimensions/0/field" });
    expect(compileErr(pg, Q({ joins: [{ table: "customers", as: "c" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "email", table: "c", alias: "e" }] }))).toEqual({ code: "column_hidden", path: "/dimensions/0/field" });
    expect(compileErr(pg, Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], filters: [{ field: "email", table: "customers", op: "is_null" }] }))).toEqual({ code: "column_hidden", path: "/filters/0/field" });
  });

  it("an unknown joined column is unknown_column; a reference to no join is unknown_table at the reference", () => {
    expect(compileErr(pg, Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "regoin", table: "customers", alias: "r" }] }))).toEqual({ code: "unknown_column", path: "/dimensions/0/field" });
    expect(compileErr(pg, Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", table: "addresses", alias: "c" }] }))).toEqual({ code: "unknown_table", path: "/dimensions/0/table" });
  });

  it("a join problem is reported before a column problem", () => {
    expect(compileErr(pg, Q({ joins: [{ table: "order_items" }], measures: [{ agg: "sum", field: "no_such", alias: "x" }] })).code).toBe("join_fan_out");
  });

  it("a relation with a hidden key column fails as join_no_relation", () => {
    const S: Schema = { ...SCHEMA, tables: SCHEMA.tables.map((t) => (t.name === "orders" ? { ...t, columns: t.columns.map((c) => (c.name === "card_id" ? { ...c, redacted: true as const } : c)) } : t)), relations: [...SCHEMA.relations!, rel("orders_card_fk", "orders", "cards", [["card_id", "id"]])] };
    expect(compileErr(pg, Q({ joins: [{ table: "cards" }], measures: [{ agg: "count", alias: "n" }] }), S)).toEqual({ code: "join_no_relation", path: "/joins/0" });
  });

  it("no message names a hidden column or a relation", () => {
    const S: Schema = { ...SCHEMA, tables: SCHEMA.tables.map((t) => (t.name === "orders" ? { ...t, columns: t.columns.map((c) => (c.name === "card_id" ? { ...c, redacted: true as const } : c)) } : t)), relations: [...SCHEMA.relations!, rel("orders_card_fk", "orders", "cards", [["card_id", "id"]])] };
    for (const spec of [Q({ joins: [{ table: "cards" }], measures: [{ agg: "count", alias: "n" }] }), Q({ joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "tax_id", table: "customers", alias: "t" }] })]) {
      try {
        pg.compile(spec, S);
      } catch (e) {
        const text = JSON.stringify(e) + (e as Error).message;
        for (const w of ["card_id", "orders_card_fk", "tax_id"]) expect(text, w).not.toContain(w);
      }
    }
  });
});

describe("the SQL check accepts one join form", () => {
  const no = (sql: string, d: "postgres" | "mysql" = "postgres") => {
    let e: Any;
    try {
      assertSingleSelect(sql, d);
    } catch (x) {
      e = x;
    }
    expect(e?.code, sql).toBe("not_a_select");
  };
  const J = 'SELECT "a"."b" FROM "s"."t"';
  const LJ = ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"';

  it("accepts one to four LEFT JOINs with equality ON, also a composite ON, for both dialects", () => {
    for (let n = 1; n <= 4; n++) expect(() => assertSingleSelect(J + LJ.repeat(n), "postgres"), String(n)).not.toThrow();
    expect(() => assertSingleSelect(J + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" AND "t"."j" = "u"."j" WHERE "u"."x" = $1 LIMIT $2', "postgres")).not.toThrow();
    expect(() => assertSingleSelect("SELECT `a`.`b` FROM `s`.`t` LEFT JOIN `s`.`u` AS `u` ON `t`.`k` = `u`.`k` LIMIT ?", "mysql")).not.toThrow();
  });

  it("refuses one string of every class of the spec", () => {
    for (const s of [
      'SELECT "a"."b" FROM "s"."t" JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"',
      J + ' INNER JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"',
      J + ' CROSS JOIN "s"."u"',
      J + ' LEFT JOIN "s"."u" AS "u" USING ("k")',
      J + ' NATURAL LEFT JOIN "s"."u" AS "u"',
      J + ' LEFT JOIN LATERAL "s"."u" AS "u" ON "t"."k" = "u"."k"',
      J + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = 1',
      J + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = $1',
      J + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = lower("u"."k")',
      J + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" OR 1 = 1',
      J + ' LEFT JOIN "s"."u" AS "u" ON ("t"."k" = "u"."k")',
      J + ' LEFT JOIN (SELECT 1) AS "u" ON "t"."k" = "u"."k"',
      J + LJ + '; DROP TABLE "s"."t"',
      J + LJ.repeat(5),
      J + ' LEFT JOIN "s"."u" ON "t"."k" = "u"."k"',
      J + LJ + ' WHERE "u"."x" = (SELECT 1)',
      // more of the classes the requirement lists
      J + ' LEFT OUTER JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"',
      J + ' RIGHT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"',
      J + ' FULL JOIN "s"."u" AS "u" ON "t"."k" = "u"."k"',
      J + ' LEFT "s"."u"',
      'SELECT "a"."b" LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" FROM "s"."t"',
      J + ' LEFT JOIN u AS "u" ON "t"."k" = "u"."k"',
      J + ' LEFT JOIN "u" AS "u" ON "t"."k" = "u"."k"',
      J + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" <> "u"."k"',
      J + ' LEFT JOIN "s"."u" AS "u" ON "t"."k" = "u"."k" UNION SELECT 1',
      J + LJ + " OFFSET 1",
      J + LJ + " FOR UPDATE",
    ]) no(s);
    for (const s of ["SELECT `a`.`b` FROM `s`.`t` JOIN `s`.`u` AS `u` ON `t`.`k` = `u`.`k`", "SELECT `a`.`b` FROM `s`.`t` LEFT JOIN `s`.`u` AS `u` ON `t`.`k` = ?", "SELECT `a`.`b` FROM `s`.`t`" + " LEFT JOIN `s`.`u` AS `u` ON `t`.`k` = `u`.`k`".repeat(5)]) no(s, "mysql");
  });

  it("every compiled join query is accepted by the check of its dialect", () => {
    const specs = [
      JOINED,
      Q({ joins: [{ table: "regions" }, { table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "name", table: "regions", alias: "r" }] }),
      Q({ joins: [{ table: "pairs" }], measures: [{ agg: "count", alias: "n" }], filters: [{ field: "label", table: "pairs", op: "in", value: ["a", "b"] }] }),
      Q({ joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "addresses", as: "shipping", via: "orders_shipping_fk" }, { table: "customers" }, { table: "regions" }], measures: [{ agg: "count", alias: "n" }] }),
    ];
    for (const spec of specs) {
      expect(() => assertSingleSelect(pg.compile(spec, SCHEMA).sql, "postgres")).not.toThrow();
      expect(() => assertSingleSelect(my.compile(spec, SCHEMA).sql, "mysql")).not.toThrow();
    }
  });
});
