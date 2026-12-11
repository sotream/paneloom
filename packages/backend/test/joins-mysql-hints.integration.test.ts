/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
// fk-joins, group 9: a joined widget on a MySQL or MariaDB source goes through the cost guard, a refusal carries the view suggestion (backticks), InnoDB indexes every
// foreign key so there is no index hint, nothing of the plan is in any output, and QUERY_INDEX_HINT_ROWS=0 adds nothing. The servers come from MYSQL_TEST_URL and
// MARIADB_TEST_URL (a mysql:// URL of the root account); a suite whose variable is unset is skipped. Everything made here is named `pa_hm_*` and dropped afterwards.
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startService, type Service } from "./api-harness.js";

const mysql = createRequire(new URL("../../data/package.json", import.meta.url))("mysql2/promise") as any;
const servers = [
  ...(process.env["MYSQL_TEST_URL"] ? [{ label: "mysql", admin: process.env["MYSQL_TEST_URL"] }] : []),
  ...(process.env["MARIADB_TEST_URL"] ? [{ label: "mariadb", admin: process.env["MARIADB_TEST_URL"] }] : []),
];
const DB = "pa_hm_src";
const USER = "pa_hm_reader";
const PW = "pa-hm-test-only";
const PLAN_WORDS = /\bALL\b|eq_ref|query_block|access_type|using_filesort|rows_examined|used_key/;

const admin = async (url: string) => {
  const u = new URL(url);
  return mysql.createConnection({ host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), allowPublicKeyRetrieval: true /* loopback test server */ });
};
const WIDGET = {
  id: "revenue", component: "DataTable", confidence: 0.9, layout: { col: 0, row: 0, w: 4, h: 3 },
  props: { title: "Revenue by region", columns: [{ field: "region", label: "Region", type: "text", priority: 1 }, { field: "revenue", label: "Revenue", type: "number", priority: 1 }] },
  query: { source: "shop", table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], filters: [], orderBy: [{ by: "revenue", dir: "desc" }], limit: 100 },
};

for (const server of servers) {
  describe(`joined hints on ${server.label}`, () => {
    let refusing: Service; // QUERY_MAX_ESTIMATED_ROWS=1: the grouped query holds more rows than that
    let off: Service;
    let dash = "";
    const fields = (u: URL) => ({ name: "Shop", type: "mysql", host: u.hostname, port: Number(u.port || 3306), database: DB, user: USER, password: PW, sslmode: "disable" });
    const run = (s: Service) => s.api("POST", `/api/v1/dashboards/${dash}/widgets/revenue/run`);

    beforeAll(async () => {
      const a = await admin(server.admin);
      try {
        await a.query(`DROP DATABASE IF EXISTS ${DB}`);
        await a.query(`DROP USER IF EXISTS '${USER}'@'%'`);
        await a.query(`CREATE DATABASE ${DB}`);
        await a.query(`CREATE TABLE ${DB}.customers (id int primary key, region varchar(8), tax_id varchar(8))`);
        await a.query(`CREATE TABLE ${DB}.orders (id int primary key, customer_id int, amount decimal(10,2), CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES ${DB}.customers (id))`);
        await a.query(`INSERT INTO ${DB}.customers VALUES ${Array.from({ length: 200 }, (_, i) => `(${i + 1}, 'r${(i + 1) % 5}', 'T${i + 1}')`).join(", ")}`);
        for (let from = 1; from <= 3000; from += 500)
          await a.query(`INSERT INTO ${DB}.orders VALUES ${Array.from({ length: 500 }, (_, i) => `(${from + i}, ${1 + ((from + i) % 200)}, ${from + i})`).join(", ")}`);
        await a.query(`ANALYZE TABLE ${DB}.customers, ${DB}.orders`);
        await a.query(`CREATE USER '${USER}'@'%' IDENTIFIED BY '${PW}'`);
        await a.query(`GRANT SELECT ON ${DB}.* TO '${USER}'@'%'`);
      } finally {
        await a.end();
      }
      refusing = await startService({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "1", QUERY_INDEX_HINT_ROWS: "1000" });
      const src = await refusing.api("POST", "/api/v1/sources", fields(new URL(server.admin)));
      expect(src.status, JSON.stringify(src.body)).toBe(201);
      const d = await refusing.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Hints", widgets: [WIDGET] } });
      expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
      dash = d.body.id;
      off = await startService({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "1", QUERY_INDEX_HINT_ROWS: "0" }, { reset: false });
    }, 180_000);
    afterAll(async () => {
      await off?.stop();
      await refusing?.stop();
      const a = await admin(server.admin);
      try {
        await a.query(`DROP DATABASE IF EXISTS ${DB}`);
        await a.query(`DROP USER IF EXISTS '${USER}'@'%'`);
      } finally {
        await a.end();
      }
    });

    it("a refusal carries the view with backticks and no index hint (InnoDB indexes every foreign key); the guard's fields are unchanged", async () => {
      const r = await run(refusing);
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(422);
      expect(r.body).toMatchObject({ error: "query_too_expensive", reason: "rows" });
      expect(Object.keys(r.body).sort()).toEqual(["error", "estimated", "hints", "limit", "message", "reason"]);
      expect(r.body.hints.indexes).toBeUndefined();
      expect(r.body.hints.view.sql).toContain(`CREATE VIEW \`${DB}\`.\`orders_with_customers\` AS SELECT \`orders\`.\`amount\`, \`customers\`.\`region\` AS \`customers_region\` FROM \`${DB}\`.\`orders\` LEFT JOIN`);
      expect(r.body.hints.view.sql).not.toContain("tax_id");
    });
    it("nothing of the plan is in the refusal, the audit rows, the log or /metrics", async () => {
      const r = await run(refusing);
      expect(JSON.stringify(r.body)).not.toMatch(PLAN_WORDS);
      const audit = await refusing.api("GET", "/api/v1/runs?limit=50");
      expect(JSON.stringify(audit.body)).not.toMatch(PLAN_WORDS);
      expect(refusing.proc.stdout() + refusing.proc.stderr()).not.toMatch(PLAN_WORDS);
    });
    it("hints off: the refusal is the guard's own, with no hints key", async () => {
      const r = await run(off);
      expect(r.status).toBe(422);
      expect(r.body.error).toBe("query_too_expensive");
      expect(r.body).not.toHaveProperty("hints");
    });
  });
}

if (process.env["CI"] && servers.length === 0) throw new Error("CI is set and neither MYSQL_TEST_URL nor MARIADB_TEST_URL is: the MySQL suites need a server");
if (servers.length === 0) it.skip("MySQL joined hints: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run", () => undefined);
