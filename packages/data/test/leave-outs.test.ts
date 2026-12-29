import { describe, expect, it } from "vitest";
import { assertSingleSelect, createMysqlAdapter, createPostgresAdapter, type Schema } from "../src/index.js";

const col = (name: string, type: "number" | "timestamp" | "date") => ({ name, type, nativeType: type, nullable: true });
const schema: Schema = { namespace: "s", truncated: false, tables: [{ name: "t", kind: "table", columns: [col("at", "timestamp"), col("day", "date"), col("m", "number")] }] };
const leaveOuts = [{ table: "t", column: "at", after: "2026-12-27" }, { table: "t", column: "day", after: "2026-12-27" }, { table: "t", column: "m", not: [99999] }, { table: "t", column: "gone", after: "2026-12-27" }];
const count = { source: "x", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 };

describe("leave-outs (row-rules)", () => {
  it("drops the rows and keeps NULL, in PostgreSQL", () => {
    const c = createPostgresAdapter().compile(count, { ...schema, leaveOuts });
    expect(c.sql).toBe('SELECT count(*) AS "n" FROM "s"."t" WHERE ("at" IS NULL OR "at" < $1) AND ("day" IS NULL OR "day" <= $2) AND ("m" IS NULL OR "m" <> ALL($3)) LIMIT $4');
    expect(c.params).toEqual(["2026-12-28", "2026-12-27", [99999], 1]);
    expect(() => assertSingleSelect(c.sql)).not.toThrow();
  });
  it("in MySQL, and after the query's own filters in sum_last", () => {
    const my = createMysqlAdapter();
    const c = my.compile(count, { ...schema, leaveOuts });
    expect(c.sql).toContain("(`m` IS NULL OR `m` NOT IN (?))");
    expect(() => assertSingleSelect(c.sql, "mysql")).not.toThrow();
    const last = createPostgresAdapter().compile({ ...count, measures: [{ agg: "sum_last", field: "m", dateField: "day", alias: "n" }] }, { ...schema, leaveOuts });
    expect(last.sql).toContain('"m" <> ALL');
    expect(() => assertSingleSelect(last.sql)).not.toThrow();
  });
  it("adds nothing with no entry", () => {
    const pg = createPostgresAdapter();
    expect(pg.compile(count, { ...schema, leaveOuts: [] }).sql).toBe(pg.compile(count, schema).sql);
  });
  it("accepts OR in this one form only", () => {
    for (const sql of ['SELECT "a" FROM "t" WHERE ("a" IS NULL OR "a" = $1)', 'SELECT "a" FROM "t" WHERE "a" IS NULL OR "a" <= $1'])
      expect(() => assertSingleSelect(sql), sql).toThrow();
  });
});
