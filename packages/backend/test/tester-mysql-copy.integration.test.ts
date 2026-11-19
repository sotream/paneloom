import { createRequire } from "node:module";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";

/*
 * Black-box test of mysql-adapter sources-api "Copy for AI" and query-dialects "Filled in for reading", written by the
 * tester from the specs only: for a widget of a MySQL source the copy has the parameters filled in as MySQL literals
 * (`IN ('signup', 're''fund')`), holds no row and no sample value, and its schema lines list the database's tables
 * without the hidden columns; the run answer keeps the `?` form. One server per run: MYSQL_TEST_URL or MARIADB_TEST_URL.
 * Every database and user is pt_ and dropped.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ADMIN = process.env["MYSQL_TEST_URL"] ?? process.env["MARIADB_TEST_URL"];
const mysql = createRequire(resolve(import.meta.dirname, "../../data/package.json"))("mysql2/promise");
const PW = "pt-test-only-pw";
const A = ADMIN ? new URL(ADMIN) : new URL("mysql://u:p@127.0.0.1:1/x");
let s: Service | undefined;
let root: Any;
let dashId = "";

beforeAll(async () => {
  if (!ADMIN) return;
  root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: true });
  await root.query(`
    DROP DATABASE IF EXISTS pt_copy; CREATE DATABASE pt_copy;
    CREATE TABLE pt_copy.leads (id int PRIMARY KEY, stage varchar(16), amount decimal(10,2), note varchar(32), password_hash varchar(64));
    INSERT INTO pt_copy.leads VALUES (1, 'signup', 10, 'CANARY-ROW', 'CANARY-HASH'), (2, 're''fund', 20, 'CANARY-ROW', 'CANARY-HASH'), (3, 'won', 30, 'plain', 'h');
    CREATE TABLE pt_copy.other (id int PRIMARY KEY, label varchar(8));
    DROP USER IF EXISTS 'pt_copyreader'@'%'; CREATE USER 'pt_copyreader'@'%' IDENTIFIED BY '${PW}'; GRANT SELECT ON pt_copy.* TO 'pt_copyreader'@'%';
  `);
  await createFixtures();
  s = await startService();
  const src = await s.api("POST", "/api/v1/sources", { name: "pt copy", type: "mysql", host: A.hostname, port: Number(A.port), database: "pt_copy", user: "pt_copyreader", password: PW, sslmode: "disable" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  expect((await s.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] })).status).toBe(200);
  const widget = { id: "leads", component: "KpiCard", props: { title: "Leads" }, query: { source: src.body.key, table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "stage", op: "in", value: ["signup", "re'fund"] }], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 };
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "pt copy", widgets: [widget] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dashId = d.body.id;
}, 180_000);
afterAll(async () => {
  await s?.stop();
  if (!root) return;
  await root.query("DROP DATABASE IF EXISTS pt_copy; DROP USER IF EXISTS 'pt_copyreader'@'%';");
  await root.end();
});

describe.skipIf(!ADMIN)("Copy for AI on a MySQL source", () => {
  it("MySQL literals filled in (re''fund), no row or sample value; the run keeps ?", async () => {
    const r = await s!.api("POST", `/api/v1/dashboards/${dashId}/widgets/leads/copy`, {});
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const text = String(r.body.forAi);
    expect(text).toContain("IN ('signup', 're''fund')");
    expect(text).toMatch(/`pt_copy`\.`leads`|`leads`/);
    expect(text).not.toMatch(/\$\d/);
    const all = JSON.stringify(r.body);
    for (const c of ["CANARY-ROW", "CANARY-HASH", "plain"]) expect(all, c).not.toContain(c);
    const schema = text.slice(text.indexOf("\nSchema:"));
    expect(schema).toMatch(/\ntable leads\b/);
    expect(schema).toMatch(/\ntable other\b/);
    expect(schema).toContain("stage");
    const run = await s!.api("POST", `/api/v1/dashboards/${dashId}/widgets/leads/run`, {});
    expect(run.status).toBe(200);
    expect(run.body.sql).toContain("?");
    expect(run.body.sql).not.toContain("re''fund");
    expect(run.body.params).toEqual(expect.arrayContaining(["signup", "re'fund"]));
    expect(Number(run.body.rows[0].n)).toBe(2);
  });

  it("a column hidden by the settings (redactColumns note) is left out of the schema part", async () => {
    expect((await s!.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["note"] })).status).toBe(200);
    try {
      const r = await s!.api("POST", `/api/v1/dashboards/${dashId}/widgets/leads/copy`, {});
      const schema = String(r.body.forAi).slice(String(r.body.forAi).indexOf("\nSchema:"));
      expect(schema).toContain("stage");
      expect(schema).not.toMatch(/\n {2}note:/);
      expect(String(r.body.parts?.schema ?? "")).not.toMatch(/(^|\n) {2}note:/);
    } finally {
      await s!.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: [] });
    }
  });

  // sources-api (mysql-adapter) "Copy for AI": "the schema lines list the database's tables without the hidden columns";
  // copy-for-ai: parts.schema has "no hidden column"; mysql-introspection "Hidden": password_hash is hidden by the default
  // pattern (redacted: true). Fixed by #427.
  it("Copy for AI on MySQL leaves out a column hidden by the default pattern (password_hash): no name or value anywhere in the answer", async () => {
    const r = await s!.api("POST", `/api/v1/dashboards/${dashId}/widgets/leads/copy`, {});
    expect(r.status).toBe(200);
    const schema = String(r.body.forAi).slice(String(r.body.forAi).indexOf("\nSchema:"));
    expect(schema).toContain("stage");
    const all = JSON.stringify(r.body);
    expect(all).not.toContain("password_hash");
    expect(all).not.toContain("CANARY-HASH");
  });
});
