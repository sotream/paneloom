import mysql from "mysql2/promise";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, createPostgresAdapter } from "../src/index.js";
import { DATA_DB, READER_URL, adminUrl } from "./env.js";
import { servers, urlFor, type Server } from "./mysql-env.js";

/*
 * Black-box tests of "Value rules in the compiled query" of openspec/changes/value-merge-rules (query-compiler), written by the tester from the
 * spec only: a rule is given as `valueRules` on the schema, the query is compiled and run on a real PostgreSQL, MySQL and MariaDB (the MySQL
 * column has a case-insensitive, pad-space collation). Everything made here is named `pt_vmc*` and dropped.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const CITIES = [...Array(5).fill("Kyiv"), ...Array(3).fill("kyiv"), ...Array(2).fill("KYIV"), "Kyiv ", ...Array(4).fill("Kiev"), "Lviv", null];
const KYIV4 = ["Kyiv", "kyiv", "KYIV", "Kyiv "];
const rule = (o: Record<string, unknown> = {}) => ({ table: "ord", column: "city", name: "Kyiv", values: KYIV4, ...o });
const Q = (o: Record<string, unknown>) => ({ source: "pt_vmc", table: "ord", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...o });
const COUNT = { agg: "count", alias: "n" };
const REL = [{ name: "pt_vmc_fk", from: "ord", to: "cty", columns: [{ from: "city", to: "city" }], childIndexed: false }];
const lit = (s: string | null) => (s === null ? "NULL" : `'${s.replace(/\\/g, "\\\\").replace(/'/g, "''")}'`);
const rowsSql = CITIES.map((c, i) => `(${i + 1}, ${lit(c)}, ${i})`).join(",");

type Target = { label: string; adapter: Any; open: () => Promise<Any>; setup: () => Promise<void>; cleanup: () => Promise<void> };
const pgTarget = (): Target => {
  const adapter = createPostgresAdapter();
  const run = async (sql: string) => {
    const c = new pg.Client({ connectionString: adminUrl(DATA_DB) });
    await c.connect();
    try { await c.query(sql); } finally { await c.end(); }
  };
  return {
    label: "postgres", adapter,
    open: () => adapter.connect({ url: READER_URL(), schema: "pt_vmc" }),
    setup: () => run(`DROP SCHEMA IF EXISTS pt_vmc CASCADE; CREATE SCHEMA pt_vmc;
      CREATE TABLE pt_vmc.ord (id integer PRIMARY KEY, city text, amount integer);
      INSERT INTO pt_vmc.ord VALUES ${rowsSql};
      CREATE TABLE pt_vmc.cty (city text PRIMARY KEY, region text);
      INSERT INTO pt_vmc.cty VALUES ('Kyiv', 'UA-N'), ('Kiev', 'UA-O'), ('Lviv', 'UA-W');
      GRANT USAGE ON SCHEMA pt_vmc TO fx_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_vmc TO fx_reader;`),
    cleanup: () => run("DROP SCHEMA IF EXISTS pt_vmc CASCADE"),
  };
};
const mysqlTarget = (server: Server): Target => {
  const A = new URL(server.admin);
  const adapter = createMysqlAdapter();
  const exec = async (sql: string) => {
    const c = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true, charset: "utf8mb4" });
    try { await c.query(sql); } finally { await c.end(); }
  };
  const T = "varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci";
  return {
    label: server.label, adapter,
    open: () => adapter.connect({ url: urlFor(server, "pt_vmcr", "test-only-vmc", "pt_vmc", "?sslmode=disable") }),
    setup: () => exec(`DROP DATABASE IF EXISTS pt_vmc; CREATE DATABASE pt_vmc CHARACTER SET utf8mb4; DROP USER IF EXISTS 'pt_vmcr'@'%'; CREATE USER 'pt_vmcr'@'%' IDENTIFIED BY 'test-only-vmc';
      CREATE TABLE pt_vmc.ord (id int PRIMARY KEY, city ${T}, amount int);
      INSERT INTO pt_vmc.ord VALUES ${rowsSql};
      CREATE TABLE pt_vmc.cty (city ${T} PRIMARY KEY, region varchar(16));
      INSERT INTO pt_vmc.cty VALUES ('Kyiv', 'UA-N'), ('Kiev', 'UA-O'), ('Lviv', 'UA-W');
      GRANT SELECT ON pt_vmc.* TO 'pt_vmcr'@'%';`),
    cleanup: () => exec("DROP DATABASE IF EXISTS pt_vmc; DROP USER IF EXISTS 'pt_vmcr'@'%'"),
  };
};
const targets: [string, () => Target][] = [["postgres", pgTarget], ...servers.map((s) => [s.label, () => mysqlTarget(s)] as [string, () => Target])];

describe.each(targets)("value rules in the compiled query (%s)", (_n, make) => {
  const T = make();
  let conn: Any;
  let base: Any;
  const sch = (valueRules: unknown[] = [], extra: Record<string, unknown> = {}) => ({ ...base, valueRules, ...extra });
  const compile = (spec: Any, rules: unknown[], extra?: Record<string, unknown>) => T.adapter.compile(spec, sch(rules, extra));
  const run = async (spec: Any, rules: unknown[], extra?: Record<string, unknown>) => (await T.adapter.execute(conn, compile(spec, rules, extra), { timeoutMs: 5000, maxRows: 100 })).rows as Any[];
  const byCity = Q({ measures: [COUNT], dimensions: [{ field: "city", alias: "city" }], orderBy: [{ by: "n", dir: "desc" }] });
  const tally = (rows: Any[]) => Object.fromEntries(rows.map((r) => [String(r.city), Number(r.n)]));

  beforeAll(async () => {
    await T.setup();
    conn = await T.open();
    base = await T.adapter.introspect(conn);
  }, 120_000);
  afterAll(async () => {
    await conn?.close?.();
    await T.cleanup();
  }, 60_000);

  it("a grouped dimension: one Kyiv with the rows of the four spellings; values and name are parameters", async () => {
    const c = compile(byCity, [rule()]);
    expect(c.sql).toMatch(/CASE WHEN/i);
    for (const s of ["kyiv", "KYIV", "Kiev"]) expect(c.sql).not.toContain(s);
    expect(c.sql).not.toMatch(/Kyiv/);
    expect(JSON.stringify(c.params)).toContain("Kyiv ");
    for (const v of KYIV4) expect(JSON.stringify(c.params)).toContain(JSON.stringify(v).slice(1, -1));
    const rows = await run(byCity, [rule()]);
    expect(tally(rows)).toEqual({ Kyiv: 11, Kiev: 4, Lviv: 1, null: 1 });
  });
  it("the dialect text: PostgreSQL = ANY, MySQL and MariaDB CAST AS BINARY", () => {
    const c = compile(byCity, [rule()]);
    if (T.label === "postgres") expect(c.sql).toMatch(/= ANY\(\$\d+\)/);
    else expect(c.sql).toMatch(/CAST\(.*AS BINARY\) IN \(/i);
  });
  it("a NULL stays NULL and is merged into no rule", async () => {
    const rows = await run(byCity, [rule()]);
    expect(rows.filter((r) => r.city === null).map((r) => Number(r.n))).toEqual([1]);
  });
  it("a value that is no rule's value is unchanged", async () => {
    const t = tally(await run(byCity, [rule({ values: ["Kyiv"], name: "Kyiv city" })]));
    expect(t["Kyiv city"]).toBe(5);
    expect([t["Kiev"], t["Lviv"], t["null"]]).toEqual([4, 1, 1]);
    // the three unlisted spellings stay as they are (a case-insensitive collation groups them as it does without a rule)
    const rest = Object.entries(t).filter(([k]) => k !== "Kyiv city" && /^kyiv\s*$/i.test(k)).reduce((a, [, n]) => a + n, 0);
    expect(rest).toBe(6);
  });
  it("only the listed values are merged, by bytes: an unlisted case variant is not (a case-insensitive collation does not merge it)", async () => {
    // KYIV and kyiv are listed, Kyiv and "Kyiv " are not: the filter on the name matches the 5 listed rows, never the 6 others
    const spec = Q({ measures: [COUNT], filters: [{ field: "city", op: "eq", value: "Kyiv city" }] });
    expect(await run(spec, [rule({ values: ["kyiv", "KYIV"], name: "Kyiv city" })])).toEqual([{ n: 5 }]);
  });
  it("a filter on the column compares the merged value: Kyiv matches the rows of all four spellings", async () => {
    const spec = Q({ measures: [COUNT], filters: [{ field: "city", op: "eq", value: "Kyiv" }] });
    expect(await run(spec, [rule()])).toEqual([{ n: 11 }]);
    const inSpec = Q({ measures: [COUNT], filters: [{ field: "city", op: "in", value: ["Kyiv", "Lviv"] }] });
    expect(await run(inSpec, [rule()])).toEqual([{ n: 12 }]);
  });
  it("count_distinct reads the merged value", async () => {
    const cd = Q({ measures: [{ agg: "count_distinct", field: "city", alias: "d" }] });
    expect(Number((await run(cd, [rule()]))[0]!.d)).toBe(3); // Kyiv, Kiev, Lviv (a NULL is not counted)
  });
  // min and max of a text column are refused by the compiler with or without a rule ("The column type does not fit the aggregation"), so no scenario can run
  it("ORDER BY on a dimension with another alias sorts the merged value", async () => {
    const ord = Q({ measures: [COUNT], dimensions: [{ field: "city", alias: "town" }], filters: [{ field: "city", op: "is_not_null" }], orderBy: [{ by: "town", dir: "asc" }] });
    expect((await run(ord, [rule({ name: "Zzz" })])).map((x) => x.town)).toEqual(["Kiev", "Lviv", "Zzz"]);
  });
  // BUG (MySQL 8.4, ONLY_FULL_GROUP_BY): the same query without a rule runs, with a rule the statement is rejected (the ORDER BY name reads the stored column, not the CASE)
  (T.label === "mysql" ? it.fails : it)("BUG: ORDER BY on a dimension whose alias is the column's name runs and sorts the merged value (every query that compiles runs)", async () => {
    const ord = Q({ measures: [COUNT], dimensions: [{ field: "city", alias: "city" }], filters: [{ field: "city", op: "is_not_null" }], orderBy: [{ by: "city", dir: "asc" }] });
    expect((await run(ord, [])).map((x) => x.city).length).toBeGreaterThan(0); // no rule: runs
    expect((await run(ord, [rule({ name: "Zzz" })])).map((x) => x.city)).toEqual(["Kiev", "Lviv", "Zzz"]);
  });
  it("no rules, an empty list, or a rule of another column or table: the SQL and parameters are the same as before", () => {
    const plain = T.adapter.compile(byCity, base);
    for (const rules of [[], [rule({ column: "amount" })], [rule({ table: "cty" })]]) {
      const c = compile(byCity, rules);
      expect(c.sql).toBe(plain.sql);
      expect(c.params).toEqual(plain.params);
    }
  });
  it("a join key uses the stored column: the kyiv rows do not match Kyiv of the joined table", async () => {
    const spec = Q({ measures: [COUNT], dimensions: [{ field: "region", table: "cty", alias: "region" }], filters: [{ field: "city", op: "eq", value: "Kyiv" }], joins: [{ table: "cty" }] });
    // rows stored as "Kyiv" match the key; kyiv, KYIV and "Kyiv " (stored differently) have no row in cty (on a pad-space collation "Kyiv " is the key Kyiv: the stored column is compared, as before)
    const without = await run({ ...spec, filters: [] }, [], { relations: REL });
    const withRule = await run({ ...spec, filters: [] }, [rule()], { relations: REL });
    expect(withRule.map((r) => [r.region, Number(r.n)]).sort()).toEqual(without.map((r) => [r.region, Number(r.n)]).sort());
    const filtered = await run(spec, [rule()], { relations: REL });
    expect(filtered.reduce((a, r) => a + Number(r.n), 0)).toBe(11); // the filter is on the merged value, the join on the stored one
    expect(filtered.find((r) => r.region === "UA-N")).toBeDefined();
  });
  it("hostile names and values are parameters: the text runs as a string and no table is dropped", async () => {
    const name = "x'; DROP TABLE ord; --";
    const rows = await run(byCity, [rule({ name, values: ["Kyiv", `a'--`, 'b"; DROP'] })]);
    expect(rows.map((r) => r.city)).toContain(name);
    expect(compile(byCity, [rule({ name })]).sql).not.toContain("DROP");
    expect((await run(Q({ measures: [COUNT] }), []))[0]).toEqual({ n: CITIES.length });
  });
  it("compile is deterministic", () => {
    expect(compile(byCity, [rule()])).toEqual(compile(byCity, [rule()]));
  });
});
