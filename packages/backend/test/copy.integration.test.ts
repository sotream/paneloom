import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL, withClient } from "./helpers.js";
import { crmBody, createFixtures, D, json, startService, type Service } from "./api-harness.js";

const REQUEST = "Show me leads per stage, only for O'Neil";
const widget = {
  id: "oneil",
  component: "KpiCard",
  props: { title: "O'Neil leads", format: "number" },
  query: {
    source: "crm", table: "leads", measures: [{ agg: "count", alias: "lead_count" }], dimensions: [],
    filters: [
      { field: "stage", op: "eq", value: "O'Neil" },
      { field: "stage", op: "in", value: ["new", "won"] },
      { field: "created_at", op: "between", value: ["2026-01-01", "2026-11-30"] },
    ],
    orderBy: [], limit: 1,
  },
  layout: { col: 0, row: 0, w: 3, h: 2 },
  confidence: 0.9,
  assumptions: ["Higher is better"],
};

let svc: Service;
let srcId: string;
let dashId: string;
const api = (...a: Parameters<Service["api"]>) => svc.api(...a);

/** Scans of the source table so far, read from the source database's own statistics. */
async function scans(): Promise<number> {
  const u = new URL(DATABASE_URL);
  u.pathname = "/pa_src";
  const c = new pg.Client({ connectionString: u.toString() });
  await c.connect();
  try {
    // the service keeps one pooled session per source, and an idle session reports its statistics only after about 10 s:
    // end the idle ones (their statistics are flushed when a session ends; the pool opens a new one on the next run)
    await c.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'paneloom-source' AND datname = 'pa_src' AND state = 'idle'");
    await new Promise((r) => setTimeout(r, 300));
    await c.query("SELECT pg_stat_force_next_flush()");
    const r = await c.query("SELECT coalesce(seq_scan, 0) + coalesce(idx_scan, 0) AS n FROM pg_stat_user_tables WHERE schemaname = 'crm' AND relname = 'leads'");
    return Number(r.rows[0].n);
  } finally {
    await c.end();
  }
}
const settle = () => new Promise((r) => setTimeout(r, 1500));

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  srcId = (await api("POST", "/api/v1/sources", crmBody)).body.id;
  svc.script([json(D)]);
  const g = await api("POST", "/api/v1/generate", { sourceId: srcId, request: REQUEST });
  dashId = g.body.dashboardId;
});
afterAll(async () => {
  await svc?.stop();
});

const token = async (role: string) => (await api("POST", "/api/v1/tokens", { name: role, role })).body.token as string;

describe("version request", () => {
  it("a generation keeps its request, an AI edit its instruction and widget, a save and a revert neither", async () => {
    const rows = () => withClient((c) => c.query("SELECT version, reason, request, widget_id FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [dashId]));
    expect((await rows()).rows).toEqual([{ version: 1, reason: "generate", request: REQUEST, widget_id: null }]);

    const edited = { ...JSON.parse(JSON.stringify(D.widgets[0])), props: { title: "Total leads", format: "number" } };
    svc.script([json(edited)]);
    const e = await api("POST", `/api/v1/dashboards/${dashId}/widgets/leads-total/edit`, { instruction: "Rename it to Total leads" });
    expect(e.body.version).toBe(2);
    const doc = (await api("GET", `/api/v1/dashboards/${dashId}`)).body.dashboard;
    expect((await api("PUT", `/api/v1/dashboards/${dashId}`, { baseVersion: 2, dashboard: doc })).status).toBe(200);
    expect((await api("POST", `/api/v1/dashboards/${dashId}/revert`, { toVersion: 1 })).status).toBe(200);
    expect((await rows()).rows).toEqual([
      { version: 1, reason: "generate", request: REQUEST, widget_id: null },
      { version: 2, reason: "edit", request: "Rename it to Total leads", widget_id: "leads-total" },
      { version: 3, reason: "save", request: null, widget_id: null },
      { version: 4, reason: "revert", request: null, widget_id: null },
    ]);
  });
});

describe("copy", () => {
  it("answers forAi and sql, runs nothing on the source and writes nothing", async () => {
    // a dashboard with the widget above
    const doc = { ...JSON.parse(JSON.stringify(D)), widgets: [widget] };
    const made = await api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: doc });
    expect(made.status).toBe(201);
    const id = made.body.id as string;
    const versionBefore = (await api("GET", `/api/v1/dashboards/${id}`)).body.version;

    // the method must see a real run: the control
    await settle();
    const s0 = await scans();
    expect((await api("POST", `/api/v1/dashboards/${id}/widgets/oneil/run`)).status).toBe(200);
    await settle();
    const s1 = await scans();
    expect(s1).toBeGreaterThan(s0);

    const auditBefore = (await withClient((c) => c.query("SELECT count(*)::int AS n FROM audit"))).rows[0].n;
    const r = await api("POST", `/api/v1/dashboards/${id}/widgets/oneil/copy`);
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(["forAi", "parts", "sql"]);
    expect(Object.keys(r.body.parts).sort()).toEqual(["filters", "opening", "requests", "schema", "source", "widget"]);
    expect(JSON.stringify(r.body.parts)).not.toContain("CANARY-SAMPLE");
    await settle();
    expect(await scans()).toBe(s1); // the table was not read

    const sql = r.body.sql as string;
    expect(sql.split("\n")[0]).toBe("SELECT");
    expect(sql).not.toContain("for reading");
    expect(sql.split("\n").length).toBeGreaterThan(3);
    expect(sql).toContain("'O''Neil'");
    expect(sql).toContain("IN ('new', 'won')");
    // a date-only end on a timestamp column is half-open: the whole of the last day (displaySql breaks the line at AND)
    expect(sql).toContain(`"created_at" >= '2026-01-01'`);
    expect(sql).toContain(`"created_at" < '2026-12-01'`);
    expect(sql).not.toMatch(/\$\d/);
    const forAi = r.body.forAi as string;
    expect(forAi).toContain("Widget: O'Neil leads");
    expect(forAi).toContain("What it shows:");
    expect(forAi).toContain("from 2026-01-01 to 2026-11-30"); // the text keeps the period the model wrote
    expect(forAi).toContain("The SQL below is for reading, not for running as is.");
    expect(forAi).toContain("- Higher is better");
    expect(forAi).toContain("Source: CRM");
    expect(forAi).toContain("table leads");
    expect(forAi).toContain("  stage: text");
    expect(forAi).not.toContain("CANARY-SAMPLE");
    // this dashboard was stored by hand: no request lines
    expect(forAi).not.toContain("Request:");

    expect((await withClient((c) => c.query("SELECT count(*)::int AS n FROM audit"))).rows[0].n).toBe(auditBefore);
    expect((await api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(versionBefore);
    await api("DELETE", `/api/v1/dashboards/${id}`);
  });

  it("shows the request lines to every role, a viewer included", async () => {
    const editor = await token("editor");
    const viewer = await token("viewer");
    const as = (t: string) => api("POST", `/api/v1/dashboards/${dashId}/widgets/leads-total/copy`, undefined, { token: t });
    const a = await api("POST", `/api/v1/dashboards/${dashId}/widgets/leads-total/copy`);
    const e = await as(editor);
    const v = await as(viewer);
    expect([a.status, e.status, v.status]).toEqual([200, 200, 200]);
    for (const x of [a, e, v]) {
      expect(x.body.forAi).toContain(`Request: ${REQUEST}`);
      expect(x.body.forAi).toContain("Edit instruction: Rename it to Total leads");
    }
    expect(v.body.forAi).toBe(e.body.forAi);
    expect(v.body.forAi).toContain("O'Neil"); // the request is in the text: that is the point
    expect(v.body.sql).toBe(a.body.sql);
    expect(v.body.parts.requests).toEqual([`Request: ${REQUEST}`]);
    expect(v.body.parts.widget).toContain("Edit instruction: Rename it to Total leads");
    expect(v.body.parts).toEqual(e.body.parts);
  });

  it("leaves out redacted columns and holds no sample whatever includeSamples is", async () => {
    await api("PUT", "/api/v1/settings", { includeSamples: true, redactColumns: ["stage"] });
    try {
      const r = await api("POST", `/api/v1/dashboards/${dashId}/widgets/leads-total/copy`);
      expect(r.status).toBe(200);
      expect(r.body.forAi).toContain("table leads");
      expect(r.body.forAi).not.toContain("stage:");
      expect(r.body.forAi).toContain("  name: text");
      expect(r.body.forAi).not.toContain("CANARY-SAMPLE");
    } finally {
      await api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    }
  });

  it("answers 404 for an unknown dashboard or widget, and 401 without a token", async () => {
    expect((await api("POST", `/api/v1/dashboards/${dashId}/widgets/nope/copy`)).body.error).toBe("widget_not_found");
    expect((await api("POST", "/api/v1/dashboards/00000000-0000-4000-8000-000000000000/widgets/x/copy")).body.error).toBe("dashboard_not_found");
    expect((await api("POST", `/api/v1/dashboards/${dashId}/widgets/leads-total/copy`, undefined, { token: null })).status).toBe(401);
  });

  it("drops the technical qualifier of a CSV source", async () => {
    const up = await api("POST", "/api/v1/sources/csv?key=sales&name=Sales%20file", undefined, { raw: "id,name,amount\n1,a,10\n2,b,20\n", headers: { "content-type": "text/csv" } });
    expect(up.status).toBe(201);
    const table = up.body.dataset.table as string;
    const doc = {
      version: 2, title: "S",
      widgets: [{
        id: "total", component: "KpiCard", props: { title: "Total" },
        query: { source: "sales", table, measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [{ field: "name", op: "eq", value: "a" }], orderBy: [], limit: 1 },
        layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9,
      }],
    };
    const made = await api("POST", "/api/v1/dashboards", { sourceId: up.body.id, dashboard: doc });
    expect(made.status).toBe(201);
    const r = await api("POST", `/api/v1/dashboards/${made.body.id}/widgets/total/copy`);
    expect(r.status).toBe(200);
    expect(r.body.sql).not.toMatch(/csv_/);
    expect(r.body.forAi).not.toMatch(/csv_/);
    expect(r.body.sql).toContain(`FROM "${table}"`);
    expect(r.body.forAi).toContain("Source: Sales file");
    await api("DELETE", `/api/v1/dashboards/${made.body.id}`);
    await api("DELETE", `/api/v1/sources/${up.body.id}`);
  });
});
