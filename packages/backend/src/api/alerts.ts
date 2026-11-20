import type { FastifyInstance, FastifyRequest } from "fastify";
import { createJobDeps } from "../jobs/handlers.js";
import { noticeOf, parseAlertConfig, readAlert, type AlertConfig } from "../jobs/alert.js";
import { unavailableItem } from "../jobs/outbox.js";
import { nextIntervalSlot, parseAlertSchedule } from "../jobs/schedule.js";
import type { Notice } from "../notify/notice.js";
import type { ApiDeps } from "./context.js";
import { abortOnClose, baseView, createJob, dashboardOfJob, findJobFor, refuseLostCreator, deleteJob, findJob, iso, listJobs, listRuns, readChannels, readEnabled, readName, recordManualRun, same, sendTest, toJobRow, updateJob, widgetsOf, type Change, type JobDb } from "./jobs.js";
import type { Route } from "./sources.js";
import { findDashboard } from "./store.js";
import { ApiError, bodyObject, invalid, isRecord, type Issue } from "./util.js";

const KEYS = ["name", "dashboardId", "widgetId", "condition", "schedule", "recipients", "webhookIds", "enabled", "forChecks", "cooldownMinutes", "renotifyMinutes", "onNoData", "measure", "point"];
const OPERATORS = ["gt", "gte", "lt", "lte", "eq", "neq"];
const ALERTABLE = ["KpiCard", "LineChart"];
const STATES = ["ok", "triggered", "error"];
const intIn = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

const configOf = (r: JobDb): AlertConfig =>
  parseAlertConfig(r.config) ?? { condition: { operator: "gt", threshold: 0 }, forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 0, onNoData: "error" };

/**
 * True while the alert is `triggered`, its `alert.triggered` was not queued because of the quiet time (`notified_trigger` is false) and no notice of any kind
 * was queued since it entered the state (an `alert.still_triggered` reminder clears it). Read-only, computed from the row; nothing is stored.
 */
export const heldByQuietTime = (r: Pick<JobDb, "state" | "notified_trigger" | "notice_ms" | "state_since">): boolean =>
  r.state === "triggered" && !r.notified_trigger && (r.notice_ms === null || Number(r.notice_ms) < r.state_since.getTime());

/** The alert as it is answered: the config keys are named, the secrets of a channel are not there to leave. */
export const view = (deps: ApiDeps, r: JobDb) => {
  const c = configOf(r);
  const b = baseView(deps, r);
  return {
    id: b.id, name: b.name, enabled: b.enabled, disabledReason: b.disabledReason, dashboardId: b.dashboardId, widgetId: r.widget_id, condition: c.condition,
    ...(c.measure !== undefined ? { measure: c.measure } : {}), ...(c.point !== undefined ? { point: c.point } : {}),
    schedule: r.schedule, forChecks: c.forChecks, cooldownMinutes: c.cooldownMinutes, renotifyMinutes: c.renotifyMinutes, onNoData: c.onNoData,
    recipients: b.recipients, webhookIds: b.webhookIds, state: b.state, stateSince: b.stateSince, lastCheckedAt: iso(r.last_checked_at),
    lastValue: r.last_value === null ? null : Number(r.last_value), lastErrorClass: b.lastErrorClass, nextRunAt: b.nextRunAt, createdBy: b.createdBy, createdAt: b.createdAt, updatedAt: b.updatedAt, warnings: b.warnings,
    failedChecks: r.failures, heldByQuietTime: heldByQuietTime(r), dashboardTitle: r.dashboard_title, widget: widgetView(r),
  };
};

/** The alert's widget in the dashboard's current version, as the list pages show it (alerts-ui); `null` when it is gone. Read from the list statement. */
function widgetView(r: JobDb) {
  const w = widgetsOf(r).find((x) => x.id === r.widget_id);
  if (!w) return null;
  const p = w.props as { title?: unknown; format?: unknown; yFormat?: unknown; decimals?: unknown; unit?: unknown };
  const format = typeof p.format === "string" ? p.format : typeof p.yFormat === "string" ? p.yFormat : "number";
  return {
    title: typeof p.title === "string" ? p.title : null, component: w.component,
    display: { format, decimals: typeof p.decimals === "number" ? p.decimals : null, unit: typeof p.unit === "string" ? p.unit : null, currency: r.source_currency },
  };
}

/** The condition and the settings that are given, over `base`; every problem is an issue at its path. */
function readSettings(body: Record<string, unknown>, base: AlertConfig, issues: Issue[]): AlertConfig {
  const c: AlertConfig = { ...base, condition: { ...base.condition } };
  if (body["condition"] !== undefined) {
    const v = body["condition"];
    if (!isRecord(v)) issues.push({ path: "/condition", message: "Must be an object." });
    else {
      for (const k of Object.keys(v)) if (k !== "operator" && k !== "threshold") issues.push({ path: `/condition/${k}`, message: "Unknown key." });
      if (typeof v["operator"] !== "string" || !OPERATORS.includes(v["operator"])) issues.push({ path: "/condition/operator", message: `Must be one of ${OPERATORS.join(", ")}.` });
      else c.condition.operator = v["operator"] as AlertConfig["condition"]["operator"];
      if (typeof v["threshold"] !== "number" || !Number.isFinite(v["threshold"])) issues.push({ path: "/condition/threshold", message: "Must be a finite number." });
      else c.condition.threshold = v["threshold"];
    }
  }
  const fv = body["forChecks"];
  if (fv !== undefined) {
    if (intIn(fv, 1, 10)) c.forChecks = fv;
    else issues.push({ path: "/forChecks", message: "Must be an integer from 1 to 10." });
  }
  const cv = body["cooldownMinutes"];
  if (cv !== undefined) {
    if (intIn(cv, 0, 10080)) c.cooldownMinutes = cv;
    else issues.push({ path: "/cooldownMinutes", message: "Must be an integer from 0 to 10080." });
  }
  const rv = body["renotifyMinutes"];
  if (rv !== undefined) {
    if (rv === 0 || intIn(rv, 60, 10080)) c.renotifyMinutes = rv as number;
    else issues.push({ path: "/renotifyMinutes", message: "Must be 0 or an integer from 60 to 10080." });
  }
  const nv = body["onNoData"];
  if (nv !== undefined) {
    if (nv === "error" || nv === "ignore") c.onNoData = nv;
    else issues.push({ path: "/onNoData", message: 'Must be "error" or "ignore".' });
  }
  const mv = body["measure"];
  if (mv !== undefined) {
    if (typeof mv === "string" && /^[a-z][a-z0-9_]{0,62}$/.test(mv)) c.measure = mv;
    else issues.push({ path: "/measure", message: "Must be the alias of a measure of the widget." });
  }
  const pv = body["point"];
  if (pv !== undefined) {
    if (pv === "last" || pv === "previous") c.point = pv;
    else issues.push({ path: "/point", message: 'Must be "last" or "previous".' });
  }
  if (!issues.some((i) => i.path === "/renotifyMinutes" || i.path === "/cooldownMinutes") && c.renotifyMinutes > 0 && c.renotifyMinutes < c.cooldownMinutes) issues.push({ path: "/renotifyMinutes", message: "Must not be below cooldownMinutes." });
  return c;
}

/** The widget must be in the dashboard's current version and alertable; `measure` and `point` are for a line chart only. */
async function checkWidget(deps: ApiDeps, req: FastifyRequest, dashboardId: string, widgetId: string, c: AlertConfig): Promise<void> {
  // design 19: the access lookup (404 hidden, 403 below edit) comes before widget_not_found, not_alertable and the config issues
  const d = await findDashboard(deps.pool, dashboardId, { actor: req.actor, need: "edit" });
  const w = d.document.widgets.find((x) => x.id === widgetId);
  if (!w) throw new ApiError(404, "widget_not_found", "No such widget in this dashboard.");
  if (!ALERTABLE.includes(w.component)) throw new ApiError(422, "not_alertable", "Only a KPI card or a line chart can be watched.");
  const issues: Issue[] = [];
  if (w.component === "KpiCard") {
    if (c.measure !== undefined) issues.push({ path: "/measure", message: "A KPI card shows exactly one measure." });
    if (c.point !== undefined) issues.push({ path: "/point", message: "A KPI card shows exactly its last row." });
  } else if (c.measure !== undefined && !w.query.measures.some((m) => m.alias === c.measure)) issues.push({ path: "/measure", message: "Must be the alias of a measure of the widget." });
  if (issues.length > 0) throw invalid(issues);
}

export function alertRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const jobDeps = createJobDeps(deps);
  const cfgOf = (c: AlertConfig) => ({ condition: c.condition, forChecks: c.forChecks, cooldownMinutes: c.cooldownMinutes, renotifyMinutes: c.renotifyMinutes, onNoData: c.onNoData, ...(c.measure !== undefined ? { measure: c.measure } : {}), ...(c.point !== undefined ? { point: c.point } : {}) });

  route("/api/v1/alerts", {
    GET: async (req) => {
      const { rows, next } = await listJobs(deps, req.actor, "alert", req.query, STATES);
      return { alerts: rows.map((r) => view(deps, r)), next };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, KEYS, ["name", "dashboardId", "widgetId", "condition", "schedule"]);
      const issues: Issue[] = [];
      const name = readName(body["name"], issues);
      const enabled = body["enabled"] === undefined ? true : readEnabled(body["enabled"], issues);
      const cfg = readSettings(body, { condition: { operator: "gt", threshold: 0 }, forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 0, onNoData: "error" }, issues);
      const sch = parseAlertSchedule(body["schedule"], deps.config.jobs.minPeriodMinutes);
      if (!sch.ok) issues.push(...sch.issues);
      if (typeof body["dashboardId"] !== "string") issues.push({ path: "/dashboardId", message: "Must be a dashboard id." });
      if (typeof body["widgetId"] !== "string") issues.push({ path: "/widgetId", message: "Must be a widget id." });
      const ch = await readChannels(deps, body, undefined, issues);
      if (issues.length > 0 || !sch.ok) throw invalid(issues);
      await checkWidget(deps, req, body["dashboardId"] as string, body["widgetId"] as string, cfg);
      if (ch.refusal) throw ch.refusal;
      const id = await createJob(deps, req, {
        kind: "alert", name, dashboardId: body["dashboardId"] as string, widgetId: body["widgetId"] as string, config: cfgOf(cfg), schedule: sch.value, timezone: "UTC", enabled,
        recipients: ch.recipients, webhookIds: ch.webhookIds, nextRun: (now) => now, // the first check is at the next tick: there is no silent baseline
      });
      return reply.code(201).send(view(deps, await findJob(deps, "alert", id)));
    },
  });

  route("/api/v1/alerts/:id", {
    GET: async (req) => view(deps, await findJobFor(deps, req, "alert", (req.params as { id: string }).id)),
    PATCH: async (req) => {
      const r = await findJobFor(deps, req, "alert", (req.params as { id: string }).id);
      const body = bodyObject(req.body, KEYS, []);
      const issues: Issue[] = [];
      if (body["dashboardId"] !== undefined) issues.push({ path: "/dashboardId", message: "Cannot be changed." });
      if (Object.keys(body).length === 0) issues.push({ path: "", message: "Give at least one field." });
      const was = configOf(r);
      const cfg = readSettings(body, was, issues);
      const name = body["name"] === undefined ? r.name : readName(body["name"], issues);
      const enabled = body["enabled"] === undefined ? r.enabled : readEnabled(body["enabled"], issues);
      const sch = body["schedule"] === undefined ? undefined : parseAlertSchedule(body["schedule"], deps.config.jobs.minPeriodMinutes);
      if (sch && !sch.ok) issues.push(...sch.issues);
      if (body["widgetId"] !== undefined && typeof body["widgetId"] !== "string") issues.push({ path: "/widgetId", message: "Must be a widget id." });
      const ch = await readChannels(deps, body, { recipients: r.recipients, webhookIds: r.webhook_ids ?? [] }, issues);
      if (issues.length > 0) throw invalid(issues);
      const widgetId = (body["widgetId"] as string | undefined) ?? (r.widget_id as string);
      if (body["widgetId"] !== undefined || body["measure"] !== undefined || body["point"] !== undefined) await checkWidget(deps, req, r.dashboard_id, widgetId, cfg);
      if (ch.refusal) throw ch.refusal;

      const fields: string[] = [];
      const set: Record<string, unknown> = {};
      const note = (field: string, col: string, v: unknown): void => {
        fields.push(field);
        set[col] = v;
      };
      if (name !== r.name) note("name", "name", name);
      if (widgetId !== r.widget_id) note("widgetId", "widget_id", widgetId);
      const reset = !same(cfg.condition, was.condition) || widgetId !== r.widget_id || cfg.measure !== was.measure || cfg.point !== was.point;
      if (!same(cfg.condition, was.condition)) fields.push("condition");
      if (cfg.measure !== was.measure) fields.push("measure");
      if (cfg.point !== was.point) fields.push("point");
      for (const k of ["forChecks", "cooldownMinutes", "renotifyMinutes", "onNoData"] as const) if (cfg[k] !== was[k]) fields.push(k);
      if (!same(cfgOf(cfg), cfgOf(was))) set["config"] = cfgOf(cfg);
      const schedChanged = sch?.ok === true && !same(sch.value, r.schedule);
      if (schedChanged && sch?.ok) note("schedule", "schedule", sch.value);
      if (enabled !== r.enabled) {
        fields.push("enabled");
        set["enabled"] = enabled;
        set["disabled_reason"] = enabled ? null : "manual";
      }
      if (ch.recipientsGiven && !same(ch.recipients, r.recipients)) note("recipients", "recipients", ch.recipients);
      const webhooksChanged = ch.webhooksGiven && !same([...ch.webhookIds].sort(), r.webhook_ids ?? []);
      if (webhooksChanged) fields.push("webhookIds");
      if (fields.length === 0) {
        // an admin PATCH is a takeover even when nothing else changes (the creator, groups and role are restamped)
        if (req.actor?.role === "admin") await updateJob(deps, req, r, { fields, set: {}, reset: false });
        return view(deps, req.actor?.role === "admin" ? await findJob(deps, "alert", r.id) : r);
      }
      const interval = (sch?.ok ? sch.value : (r.schedule as { everyMinutes: number })).everyMinutes;
      const change: Change = {
        fields, set, reset, ...(webhooksChanged ? { webhookIds: ch.webhookIds } : {}),
        // a changed schedule, or a resumed job, is scheduled from the present moment: pausing creates no misfire
        ...(schedChanged || (enabled && !r.enabled) ? { nextRun: (now: number) => nextIntervalSlot(r.anchor_ms, interval, now) } : {}),
      };
      await updateJob(deps, req, r, change);
      return view(deps, await findJob(deps, "alert", r.id));
    },
    DELETE: async (req, reply) => {
      await deleteJob(deps, req, await findJobFor(deps, req, "alert", (req.params as { id: string }).id));
      return reply.code(204).send();
    },
  });

  route("/api/v1/alerts/:id/runs", {
    GET: async (req) =>
      listRuns(deps, req, "alert", (req.params as { id: string }).id, req.query, (o) => ({
        value: typeof o["value"] === "number" ? o["value"] : null, conditionMet: typeof o["met"] === "boolean" ? o["met"] : null,
        stateBefore: o["stateBefore"] ?? null, stateAfter: o["stateAfter"] ?? null, suppressed: o["suppressed"] ?? null,
      })),
  });

  /** One check, as the scheduler makes it, and nothing written but the manual run. A 429 of the run slots or the source budget passes through. */
  const check = async (req: FastifyRequest, test: boolean) => {
    const r = await findJob(deps, "alert", (req.params as { id: string }).id);
    // the caller's own row, not the scheduler's loader (design 8): a hidden dashboard is alert_not_found, and the run is the caller's own `jobActor` run
    const dash = await dashboardOfJob(deps, req, r);
    if (test) await refuseLostCreator(deps, r, dash);
    const cfg = parseAlertConfig(r.config);
    if (!cfg) throw new ApiError(500, "internal_error");
    const reading = await readAlert({ ...jobDeps, loadDashboard: async () => dash }, toJobRow(r), cfg, abortOnClose(req));
    if (reading.type === "failed" && reading.rejection) throw reading.rejection;
    return { r, cfg, reading, dash };
  };

  route("/api/v1/alerts/:id/run", {
    POST: async (req) => {
      const { r, reading } = await check(req, false);
      const status = reading.type === "checked" ? "ok" : reading.type === "no_data" ? "no_data" : "error";
      const errorClass = reading.type === "failed" ? reading.errorClass : undefined;
      await recordManualRun(deps, r, {
        status, errorClass, traceId: req.traceId, outcome: reading.type === "checked" ? { value: reading.value, met: reading.met } : {},
        ...(reading.type !== "failed" ? { dashboardVersion: reading.version } : {}),
      });
      return {
        status, value: reading.type === "checked" ? reading.value : null, formatted: reading.type === "checked" ? reading.formatted : null,
        conditionMet: reading.type === "checked" ? reading.met : false, ...(errorClass ? { errorClass } : {}),
      };
    },
  });

  route("/api/v1/alerts/:id/test", {
    POST: async (req) => {
      const { r, cfg, reading, dash } = await check(req, true);
      const title = dash.title;
      const item = reading.type === "checked" ? { title: reading.title, status: "ok" as const, value: reading.value, formatted: reading.formatted, ...(reading.bucket ? { bucket: reading.bucket } : {}) }
        : reading.type === "no_data" ? { title: reading.title, status: "no_data" as const, value: null, formatted: "" } : unavailableItem(r.name, reading.errorClass);
      const event: Notice["event"] = reading.type === "checked" ? (reading.met ? "alert.triggered" : "alert.recovered") : "alert.error";
      const notice = noticeOf(event, toJobRow(r), cfg, { id: r.dashboard_id, title: reading.type === "checked" || reading.type === "no_data" ? reading.dashboardTitle : title }, [item], r.state, r.state, true);
      return { results: await sendTest(deps, req, r, notice) };
    },
  });
}
