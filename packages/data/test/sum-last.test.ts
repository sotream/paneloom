import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect, createMysqlAdapter, createPostgresAdapter, displaySql } from "../src/index.js";
import type { Schema } from "../src/index.js";

const schema: Schema = {
  namespace: "fx",
  truncated: false,
  tables: [
    { name: "metrics", kind: "table", columns: [
      { name: "date", type: "date", nativeType: "date", nullable: true },
      { name: "region", type: "text", nativeType: "text", nullable: false },
      { name: "mrr", type: "number", nativeType: "numeric", nullable: false },
      { name: "note", type: "text", nativeType: "text", nullable: true },
    ] },
  ],
};
const Q = (o: object = {}) => ({ source: "x", table: "metrics", measures: [{ agg: "sum_last", field: "mrr", dateField: "date", alias: "mrr" }], dimensions: [{ field: "date", bucket: "month", alias: "month" }], filters: [], orderBy: [{ by: "month", dir: "asc" }], limit: 12, ...o });
const pg = createPostgresAdapter();
const my = createMysqlAdapter();
const code = (f: () => unknown): [string, string | undefined] => {
  try {
    f();
  } catch (e) {
    return [(e as DataError).code, (e as DataError).path];
  }
  throw new Error("expected a throw");
};

describe("compile sum_last", () => {
  it("postgres: three levels, partition by aliases, the date is a parameter-free column", () => {
    const c = pg.compile(Q(), schema);
    expect(c.sql).toBe(
      'SELECT "month", "mrr" FROM (SELECT "month", "mrr", ROW_NUMBER() OVER (PARTITION BY "month" ORDER BY "__day" DESC) AS "__rn" FROM ' +
        '(SELECT date_trunc($1::text, "date") AS "month", date_trunc($2::text, "date") AS "__day", sum("mrr") AS "mrr" FROM "fx"."metrics" WHERE "date" IS NOT NULL GROUP BY 1, 2) AS "__d") AS "__r" ' +
        'WHERE "__rn" = 1 ORDER BY "month" ASC NULLS LAST LIMIT $3',
    );
    expect(c.params).toEqual(["month", "day", 12]);
    assertSingleSelect(c.sql);
  });
  it("mysql: same shape, accepted by the check", () => {
    const c = my.compile(Q({ filters: [{ field: "region", op: "eq", value: "EU" }] }), schema);
    expect(c.sql).toContain("ROW_NUMBER() OVER (PARTITION BY `month` ORDER BY `__day` DESC)");
    expect(c.sql).toContain("WHERE `region` = ? AND `date` IS NOT NULL GROUP BY 1, 2");
    expect(c.params).toEqual(["EU"]);
    assertSingleSelect(c.sql, "mysql");
  });
  it("no dimension: no partition", () => {
    const c = pg.compile(Q({ dimensions: [], orderBy: [] }), schema);
    expect(c.sql).toContain('OVER (ORDER BY "__day" DESC)');
    assertSingleSelect(c.sql);
  });
  it("rules", () => {
    const flow = [{ agg: "sum_last", field: "mrr", dateField: "date", alias: "a" }, { agg: "sum", field: "mrr", alias: "b" }];
    expect(code(() => pg.compile(Q({ measures: flow }), schema))).toEqual(["invalid_query", "/measures/1/agg"]);
    expect(code(() => pg.compile(Q({ dimensions: [{ field: "date", bucket: "hour", alias: "h" }], orderBy: [] }), schema))).toEqual(["invalid_query", "/dimensions/0/bucket"]);
    const m = (o: object) => [{ agg: "sum_last", field: "mrr", dateField: "date", alias: "mrr", ...o }];
    expect(code(() => pg.compile(Q({ measures: m({ dateField: "note" }) }), schema))).toEqual(["type_mismatch", "/measures/0/dateField"]);
    expect(code(() => pg.compile(Q({ measures: m({ field: "note" }) }), schema))).toEqual(["type_mismatch", "/measures/0/field"]);
    expect(code(() => pg.compile(Q({ measures: m({ dateField: "nope" }) }), schema))).toEqual(["unknown_column", "/measures/0/dateField"]);
  });
});

describe("the SQL check and the nested form", () => {
  const good = pg.compile(Q(), schema).sql;
  const goodMy = my.compile(Q(), schema).sql;
  it("refuses a window or a nested select anywhere else", () => {
    for (const sql of [
      'SELECT "a" FROM (SELECT "a" FROM "fx"."t") AS "x"',
      'SELECT row_number() OVER (ORDER BY "a" DESC) FROM "fx"."t"',
      good.replace('WHERE "__rn" = 1', 'WHERE "__rn" = 1 AND "month" IN (SELECT "month" FROM "fx"."t")'),
      good.replace('"__rn" = 1', '"__rn" = 1 OR "x" = 1'),
      good.replace(' ORDER BY "month" ASC NULLS LAST LIMIT $3', " LIMIT $3 GROUP BY 1"),
      good.replace('FROM "fx"."metrics"', 'FROM "fx"."metrics", "fx"."other"'),
      good.replace("ORDER BY \"__day\" DESC", "ORDER BY \"__day\" DESC, pg_sleep(1)"),
      good + " UNION SELECT 1",
    ])
      expect(() => assertSingleSelect(sql), sql).toThrowError(expect.objectContaining({ code: "not_a_select" }));
    expect(() => assertSingleSelect(goodMy.replace("WHERE `__rn` = 1", "WHERE `__rn` = 1; DROP TABLE x"), "mysql")).toThrow();
    expect(() => assertSingleSelect(goodMy.replace("WHERE `__rn` = 1", "WHERE `__rn` = 1 OR 1 = 1"), "mysql")).toThrow();
  });
  it("display keeps the text it does not know", () => {
    expect(displaySql(good)).toBe(good);
  });
});
