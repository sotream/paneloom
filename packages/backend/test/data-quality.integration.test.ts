import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, startService, type Service } from "./api-harness.js";

// the evals' helpdesk seed (400 tickets, 380 distinct ticket numbers, 23 resolution times of -1, 16 missing) in its own schema
const seed = readFileSync(new URL("../../evals/seeds/helpdesk.sql", import.meta.url), "utf8");
let svc: Service;
let hdDash: string;
let crmDash: string;
const run = async (dash: string, id: string) => (await svc.api("POST", `/api/v1/dashboards/${dash}/widgets/${id}/run`)).body;
const q = (table: string, over: Record<string, unknown>) => ({ source: table === "leads" ? "crm" : "hd", table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 20, ...over });
const cols = [{ field: "priority", label: "Priority", type: "text", priority: 1 }, { field: "avg_min", label: "Avg, min", type: "number", priority: 1 }];
const w = (id: string, component: string, query: object, row: number) => ({ id, component, props: component === "DataTable" ? { title: id, columns: cols } : { title: id }, query, layout: { col: 0, row, w: 4, h: 3 }, confidence: 0.9 });
const priority = { field: "priority", alias: "priority" };

beforeAll(async () => {
  await createFixtures();
  await admin(`CREATE SCHEMA hd; SET search_path = hd; ${seed}; GRANT USAGE ON SCHEMA hd TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA hd TO pa_reader;`, "pa_src");
  svc = await startService();
  const hd = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "hd", name: "HD", schema: "hd" })).body.id as string;
  const crm = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const hdWidgets = [
    w("tickets-by-priority", "BarChart", q("tickets", { dimensions: [priority] }), 0),
    w("avg-minutes", "DataTable", q("tickets", { measures: [{ agg: "count", alias: "n" }, { agg: "avg", field: "resolution_minutes", alias: "avg_min" }], dimensions: [priority] }), 3),
    w("avg-filtered", "DataTable", q("tickets", { measures: [{ agg: "count", alias: "n" }, { agg: "avg", field: "resolution_minutes", alias: "avg_min" }], dimensions: [priority], filters: [{ field: "resolution_minutes", op: "gte", value: -1 }] }), 12),
    w("sum-minutes", "KpiCard", q("tickets", { measures: [{ agg: "sum", field: "resolution_minutes", alias: "total" }], limit: 1 }), 6),
    w("by-ticket", "BarChart", q("tickets", { dimensions: [{ field: "ticket_no", alias: "t" }], limit: 5 }), 9),
  ];
  const a = await svc.api("POST", "/api/v1/dashboards", { sourceId: hd, dashboard: { version: 2, title: "HD", widgets: hdWidgets } });
  expect(a.status, JSON.stringify(a.body).slice(0, 300)).toBe(201);
  hdDash = a.body.id;
  const b = await svc.api("POST", "/api/v1/dashboards", { sourceId: crm, dashboard: { version: 2, title: "CRM", widgets: [w("leads-by-stage", "BarChart", q("leads", { dimensions: [{ field: "stage", alias: "stage" }] }), 0)] } });
  expect(b.status, JSON.stringify(b.body).slice(0, 300)).toBe(201);
  crmDash = b.body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("data-quality facts in the run result", () => {
  it("a count over a repeating ticket number reports rows and distinct, never a value", async () => {
    const r = await run(hdDash, "tickets-by-priority");
    expect(r.repeats).toEqual([{ column: "ticket_no", rows: 400, distinct: 380 }]);
    expect(JSON.stringify(r.repeats)).not.toContain("T-0");
  });

  it("an avg with missing values and repeats known still reports the non-positive rows (23 of -1)", async () => {
    const r = await run(hdDash, "avg-minutes");
    expect(r.missing).toEqual([{ field: "resolution_minutes", missing: 16, total: 400 }]);
    expect(r.repeats).toEqual([{ column: "ticket_no", rows: 400, distinct: 380 }]);
    expect(r.nonPositive).toEqual({ field: "resolution_minutes", count: 23, negativeOnly: false });
  });

  it("an avg field with rows of 0 or less reports how many (23 of -1), under the widget's filters", async () => {
    const r = await run(hdDash, "avg-filtered");
    expect(r.nonPositive).toEqual({ field: "resolution_minutes", count: 23, negativeOnly: false });
  });

  it("a sum field reports missing values and repeats", async () => {
    const r = await run(hdDash, "sum-minutes");
    // a total notes the repeats too; with two notes known the non-positive count of a sum is not asked for
    expect(r.repeats).toEqual([{ column: "ticket_no", rows: 400, distinct: 380 }]);
    expect(r.nonPositive).toBeUndefined();
    expect(r.missing).toEqual([{ field: "resolution_minutes", missing: 16, total: 400 }]);
  });

  it("a widget that groups by the id-like column does not compare it", async () => {
    expect((await run(hdDash, "by-ticket")).repeats).toBeUndefined();
  });

  it("clean data shows nothing", async () => {
    const r = await run(crmDash, "leads-by-stage");
    expect(r.repeats).toBeUndefined();
    expect(r.nonPositive).toBeUndefined();
  });

  it("a hidden column is never compared", async () => {
    expect((await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["tickets.ticket_no"] })).status).toBe(200);
    expect((await run(hdDash, "tickets-by-priority")).repeats).toBeUndefined();
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });

  it("the SQL is the widget's own, and the extras take no audit row of their own", async () => {
    const r = await run(hdDash, "avg-filtered");
    expect(r.sql).not.toContain("count(distinct");
    expect(r.sql).not.toContain("n_bad");
    const runs = (await svc.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs as { widgetId: string }[];
    expect(runs.filter((x) => x.widgetId === "avg-filtered")).toHaveLength(2);
  });
});
