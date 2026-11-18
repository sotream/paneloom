import { newAlertState, type AlertState } from "../src/jobs/alert-state.js";
import type { AlertDeps } from "../src/jobs/alert.js";
import type { JobRow } from "../src/jobs/lease-types.js";
import type { RunClass, WidgetRun } from "../src/jobs/run-widget.js";
import type { FireOutcome, JobHandler } from "../src/jobs/runner.js";

export const T0 = Date.UTC(2026, 10, 17, 8, 0);
export const MIN = 60_000;
type Col = { alias: string; kind: string; type: string };

/** A stored widget (the parts a job reads). */
export const kpi = (id: string, over: Record<string, unknown> = {}, layout = { col: 0, row: 0, w: 3, h: 2 }) => ({
  id, component: "KpiCard", props: { title: `Card ${id}`, ...over }, layout,
  query: { source: "s", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
export const line = (id: string, over: Record<string, unknown> = {}) => ({
  id, component: "LineChart", props: { title: `Line ${id}`, ...over }, layout: { col: 0, row: 4, w: 6, h: 4 },
  query: { source: "s", table: "t", measures: [{ agg: "sum", alias: "revenue" }, { agg: "count", alias: "n" }], dimensions: [{ field: "d", bucket: "day", alias: "day" }], filters: [], orderBy: [{ by: "day", dir: "asc" }], limit: 120 },
});
export const bar = (id: string) => ({ ...kpi(id), component: "BarChart" });

export const dashboardOf = (widgets: unknown[], title = "Sales") =>
  ({ id: "dash-1", source_id: "src-1", title, current_version: 3, updated_at: new Date(), document: { version: 2, title, widgets } }) as never;

export const measure = (alias = "n", type = "number"): Col => ({ alias, kind: "measure", type });
export type Reply = { value?: unknown; rows?: Record<string, unknown>[]; columns?: Col[]; truncated?: boolean; error?: RunClass; currency?: string | null };

/** `run` answers from `reply(widgetId, call)`; `calls` counts the runs. */
export function fakeDeps(widgets: unknown[], reply: (widgetId: string, call: number) => Reply, over: Partial<AlertDeps> = {}) {
  const calls: { kind: string; widget: string; job: string }[] = [];
  const notified: string[] = [];
  const deps: AlertDeps = {
    run: async (jobId, kind, widget): Promise<WidgetRun> => {
      calls.push({ kind, widget: widget.id, job: jobId });
      const r = reply(widget.id, calls.length);
      if (r.error) return { ok: false, errorClass: r.error };
      const rows = r.rows ?? [{ n: r.value ?? null }];
      return { ok: true, widget, currency: r.currency ?? null, result: { columns: r.columns ?? [measure()], rows, truncated: r.truncated ?? false } };
    },
    loadDashboard: async () => dashboardOf(widgets),
    destinations: async () => ["11111111-1111-4111-8111-111111111111"],
    metrics: { notification: (channel: string, status: string) => void notified.push(`${channel}:${status}`) } as never,
    log: { warn: () => undefined },
    ...over,
  };
  return { deps, calls, notified };
}

export const rowOf = (over: Partial<JobRow> & { config?: unknown } = {}): JobRow => ({
  id: "job-1", kind: "alert", name: "Revenue alert", dashboardId: "dash-1", widgetId: "w1", config: { condition: { operator: "gt", threshold: 100 } }, schedule: { everyMinutes: 5 },
  timezone: "UTC", anchorAt: T0, nextRunAt: T0, recipients: ["ops@example.test"], alertState: newAlertState(), createdBy: { id: null, kind: null }, ...over,
});

/** What a runner makes of one slot: one attempt (the retry is the runner's), then the `failed` hook when the slot ends in error. */
export async function slot(handler: JobHandler, row: JobRow, now: number, attempt = 1) {
  const out: FireOutcome = await handler.fire(row, { slot: now, now, attempt, signal: new AbortController().signal });
  if (out.type === "failed") {
    const f = await handler.failed?.(row, out.errorClass, now);
    return { status: "error" as const, errorClass: out.errorClass, alert: f?.alert, deliveries: f?.deliveries, outcome: f?.outcome };
  }
  return { status: out.status, errorClass: out.errorClass, alert: out.alert, deliveries: out.deliveries, outcome: out.outcome };
}

/** Plays `steps` through a handler, feeding the state each slot wrote into the next (as a commit would). */
export async function play(handler: JobHandler, row: JobRow, steps: { at: number }[]) {
  let state: AlertState = row.alertState;
  const log: Awaited<ReturnType<typeof slot>>[] = [];
  for (const s of steps) {
    const r = await slot(handler, { ...row, alertState: state }, T0 + s.at);
    if (r.alert) state = r.alert.state;
    log.push(r);
  }
  return { log, state };
}

export const events = (log: { alert?: { notice: string | null } | undefined }[]): (string | null)[] => log.map((l) => l.alert?.notice ?? null);
