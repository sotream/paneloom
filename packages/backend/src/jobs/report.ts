import type { Widget } from "@paneloom/catalog";
import { formatReading, readingNumber } from "@paneloom/catalog";
import { buildNotice, timeBucketOf, type Notice, type NoticeItem } from "../notify/notice.js";
import type { ApiError } from "../api/util.js";
import type { AlertDeps } from "./alert.js";
import type { JobRow } from "./lease-types.js";
import { deliveriesFor, unavailableItem } from "./outbox.js";
import { retryInSlot } from "./policy.js";
import type { RunClass } from "./run-widget.js";
import type { FireOutcome, JobHandler } from "./runner.js";

export const MAX_CARDS = 12;
/** A report fire stops starting new queries after this long and marks the rest `unavailable (timeout)`. */
export const REPORT_DEADLINE_MS = 300_000;

export type ReportDeps = Omit<AlertDeps, "metrics"> & { deadlineMs?: number };

type Card = Extract<Widget, { component: "KpiCard" }>;
export type ReportLine = { item: NoticeItem; errorClass?: RunClass; rejection?: ApiError };

/** The selected cards: the listed ids in the order given (a missing or changed one is a `widget_gone` line), or every KpiCard in layout order (row, then column), at most 12. */
export function selectCards(widgets: readonly Widget[], ids: readonly string[] | undefined): { id: string; card?: Card }[] {
  if (ids !== undefined) return ids.slice(0, MAX_CARDS).map((id) => ({ id, card: widgets.find((w): w is Card => w.id === id && w.component === "KpiCard") }));
  return widgets
    .filter((w): w is Card => w.component === "KpiCard")
    .sort((a, b) => a.layout.row - b.layout.row || a.layout.col - b.layout.col)
    .slice(0, MAX_CARDS)
    .map((card) => ({ id: card.id, card }));
}

/** Runs the cards one after the other (as a fire and a "run now" both do); changes nothing. `{ error }` is a report with nothing to run. */
export async function readReport(deps: ReportDeps, row: JobRow, signal: AbortSignal): Promise<{ lines: ReportLine[]; dashboard: { id: string; title: string }; version: number } | { error: RunClass }> {
  let dash;
  try {
    dash = await deps.loadDashboard(row.dashboardId);
  } catch {
    return { error: "widget_gone" };
  }
  const ids = (row.config as { widgetIds?: unknown } | null)?.widgetIds;
  const picked = selectCards(dash.document.widgets, Array.isArray(ids) ? ids.filter((i): i is string => typeof i === "string") : undefined);
  if (picked.length === 0) return { error: "no_widgets" };
  const t0 = performance.now();
  const lines: ReportLine[] = [];
  for (const { card } of picked) {
    if (!card) {
      lines.push({ item: unavailableItem("Card", "widget_gone"), errorClass: "widget_gone" });
      continue;
    }
    const title = card.props.title;
    if (signal.aborted || performance.now() - t0 > (deps.deadlineMs ?? REPORT_DEADLINE_MS)) {
      lines.push({ item: unavailableItem(title, "timeout"), errorClass: "timeout" });
      continue;
    }
    const ran = await deps.run(row.id, "report", card, dash, signal);
    if (!ran.ok) {
      lines.push({ item: unavailableItem(title, ran.errorClass), errorClass: ran.errorClass, ...(ran.rejection ? { rejection: ran.rejection } : {}) });
      continue;
    }
    const reading = readingNumber(card, ran.result);
    if (!reading.ok) lines.push({ item: unavailableItem(title, reading.reason), errorClass: reading.reason });
    else if (reading.value === null) lines.push({ item: { title, status: "no_data", value: null, formatted: "" } });
    else {
      const formatted = formatReading(reading.value, card.props.format ?? "number", { decimals: card.props.decimals, unit: card.props.unit, currency: ran.currency });
      const day = reading.bucket !== undefined && /^\d{4}-\d{2}-\d{2}/.test(reading.bucket) ? reading.bucket.slice(0, 10) : undefined;
      const unit = day === undefined ? undefined : timeBucketOf(card.query);
      lines.push({ item: { title, status: "ok", value: reading.value, formatted, ...(day !== undefined && { bucket: day }), ...(unit !== undefined && { timeBucket: unit }) } });
    }
  }
  return { lines, dashboard: { id: dash.id, title: dash.title }, version: dash.current_version };
}

export const reportNotice = (row: JobRow, dashboard: { id: string; title: string }, items: NoticeItem[], test = false): Notice =>
  buildNotice({ event: "report", job: { id: row.id, kind: "report", name: row.name }, dashboard, items, test });

export function createReportHandler(deps: ReportDeps): JobHandler {
  return {
    async fire(row, ctx): Promise<FireOutcome> {
      const r = await readReport(deps, row, ctx.signal);
      if ("error" in r) return { type: "failed", errorClass: r.error };
      const bad = r.lines.filter((l) => l.item.status === "unavailable");
      const first = r.lines.find((l) => l.errorClass !== undefined)?.errorClass;
      // a transient failure of a card re-runs the whole report, up to three attempts in all; the last attempt keeps what it has
      if (first !== undefined && (bad.length === r.lines.length || retryInSlot(ctx.attempt, first).retry)) return { type: "failed", errorClass: first };
      const notice = reportNotice(row, r.dashboard, r.lines.map((l) => l.item));
      const counts = { ok: r.lines.filter((l) => l.item.status === "ok").length, no_data: r.lines.filter((l) => l.item.status === "no_data").length, unavailable: bad.length };
      return {
        type: "done",
        status: bad.length > 0 ? "partial" : "ok",
        // the job's state is `ok` again after a fire that sent
        alert: { state: { ...row.alertState, state: "ok" }, notice: null },
        deliveries: deliveriesFor(row, await deps.destinations(row.id), "report"),
        dashboardVersion: r.version,
        outcome: { ...counts, notice },
      };
    },
    /** Every line failed (or nothing could run): nothing is sent, the state is `error` until a later fire sends. */
    failed: (row) => ({ alert: { state: { ...row.alertState, state: "error" }, notice: null } }),
  };
}
