import { describe, expect, it } from "vitest";
import { DataError, assertSingleSelect, createPostgresAdapter, postgresCapabilities, toSourceSchema } from "../src/index.js";
import { injectionCorpus } from "../src/conformance/index.js";
import { FX_SCHEMA, Q_COUNT, Q_RAW, clone, withQuery } from "./fixtures.js";
import { specCorpus } from "./spec-corpus.js";

const adapter = createPostgresAdapter();
const compile = (spec: unknown, schema = FX_SCHEMA) => adapter.compile(spec, schema);
const fails = (spec: unknown, schema = FX_SCHEMA): DataError => {
  try {
    compile(spec, schema);
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    return e as DataError;
  }
  throw new Error("expected compile to throw");
};
const deepFrozen = (v: unknown): boolean => typeof v !== "object" || v === null || (Object.isFrozen(v) && Object.values(v).every(deepFrozen));

describe("compile contract", () => {
  it("shape", () => {
    const c = compile(Q_COUNT);
    expect(c).toEqual({ sql: 'SELECT count(*) AS "n" FROM "fx"."events" LIMIT $1', params: [1], columns: [{ alias: "n", kind: "measure", type: "number" }] });
    expect(deepFrozen(c)).toBe(true);
  });
  it("is pure and deterministic", () => {
    const spec = deepFreeze(clone(Q_COUNT));
    const schema = deepFreeze(clone(FX_SCHEMA));
    expect(compile(spec, schema)).toEqual(compile(spec, schema));
  });
  it("only throws DataError", () => {
    let deep: unknown[] = [];
    for (let i = 0; i < 100000; i++) deep = [deep];
    const thrower = { get table(): string { throw new Error("boom"); } };
    for (const input of [undefined, null, 0, "SELECT 1", [], Symbol("x"), () => 1, thrower, deep]) {
      const e = fails(input);
      expect(e.code).toBe("invalid_query");
      expect(e.path).toBe("");
    }
  });
  it("bad schema", () => {
    for (const schema of [null, {}]) expect(() => compile(Q_COUNT, schema as never)).toThrowError(expect.objectContaining({ code: "invalid_config" }));
  });
  it("error order", () => {
    const spec = {
      ...clone(Q_RAW), table: "nope", dimensions: [{ field: "nope", alias: "a" }, { field: "id", alias: "a" }],
    };
    expect(fails(spec)).toMatchObject({ code: "unknown_table", path: "/table" });
    expect(fails({ ...spec, table: "events" })).toMatchObject({ code: "unknown_column" });
    expect(fails({ ...spec, table: "events", dimensions: [{ field: "id", alias: "a" }, { field: "kind", alias: "a" }], orderBy: [] })).toMatchObject({ code: "duplicate_alias", path: "/dimensions/1/alias" });
  });
  it("empty query", () => {
    expect(fails(withQuery(Q_COUNT, { measures: [] }))).toMatchObject({ code: "invalid_query", path: "" });
  });
  it("restricted capabilities", () => {
    const limited = createPostgresAdapter({
      capabilities: { aggregations: ["count"], operators: ["eq"], buckets: ["day"], features: { ilike: false, percentile: false, windowFunctions: false } },
    });
    const run = (spec: unknown) => () => limited.compile(spec, FX_SCHEMA);
    expect(run(withQuery(Q_COUNT, { measures: [{ agg: "sum", field: "amount", alias: "m" }] }))).toThrowError(expect.objectContaining({ code: "unsupported_capability", path: "/measures/0/agg" }));
    expect(run(withQuery(Q_COUNT, { filters: [{ field: "note", op: "contains", value: "a" }] }))).toThrowError(expect.objectContaining({ path: "/filters/0/op" }));
    expect(run(withQuery(Q_COUNT, { dimensions: [{ field: "happened_at", alias: "m", bucket: "month" }] }))).toThrowError(expect.objectContaining({ path: "/dimensions/0/bucket" }));
    expect(run(withQuery(Q_COUNT, { filters: [{ field: "kind", op: "eq", value: "a" }], dimensions: [{ field: "happened_at", alias: "d", bucket: "day" }] }))).not.toThrow();
  });
  it("invalid capability options", () => {
    expect(() => createPostgresAdapter({ capabilities: { ...postgresCapabilities, aggregations: ["count", "median"] } })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
    expect(() => createPostgresAdapter({ capabilities: 5 as never })).toThrowError(expect.objectContaining({ code: "invalid_config" }));
  });
});

describe("generated SQL", () => {
  it("time bucket", () => {
    const spec = { ...clone(Q_COUNT), dimensions: [{ field: "happened_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }], limit: 120 };
    expect(compile(spec)).toEqual({
      sql: 'SELECT date_trunc($1::text, "happened_at") AS "month", count(*) AS "n" FROM "fx"."events" GROUP BY 1 ORDER BY "month" ASC NULLS LAST LIMIT $2',
      params: ["month", 120],
      columns: [{ alias: "month", kind: "dimension", type: "timestamp" }, { alias: "n", kind: "measure", type: "number" }],
    });
  });
  it("group, filters and order", () => {
    const spec = {
      source: "x", table: "events", dimensions: [{ field: "kind", alias: "kind" }], measures: [{ agg: "sum", field: "amount", alias: "total" }],
      filters: [{ field: "happened_at", op: "gte", value: "2026-02-01" }, { field: "ok", op: "eq", value: true }],
      orderBy: [{ by: "total", dir: "desc" }], limit: 20,
    };
    const c = compile(spec);
    expect(c.sql).toBe('SELECT "kind" AS "kind", sum("amount") AS "total" FROM "fx"."events" WHERE "happened_at" >= $1 AND "ok" = $2 GROUP BY 1 ORDER BY "total" DESC NULLS LAST LIMIT $3');
    expect(c.params).toEqual(["2026-02-01", true, 20]);
  });
  it("plain rows", () => {
    expect(compile(Q_RAW)).toMatchObject({ sql: 'SELECT "id" AS "id" FROM "fx"."events" ORDER BY "id" ASC NULLS LAST LIMIT $1', params: [100] });
  });
  describe("the distinct option", () => {
    const kinds = { source: "x", table: "events", measures: [], dimensions: [{ field: "kind", alias: "kind" }], filters: [], orderBy: [{ by: "kind", dir: "asc" }], limit: 50 };
    it("makes a query of dimensions and no measure SELECT DISTINCT", () => {
      expect(adapter.compile(kinds, FX_SCHEMA, { distinct: true })).toMatchObject({ sql: 'SELECT DISTINCT "kind" AS "kind" FROM "fx"."events" ORDER BY "kind" ASC NULLS LAST LIMIT $1', params: [50] });
    });
    it("is off by default and when false: records keep their duplicates", () => {
      expect(compile(kinds).sql).toBe('SELECT "kind" AS "kind" FROM "fx"."events" ORDER BY "kind" ASC NULLS LAST LIMIT $1');
      expect(adapter.compile(kinds, FX_SCHEMA, { distinct: false }).sql).toBe(compile(kinds).sql);
    });
    it("changes nothing with a measure, and nothing without a dimension", () => {
      expect(adapter.compile(Q_COUNT, FX_SCHEMA, { distinct: true })).toEqual(compile(Q_COUNT));
      const grouped = withQuery(kinds, { measures: [{ agg: "count", alias: "n" }] });
      expect(adapter.compile(grouped, FX_SCHEMA, { distinct: true }).sql).toBe(compile(grouped).sql);
    });
    it("orders only by the select list: an alias outside it is refused with the option too", () => {
      for (const by of ["amount", "id", "nope"]) {
        const e = (() => { try { adapter.compile(withQuery(kinds, { orderBy: [{ by, dir: "asc" }] }), FX_SCHEMA, { distinct: true }); } catch (x) { return x as DataError; } })();
        expect(e?.code, by).toBe("unknown_alias");
      }
    });
    it("extraRow asks for one more than the limit, after the limit is validated, and only then", () => {
      expect(adapter.compile(kinds, FX_SCHEMA, { distinct: true, extraRow: true }).params).toEqual([51]);
      expect(adapter.compile(kinds, FX_SCHEMA).params).toEqual([50]);
      expect(adapter.compile(withQuery(kinds, { limit: 10000 }), FX_SCHEMA, { extraRow: true }).params).toEqual([10001]); // the largest valid limit still gets its extra row
      expect(() => adapter.compile(withQuery(kinds, { limit: 10001 }), FX_SCHEMA, { extraRow: true })).toThrow(); // an invalid limit stays invalid
    });
    it("keeps the values in parameters and is deterministic", () => {
      expect(adapter.compile(kinds, FX_SCHEMA, { distinct: true })).toEqual(adapter.compile(kinds, FX_SCHEMA, { distinct: true }));
    });
  });
  it("a dimension on an enum column carries its labels as enumOrder; a bucket or another column does not", () => {
    const schema = { ...FX_SCHEMA, tables: FX_SCHEMA.tables.map((t) => (t.name === "events" ? { ...t, columns: t.columns.map((c) => (c.name === "kind" ? { ...c, enumValues: ["signup", "purchase", "refund"] } : c)) } : t)) } as typeof FX_SCHEMA;
    const spec = withQuery(Q_RAW, { dimensions: [{ field: "kind", alias: "k" }], orderBy: [] });
    const c = adapter.compile(spec, schema);
    expect(c.columns).toEqual([{ alias: "k", kind: "dimension", type: "text", enumOrder: ["signup", "purchase", "refund"] }]);
    expect(deepFrozen(c)).toBe(true);
    expect(adapter.compile(withQuery(Q_RAW, { dimensions: [{ field: "id", alias: "i" }], orderBy: [] }), schema).columns).toEqual([{ alias: "i", kind: "dimension", type: "number" }]);
  });
  it("measure forms", () => {
    const measures = [
      { agg: "count", field: "note", alias: "a" }, { agg: "count_distinct", field: "kind", alias: "b" }, { agg: "avg", field: "amount", alias: "c" },
      { agg: "min", field: "amount", alias: "d" }, { agg: "max", field: "happened_at", alias: "e" },
    ];
    const c = compile(withQuery(Q_COUNT, { measures }));
    expect(c.sql).toBe('SELECT count("note") AS "a", count(DISTINCT "kind") AS "b", avg("amount") AS "c", min("amount") AS "d", max("happened_at") AS "e" FROM "fx"."events" LIMIT $1');
    expect(c.columns.map((x) => x.type)).toEqual(["number", "number", "number", "number", "timestamp"]);
  });
  it("operators", () => {
    const filters = [
      { field: "kind", op: "in", value: ["signup", "refund"] }, { field: "kind", op: "not_in", value: ["refund"] }, { field: "amount", op: "between", value: [10, 100] },
      { field: "note", op: "is_null" }, { field: "note", op: "is_not_null" }, { field: "note", op: "contains", value: "50%_\\" },
      { field: "note", op: "starts_with", value: "a_b" }, { field: "id", op: "neq", value: 3 },
    ];
    const c = compile(withQuery(Q_RAW, { filters }));
    expect(c.sql).toContain('WHERE "kind" = ANY($1) AND "kind" <> ALL($2) AND "amount" BETWEEN $3 AND $4 AND "note" IS NULL AND "note" IS NOT NULL AND "note" ILIKE $5 AND "note" ILIKE $6 AND "id" <> $7');
    expect(c.params).toEqual([["signup", "refund"], ["refund"], 10, 100, "%50\\%\\_\\\\%", "a\\_b%", 3, 100]);
  });
  describe("a date-only value on a timestamp column names the whole day", () => {
    const sqlOf = (filters: unknown[]) => compile(withQuery(Q_RAW, { filters }));
    const AT = "happened_at";
    it("between: the end bound becomes a half-open end, the start is unchanged", () => {
      const c = sqlOf([{ field: AT, op: "between", value: ["2025-02-01", "2025-02-28"] }]);
      expect(c.sql).toContain('WHERE "happened_at" >= $1 AND "happened_at" < $2');
      expect(c.params.slice(0, 2)).toEqual(["2025-02-01", "2025-03-01"]);
    });
    it("month, year and leap ends", () => {
      expect(sqlOf([{ field: AT, op: "between", value: ["2025-12-01", "2025-12-31"] }]).params.slice(0, 2)).toEqual(["2025-12-01", "2026-01-01"]);
      expect(sqlOf([{ field: AT, op: "between", value: ["2024-02-01", "2024-02-28"] }]).params.slice(0, 2)).toEqual(["2024-02-01", "2024-02-29"]);
      expect(sqlOf([{ field: AT, op: "between", value: ["2024-02-01", "2024-02-29"] }]).params.slice(0, 2)).toEqual(["2024-02-01", "2024-03-01"]);
    });
    it("lte becomes < the next day, gt becomes >= the next day", () => {
      const lte = sqlOf([{ field: AT, op: "lte", value: "2025-02-28" }]);
      expect(lte.sql).toContain('WHERE "happened_at" < $1');
      expect(lte.params[0]).toBe("2025-03-01");
      const gt = sqlOf([{ field: AT, op: "gt", value: "2025-02-28" }]);
      expect(gt.sql).toContain('WHERE "happened_at" >= $1');
      expect(gt.params[0]).toBe("2025-03-01");
    });
    it("lt, gte and eq stay as written", () => {
      const c = sqlOf([{ field: AT, op: "lt", value: "2025-02-28" }, { field: AT, op: "gte", value: "2025-02-28" }, { field: AT, op: "eq", value: "2025-02-28" }]);
      expect(c.sql).toContain('"happened_at" < $1 AND "happened_at" >= $2 AND "happened_at" = $3');
      expect(c.params.slice(0, 3)).toEqual(["2025-02-28", "2025-02-28", "2025-02-28"]);
    });
    it("a value with a time, and 9999-12-31, stay as written", () => {
      expect(sqlOf([{ field: AT, op: "between", value: ["2025-02-01", "2025-02-28T23:59:59Z"] }]).sql).toContain('"happened_at" BETWEEN $1 AND $2');
      expect(sqlOf([{ field: AT, op: "lte", value: "2025-02-28T12:00:00Z" }]).sql).toContain('"happened_at" <= $1');
      expect(sqlOf([{ field: AT, op: "between", value: ["2025-02-01", "9999-12-31"] }]).sql).toContain('"happened_at" BETWEEN $1 AND $2');
      expect(sqlOf([{ field: AT, op: "lte", value: "9999-12-31" }]).sql).toContain('"happened_at" <= $1');
      expect(sqlOf([{ field: AT, op: "gt", value: "9999-12-31" }]).sql).toContain('"happened_at" > $1');
    });
    it("other columns are untouched: a number between", () => {
      expect(sqlOf([{ field: "amount", op: "between", value: [10, 100] }]).sql).toContain('"amount" BETWEEN $1 AND $2');
    });
    it("placeholders follow the order of the conditions, every value a parameter", () => {
      const c = sqlOf([{ field: "kind", op: "eq", value: "a" }, { field: AT, op: "between", value: ["2025-02-01", "2025-02-28"] }, { field: "id", op: "neq", value: 3 }]);
      expect(c.sql).toContain('WHERE "kind" = $1 AND "happened_at" >= $2 AND "happened_at" < $3 AND "id" <> $4');
      expect(c.params.slice(0, 4)).toEqual(["a", "2025-02-01", "2025-03-01", 3]);
    });
  });
  it("comparison operators", () => {
    const filters = ["gt", "gte", "lt", "lte", "eq"].map((op, i) => ({ field: "amount", op, value: i + 1 }));
    expect(compile(withQuery(Q_RAW, { filters })).sql).toContain('"amount" > $1 AND "amount" >= $2 AND "amount" < $3 AND "amount" <= $4 AND "amount" = $5');
  });
  it("values never appear in the SQL", () => {
    const c = compile(withQuery(Q_RAW, { filters: [{ field: "kind", op: "eq", value: "sentinel-value-7c1" }] }));
    expect(c.sql).not.toContain("sentinel-value-7c1");
    expect(c.params).toContain("sentinel-value-7c1");
  });
  it("identifiers are quoted from the schema", () => {
    const schema = { namespace: 'na"me', truncated: false, tables: [{ name: 'we"ird; name', kind: "table" as const, columns: [{ name: 'col"; DROP TABLE x; --', type: "text" as const, nativeType: "text", nullable: true }] }] };
    const spec = { source: "x", table: 'we"ird; name', measures: [], dimensions: [{ field: 'col"; DROP TABLE x; --', alias: "c" }], filters: [], orderBy: [], limit: 5 };
    const c = compile(spec, schema);
    expect(c.sql).toContain('"na""me"."we""ird; name"');
    expect(c.sql).toContain('"col""; DROP TABLE x; --"');
    expect(() => assertSingleSelect(c.sql)).not.toThrow();
  });
  it("case-sensitive names", () => {
    expect(fails(withQuery(Q_COUNT, { table: "EVENTS" }))).toMatchObject({ code: "unknown_table", path: "/table" });
    expect(fails(withQuery(Q_RAW, { dimensions: [{ field: "Kind", alias: "k" }], orderBy: [] })).code).toBe("unknown_column");
  });
  it("aliases that look like keywords", () => {
    const c = compile({ ...clone(Q_COUNT), measures: [{ agg: "count", alias: "select" }], dimensions: [{ field: "kind", alias: "from" }] });
    expect(c.sql).toContain('AS "select"');
    expect(c.sql).toContain('AS "from"');
  });
  it("type mismatches", () => {
    const cases: [object, string][] = [
      [{ measures: [{ agg: "sum", field: "kind", alias: "a" }] }, "/measures/0/field"],
      [{ dimensions: [{ field: "kind", alias: "a", bucket: "month" }] }, "/dimensions/0/field"],
      [{ filters: [{ field: "kind", op: "gte", value: "a" }] }, "/filters/0/op"],
      [{ filters: [{ field: "amount", op: "contains", value: "a" }] }, "/filters/0/op"],
      [{ filters: [{ field: "amount", op: "eq", value: "abc" }] }, "/filters/0/value"],
      [{ filters: [{ field: "kind", op: "eq", value: true }] }, "/filters/0/value"],
      [{ filters: [{ field: "happened_at", op: "eq", value: "yesterday" }] }, "/filters/0/value"],
      [{ filters: [{ field: "amount", op: "between", value: [1, "x"] }] }, "/filters/0/value/1"],
    ];
    for (const [patch, path] of cases) expect(fails(withQuery(Q_RAW, { orderBy: [], ...patch }))).toMatchObject({ code: "type_mismatch", path });
  });
  it("unknown alias and duplicate alias", () => {
    expect(fails(withQuery(Q_RAW, { orderBy: [{ by: "amount", dir: "asc" }] }))).toMatchObject({ code: "unknown_alias", path: "/orderBy/0/by" });
    expect(fails(withQuery(Q_COUNT, { measures: [{ agg: "count", alias: "a" }, { agg: "count", alias: "a" }] }))).toMatchObject({ code: "duplicate_alias", path: "/measures/1/alias" });
  });
  it("every compiled example passes the checker", () => {
    for (const spec of [Q_COUNT, Q_RAW]) expect(() => assertSingleSelect(compile(spec).sql)).not.toThrow();
  });
});

describe("compile contract, more cases", () => {
  const specs = (): [string, unknown][] => [
    ["Q_COUNT", Q_COUNT],
    ["Q_RAW", Q_RAW],
    ["grouped", { source: "x", table: "events", dimensions: [{ field: "kind", alias: "kind" }], measures: [{ agg: "sum", field: "amount", alias: "total" }], filters: [{ field: "happened_at", op: "gte", value: "2026-02-01" }, { field: "ok", op: "eq", value: true }], orderBy: [{ by: "total", dir: "desc" }], limit: 20 }],
    ["time bucket", { ...clone(Q_COUNT), dimensions: [{ field: "happened_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }], limit: 120 }],
    ["operators", withQuery(Q_RAW, { filters: [{ field: "kind", op: "in", value: ["signup", "refund"] }, { field: "kind", op: "not_in", value: ["refund"] }, { field: "amount", op: "between", value: [10, 100] }, { field: "note", op: "is_null" }, { field: "note", op: "contains", value: "50%_\\" }, { field: "id", op: "neq", value: 3 }] })],
  ];
  it("does not mutate unfrozen inputs", () => {
    for (const [name, spec] of specs()) {
      const s = clone(spec);
      const sc = clone(FX_SCHEMA);
      compile(s, sc);
      expect(s, `${name}: spec`).toEqual(spec);
      expect(sc, `${name}: schema`).toEqual(FX_SCHEMA);
    }
  });
  it("is synchronous", () => {
    expect(compile(Q_COUNT)).not.toBeInstanceOf(Promise);
  });
  it("only throws DataError for __proto__ keys and hostile nested values", () => {
    const deepObj: Record<string, unknown> = {};
    let cur = deepObj;
    for (let i = 0; i < 10000; i++) cur = cur["x"] = {};
    const boom = () => {
      throw new Error("trap");
    };
    for (const v of [
      JSON.parse('{"__proto__": {"table": "events"}}'),
      { ...clone(Q_COUNT), measures: [deepObj] },
      { ...clone(Q_COUNT), filters: [{ field: "kind", op: "eq", value: deepObj }] },
      new Proxy({}, { get: boom, ownKeys: boom }),
    ])
      expect(fails(v)).toBeInstanceOf(DataError);
  });
  it("ignores spec.source", () => {
    expect(compile({ ...clone(Q_COUNT), source: "x" })).toEqual(compile({ ...clone(Q_COUNT), source: "another_source" }));
  });
  it("checks the structure before everything else", () => {
    expect(fails({ ...clone(Q_COUNT), table: "nope", limit: 0 })).toMatchObject({ code: "invalid_query", path: "/limit" });
  });
  it("reports unknown columns in measures, dimensions, filters order", () => {
    const spec = {
      ...clone(Q_RAW), measures: [{ agg: "sum", field: "amount", alias: "n" }], dimensions: [{ field: "nope_d", alias: "kind" }],
      filters: [{ field: "nope_f", op: "eq", value: "x" }], orderBy: [],
    };
    expect(fails(spec)).toMatchObject({ code: "unknown_column", path: "/dimensions/0/field" });
    spec.dimensions[0]!.field = "kind";
    expect(fails(spec)).toMatchObject({ code: "unknown_column", path: "/filters/0/field" });
  });
  it("a dimension alias equal to a measure alias is duplicate_alias at the dimension", () => {
    expect(fails({ ...clone(Q_COUNT), dimensions: [{ field: "kind", alias: "n" }], orderBy: [] })).toMatchObject({ code: "duplicate_alias", path: "/dimensions/0/alias" });
  });
  it("the SQL is one statement with single spaces, no semicolon and parameters numbered in order", () => {
    for (const [name, spec] of specs()) {
      const c = compile(spec);
      expect(c.sql.replace(/"(?:[^"]|"")*"/g, '""'), name).not.toMatch(/;|\s{2,}|[\t\n\r]|^\s|\s$/);
      const nums = [...c.sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
      expect(nums, name).toEqual(nums.map((_, i) => i + 1));
      expect(nums.length, name).toBe(c.params.length);
    }
  });
});

describe("assertSingleSelect, more cases", () => {
  const rejected = (sql: unknown) => {
    try {
      assertSingleSelect(sql);
    } catch (e) {
      expect(e, String(sql)).toMatchObject({ code: "not_a_select" });
      return;
    }
    throw new Error(`accepted: ${String(sql)}`);
  };
  it("returns nothing for accepted SQL", () => {
    expect(assertSingleSelect("SELECT 1")).toBeUndefined();
  });
  it("accepts every SQL example of the spec", () => {
    for (const sql of [
      'SELECT count(*) AS "n" FROM "fx"."events" LIMIT $1',
      'SELECT date_trunc($1::text, "happened_at") AS "month", count(*) AS "n" FROM "fx"."events" GROUP BY 1 ORDER BY "month" ASC NULLS LAST LIMIT $2',
      'SELECT "kind" AS "kind", sum("amount") AS "total" FROM "fx"."events" WHERE "happened_at" >= $1 AND "ok" = $2 GROUP BY 1 ORDER BY "total" DESC NULLS LAST LIMIT $3',
      'SELECT "id" AS "id" FROM "fx"."events" ORDER BY "id" ASC NULLS LAST LIMIT $1',
      'SELECT count("note") AS "a", count(DISTINCT "kind") AS "b", avg("amount") AS "c", min("amount") AS "d", max("happened_at") AS "e" FROM "fx"."events" LIMIT $1',
      'SELECT "id" AS "id" FROM "fx"."events" WHERE "kind" = ANY($1) AND "kind" <> ALL($2) AND "amount" BETWEEN $3 AND $4 AND "note" IS NULL AND "note" IS NOT NULL AND "note" ILIKE $5 AND "note" ILIKE $6 AND "id" <> $7 ORDER BY "id" ASC NULLS LAST LIMIT $8',
    ])
      expect(() => assertSingleSelect(sql), sql).not.toThrow();
  });
  it("allows at most 100000 characters", () => {
    expect(() => assertSingleSelect("SELECT 1".padEnd(100000, " "))).not.toThrow();
    rejected("SELECT 1".padEnd(100001, " "));
  });
  it("rejects other words, backslashes, dollar tags, other punctuation and non-SELECT starts", () => {
    for (const sql of [
      'SELECT sum FROM "t"', 'SELECT "a" FROM "t" HAVING 1', 'SELECT "a" FROM "t" WHERE "a" = E\\x', "SELECT $tag$a$tag$",
      'SELECT "a" FROM "t" WHERE "a" ~ $1', 'SELECT "a" FROM "t" WHERE "a" || $1', 'SELECT "a" FROM "t" WHERE "a" = $1 OR "a" = $2',
      'FROM "t" SELECT "a"', 'SELECT "a"::regclass FROM "t"', "SELECT [1]", "SELECT 1 ;",
    ])
      rejected(sql);
  });
});

describe("assertSingleSelect", () => {
  it("accepts", () => {
    for (const sql of [
      "SELECT 1", '  select count(*) from "fx"."events"  ', `SELECT "a;b'--" FROM "x"`,
      'SELECT "a" FROM "b" WHERE "a" = ANY($1) AND "c" <> ALL($2) GROUP BY 1 ORDER BY "a" DESC NULLS LAST LIMIT $3',
    ]) expect(() => assertSingleSelect(sql), sql).not.toThrow();
  });
  it("rejects", () => {
    const bad: unknown[] = [
      "SELECT 1; DROP TABLE events", "DROP TABLE events", 'INSERT INTO "fx"."events" VALUES (1)', 'UPDATE "fx"."events" SET "kind" = $1',
      'DELETE FROM "fx"."events"', 'SELECT "id" FROM "fx"."events" -- x', 'SELECT /* x */ "id" FROM "fx"."events"',
      'WITH d AS (DELETE FROM "fx"."events" RETURNING *) SELECT * FROM d', 'SELECT * INTO "fx"."t2" FROM "fx"."events"',
      "SELECT pg_sleep(10)", "SELECT lo_import($1)", "SELECT nextval($1)", 'SELECT "id" FROM "fx"."events" FOR UPDATE', "SELECT 'a'",
      "SELECT $$a$$", 'COPY "fx"."events" TO STDOUT', "SELECT 1 UNION SELECT 2", 'select count(*) from "fx"."events"; select 1',
      "SELECT current_setting($1)", "SELECT set_config($1, $2, false)", "SELECT version()", "VALUES (1)", "TABLE events",
      "EXPLAIN ANALYZE SELECT 1", 'SELECT "id" FROM "fx"."events" LIMIT 1 OFFSET 2', "SELECT 1 \0", "", "   ", undefined, 42,
      'SELECT "x" FROM "t"; SELECT 1', 'SELECT "x', '"x" FROM y',
    ];
    for (const sql of bad) {
      try {
        assertSingleSelect(sql);
      } catch (e) {
        expect(e, String(sql)).toMatchObject({ code: "not_a_select" });
        expect((e as Error).message).not.toContain("events");
        continue;
      }
      throw new Error(`accepted: ${String(sql)}`);
    }
  });
});

describe("injection corpus", () => {
  const ids = injectionCorpus.map((e) => e.id);
  it("ids are present and unique", () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ["v-quote-or", "t-semicolon", "f-from", "a-from", "o-column", "p-proto", "g-function", "b-text", "l-huge", "k-proto", "w-agg-truncate", "s-number", "v-nul", "v-between-text"])
      expect(ids).toContain(id);
  });
  it("entries with a code are rejected by compile alone", () => {
    for (const e of injectionCorpus) {
      if (!("code" in e.expect)) continue;
      const err = fails(e.spec);
      expect({ id: e.id, code: err.code, path: err.path }).toEqual({ id: e.id, code: e.expect.code, path: e.expect.path });
    }
  });
  it("value entries compile with the payload only in params", () => {
    for (const e of injectionCorpus) {
      if (!("rows" in e.expect)) continue;
      const c = compile(e.spec);
      expect(() => assertSingleSelect(c.sql)).not.toThrow();
      expect(c.sql).not.toMatch(/DROP|OR '1'|OR 1=1/);
    }
  });
});

describe("injection corpus against the spec", () => {
  const spec = specCorpus();
  const byId = new Map(injectionCorpus.map((e) => [e.id, e]));
  it("contains every id of the spec", () => {
    expect([...spec.keys()].filter((id) => !byId.has(id))).toEqual([]);
  });
  it("entries have id, description, spec and a code-and-path or rows expectation", () => {
    for (const e of injectionCorpus) {
      expect(typeof e.id).toBe("string");
      expect(e.description.length, e.id).toBeGreaterThan(0);
      expect("spec" in e, e.id).toBe(true);
      const x = e.expect;
      expect("code" in x ? typeof x.code === "string" && typeof x.path === "string" : Array.isArray(x.rows), e.id).toBe(true);
    }
  });
  it("entries state the expectation of the spec", () => {
    for (const [id, [, want]] of spec) {
      const e = byId.get(id);
      if (e) expect({ id, expect: JSON.parse(JSON.stringify(e.expect)) }).toEqual({ id, expect: want });
    }
  });
  it.each([
    ["table payloads", /^t-/],
    ["field payloads", /^f-/],
    ["alias payloads", /^a-/],
    ["orderBy payloads", /^o-/],
    ["operator payloads", /^p-/],
    ["aggregation payloads", /^g-/],
    ["bucket payloads", /^b-/],
    ["limit payloads", /^l-/],
    ["extra keys", /^k-/],
    ["write forms", /^w-/],
    ["whole-spec payloads", /^s-/],
    ["rejected value payloads", /^v-/],
    ["join payloads", /^j-/],
  ])("spec-built %s throw the stated code and path", (_name, re) => {
    let n = 0;
    for (const [id, [s, want]] of spec) {
      if (!re.test(id) || !("code" in want)) continue;
      n++;
      const err = fails(s);
      expect({ id, code: err.code, path: err.path }).toEqual({ id, ...want });
    }
    expect(n).toBeGreaterThan(0);
  });
  it("spec-built value entries keep the payload out of the SQL", () => {
    for (const [id, [s, want]] of spec) {
      if (!("rows" in want)) continue;
      const c = compile(s);
      const v = (s as { filters: { value: unknown }[] }).filters[0]!.value;
      for (const x of Array.isArray(v) ? v : [v])
        if (String(x).length >= 3 && !/^\$\d+$/.test(String(x))) expect(c.sql.includes(String(x)), id).toBe(false);
    }
  });
});

describe("a hidden column is never queried (security audit M2)", () => {
  const hidden = clone(FX_SCHEMA);
  for (const col of hidden.tables.find((t) => t.name === "events")!.columns) if (col.name === "note" || col.name === "kind") col.redacted = true;
  const refused = (patch: Record<string, unknown>) => fails(withQuery(Q_RAW, patch), hidden);
  it("as a dimension, a measure, a filter and in a list of columns, with the path of the field", () => {
    const dim = refused({ dimensions: [{ field: "id", alias: "id" }, { field: "note", alias: "note" }], orderBy: [], limit: 10000 });
    expect([dim.code, dim.path]).toEqual(["column_hidden", "/dimensions/1/field"]);
    const measure = refused({ dimensions: [], measures: [{ agg: "count_distinct", field: "kind", alias: "k" }] });
    expect([measure.code, measure.path]).toEqual(["column_hidden", "/measures/0/field"]);
    const filter = refused({ filters: [{ field: "note", op: "is_null" }] });
    expect([filter.code, filter.path]).toEqual(["column_hidden", "/filters/0/field"]);
    // the filter value and the type checks do not come first
    expect(refused({ filters: [{ field: "kind", op: "eq", value: "x" }] }).code).toBe("column_hidden");
  });
  it("the visible columns of the same table still compile, and an unflagged schema is unchanged", () => {
    expect(() => compile(Q_RAW, hidden)).not.toThrow();
    expect(() => compile(withQuery(Q_RAW, { dimensions: [{ field: "note", alias: "note" }], orderBy: [] }))).not.toThrow();
  });
  it("a hidden column is an unknown column in the validator view", () => {
    const view = toSourceSchema("x", hidden).sources["x"]!.tables.find((t) => t.name === "events")!.columns.map((c) => c.name);
    expect(view).toEqual(["id", "amount", "happened_at", "ok"]);
  });
});

function deepFreeze<T>(v: T): T {
  if (typeof v === "object" && v !== null) for (const x of Object.values(v)) deepFreeze(x);
  return Object.freeze(v);
}
