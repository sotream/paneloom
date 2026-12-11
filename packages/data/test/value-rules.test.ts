import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect, createMysqlAdapter, createPostgresAdapter } from "../src/index.js";
import { injectionCorpus } from "../src/conformance/index.js";
import { FX_SCHEMA } from "./fixtures.js";

const pg = createPostgresAdapter();
const my = createMysqlAdapter();
const rule = { table: "events", column: "kind", name: "Kyiv", values: ["Kyiv", "kyiv", "Kyiv "] };
const withRules = { ...FX_SCHEMA, valueRules: [rule] };
const spec = (over: object) => ({ source: "x", table: "events", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });
const byKind = spec({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "kind", alias: "kind" }], orderBy: [{ by: "kind", dir: "asc" }] });

describe("value rules in the compiled query", () => {
  it("PostgreSQL: a grouped dimension is a CASE with parameters, no spelling in the text", () => {
    const c = pg.compile(byKind, withRules);
    const k = '"kind"';
    expect(c.sql).toBe(`SELECT CASE WHEN ${k}::text = ANY($1) THEN $2 ELSE ${k}::text END AS "kind", count(*) AS "n" FROM "fx"."events" GROUP BY 1 ORDER BY "kind" ASC NULLS LAST LIMIT $3`);
    expect(c.params).toEqual([["Kyiv", "kyiv", "Kyiv "], "Kyiv", 100]);
    expect(c.sql).not.toContain("kyiv");
    expect(() => assertSingleSelect(c.sql)).not.toThrow();
  });
  it("MySQL: compares bytes, in the order of the text", () => {
    const c = my.compile(byKind, withRules);
    expect(c.sql).toBe("SELECT CASE WHEN CAST(`kind` AS BINARY) IN (CAST(? AS BINARY), CAST(? AS BINARY), CAST(? AS BINARY)) THEN ? ELSE `kind` END AS `kind`, count(*) AS `n` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(MAX(`kind`)), `kind` ASC LIMIT 100");
    expect(c.params).toEqual(["Kyiv", "kyiv", "Kyiv ", "Kyiv"]);
    expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
  });
  it("a filter is on the CASE; params follow the text on MySQL", () => {
    const s = spec({ measures: [{ agg: "count", alias: "n" }], filters: [{ field: "kind", op: "eq", value: "Kyiv" }] });
    const c = my.compile(s, withRules);
    expect(c.sql).toContain("WHERE CASE WHEN CAST(`kind` AS BINARY) IN (CAST(? AS BINARY), CAST(? AS BINARY), CAST(? AS BINARY)) THEN ? ELSE `kind` END = ?");
    expect(c.params).toEqual(["Kyiv", "kyiv", "Kyiv ", "Kyiv", "Kyiv"]);
    expect(pg.compile(s, withRules).params.at(-2)).toBe("Kyiv");
  });
  it("count_distinct reads the CASE too", () => {
    const c = pg.compile(spec({ measures: [{ agg: "count_distinct", field: "kind", alias: "n" }] }), withRules);
    expect(c.sql).toContain('count(DISTINCT CASE WHEN "kind"::text = ANY($1)');
  });
  it("two rules of one column are two WHEN branches", () => {
    const c = pg.compile(byKind, { ...FX_SCHEMA, valueRules: [rule, { ...rule, name: "Lviv", values: ["Lviv", "lviv"] }] });
    expect(c.sql).toContain('CASE WHEN "kind"::text = ANY($1) THEN $2 WHEN "kind"::text = ANY($3) THEN $4 ELSE "kind"::text END');
  });
  it("no rule, a rule for another column or table: the same SQL and params as before", () => {
    const base = pg.compile(byKind, FX_SCHEMA);
    for (const valueRules of [[], [{ ...rule, column: "note" }], [{ ...rule, table: "accounts" }]]) {
      expect(pg.compile(byKind, { ...FX_SCHEMA, valueRules })).toEqual(base);
      expect(my.compile(byKind, { ...FX_SCHEMA, valueRules })).toEqual(my.compile(byKind, FX_SCHEMA));
    }
  });
  it("a non-text column is never ruled", () => {
    const c = pg.compile(spec({ dimensions: [{ field: "amount", alias: "a" }] }), { ...FX_SCHEMA, valueRules: [{ ...rule, column: "amount" }] });
    expect(c.sql).not.toContain("CASE");
  });
  it("the injection corpus compiles with a rule on its table and keeps every value out of the text", () => {
    for (const e of injectionCorpus) {
      const sch = { ...FX_SCHEMA, valueRules: [{ table: "events", column: "kind", name: "x'; DROP TABLE events; --", values: ["a'--", "b\"; DROP"] }] };
      for (const a of [pg, my]) {
        try {
          const c = a.compile(e.spec, sch);
          expect(c.sql).not.toContain("DROP");
          expect(c.sql).not.toContain("a'--");
          expect(() => assertSingleSelect(c.sql, a === my ? "mysql" : undefined)).not.toThrow();
        } catch (err) {
          expect(err).toBeInstanceOf(DataError);
        }
      }
    }
  });
});
