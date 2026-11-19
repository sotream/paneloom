import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box test of copy-for-ai on a PostgreSQL source, written by the tester: parts.schema has "no hidden column", and a
 * column the default pattern hides (password_hash, `redacted: true` in the schema route) is a hidden column. The same
 * case on MySQL is in tester-mysql-copy. Schema pt_ch, dropped at the end.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let dashId = "";
let sourceId = "";

beforeAll(async () => {
  await createFixtures();
  await admin(
    "CREATE SCHEMA pt_ch; CREATE TABLE pt_ch.users (id int PRIMARY KEY, stage text, password_hash text); INSERT INTO pt_ch.users VALUES (1, 'a', 'CANARY-HASH'); GRANT USAGE ON SCHEMA pt_ch TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_ch TO pa_reader;",
    "pa_src",
  );
  s = await startService();
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "pt ch", key: "pt_ch", type: "postgres", url: SRC_URL, schema: "pt_ch" })).body.id;
  const w = { id: "w", component: "KpiCard", props: { title: "Users" }, query: { source: "pt_ch", table: "users", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 };
  dashId = (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "pt ch", widgets: [w] } })).body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS pt_ch CASCADE", "pa_src");
});

describe("Copy for AI and a column hidden by the default pattern (PostgreSQL)", () => {
  it("the control: the schema route marks password_hash redacted", async () => {
    const cols = (await s.api("GET", `/api/v1/sources/${sourceId}/schema`)).body.tables[0].columns as Any[];
    expect(cols.find((c) => c.name === "password_hash")).toMatchObject({ redacted: true });
  });

  // fixed by #427: the default pattern's hidden columns are left out like the settings' ones
  it("Copy for AI leaves out password_hash, a column hidden by the default pattern: no name or value anywhere in the answer", async () => {
    const r = await s.api("POST", `/api/v1/dashboards/${dashId}/widgets/w/copy`, {});
    expect(r.status).toBe(200);
    expect(String(r.body.forAi)).toContain("table users");
    expect(String(r.body.forAi)).toContain("stage");
    const all = JSON.stringify(r.body);
    expect(all).not.toContain("password_hash");
    expect(all).not.toContain("CANARY-HASH");
  });

  it("no value of the hidden column is in the copy", async () => {
    const r = await s.api("POST", `/api/v1/dashboards/${dashId}/widgets/w/copy`, {});
    expect(JSON.stringify(r.body)).not.toContain("CANARY-HASH");
  });
});
