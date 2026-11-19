import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter } from "../src/index.js";

/*
 * Black-box tests of mysql-adapter scenarios that had no test, written by the tester from the specs only:
 * mysql-introspection "Too many labels", "A slow column is skipped", "Counts", "Stale statistics", "Every type"
 * (mysql-adapter-corrections, the latest type mapping), the category-value limits of category-values (20 values, 64
 * characters) as the MySQL adapter applies them, and query-dialects "Nothing executes" for `estimate`. "One set of
 * constants" is about module internals and is not black-box. One server per run: MYSQL_TEST_URL or MARIADB_TEST_URL
 * (root). Every object is pt_ and dropped.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
const A = ROOT ? new URL(ROOT) : new URL("mysql://u:p@127.0.0.1:1/x");
const PW = "reader-test-only";
const USER = "pt_ireader";
const adapter = createMysqlAdapter();
let root: Any;
let flavor = "";
let version = "";
const url = () => `mysql://${USER}:${PW}@${A.hostname}:${A.port}/pt_intro?sslmode=disable`;
const colsOf = (s: Any, table: string) => Object.fromEntries((s.tables.find((t: Any) => t.name === table)?.columns ?? []).map((c: Any) => [c.name, c]));
const status = async (name: string) => Number((await root.query(`SHOW GLOBAL STATUS LIKE '${name}'`))[0][0].Value);

describe.skipIf(!ROOT)("mysql-adapter introspection gaps", () => {
  beforeAll(async () => {
    root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true });
    const [[v]] = await root.query("SELECT VERSION() AS v");
    version = v.v;
    flavor = /mariadb/i.test(version) ? "mariadb" : "mysql";
    const labels = Array.from({ length: 201 }, (_, i) => `'l${i}'`).join(",");
    const json = flavor === "mysql" ? "json" : "json";
    await root.query(`
      DROP DATABASE IF EXISTS pt_intro; CREATE DATABASE pt_intro;
      CREATE TABLE pt_intro.enums (id int PRIMARY KEY, many ENUM(${labels}), few ENUM('a','b','c'));
      INSERT INTO pt_intro.enums VALUES (1, 'l0', 'a');
      CREATE TABLE pt_intro.cats (id int PRIMARY KEY, twenty varchar(80), twentyone varchar(80), longval varchar(80), sixtyfour varchar(80));
      CREATE TABLE pt_intro.types (id int PRIMARY KEY, c_boolean BOOLEAN, c_tiny1 tinyint(1), c_tiny4 tinyint(4), c_bit1 bit(1), c_bit8 bit(8), c_dec decimal(30,10), c_bigu bigint unsigned, c_year year, c_enum enum('x','y'), c_set set('p','q'), c_dt3 datetime(3), c_ts timestamp NULL, c_time time, c_json ${json}, c_blob blob, c_vbin varbinary(16), c_point point);
      CREATE TABLE pt_intro.counts (id int PRIMARY KEY, status varchar(16), code varchar(16), secret_token varchar(16), KEY ix_code (code)) STATS_PERSISTENT=1;
      CREATE TABLE pt_intro.stale (id int PRIMARY KEY, kind varchar(16), KEY ix_kind (kind)) STATS_PERSISTENT=1 STATS_AUTO_RECALC=0;
      CREATE TABLE pt_intro.big (id int PRIMARY KEY, v int, k varchar(8));
      CREATE TABLE pt_intro.base (id int PRIMARY KEY, kind varchar(8));
    `);
    for (let i = 0; i < 40; i++) {
      await root.query("INSERT INTO pt_intro.cats VALUES (?, ?, ?, ?, ?)", [i, `v${i % 20}`, `w${i % 21}`, i === 0 ? "z".repeat(65) : "short", i === 0 ? "y".repeat(64) : "ok"]);
    }
    const rows: string[] = [];
    for (let i = 1; i <= 2100; i++) rows.push(`(${i}, 's${i % 7}', 'c${i % 300}', 't${i}')`);
    await root.query(`INSERT INTO pt_intro.counts VALUES ${rows.join(",")}; ANALYZE TABLE pt_intro.counts;`);
    await root.query("INSERT INTO pt_intro.stale SELECT id, CONCAT('k', id % 3) FROM pt_intro.counts WHERE id <= 600; ANALYZE TABLE pt_intro.stale;");
    // 60 distinct values now, while the statistics (no auto recalc) still say 3
    await root.query("UPDATE pt_intro.stale SET kind = CONCAT('k', id % 60)");
    const big: string[] = [];
    for (let i = 1; i <= 20000; i++) big.push(`(${i}, ${i % 97}, 'k${i % 5}')`);
    await root.query(`INSERT INTO pt_intro.big VALUES ${big.join(",")}; ANALYZE TABLE pt_intro.big;`);
    const base: string[] = [];
    for (let i = 1; i <= 8000; i++) base.push(`(${i}, 'k${i % 3}')`);
    await root.query(`INSERT INTO pt_intro.base VALUES ${base.join(",")};`);
    // a view whose column `slow` sleeps a millisecond a row: its value read (10 000 rows at most) runs past 5 s
    await root.query("CREATE VIEW pt_intro.slowview AS SELECT id, kind, IF(SLEEP(0.001) = 0, kind, kind) AS slow FROM pt_intro.base");
    await root.query(`DROP USER IF EXISTS '${USER}'@'%'; CREATE USER '${USER}'@'%' IDENTIFIED BY '${PW}'; GRANT SELECT, SHOW VIEW ON pt_intro.* TO '${USER}'@'%';`);
  }, 240_000);
  afterAll(async () => {
    if (!root) return;
    await root.query(`DROP DATABASE IF EXISTS pt_intro; DROP USER IF EXISTS '${USER}'@'%';`);
    await root.end();
  });

  it("Too many labels: an enum with 201 labels has no enumValues; one with three has them", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const cols = colsOf(await adapter.introspect(c), "enums");
      expect(cols.many, `${flavor}`).toBeDefined();
      expect(cols.many).not.toHaveProperty("enumValues");
      expect(cols.few.enumValues).toEqual(["a", "b", "c"]);
    } finally {
      await c.close();
    }
  });

  it("category values: 20 distinct values are given, 21 are not, a 65-character value means none, 64 characters are kept", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const cols = colsOf(await adapter.introspect(c, { values: true } as Any), "cats");
      expect(cols.twenty.values?.length, "20 values").toBe(20);
      expect(cols.twentyone).not.toHaveProperty("values");
      expect(cols.longval).not.toHaveProperty("values");
      expect(cols.sixtyfour.values?.sort()).toEqual(["ok", "y".repeat(64)].sort());
    } finally {
      await c.close();
    }
  });

  it("samples: at most the number asked for, never above 10", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const cols = colsOf(await adapter.introspect(c, { samples: 10 } as Any), "counts");
      expect(cols.code.samples.length).toBeLessThanOrEqual(10);
      expect(cols.code.samples.length).toBeGreaterThan(0);
      await expect(adapter.introspect(c, { samples: 11 } as Any)).rejects.toMatchObject({ code: "invalid_config" });
    } finally {
      await c.close();
    }
  });

  it("A slow column is skipped: the slow column has no values, the others do, and the call resolves", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const t0 = Date.now();
      const s = await adapter.introspect(c, { values: true } as Any);
      const cols = colsOf(s, "slowview");
      expect(cols.slow, "the view is listed").toBeDefined();
      expect(cols.slow).not.toHaveProperty("values");
      expect(cols.kind.values?.sort()).toEqual(["k0", "k1", "k2"]);
      expect(colsOf(s, "base").kind.values?.sort()).toEqual(["k0", "k1", "k2"]);
      expect(Date.now() - t0, "well within the 60 s of an introspection").toBeLessThan(60_000);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("Counts: status (7 values, not indexed) has distinct 7, code (300 values, an analysed index) about 300, a hidden column none", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const cols = colsOf(await adapter.introspect(c, { distinct: true } as Any), "counts");
      expect(cols.status.distinct, flavor).toBe(7);
      // "about 300 (from the statistics)": the index's own estimate, which MariaDB 10.11 puts at 700 for these 300 values
      const [[st]] = await root.query("SELECT CARDINALITY AS n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = 'pt_intro' AND TABLE_NAME = 'counts' AND INDEX_NAME = 'ix_code'");
      expect(cols.code.distinct, `${flavor}: the statistics say ${st.n}`).toBe(Number(st.n));
      expect(cols.code.distinct).toBeGreaterThan(100);
      expect(cols.secret_token.redacted, "the default pattern hides a token column").toBe(true);
      expect(cols.secret_token).not.toHaveProperty("distinct");
    } finally {
      await c.close();
    }
  });

  it("Stale statistics, the known limit: statistics that say 3 for a column with 60 values are taken as they are (no exact count)", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const real = Number((await root.query("SELECT COUNT(DISTINCT kind) AS n FROM pt_intro.stale"))[0][0].n);
      expect(real).toBe(60);
      const d = colsOf(await adapter.introspect(c, { distinct: true } as Any), "stale").kind.distinct;
      // the spec: "the exact count is not run for it (3 is below the band)"; recorded, not a defect
      expect(d === undefined || d < 25, `${flavor}: distinct ${d}`).toBe(true);
      expect(d).not.toBe(60);
    } finally {
      await c.close();
    }
  });

  it("Every type: the logical types of the corrected mapping, and nativeType is the server's COLUMN_TYPE", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const cols = colsOf(await adapter.introspect(c), "types");
      const [native] = await root.query("SELECT COLUMN_NAME AS n, COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = 'pt_intro' AND TABLE_NAME = 'types'");
      for (const r of native as Any[]) expect(cols[r.n]?.nativeType, r.n).toBe(r.t);
      const want: Record<string, string> = {
        c_boolean: "boolean", c_tiny1: "boolean", c_tiny4: "number", c_bit1: "boolean", c_bit8: "other", c_dec: "number", c_bigu: "number", c_year: "number",
        c_enum: "text", c_set: "text", c_dt3: "timestamp", c_ts: "timestamp", c_time: "other", c_json: flavor === "mariadb" ? "text" : "other", c_blob: "other", c_vbin: "other", c_point: "other",
      };
      const got = Object.fromEntries(Object.keys(want).map((k) => [k, cols[k]?.type]));
      expect(got, `${flavor} ${version}`).toEqual(want);
    } finally {
      await c.close();
    }
  });

  it("Nothing executes during estimate: a full-scan estimate reads no rows (Handler_read_rnd_next), while running the query reads them all", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const s = await adapter.introspect(c);
      const q = adapter.compile({ source: "pt_intro", table: "big", measures: [{ agg: "sum", field: "v", alias: "total" }], dimensions: [{ field: "k", alias: "k" }], filters: [], orderBy: [{ by: "total", dir: "desc" }], limit: 50 } as Any, s);
      const r0 = await status("Handler_read_rnd_next");
      const e = await adapter.estimate!(c, q, { timeoutMs: 5000 } as Any);
      const r1 = await status("Handler_read_rnd_next");
      expect(e).toBeDefined();
      expect(r1 - r0, `${flavor}: rows read by the estimate`).toBeLessThan(2000);
      await adapter.execute(c, q, { timeoutMs: 10_000, maxRows: 100 });
      const r2 = await status("Handler_read_rnd_next");
      expect(r2 - r1, "the control: the run itself reads the 20 000 rows").toBeGreaterThanOrEqual(20_000);
    } finally {
      await c.close();
    }
  });
});
