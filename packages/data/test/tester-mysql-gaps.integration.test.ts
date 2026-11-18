import net from "node:net";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, DataError } from "../src/index.js";

/*
 * Black-box tests of mysql-adapter scenarios that had no test, written by the tester from the specs only:
 * mysql-introspection "Limits", "Hidden", "Compile refuses a hidden column", "A stalled server"; query-dialects
 * "A TIMESTAMP column and a DATETIME column" (global time_zone +05:00, restored at the end). One server per run:
 * MYSQL_TEST_URL or MARIADB_TEST_URL (root). Every object is pt_ and dropped.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
const A = ROOT ? new URL(ROOT) : new URL("mysql://u:p@127.0.0.1:1/x");
const PW = "reader-test-only";
const USER = "pt_greader";
const adapter = createMysqlAdapter();
let root: Any;
const codeOf = (e: unknown) => (e instanceof DataError ? e.code : `not a DataError: ${String(e)}`);
const url = (db: string, port = Number(A.port)) => `mysql://${USER}:${PW}@${A.hostname}:${port}/${db}?sslmode=disable`;

/** A TCP proxy to the server; once `blackhole()` is called, the server's bytes stop reaching the client. */
async function stallProxy() {
  let stalled = false;
  let clientClosed = 0;
  const sockets = new Set<net.Socket>();
  const srv = net.createServer((client) => {
    const up = net.connect(Number(A.port), A.hostname);
    for (const x of [client, up]) {
      sockets.add(x);
      x.on("error", () => undefined);
      x.on("close", () => sockets.delete(x));
    }
    up.on("data", (d) => {
      if (!stalled) client.write(d);
    });
    client.on("data", (d) => up.write(d));
    client.on("close", () => {
      if (stalled) clientClosed++;
      up.destroy();
    });
    up.on("close", () => client.destroy());
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  return {
    port: (srv.address() as net.AddressInfo).port,
    blackhole: () => (stalled = true),
    clientClosed: () => clientClosed,
    close: () => {
      for (const x of sockets) x.destroy();
      return new Promise<void>((r) => srv.close(() => r()));
    },
  };
}

describe.skipIf(!ROOT)("mysql-adapter gaps", () => {
  let flavor = "";
  beforeAll(async () => {
    root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true });
    const [[v]] = await root.query("SELECT VERSION() AS v");
    flavor = /mariadb/i.test(v.v) ? "mariadb" : "mysql";
    for (const sql of [
      "DROP DATABASE IF EXISTS `pt_gap`",
      "DROP DATABASE IF EXISTS `pt_lim`",
      "CREATE DATABASE `pt_gap`",
      "CREATE DATABASE `pt_lim`",
      "CREATE TABLE `pt_gap`.`accounts` (`id` int PRIMARY KEY, `email` varchar(64), `password_hash` varchar(64), `plan` varchar(16)) DEFAULT CHARSET=utf8mb4",
      "INSERT INTO `pt_gap`.`accounts` VALUES (1, 'a@example.test', 'h1', 'free'), (2, 'b@example.test', 'h2', 'pro'), (3, 'c@example.test', 'h3', 'free')",
      "CREATE TABLE `pt_gap`.`moments` (`id` int PRIMARY KEY, `at_dt` datetime, `at_ts` timestamp NULL)",
      `DROP USER IF EXISTS '${USER}'@'%'`,
      `CREATE USER '${USER}'@'%' IDENTIFIED BY '${PW}'`,
      `GRANT SELECT ON \`pt_gap\`.* TO '${USER}'@'%'`,
      `GRANT SELECT ON \`pt_lim\`.* TO '${USER}'@'%'`,
    ])
      await root.query(sql);
    // the same instants in both columns, written in UTC (around midnight and across hours, so +05:00 would move the day)
    await root.query("SET SESSION time_zone = '+00:00'");
    const at = ["2026-03-01 21:30:00", "2026-03-01 23:10:00", "2026-03-02 00:20:00", "2026-03-02 04:59:59", "2026-03-02 19:00:00"];
    for (let i = 0; i < at.length; i++) await root.query("INSERT INTO `pt_gap`.`moments` VALUES (?, ?, ?)", [i + 1, at[i], at[i]]);
    // 501 tables, the first of them with 201 columns
    const cols = Array.from({ length: 201 }, (_, i) => `\`c${String(i).padStart(3, "0")}\` int`).join(", ");
    await root.query(`CREATE TABLE \`pt_lim\`.\`t000\` (${cols})`);
    const creates: string[] = [];
    for (let i = 1; i <= 500; i++) creates.push(`CREATE TABLE \`pt_lim\`.\`t${String(i).padStart(3, "0")}\` (\`id\` int)`);
    await root.query(creates.join(";"));
  }, 240_000);
  afterAll(async () => {
    if (!root) return;
    for (const sql of ["DROP DATABASE IF EXISTS `pt_gap`", "DROP DATABASE IF EXISTS `pt_lim`", `DROP USER IF EXISTS '${USER}'@'%'`]) await root.query(sql);
    await root.end();
  }, 120_000);

  it("Limits: 501 tables and a table of 201 columns give 500 tables, 200 columns of that table, and truncated true", async () => {
    const c = await adapter.connect({ url: url("pt_lim") });
    try {
      const s: Any = await adapter.introspect(c);
      expect(s.tables).toHaveLength(500);
      expect(s.truncated).toBe(true);
      const wide = s.tables.find((t: Any) => t.name === "t000");
      expect(wide, "the wide table is among the 500 (it sorts first)").toBeDefined();
      expect(wide.columns).toHaveLength(200);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("Hidden: accounts.email (redactColumns) and password_hash (the default pattern) are redacted and carry no samples, values, distinct or enumValues", async () => {
    const c = await adapter.connect({ url: url("pt_gap") });
    try {
      const s: Any = await adapter.introspect(c, { redactColumns: ["accounts.email"], samples: 3, values: true, distinct: true } as Any);
      const cols: Any[] = s.tables.find((t: Any) => t.name === "accounts").columns;
      for (const name of ["email", "password_hash"]) {
        const col = cols.find((x) => x.name === name);
        expect(col.redacted, `${flavor} ${name}`).toBe(true);
        for (const k of ["samples", "values", "distinct", "enumValues"]) expect(col, `${flavor} ${name}.${k}`).not.toHaveProperty(k);
      }
      expect(JSON.stringify(s)).not.toMatch(/@example\.test|"h[123]"/);
      expect(cols.find((x) => x.name === "plan").redacted ?? false).toBe(false);
    } finally {
      await c.close();
    }
  });

  it("Compile refuses a hidden column: column_hidden with the path of the field", async () => {
    const c = await adapter.connect({ url: url("pt_gap") });
    try {
      const s = await adapter.introspect(c, { redactColumns: ["accounts.email"] } as Any);
      let err: unknown;
      try {
        adapter.compile({ source: "pt_gap", table: "accounts", measures: [{ agg: "count_distinct", field: "email", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } as Any, s);
      } catch (e) {
        err = e;
      }
      expect(codeOf(err)).toBe("column_hidden");
      expect((err as Any).path ?? (err as Any).details?.path).toBe("/measures/0/field");
      expect(JSON.stringify(err)).not.toContain("@example.test");
    } finally {
      await c.close();
    }
  });

  it("A TIMESTAMP and a DATETIME column with the same instants bucket to the same UTC rows by day and hour under a global time_zone of +05:00", async () => {
    const [[g]] = await root.query("SELECT @@GLOBAL.time_zone AS tz");
    await root.query("SET GLOBAL time_zone = '+05:00'");
    const c = await adapter.connect({ url: url("pt_gap") });
    try {
      const s = await adapter.introspect(c);
      const rows = async (field: string, bucket: string) => {
        const q = adapter.compile({ source: "pt_gap", table: "moments", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field, bucket, alias: "b" }], filters: [], orderBy: [{ by: "b", dir: "asc" }], limit: 100 } as Any, s);
        return (await adapter.execute(c, q, { timeoutMs: 5000, maxRows: 100 })).rows.map((r: Any) => [String(r.b), Number(r.n)]);
      };
      for (const bucket of ["day", "hour"]) {
        const dt = await rows("at_dt", bucket);
        const ts = await rows("at_ts", bucket);
        expect(ts, `${flavor} ${bucket}`).toEqual(dt);
      }
      const days = await rows("at_ts", "day");
      expect(days.map(([, n]) => n), "UTC days: two on 1 March, three on 2 March").toEqual([2, 3]);
      expect(days[0]![0]).toContain("2026-03-01");
    } finally {
      await c.close();
      await root.query("SET GLOBAL time_zone = ?", [g.tz]);
    }
  });

  it("A stalled server: introspect rejects with timeout within 65 s and the socket is destroyed", async () => {
    const p = await stallProxy();
    const c = await adapter.connect({ url: url("pt_gap", p.port) });
    try {
      await adapter.introspect(c);
      p.blackhole();
      const t0 = Date.now();
      const got = await adapter.introspect(c).then(() => "resolved", (e) => codeOf(e));
      const took = Date.now() - t0;
      expect(got, flavor).toBe("timeout");
      expect(took).toBeLessThan(65_000);
      await new Promise((r) => setTimeout(r, 500));
      expect(p.clientClosed(), "the stalled session's socket is destroyed").toBeGreaterThan(0);
    } finally {
      await c.close();
      await p.close();
    }
  }, 90_000);
});
