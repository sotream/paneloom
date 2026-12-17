import mysql from "mysql2/promise";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertSingleSelect, createMysqlAdapter, createPostgresAdapter, DataError } from "../src/index.js";
import { DATA_DB, READER_URL, adminUrl } from "./env.js";
import { servers, urlFor, type Server } from "./mysql-env.js";

/*
 * Black-box tests of "Compile sum_last" of openspec/changes/snapshot-measures (query-compiler), written by the tester from the spec only:
 * the daily MRR table of the spec on a real PostgreSQL and on MySQL 8.4 (MYSQL_TEST_URL; the suite is skipped without it). Everything made
 * here is named `pt_tsnap*` and dropped.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Row = [string | null, string, number];
const ROWS: Row[] = [
  ["2026-09-30", "EU", 9], ["2026-09-30", "US", 19], ["2026-09-30", "APAC", 4],
  ["2026-10-30", "EU", 10], ["2026-10-30", "US", 20], ["2026-10-30", "APAC", 5],
  ["2026-10-31", "EU", 11], ["2026-10-31", "US", 21], ["2026-10-31", "APAC", 6],
  ["2026-11-15", "EU", 12], ["2026-11-15", "US", 22], ["2026-11-15", "APAC", 7],
  ["2026-11-16", "EU", 13], ["2026-11-16", "US", 23], ["2026-11-16", "APAC", 8],
  [null, "EU", 1000], // a row with no day belongs to no day
];
const GAP = ROWS.filter((r) => !(r[0] === "2026-10-31" && r[1] === "EU"));
const lit = (v: string | number | null) => (v === null ? "NULL" : typeof v === "number" ? String(v) : `'${v}'`);
const values = (rows: Row[], ts: boolean) => rows.map((r) => `(${lit(r[0] === null ? null : ts ? `${r[0]} 12:00:00` : r[0])}, '${r[1]}', ${r[2]})`).join(",");

const SNAP = (o: object = {}) => ({ agg: "sum_last", field: "mrr", dateField: "date", alias: "mrr", ...o });
const Q = (o: Record<string, unknown> = {}) => ({ source: "pt_tsnap", table: "metrics", measures: [SNAP()], dimensions: [], filters: [], orderBy: [], limit: 100, ...o });
const MONTH = { field: "date", bucket: "month", alias: "month" };
const BY_MONTH = (o: Record<string, unknown> = {}) => Q({ dimensions: [MONTH], orderBy: [{ by: "month", dir: "asc" }], ...o });
const code = (f: () => unknown): [string, string | undefined] => {
  try {
    f();
  } catch (e) {
    if (e instanceof DataError) return [e.code, e.path];
    throw e;
  }
  throw new Error("expected a throw");
};

type Target = { label: string; adapter: Any; limited: Any; open: () => Promise<Any>; setup: () => Promise<void>; cleanup: () => Promise<void> };
const pgTarget = (): Target => {
  const run = async (sql: string) => {
    const c = new pg.Client({ connectionString: adminUrl(DATA_DB) });
    await c.connect();
    try { await c.query(sql); } finally { await c.end(); }
  };
  const adapter = createPostgresAdapter();
  const noWindow = { ...adapter.capabilities, features: { ...adapter.capabilities.features, windowFunctions: false } };
  return {
    label: "postgres", adapter, limited: createPostgresAdapter({ capabilities: noWindow }),
    open: () => adapter.connect({ url: READER_URL(), schema: "pt_tsnap" }),
    setup: () => run(`DROP SCHEMA IF EXISTS pt_tsnap CASCADE; CREATE SCHEMA pt_tsnap;
      CREATE TABLE pt_tsnap.metrics (date date, region text, mrr numeric); INSERT INTO pt_tsnap.metrics VALUES ${values(ROWS, false)};
      CREATE TABLE pt_tsnap.metrics_gap (date date, region text, mrr numeric); INSERT INTO pt_tsnap.metrics_gap VALUES ${values(GAP, false)};
      CREATE TABLE pt_tsnap.metrics_ts (date timestamp, region text, mrr numeric); INSERT INTO pt_tsnap.metrics_ts VALUES ${values(ROWS, true)};
      GRANT USAGE ON SCHEMA pt_tsnap TO fx_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_tsnap TO fx_reader;`),
    cleanup: () => run("DROP SCHEMA IF EXISTS pt_tsnap CASCADE"),
  };
};
const mysqlTarget = (server: Server): Target => {
  const A = new URL(server.admin);
  const adapter = createMysqlAdapter();
  const noWindow = { ...adapter.capabilities, features: { ...adapter.capabilities.features, windowFunctions: false } };
  const exec = async (sql: string) => {
    const c = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true, charset: "utf8mb4", allowPublicKeyRetrieval: true });
    try { await c.query(sql); } finally { await c.end(); }
  };
  return {
    label: server.label, adapter, limited: createMysqlAdapter({ capabilities: noWindow }),
    open: () => adapter.connect({ url: urlFor(server, "pt_tsnapr", "test-only-tsnap", "pt_tsnap", "?sslmode=disable") }),
    setup: () => exec(`DROP DATABASE IF EXISTS pt_tsnap; CREATE DATABASE pt_tsnap CHARACTER SET utf8mb4; DROP USER IF EXISTS 'pt_tsnapr'@'%'; CREATE USER 'pt_tsnapr'@'%' IDENTIFIED BY 'test-only-tsnap';
      CREATE TABLE pt_tsnap.metrics (date date, region varchar(16), mrr decimal(12,2)); INSERT INTO pt_tsnap.metrics VALUES ${values(ROWS, false)};
      CREATE TABLE pt_tsnap.metrics_gap (date date, region varchar(16), mrr decimal(12,2)); INSERT INTO pt_tsnap.metrics_gap VALUES ${values(GAP, false)};
      CREATE TABLE pt_tsnap.metrics_ts (date datetime, region varchar(16), mrr decimal(12,2)); INSERT INTO pt_tsnap.metrics_ts VALUES ${values(ROWS, true)};
      GRANT SELECT ON pt_tsnap.* TO 'pt_tsnapr'@'%';`),
    cleanup: () => exec("DROP DATABASE IF EXISTS pt_tsnap; DROP USER IF EXISTS 'pt_tsnapr'@'%'"),
  };
};
const targets: [string, () => Target][] = [["postgres", pgTarget], ...servers.filter((s) => s.label === "mysql").map((s) => [s.label, () => mysqlTarget(s)] as [string, () => Target])];

describe.each(targets)("compile sum_last (%s)", (_n, make) => {
  const T = make();
  let conn: Any;
  let schema: Any;
  const compile = (spec: Any) => T.adapter.compile(spec, schema);
  const run = async (spec: Any) => (await T.adapter.execute(conn, compile(spec), { timeoutMs: 5000, maxRows: 100 })).rows as Any[];
  const col = (rows: Any[], k: string) => rows.map((r) => Number(r[k]));

  beforeAll(async () => {
    await T.setup();
    conn = await T.open();
    schema = await T.adapter.introspect(conn);
  }, 120_000);
  afterAll(async () => {
    await conn?.close?.();
    await T.cleanup();
  }, 60_000);

  it("daily MRR over three regions by month: September 32, October 38, November 44", async () => {
    const rows = await run(BY_MONTH());
    expect(col(rows, "mrr")).toEqual([32, 38, 44]);
    expect(rows).toHaveLength(3); // the row with no date adds no group
  });
  it("the result column is a number", () => {
    const c = compile(BY_MONTH());
    expect(c.columns.find((x: Any) => x.alias === "mrr")?.type).toBe("number");
  });
  it("the same on a timestamp column", async () => {
    expect(col(await run(BY_MONTH({ table: "metrics_ts" })), "mrr")).toEqual([32, 38, 44]);
  });
  it("a flow beside it is a different widget: sum by month is October 73 and the two differ", async () => {
    const f = [{ field: "date", op: "between", value: ["2026-09-01", "2026-11-30"] }];
    const flow = await run(BY_MONTH({ measures: [{ agg: "sum", field: "mrr", alias: "mrr" }], filters: f }));
    expect(flow.map((r) => Number(r.mrr))[1]).toBe(73);
    expect(col(flow, "mrr")).not.toEqual(col(await run(BY_MONTH()), "mrr"));
  });
  it("grouped by month and region, each region on its own last day: October EU 10, US 21, APAC 6", async () => {
    const spec = BY_MONTH({ table: "metrics_gap", dimensions: [MONTH, { field: "region", alias: "region" }], orderBy: [{ by: "month", dir: "asc" }, { by: "region", dir: "asc" }] });
    const rows = await run(spec);
    const oct = rows.filter((_, i) => i >= 3 && i < 6).map((r) => [r.region, Number(r.mrr)]);
    expect(oct).toEqual([["APAC", 6], ["EU", 10], ["US", 21]]);
    expect(rows).toHaveLength(9);
    expect(col(rows, "mrr")).toEqual([4, 9, 19, 6, 10, 21, 8, 13, 23]);
  });
  it("no dimension and a filter of October: one row, 38", async () => {
    const rows = await run(Q({ filters: [{ field: "date", op: "between", value: ["2026-10-01", "2026-10-31"] }] }));
    expect(col(rows, "mrr")).toEqual([38]);
  });
  it("no dimension and no filter: the last day of all rows, 44", async () => {
    expect(col(await run(Q()), "mrr")).toEqual([44]);
  });
  it("one SELECT, every value a parameter, accepted by the SQL check", () => {
    const c = compile(BY_MONTH({ filters: [{ field: "region", op: "eq", value: "EU" }], limit: 7 }));
    assertSingleSelect(c.sql, T.label === "postgres" ? undefined : "mysql");
    expect(c.sql.match(/\bSELECT\b/gi)!.length).toBeGreaterThan(1); // nested form, still one statement
    expect(c.sql).not.toMatch(/;/);
    expect(c.sql).not.toContain("EU");
    expect(c.params).toContain("EU");
    if (T.label === "postgres") expect(c.params).toContain(7); // MySQL writes the limit as an integer literal, as for every query
  });
  it("a hostile value is a parameter; a hostile column name is refused", async () => {
    const hostile = "x' OR '1'='1";
    const c = compile(Q({ filters: [{ field: "region", op: "eq", value: hostile }] }));
    expect(c.sql).not.toContain("OR '1'");
    expect(c.params).toContain(hostile);
    expect(col(await run(Q({ filters: [{ field: "region", op: "eq", value: hostile }] })), "mrr").filter((n) => n > 0)).toEqual([]);
    expect(code(() => compile(Q({ measures: [SNAP({ dateField: 'date"; DROP TABLE metrics; --' })] })))[0]).toBe("unknown_column");
    expect(code(() => compile(Q({ measures: [SNAP({ field: "mrr) FROM metrics; --" })] })))[0]).toBe("unknown_column");
  });
  it("the checks of the spec: a text field, a text dateField, a mix, an hour bucket", () => {
    expect(code(() => compile(Q({ measures: [SNAP({ dateField: "region" })] })))).toEqual(["type_mismatch", "/measures/0/dateField"]);
    expect(code(() => compile(Q({ measures: [SNAP({ field: "region" })] })))).toEqual(["type_mismatch", "/measures/0/field"]);
    expect(code(() => compile(Q({ measures: [SNAP(), { agg: "sum", field: "mrr", alias: "s" }] })))[0]).toBe("invalid_query");
    expect(code(() => compile(Q({ dimensions: [{ field: "date", bucket: "hour", alias: "h" }] })))[0]).toBe("invalid_query");
  });
  it("window functions off: unsupported_capability at /measures/0/agg", () => {
    expect(code(() => T.limited.compile(BY_MONTH(), schema))).toEqual(["unsupported_capability", "/measures/0/agg"]);
  });
  it("hostile statements are still refused by the SQL check", () => {
    for (const s of ["SELECT 1; DROP TABLE metrics", "SELECT a FROM (SELECT 1 AS a); DELETE FROM metrics", "SELECT a FROM (DELETE FROM metrics RETURNING 1) t"])
      expect(() => assertSingleSelect(s, T.label === "postgres" ? undefined : "mysql"), s).toThrow(DataError);
  });
});
