import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";

// Copy for AI on a PostgreSQL source: a column hidden by the default pattern (password_hash) and one in Settings `redactColumns` (nick) are in no part.
let s: Service;
let dashId = "";
let sourceId = "";

beforeAll(async () => {
  await createFixtures();
  await admin(
    "CREATE SCHEMA hc_copy; CREATE TABLE hc_copy.users (id int PRIMARY KEY, stage text, password_hash text, nick text); INSERT INTO hc_copy.users VALUES (1, 'a', 'CANARY-HASH', 'CANARY-NICK'); GRANT USAGE ON SCHEMA hc_copy TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA hc_copy TO pa_reader;",
    "pa_src",
  );
  s = await startService();
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "hc copy", key: "hc_copy", type: "postgres", url: SRC_URL, schema: "hc_copy" })).body.id;
  const w = { id: "w", component: "KpiCard", props: { title: "Users" }, query: { source: "hc_copy", table: "users", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 };
  dashId = (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "hc copy", widgets: [w] } })).body.id;
  expect((await s.api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["nick"] })).status).toBe(200);
}, 120_000);
afterAll(async () => {
  await s?.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS hc_copy CASCADE", "pa_src");
});

describe("Copy for AI leaves out every hidden column", () => {
  it("neither the default-pattern column nor the Settings column is in any part", async () => {
    const r = await s.api("POST", `/api/v1/dashboards/${dashId}/widgets/w/copy`, {});
    expect(r.status).toBe(200);
    const all = JSON.stringify(r.body);
    for (const x of ["password_hash", "nick", "CANARY-HASH", "CANARY-NICK"]) expect(all).not.toContain(x);
    expect(String(r.body.parts.schema)).toContain("stage: text");
  });
});
