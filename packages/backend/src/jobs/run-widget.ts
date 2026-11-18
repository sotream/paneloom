import { randomBytes } from "node:crypto";
import type { Widget } from "@paneloom/catalog";
import { executeWidget, type ExecuteCaller } from "../api/execute-widget.js";
import type { ApiDeps } from "../api/context.js";
import type { Authorized } from "../api/grants.js";
import type { DashboardRow } from "../api/store.js";
import type { Actor } from "../auth/roles.js";
import { ApiError } from "../api/util.js";
import type { JobKind } from "./lease-types.js";

/** The service actor of a job (spec: `job:<id>`, role viewer): its audit rows, run slots and logs carry this id. */
export const jobActor = (jobId: string): Actor => ({ id: `job:${jobId}`, kind: "job", role: "viewer", label: "scheduler" });

/** The error classes of a fire (spec job-scheduler, scheduled-reports): fixed words, never a message. */
export type RunClass =
  | "source_unreachable" | "query_timeout" | "budget_exceeded" | "busy" | "column_hidden" | "query_rejected" | "query_too_expensive"
  | "widget_gone" | "not_alertable" | "not_reportable" | "measure_gone" | "not_numeric" | "truncated" | "no_widgets" | "no_data" | "timeout" | "internal";

type Result = { columns: { alias: string; kind: string; type: string }[]; rows: Record<string, unknown>[]; truncated?: boolean };
export type WidgetRun =
  | { ok: true; result: Result; widget: Widget; currency: string | null }
  | { ok: false; errorClass: RunClass; /** A 429 of the run slots or the source budget, for a route to pass through. */ rejection?: ApiError };

/** An `executeWidget` failure as a class: the hidden-column refusal arrives as `query_rejected` with its data code in the sentence. */
export function classOf(err: unknown): RunClass {
  if (!(err instanceof ApiError)) return "internal";
  switch (err.code) {
    case "source_unreachable": case "query_timeout": case "budget_exceeded": case "query_too_expensive": return err.code;
    case "rate_limited": return "busy";
    case "query_rejected": return /\(column_hidden\)/.test(err.message) ? "column_hidden" : "query_rejected";
    default: return "internal";
  }
}

export type WidgetRunner = (jobId: string, kind: JobKind, widget: Widget, dashboard: Authorized<DashboardRow>, signal: AbortSignal) => Promise<WidgetRun>;

/** Runs one stored widget as the job's service actor through `executeWidget`: no dashboard filter, no extras; every check of a person's run applies. */
export const createWidgetRunner = (deps: ApiDeps): WidgetRunner => async (jobId, kind, widget, dashboard, signal) => {
  const caller: ExecuteCaller = {
    traceId: randomBytes(16).toString("hex"),
    actor: jobActor(jobId),
    onAbort: (cb) => (signal.aborted ? cb() : signal.addEventListener("abort", cb, { once: true })),
  };
  try {
    const done = await executeWidget(deps, caller, dashboard, widget, [], { kind, extras: false });
    return { ok: true, result: done.result as Result, widget, currency: done.source.currency };
  } catch (err) {
    return { ok: false, errorClass: classOf(err), ...(err instanceof ApiError && err.status === 429 ? { rejection: err } : {}) };
  }
};
