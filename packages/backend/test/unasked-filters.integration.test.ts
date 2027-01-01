import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, type Service } from "./api-harness.js";

/* unasked-filter-notes: the mark a turn stores and the count a run answers. The model is the harness's scripted fake; the invoices are made up. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
let viewer = "";

beforeAll(async () => {
  await createFixtures();
  // 12 months, 2 invoices a month without VAT until August, 1 a month with VAT from September
  await admin(
    `DROP SCHEMA IF EXISTS pt_unasked CASCADE; CREATE SCHEMA pt_unasked;
     CREATE TABLE pt_unasked.invoices (number text, issued_on date, region text, amount numeric, vat_included boolean);
     INSERT INTO pt_unasked.invoices SELECT 'A' || i, DATE '2025-01-31' + make_interval(months => (i - 1) / 2), CASE WHEN i % 2 = 0 THEN 'North' ELSE 'South' END, 100, false FROM generate_series(1, 16) i;
     INSERT INTO pt_unasked.invoices SELECT 'B' || i, DATE '2025-09-30' + make_interval(months => i - 1), 'North', 120, true FROM generate_series(1, 4) i;
     GRANT USAGE ON SCHEMA pt_unasked TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_unasked TO pa_reader;`,
    "pa_src",
  );
  s = await startService({});
  const src = await s.api("POST", "/api/v1/sources", { name: "Invoices", key: "inv", type: "postgres", url: SRC_URL, schema: "pt_unasked" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  viewer = (await s.api("POST", "/api/v1/tokens", { name: "vi", role: "viewer" })).body.token;
}, 180_000);
afterAll(async () => {
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS pt_unasked CASCADE", "pa_src");
});

const net = { field: "vat_included", op: "eq", value: false };
const north = { field: "region", op: "eq", value: "North" };
const kpi = (filters: object[], more: object = {}) => ({
  id: "total", component: "KpiCard", props: { title: "Total sales" }, confidence: 0.9, layout: { col: 0, row: 0, w: 4, h: 3 }, assumptions: ["Sales is the sum of amount."],
  query: { source: "inv", table: "invoices", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters, orderBy: [], limit: 1 }, ...more,
});
const empty = async () => (await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "New dashboard", widgets: [] } })).body.id as string;
const say = async (d: string, message: string, answer: object) => {
  s.script([json(answer)]);
  const baseVersion = (await s.api("GET", `/api/v1/dashboards/${d}`)).body.version;
  const r = await s.api("POST", `/api/v1/dashboards/${d}/chat`, { message, baseVersion });
  expect([r.status, r.body.status], JSON.stringify(r.body).slice(0, 400)).toEqual([200, "ok"]);
  return r.body as Any;
};
const changes = (...widgets: object[]) => ({ outcome: "changes", text: "Done.", widgets });
const stored = async (d: string) => (await s.api("GET", `/api/v1/dashboards/${d}`)).body.dashboard.widgets[0] as Any;
const run = async (d: string, token?: string) => (await s.api("POST", `/api/v1/dashboards/${d}/widgets/total/run`, {}, token ? { token } : {})).body as Any;

describe("unasked filters", () => {
  it("a picked answer is marked, its rows are counted for a viewer too, and a later edit keeps the mark", async () => {
    const d = await empty();
    await say(d, "Total sales", { clarification: { question: "Which amounts?", options: ["Only amounts without VAT", "Only amounts with VAT"] } });
    const r = await say(d, "Only amounts without VAT", changes(kpi([net], { unasked: [5] })));
    expect(r.dashboard.widgets[0].unasked).toEqual([0]);
    expect((await stored(d)).unasked).toEqual([0]);
    for (const token of [undefined, viewer]) expect((await run(d, token)).notCounted).toEqual({ rows: 4, total: 20, until: "2025-08-31" });

    await say(d, "Only North please", changes(kpi([net, north])));
    expect((await stored(d)).unasked).toEqual([0]);
    expect((await run(d)).notCounted).toEqual({ rows: 4, total: 12, until: "2025-08-31" });

    await say(d, "Yes, with vat included as false", changes(kpi([net, north])));
    expect(await stored(d)).not.toHaveProperty("unasked");
    expect(await run(d)).not.toHaveProperty("notCounted");
  });

  it("words typed before the question count", async () => {
    const d = await empty();
    await say(d, "North sales", { clarification: { question: "Which amounts?", options: ["Without VAT", "With VAT"] } });
    await say(d, "Without VAT", changes(kpi([north, net])));
    expect((await stored(d)).unasked).toEqual([1]);
  });

  it("generate and the point edit mark too; a save with a wrong mark is refused", async () => {
    s.script([json({ version: 2, title: "Sales", widgets: [kpi([net])] })]);
    const g = await s.api("POST", "/api/v1/generate", { sourceId, request: "Total sales" });
    expect(g.body.dashboard.widgets[0].unasked).toEqual([0]);
    const d = g.body.dashboardId as string;
    s.script([json(kpi([net, north]))]);
    const e = await s.api("POST", `/api/v1/dashboards/${d}/widgets/total/edit`, { instruction: "Another colour" });
    expect([e.body.widget.unasked, e.body.dashboard.widgets[0].unasked]).toEqual([[0, 1], [0, 1]]);
    const now = (await s.api("GET", `/api/v1/dashboards/${d}`)).body;
    const wrong = { ...now.dashboard, widgets: [{ ...now.dashboard.widgets[0], unasked: [2] }] };
    const bad = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: now.version, dashboard: wrong });
    expect(bad.status).toBe(422);
    expect(JSON.stringify(bad.body)).toContain("/widgets/0/unasked");
  });
});
