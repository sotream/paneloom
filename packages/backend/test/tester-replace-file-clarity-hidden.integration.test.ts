import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box checks (openspec/changes/replace-file-clarity, widget-run "A rejected run names a missing or changed column", and the hidden-column rule
 * of docs/api.md): a rejected widget run names no hidden column in any 422 body, for any role, also when the compile fails early (joins disabled,
 * a hidden relation key, a hidden column used by a plain widget).
 */

let s: Service;
const tokens: Record<string, string> = {};
const Q = (o: Record<string, unknown>) => ({ source: "shopx", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const W = (id: string, title: string, query: unknown, row: number) => ({ id, component: "BarChart", props: { title }, query, layout: { col: 0, row, w: 6, h: 4 }, confidence: 0.9 });
const WIDGETS = [
  W("joined", "Revenue by region", Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }] }), 0),
  W("plain", "Mail", Q({ table: "customers", measures: [{ agg: "count_distinct", field: "email", alias: "people" }], dimensions: [{ field: "region", alias: "region" }] }), 4),
];
const HIDDEN = ["customer_id", "email", "region", "pt_c_orders_customer_fk"];
const setRedact = async (redactColumns: string[]) => {
  const cur = (await s.api("GET", "/api/v1/settings")).body;
  expect((await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples ?? false, redactColumns })).status).toBe(200);
};
let dashId = "";
async function boot(env: Record<string, string>, reset: boolean) {
  s = await startService(env, { reset });
  for (const role of ["viewer", "editor", "admin"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-c-${role}-${Math.random().toString(36).slice(2, 6)}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tokens[role] = t.body.token;
  }
}
const sweep = async (label: string) => {
  for (const role of ["viewer", "editor", "admin"]) {
    for (const w of ["joined", "plain"]) {
      const r = await s.api("POST", `/api/v1/dashboards/${dashId}/widgets/${w}/run`, {}, { token: tokens[role] });
      expect(r.status, `${label} ${role} ${w}`).toBe(422);
      const text = JSON.stringify(r.body);
      for (const h of HIDDEN) expect(text, `${label} ${role} ${w} names ${h}`).not.toContain(h);
      for (const k of ["column", "received", "allowed"]) expect(r.body, `${label} ${role} ${w} ${k}`).not.toHaveProperty(k);
    }
  }
};

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE SCHEMA pt_c;
     CREATE TABLE pt_c.customers (id int PRIMARY KEY, email text, region text);
     CREATE TABLE pt_c.orders (id int PRIMARY KEY, customer_id int CONSTRAINT pt_c_orders_customer_fk REFERENCES pt_c.customers(id), amount numeric);
     INSERT INTO pt_c.customers VALUES (1, 'a@example.test', 'EU'), (2, 'b@example.test', 'US');
     INSERT INTO pt_c.orders VALUES (1, 1, 100), (2, 2, 200);
     GRANT USAGE ON SCHEMA pt_c TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_c TO pa_reader;`,
    "pa_src",
  );
  await boot({ LOG_LEVEL: "info" }, true);
  const src = await s.api("POST", "/api/v1/sources", { name: "Shopx", key: "shopx", type: "postgres", url: SRC_URL, schema: "pt_c" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Shopx", widgets: WIDGETS } });
  expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
  dashId = d.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS pt_c CASCADE", "pa_src");
});

describe("no hidden column name in a rejected run", () => {
  it("hidden relation key, hidden columns used by the widgets (compile refuses early)", async () => {
    await setRedact(HIDDEN.filter((h) => h !== "pt_c_orders_customer_fk"));
    await sweep("hidden");
  });

  it("joins disabled (QUERY_MAX_JOINS=0) with the columns hidden: the refusal names none", async () => {
    await s.stop();
    await boot({ QUERY_MAX_JOINS: "0", LOG_LEVEL: "info" }, false);
    await sweep("joins off");
  });
});
