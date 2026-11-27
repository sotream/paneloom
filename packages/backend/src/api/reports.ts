import type { FastifyInstance, FastifyRequest } from "fastify";
import { createJobDeps } from "../jobs/handlers.js";
import { readReport, reportNotice, selectCards } from "../jobs/report.js";
import { nextReportSlot, parseReportSchedule, type ReportSchedule } from "../jobs/schedule.js";
import { renderText } from "../notify/render-text.js";
import type { ApiDeps } from "./context.js";
import { abortOnClose, baseView, createJob, dashboardOfJob, findJobFor, refuseLostCreator, deleteJob, findJob, iso, listJobs, listRuns, readChannels, readEnabled, readName, recordManualRun, same, sendTest, toJobRow, updateJob, widgetsOf, type Change, type JobDb } from "./jobs.js";
import type { Route } from "./sources.js";
import { findDashboard } from "./store.js";
import { ApiError, bodyObject, invalid, type Issue } from "./util.js";

const KEYS = ["name", "dashboardId", "widgetIds", "schedule", "timezone", "recipients", "webhookIds", "enabled"];
const STATES = ["ok", "error"];

const widgetIdsOf = (r: JobDb): string[] | null => {
  const v = r.config["widgetIds"];
  return Array.isArray(v) ? (v as string[]) : null;
};

const view = (deps: ApiDeps, r: JobDb) => {
  const b = baseView(deps, r);
  return {
    id: b.id, name: b.name, enabled: b.enabled, disabledReason: b.disabledReason, dashboardId: b.dashboardId, widgetIds: widgetIdsOf(r), schedule: r.schedule, timezone: r.timezone,
    recipients: b.recipients, webhookIds: b.webhookIds, state: b.state, stateSince: b.stateSince, lastRunAt: iso(r.last_checked_at), lastStatus: r.last_status,
    lastErrorClass: b.lastErrorClass, nextRunAt: b.nextRunAt, createdBy: b.createdBy, createdAt: b.createdAt, updatedAt: b.updatedAt, warnings: b.warnings,
    dashboardTitle: r.dashboard_title, cards: selectCards(widgetsOf(r), widgetIdsOf(r) ?? undefined).filter((c) => c.card).length, lastRun: lastRunOf(r),
    misfireGraceMinutes: deps.config.jobs.misfireGraceMinutes,
  };
};

const count = (v: unknown): number => (typeof v === "number" ? v : 0);
/** The newest scheduled run (alerts-ui): its counts of cards when it read any, `missed` when the misfire rule skipped its slot. */
function lastRunOf(r: JobDb) {
  const l = r.last_run;
  if (!l) return null;
  const o = l.outcome ?? {};
  return {
    status: l.status, scheduledFor: new Date(l.scheduledFor).toISOString(), finishedAt: l.finishedAt === null ? null : new Date(l.finishedAt).toISOString(),
    cards: typeof o["ok"] === "number" ? { ok: count(o["ok"]), noData: count(o["no_data"]), unavailable: count(o["unavailable"]) } : null,
    skipReason: o["reason"] === "missed" ? ("missed" as const) : null,
  };
}

/** `widgetIds`: distinct ids, at most 12, each a KPI card of the dashboard's current version (`422 not_reportable` otherwise). */
function checkCards(ids: unknown, issues: Issue[]): string[] | null | undefined {
  if (ids === undefined) return undefined;
  if (ids === null) return null;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 12 || ids.some((v, i) => typeof v !== "string" || ids.indexOf(v) !== i)) {
    issues.push({ path: "/widgetIds", message: "Must be 1 to 12 distinct widget ids." });
    return undefined;
  }
  return ids as string[];
}
async function requireCards(deps: ApiDeps, req: FastifyRequest, dashboardId: string, ids: string[] | null | undefined): Promise<void> {
  // design 19: the access lookup comes before the card checks
  const d = await findDashboard(deps.pool, dashboardId, { actor: req.actor, need: "edit" });
  if (!ids) return;
  const picked = selectCards(d.document.widgets, ids);
  if (picked.some((p) => !p.card)) throw new ApiError(422, "not_reportable", "Only KPI cards of the dashboard can be in a report.", { path: `/widgetIds/${picked.findIndex((p) => !p.card)}` });
}

export function reportRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const jobDeps = createJobDeps(deps);

  route("/api/v1/reports", {
    GET: async (req) => {
      const { rows, next } = await listJobs(deps, req.actor, "report", req.query, STATES);
      return { reports: rows.map((r) => view(deps, r)), next };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, KEYS, ["name", "dashboardId", "schedule", "timezone"]);
      const issues: Issue[] = [];
      const name = readName(body["name"], issues);
      const enabled = body["enabled"] === undefined ? true : readEnabled(body["enabled"], issues);
      const sch = parseReportSchedule(body["schedule"], body["timezone"]);
      if (!sch.ok) issues.push(...sch.issues);
      if (typeof body["dashboardId"] !== "string") issues.push({ path: "/dashboardId", message: "Must be a dashboard id." });
      const ids = checkCards(body["widgetIds"], issues);
      const ch = await readChannels(deps, body, undefined, issues);
      if (issues.length > 0 || !sch.ok) throw invalid(issues);
      await requireCards(deps, req, body["dashboardId"] as string, ids);
      if (ch.refusal) throw ch.refusal;
      const { schedule, timezone } = sch.value;
      const id = await createJob(deps, req, {
        kind: "report", name, dashboardId: body["dashboardId"] as string, widgetId: null, config: ids ? { widgetIds: ids } : {}, schedule, timezone, enabled,
        recipients: ch.recipients, webhookIds: ch.webhookIds, nextRun: (now) => nextReportSlot(schedule, timezone, now) ?? now,
      });
      return reply.code(201).send(view(deps, await findJob(deps, "report", id)));
    },
  });

  route("/api/v1/reports/:id", {
    GET: async (req) => view(deps, await findJobFor(deps, req, "report", (req.params as { id: string }).id)),
    PATCH: async (req) => {
      const r = await findJobFor(deps, req, "report", (req.params as { id: string }).id);
      const body = bodyObject(req.body, KEYS, []);
      const issues: Issue[] = [];
      if (body["dashboardId"] !== undefined) issues.push({ path: "/dashboardId", message: "Cannot be changed." });
      if (Object.keys(body).length === 0) issues.push({ path: "", message: "Give at least one field." });
      const name = body["name"] === undefined ? r.name : readName(body["name"], issues);
      const enabled = body["enabled"] === undefined ? r.enabled : readEnabled(body["enabled"], issues);
      const scheduleGiven = body["schedule"] !== undefined || body["timezone"] !== undefined;
      const sch = scheduleGiven ? parseReportSchedule(body["schedule"] ?? r.schedule, body["timezone"] ?? r.timezone) : undefined;
      if (sch && !sch.ok) issues.push(...sch.issues);
      const ids = checkCards(body["widgetIds"], issues);
      const ch = await readChannels(deps, body, { recipients: r.recipients, webhookIds: r.webhook_ids ?? [] }, issues);
      if (issues.length > 0) throw invalid(issues);
      if (ids) await requireCards(deps, req, r.dashboard_id, ids);
      if (ch.refusal) throw ch.refusal;

      const fields: string[] = [];
      const set: Record<string, unknown> = {};
      const note = (field: string, col: string, v: unknown): void => {
        fields.push(field);
        set[col] = v;
      };
      if (name !== r.name) note("name", "name", name);
      if (ids !== undefined && !same(ids, widgetIdsOf(r))) note("widgetIds", "config", ids ? { widgetIds: ids } : {});
      const next = sch?.ok ? sch.value : { schedule: r.schedule as ReportSchedule, timezone: r.timezone };
      const schedChanged = !same(next.schedule, r.schedule) || next.timezone !== r.timezone;
      if (!same(next.schedule, r.schedule)) note("schedule", "schedule", next.schedule);
      if (next.timezone !== r.timezone) note("timezone", "timezone", next.timezone);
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
        return view(deps, req.actor?.role === "admin" ? await findJob(deps, "report", r.id) : r);
      }
      const change: Change = {
        fields, set, reset: false, ...(webhooksChanged ? { webhookIds: ch.webhookIds } : {}),
        ...(schedChanged || (enabled && !r.enabled) ? { nextRun: (now: number) => nextReportSlot(next.schedule, next.timezone, now) ?? now } : {}),
      };
      await updateJob(deps, req, r, change);
      return view(deps, await findJob(deps, "report", r.id));
    },
    DELETE: async (req, reply) => {
      await deleteJob(deps, req, await findJobFor(deps, req, "report", (req.params as { id: string }).id));
      return reply.code(204).send();
    },
  });

  route("/api/v1/reports/:id/runs", {
    GET: async (req) =>
      listRuns(deps, req, "report", (req.params as { id: string }).id, req.query, (o) => {
        const items = (o["notice"] as { items?: { title: string; status: string; formatted: string; bucket?: string }[] } | undefined)?.items;
        return { items: items?.map((i) => ({ title: i.title, status: i.status, formatted: i.formatted, ...(i.bucket ? { bucket: i.bucket } : {}) })) ?? null };
      }),
  });

  /** The cards run once, as the scheduler does; a 429 of the run slots or the source budget passes through. */
  const read = async (req: FastifyRequest, test: boolean) => {
    const r = await findJob(deps, "report", (req.params as { id: string }).id);
    // the caller's own row, not the scheduler's loader (design 8): a hidden dashboard is report_not_found
    const dash = await dashboardOfJob(deps, req, r);
    if (test) await refuseLostCreator(deps, r, dash);
    const row = toJobRow(r);
    const out = await readReport({ ...jobDeps, loadDashboard: async () => dash }, row, abortOnClose(req));
    if (!("error" in out)) {
      const rejected = out.lines.find((l) => l.rejection);
      if (rejected?.rejection) throw rejected.rejection;
    }
    return { r, row, out };
  };

  route("/api/v1/reports/:id/run", {
    POST: async (req) => {
      const { r, row, out } = await read(req, false);
      if ("error" in out) {
        await recordManualRun(deps, r, { status: "error", errorClass: out.error, outcome: {}, traceId: req.traceId });
        return { status: "error", items: [], subject: null, text: null, errorClass: out.error };
      }
      const items = out.lines.map((l) => l.item);
      const bad = out.lines.filter((l) => l.item.status === "unavailable");
      const status = bad.length === out.lines.length ? "error" : bad.length > 0 ? "partial" : "ok";
      const errorClass = status === "error" ? out.lines.find((l) => l.errorClass)?.errorClass : undefined;
      const msg = renderText(reportNotice(row, out.dashboard, items), { at: new Date(), ...(deps.config.publicUrl ? { publicUrl: deps.config.publicUrl } : {}) });
      await recordManualRun(deps, r, { status, errorClass, dashboardVersion: out.version, traceId: req.traceId, outcome: { ok: items.filter((i) => i.status === "ok").length, no_data: items.filter((i) => i.status === "no_data").length, unavailable: bad.length, notice: reportNotice(row, out.dashboard, items) } });
      return {
        status, items: items.map((i) => ({ title: i.title, status: i.status, formatted: i.formatted, ...(i.bucket ? { bucket: i.bucket } : {}), ...(i.class ? { class: i.class } : {}) })),
        subject: msg.ok ? msg.subject : null, text: msg.ok ? msg.text : null, ...(errorClass ? { errorClass } : {}),
      };
    },
  });

  route("/api/v1/reports/:id/test", {
    POST: async (req) => {
      const { r, row, out } = await read(req, true);
      const dashboard = "error" in out ? { id: r.dashboard_id, title: "Dashboard" } : out.dashboard;
      const items = "error" in out ? [] : out.lines.map((l) => l.item);
      return { results: await sendTest(deps, req, r, reportNotice(row, dashboard, items, true)) };
    },
  });
}
