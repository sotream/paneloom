import type { Widget } from "@paneloom/catalog";
import { formatReading, readingNumber } from "@paneloom/catalog";
import type { Runnable } from "../api/grants.js";
import type { DashboardRow } from "../api/store.js";
import type { ApiError } from "../api/util.js";
import type { Log } from "../logger.js";
import type { Metrics } from "../metrics.js";
import type { Notice, NoticeItem } from "../notify/notice.js";
import { buildNotice, timeBucketOf } from "../notify/notice.js";
import { conditionMet, stepAlert, type AlertSettings, type CheckResult, type Operator } from "./alert-state.js";
import type { JobRow } from "./lease-types.js";
import { deliveriesFor, unavailableItem } from "./outbox.js";
import type { FireOutcome, JobHandler } from "./runner.js";
import type { RunClass, WidgetRunner } from "./run-widget.js";

/** What `jobs.config` holds for an alert (validated by the API when stored; read leniently here, a stored value that does not parse fails the fire as `internal`). */
export type AlertConfig = AlertSettings & { condition: { operator: Operator; threshold: number }; measure?: string; point?: "last" | "previous" };
const OPERATORS = ["gt", "gte", "lt", "lte", "eq", "neq"];

export function parseAlertConfig(raw: unknown): AlertConfig | undefined {
  const c = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const cond = c["condition"] as { operator?: unknown; threshold?: unknown } | undefined;
  if (!cond || typeof cond.operator !== "string" || !OPERATORS.includes(cond.operator) || typeof cond.threshold !== "number" || !Number.isFinite(cond.threshold)) return undefined;
  const int = (v: unknown, d: number): number => (typeof v === "number" && Number.isInteger(v) ? v : d);
  return {
    condition: { operator: cond.operator as Operator, threshold: cond.threshold },
    forChecks: int(c["forChecks"], 1), cooldownMinutes: int(c["cooldownMinutes"], 60), renotifyMinutes: int(c["renotifyMinutes"], 0),
    onNoData: c["onNoData"] === "ignore" ? "ignore" : "error",
    ...(typeof c["measure"] === "string" ? { measure: c["measure"] } : {}),
    ...(c["point"] === "previous" ? { point: "previous" as const } : {}),
  };
}

type Dashboard = Runnable<DashboardRow>;
export type AlertDeps = {
  run: WidgetRunner;
  loadDashboard: (id: string) => Promise<Dashboard>;
  /** The webhook destinations attached to a job. */
  destinations: (jobId: string) => Promise<string[]>;
  metrics: Pick<Metrics, "notification">;
  log: Pick<Log, "warn">;
};

export type AlertReading =
  | { type: "checked"; value: number; met: boolean; bucket?: string; timeBucket?: NoticeItem["timeBucket"]; title: string; formatted: string; version: number; dashboardTitle: string }
  | { type: "no_data"; title: string; version: number; dashboardTitle: string }
  | { type: "failed"; errorClass: RunClass; rejection?: ApiError };

const ALERTABLE = ["KpiCard", "LineChart"];

/** One check, as a scheduled fire and a "run now" both make it: the widget as stored, through the run path, read by `readingNumber`. Changes nothing. */
export async function readAlert(deps: AlertDeps, row: JobRow, cfg: AlertConfig, signal: AbortSignal): Promise<AlertReading> {
  let dash: Dashboard;
  try {
    dash = await deps.loadDashboard(row.dashboardId);
  } catch {
    return { type: "failed", errorClass: "widget_gone" };
  }
  const widget = dash.document.widgets.find((w) => w.id === row.widgetId);
  if (!widget) return { type: "failed", errorClass: "widget_gone" };
  if (!ALERTABLE.includes(widget.component)) return { type: "failed", errorClass: "not_alertable" };
  const ran = await deps.run(row.id, "alert", widget, dash, signal);
  if (!ran.ok) return { type: "failed", errorClass: ran.errorClass, ...(ran.rejection ? { rejection: ran.rejection } : {}) };
  // a KpiCard shows exactly the last row's one measure: measure and point are for a LineChart only
  const reading = readingNumber(widget, ran.result, widget.component === "LineChart" ? { ...(cfg.measure !== undefined && { measure: cfg.measure }), ...(cfg.point !== undefined && { point: cfg.point }) } : {});
  const props = widget.props as { title?: string; format?: "number" | "percent" | "currency"; yFormat?: "number" | "percent" | "currency"; decimals?: number; unit?: string };
  const title = props.title ?? row.name;
  const meta = { title, version: dash.current_version, dashboardTitle: dash.title };
  if (!reading.ok) return { type: "failed", errorClass: reading.reason };
  if (reading.value === null) return { type: "no_data", ...meta };
  const formatted = formatReading(reading.value, props.format ?? props.yFormat ?? "number", { decimals: props.decimals, unit: props.unit, currency: ran.currency });
  const day = reading.bucket !== undefined && /^\d{4}-\d{2}-\d{2}/.test(reading.bucket) ? reading.bucket.slice(0, 10) : undefined;
  const met = conditionMet(cfg.condition.operator, reading.value, cfg.condition.threshold);
  const unit = day === undefined ? undefined : timeBucketOf(widget.query);
  return { type: "checked", value: reading.value, met, ...(day !== undefined && { bucket: day }), ...(unit !== undefined && { timeBucket: unit }), formatted, ...meta };
}

export const noticeOf = (event: Notice["event"], row: JobRow, cfg: AlertConfig, dash: { id: string; title: string }, items: Notice["items"], from: string, to: string, test = false): Notice =>
  buildNotice({
    event, job: { id: row.id, kind: "alert", name: row.name }, dashboard: dash, items,
    alert: { operator: cfg.condition.operator, threshold: cfg.condition.threshold, previousState: from as never, state: to as never }, test,
  });

export function createAlertHandler(deps: AlertDeps): JobHandler {
  const countSuppressed = (row: JobRow, dests: readonly string[]): void => {
    for (const d of deliveriesFor(row, dests, "alert.triggered")) deps.metrics.notification(d.channel, "suppressed");
  };
  return {
    async fire(row, ctx): Promise<FireOutcome> {
      const cfg = parseAlertConfig(row.config);
      if (!cfg) return { type: "failed", errorClass: "internal" };
      const r = await readAlert(deps, row, cfg, ctx.signal);
      if (r.type === "failed") return { type: "failed", errorClass: r.errorClass };
      const dash = { id: row.dashboardId, title: r.dashboardTitle };
      const check: CheckResult = r.type === "checked" ? { type: "checked", met: r.met } : { type: "no_data" };
      const step = stepAlert(row.alertState, cfg, check, ctx.now);
      const from = row.alertState.state;
      let notice: Notice | undefined;
      if (step.notice !== null) {
        // `alert.error` after repeated no data names the class and carries no value
        const items: Notice["items"] = r.type === "checked"
          ? [{ title: r.title, status: "ok", value: r.value, formatted: r.formatted, ...(r.bucket !== undefined && { bucket: r.bucket }), ...(r.timeBucket !== undefined && { timeBucket: r.timeBucket }) }]
          : [{ title: r.title, status: "no_data", value: null, formatted: "" }];
        notice = noticeOf(step.notice, row, cfg, dash, items, from, step.state.state);
      }
      const dests = notice || step.suppressed ? await deps.destinations(row.id) : [];
      if (step.suppressed) countSuppressed(row, dests);
      return {
        type: "done",
        status: r.type === "checked" ? "ok" : "no_data",
        ...(r.type === "no_data" && cfg.onNoData === "error" ? { errorClass: "no_data" } : {}),
        alert: { state: step.state, notice: step.notice, ...(step.suppressed && { suppressed: step.suppressed }), ...(r.type === "checked" && { lastValue: r.value }) },
        ...(notice ? { deliveries: deliveriesFor(row, dests, notice.event) } : {}),
        dashboardVersion: r.version,
        outcome: {
          ...(r.type === "checked" ? { value: r.value, met: r.met } : {}),
          stateBefore: from, stateAfter: step.state.state,
          ...(step.suppressed ? { suppressed: step.suppressed } : {}),
          ...(notice ? { notice } : {}),
        },
      };
    },

    /** A slot that ended in error counts one failed fire; the third puts the alert in `error` and queues one `alert.error`. */
    async failed(row, errorClass, now) {
      const cfg = parseAlertConfig(row.config);
      if (!cfg) return { alert: { state: { ...row.alertState, failures: row.alertState.failures + 1 }, notice: null } };
      const step = stepAlert(row.alertState, cfg, { type: "failed" }, now);
      const states = { stateBefore: row.alertState.state, stateAfter: step.state.state };
      if (step.notice === null) return { alert: { state: step.state, notice: null }, outcome: states };
      let dashboardTitle = "Dashboard";
      let title = row.name;
      try {
        const d = await deps.loadDashboard(row.dashboardId);
        dashboardTitle = d.title;
        const w = d.document.widgets.find((x: Widget) => x.id === row.widgetId);
        title = (w?.props as { title?: string } | undefined)?.title ?? row.name;
      } catch {
        deps.log.warn({ job: row.id }, "dashboard unreadable for an error notice");
      }
      const notice = noticeOf(step.notice, row, cfg, { id: row.dashboardId, title: dashboardTitle }, [unavailableItem(title, errorClass as RunClass)], row.alertState.state, step.state.state);
      return { alert: { state: step.state, notice: step.notice }, deliveries: deliveriesFor(row, await deps.destinations(row.id), notice.event), outcome: { ...states, notice } };
    },
  };
}
