import { Writable } from "node:stream";
import { createAdapterRegistry } from "@paneloom/data";
import { pino } from "pino";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SourcePools } from "../src/api/pools.js";
import type { ApiDeps } from "../src/api/context.js";
import { loadConfig } from "../src/config.js";
import { createJobHandlers } from "../src/jobs/handlers.js";
import { createLimits } from "../src/limits/index.js";
import { Metrics } from "../src/metrics.js";
import { DATABASE_URL, withClient } from "./helpers.js";
import { createFixtures, crmBody, D, KEY, startService, TOKEN, type Service } from "./api-harness.js";
import { slot } from "./jobs-fakes.js";
import { newAlertState } from "../src/jobs/alert-state.js";
import type { JobRow } from "../src/jobs/lease-types.js";
import { newPool } from "./jobs-db.js";

/** The alert and report handlers on the real run path: a real source, the settings, the audit log and the metrics. */
let svc: Service;
let dashboardId: string;
const pool = newPool();
const logs: string[] = [];
let handlers: ReturnType<typeof createJobHandlers>;
let metrics: Metrics;

const card = (id: string, col: number, title: string, measure: Record<string, unknown>) => ({
  id, component: "KpiCard", props: { title, format: "number" },
  query: { source: "crm", table: "leads", measures: [measure], dimensions: [], filters: [], orderBy: [], limit: 1 },
  layout: { col, row: 0, w: 3, h: 2 }, confidence: 0.9,
});
const doc = {
  ...D,
  title: "Run path",
  widgets: [
    card("total", 0, "Leads", { agg: "count", alias: "lead_count" }),
    card("amount", 3, "Total value", { agg: "sum", field: "amount", alias: "pipeline" }),
    card("latest", 6, "Latest", { agg: "max", field: "created_at", alias: "latest" }),
  ],
};

beforeAll(async () => {
  await createFixtures();
  svc = await startService({ SCHEDULER_ENABLED: "false" });
  const src = await svc.api("POST", "/api/v1/sources", crmBody);
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc });
  expect(d.status).toBe(201);
  dashboardId = d.body.id;
  const config = loadConfig({ DATABASE_URL, SECRET_KEY: KEY, AUTH_TOKEN: TOKEN, OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m" }, "serve");
  const log = pino({ level: "trace" }, new Writable({ write(c, _e, cb) { logs.push(String(c)); cb(); } }));
  metrics = new Metrics("test");
  const api = { pool, config, log, metrics, limits: createLimits(config, pool, log), adapter: createAdapterRegistry(), pools: new SourcePools(), version: "t" } as unknown as ApiDeps;
  handlers = createJobHandlers(api);
});
afterAll(async () => {
  metrics?.stop();
  await svc?.stop();
  await pool.end();
});

async function job(kind: "alert" | "report", widgetId: string | null, config: object): Promise<JobRow> {
  const id = await withClient(async (c) => (await c.query(
    `INSERT INTO jobs (kind, name, dashboard_id, widget_id, config, schedule, recipients, next_run_at) VALUES ($1, 'CANARY-NAME', $2, $3, $4, $5, '{canary@example.test}', now()) RETURNING id`,
    [kind, dashboardId, widgetId, JSON.stringify(config), JSON.stringify(kind === "alert" ? { everyMinutes: 5 } : { frequency: "daily", time: "08:00" })],
  )).rows[0].id as string);
  return { id, kind, name: "CANARY-NAME", dashboardId, widgetId, config, schedule: {}, timezone: "UTC", anchorAt: 0, nextRunAt: 0, recipients: ["canary@example.test"], alertState: newAlertState(), createdBy: { id: null, kind: null } };
}
const fire = (row: JobRow) => slot(handlers[row.kind]!, row, Date.now());
const auditOf = (row: JobRow) => withClient(async (c) => (await c.query("SELECT kind, status, actor_id, actor_kind, actor_label, sql, params, text, widget_id FROM audit WHERE actor_id = $1 ORDER BY at", [`job:${row.id}`])).rows);
const gt = (n: number) => ({ condition: { operator: "gt", threshold: n } });

describe("a job runs as its service actor through executeWidget", () => {
  it("an alert on a KPI card reads the number, queues the trigger, and its run is an `alert` audit entry of the actor job:<id>", async () => {
    const row = await job("alert", "total", gt(10));
    const r = await fire(row);
    expect(r).toMatchObject({ status: "ok", alert: { notice: "alert.triggered", lastValue: 30 } });
    const [entry, ...rest] = await auditOf(row);
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({ kind: "alert", status: "ok", actor_kind: "job", actor_label: "scheduler", widget_id: "total" });
    expect(metrics.render()).toMatch(/paneloom_runs_total\{kind="alert",status="ok"\} 1/);
    expect(metrics.render()).toMatch(/paneloom_source_queries_total\{status="ok"\} 1/);
  });

  it("a measure that is a date is `not_numeric`: no date in the run, the audit entry, the notice or the log", async () => {
    const row = await job("alert", "latest", gt(0));
    const r = await fire(row);
    expect(r).toMatchObject({ status: "error", errorClass: "not_numeric" });
    const all = JSON.stringify([r, await auditOf(row)]) + logs.join("");
    expect(all).not.toMatch(/2026-\d\d-\d\d/);
  });

  it("a column that became hidden stops the job (`column_hidden`); the notice after three failed fires names the class and no column", async () => {
    expect((await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["amount"] })).status).toBe(200);
    try {
      let row = await job("alert", "amount", gt(0));
      let last: Awaited<ReturnType<typeof fire>> | undefined;
      for (let i = 0; i < 3; i++) {
        last = await fire(row);
        expect(last).toMatchObject({ status: "error", errorClass: "column_hidden" });
        row = { ...row, alertState: last.alert!.state };
      }
      expect(last!.alert).toMatchObject({ notice: "alert.error" });
      const notice = JSON.stringify(last!.outcome);
      expect(notice).toContain("column_hidden");
      expect(notice).not.toMatch(/amount|pipeline/i);
      const entries = await auditOf(row);
      expect(entries.map((e) => e.status)).toEqual(["rejected", "rejected", "rejected"]);
      expect(entries.every((e) => e.kind === "alert")).toBe(true);
    } finally {
      await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    }
  });

  it("a report runs its cards one by one as `report` entries: a number, a date measure unavailable, nothing else of the data", async () => {
    const row = await job("report", null, {});
    const r = await fire(row);
    const items = (r.outcome?.["notice"] as { items: { title: string; status: string; formatted: string; class?: string }[] }).items;
    expect(items.map((i) => [i.title, i.status, i.formatted, i.class])).toEqual([["Leads", "ok", "30", undefined], ["Total value", "ok", "4,650", undefined], ["Latest", "unavailable", "", "not_numeric"]]);
    expect(r.status).toBe("partial");
    const entries = await auditOf(row);
    expect(entries.map((e) => [e.kind, e.widget_id])).toEqual([["report", "total"], ["report", "amount"], ["report", "latest"]]);
    const all = JSON.stringify([r, entries]) + logs.join("");
    expect(all).not.toMatch(/CANARY-SAMPLE|CANARY-ROW/);
  });
});
