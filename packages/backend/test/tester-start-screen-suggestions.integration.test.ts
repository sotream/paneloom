import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box API tests of the change dashboard-start-screen: "Suggestions come from numeric columns" (chat-panel delta).
 * GET /api/v1/sources/{id}/suggestions answers { suggestions: [{ text, type }] }. Written from the spec only.
 */

let s: Service;
const ids: Record<string, string> = {};
const GRANT = (schema: string) => `GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA ${schema} TO pa_reader;`;
const SCHEMAS: Record<string, string> = {
  ss_metrics: `CREATE TABLE ss_metrics.metrics (date date, plan text, mrr numeric, churned_accounts integer);
    INSERT INTO ss_metrics.metrics SELECT date '2026-01-01' + g, (ARRAY['free','pro','team'])[1 + g % 3], g * 10, g FROM generate_series(1, 20) g;`,
  ss_tickets: `CREATE TABLE ss_tickets.tickets (status text, created_at timestamptz);
    INSERT INTO ss_tickets.tickets SELECT (ARRAY['open','closed','new'])[1 + g % 3], now() - g * interval '1 day' FROM generate_series(1, 20) g;`,
  ss_orders: `CREATE TABLE ss_orders.orders (status text, amount numeric);
    INSERT INTO ss_orders.orders SELECT (ARRAY['a','b','c','d','e'])[1 + g % 5], g FROM generate_series(1, 30) g;`,
  ss_nodate: `CREATE TABLE ss_nodate.tickets (status text);
    INSERT INTO ss_nodate.tickets SELECT (ARRAY['open','closed','new'])[1 + g % 3] FROM generate_series(1, 20) g;`,
  ss_raw: `CREATE TABLE ss_raw.paneloom_shop_orders (id integer PRIMARY KEY, ordered_at timestamptz, status text, quantity integer, total_amount numeric);
    INSERT INTO ss_raw.paneloom_shop_orders SELECT g, now() - g * interval '1 day', (ARRAY['a','b','c','d','e'])[1 + g % 5], g, g * 2 FROM generate_series(1, 30) g;`,
  ss_data: `CREATE TABLE ss_data.data (amount numeric);
    INSERT INTO ss_data.data SELECT g FROM generate_series(1, 10) g;`,
};

beforeAll(async () => {
  await createFixtures();
  for (const [schema, sql] of Object.entries(SCHEMAS)) await admin(`CREATE SCHEMA ${schema}; ${sql} ${GRANT(schema)}`, "pa_src");
  s = await startService();
  for (const schema of Object.keys(SCHEMAS)) {
    const r = await s.api("POST", "/api/v1/sources", { name: schema, key: schema, type: "postgres", url: SRC_URL, schema });
    expect(r.status, schema).toBe(201);
    ids[schema] = r.body.id;
  }
  const crm = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  ids.crm = crm.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

const ask = async (key: string): Promise<{ text: string; type: string }[]> => {
  const r = await s.api("GET", `/api/v1/sources/${ids[key]}/suggestions`);
  expect(r.status).toBe(200);
  expect(Object.keys(r.body)).toEqual(["suggestions"]);
  return r.body.suggestions;
};
const pairs = (x: { text: string; type: string }[]) => x.map((i) => [i.text, i.type]);

describe("GET /sources/{id}/suggestions (dashboard-start-screen)", () => {
  it("a table with measures: total, per month, by category, latest (there is a date column)", async () => {
    expect(pairs(await ask("ss_metrics"))).toEqual([
      ["Total mrr", "KpiCard"],
      ["Mrr per month", "LineChart"],
      ["Churned accounts by plan", "BarChart"],
      ["Latest metrics", "DataTable"],
    ]);
  });
  it("a table with no measure counts rows", async () => {
    expect(pairs(await ask("ss_tickets"))).toEqual([
      ["Number of tickets", "KpiCard"],
      ["Number of tickets per month", "LineChart"],
      ["Number of tickets by status", "BarChart"],
      ["Latest tickets", "DataTable"],
    ]);
  });
  it("no date column, a measure: Top 10 by the measure and no Latest", async () => {
    const r = await ask("ss_orders");
    expect(pairs(r)).toEqual([
      ["Total amount", "KpiCard"],
      ["Amount by status", "BarChart"],
      ["Top 10 orders by amount", "DataTable"],
    ]);
    expect(JSON.stringify(r)).not.toContain("Latest");
  });
  it("no date column, no measure: no DataTable idea", async () => {
    const r = await ask("ss_nodate");
    expect(pairs(r)).toEqual([
      ["Number of tickets", "KpiCard"],
      ["Number of tickets by status", "BarChart"],
    ]);
  });
  it("a raw table name never shows up", async () => {
    const r = await ask("ss_raw");
    expect(r.map((i) => i.text)).toEqual(["Total quantity", "Quantity per month", "Total amount by status", "Latest orders"]);
    expect(JSON.stringify(r)).not.toMatch(/paneloom|shop/i);
  });
  it("no human name for the rows: rows", async () => {
    expect(pairs(await ask("ss_data"))).toEqual([
      ["Total amount", "KpiCard"],
      ["Top 10 rows by amount", "DataTable"],
    ]);
  });
  it("any source: at most four, distinct types and texts, every one typed", async () => {
    for (const k of Object.keys(ids)) {
      const r = await ask(k);
      expect(r.length, k).toBeLessThanOrEqual(4);
      expect(new Set(r.map((i) => i.type)).size, k).toBe(r.length);
      expect(new Set(r.map((i) => i.text.toLowerCase())).size, k).toBe(r.length);
      for (const i of r) expect(["KpiCard", "LineChart", "BarChart", "DataTable"], k).toContain(i.type);
    }
  });
  it("the crm fixture (a date column) still offers Latest", async () => {
    const r = await ask("crm");
    expect(r.find((i) => i.type === "DataTable")?.text).toMatch(/^Latest /);
  });
  it("access and errors stay: unknown source 404, no token 401", async () => {
    expect((await s.api("GET", "/api/v1/sources/00000000-0000-4000-8000-000000000000/suggestions")).status).toBe(404);
    expect((await s.api("GET", `/api/v1/sources/${ids.crm}/suggestions`, undefined, { token: null })).status).toBe(401);
  });
});
