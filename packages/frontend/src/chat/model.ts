import type { Dashboard, ChatMessageView, Selection } from "../types.js";
import { defaultHeight, defaultWidths, layoutRows, toLayout, type Row } from "@paneloom/catalog/rows";
import { storedAssumptions } from "@paneloom/catalog/reading";
import { titleOf } from "../canvas/index.js";
import { ApiError } from "../api.js";
import { CHAT_FAILED, CHAT_WIDGET_GONE, MODEL_KEY_REFUSED, MODEL_PROVIDER_DOWN, MODEL_RATE_LIMITED, REMOTE_NOT_ALLOWED, errorText, modelFailure, modelRefused } from "../messages.js";
import type { ChatChangeRow } from "@paneloom/design-system";

// ---- what the browser remembers: the panel's collapse. Storage can be blocked or full: every access is guarded, and the page works without it.
export const COLLAPSED_KEY = "paneloom.chat.collapsed";
/** The id of the source a draft's first request last stored a dashboard on: the default source of the next draft (a default only, the list stays in natural order). */
export const NEW_DASHBOARD_SOURCE_KEY = "paneloom.newDashboard.source";

export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // blocked or full: the choice lasts until the page is left
  }
}

/**
 * A draft's typed title and unsent message, kept in this tab's memory only: a module variable, so nothing reaches browser storage, the URL or the server, and a
 * reload empties it. The next draft takes them; the first request stored clears them.
 */
export const carried = { title: "", text: "" };

/** A dashboard with no widget: what `#/dashboards/new` stores. The catalog's version, which the frontend may not import as a value (a test keeps them equal). */
export const emptyDashboard = (title: string): Dashboard => ({ version: 2, title, widgets: [] });

/**
 * The source a draft starts on when none was named: the one remembered in this browser (while the list has it), else the most recently added (latest `createdAt`, ties
 * by id). "" when the list is empty.
 */
export function defaultSource(list: readonly { id: string; createdAt: string }[], remembered: string | null): string {
  if (remembered && list.some((s) => s.id === remembered)) return remembered;
  const latest = [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
  return latest?.id ?? "";
}

// ---- the sheet under 1024 px and the inspector rule
/** The panel is a sheet (opened by a button) below this window width. */
export const SHEET_BELOW = 1024;
export const PANEL_WIDTH = 340;
export const STRIP_WIDTH = 48;
export const INSPECTOR_WIDTH = 400;
/** The inspector moves the canvas aside only while the canvas keeps at least this width; otherwise it floats over it. */
export const CANVAS_MIN = 600;
/** The page keeps `space-6` (24 px) on each side of the canvas, and the canvas is at most 1400 px wide with them (`.screen--canvas`). */
const SCREEN_MAX = 1400;
const SCREEN_PADDING = 48;

/**
 * The window width from which the inspector may sit beside the canvas (`push`): the canvas, which is the window minus the panel (340 px, 48 px collapsed,
 * nothing for a sheet) up to the page's maximum, minus the page's padding, must still be at least CANVAS_MIN wide after the inspector's 400 px.
 * Narrower, the inspector floats (`overlay`) and the canvas does not shrink for it.
 */
export function pushFrom(panelWidth: number): number {
  const needed = Math.min(SCREEN_MAX, CANVAS_MIN + INSPECTOR_WIDTH + SCREEN_PADDING);
  return panelWidth + needed;
}

// ---- how a turn fails (ask-ai-panel-states): one function from the cause to the message, whether Retry can help and whether the message links to Settings
export type Failure = { message: string; retry: boolean; settingsLink?: boolean };

/**
 * A `failed` answer: `code` is the model's code, none (or an unknown one) for an answer that was not valid. `status` is the provider's HTTP status for `provider_http_error`
 * (the API sends it). Setup and account causes (a refused key, a missing model, a bad setting, another provider status) have no Retry; a provider limit, an outage and a bad
 * provider answer do. A `provider_http_error` with no status keeps the invalid-answer text. A cut-off answer, a request that is too big and a remote model that is not allowed have no Retry.
 */
export function modelFailureOf(code: string | undefined, status?: number): Failure {
  if (code === "remote_not_allowed") return { message: REMOTE_NOT_ALLOWED, retry: false, settingsLink: true };
  if (code === "provider_http_error" && typeof status === "number") {
    if (status === 401 || status === 403) return { message: MODEL_KEY_REFUSED, retry: false };
    if (status === 429) return { message: MODEL_RATE_LIMITED, retry: true };
    if (status >= 500 && status <= 599) return { message: MODEL_PROVIDER_DOWN, retry: true };
    return { message: modelRefused(status), retry: false };
  }
  const message = (code !== undefined && Object.hasOwn(modelFailure, code) ? modelFailure[code] : undefined) ?? CHAT_FAILED;
  return { message, retry: code !== "answer_cut_off" && code !== "model_not_found" && code !== "invalid_config" && code !== "prompt_too_large" };
}

/** The send itself failed (an `ApiError`, or something unexpected). Retry helps for a dropped connection, a server error and an unreachable source; not for a widget that is gone, `source_error` or the other source errors (a hidden column, a rejected or too expensive query). `sources`: the source sentences of a draft's first request. */
export function requestFailureOf(e: unknown, sources: Record<string, string>): Failure {
  if (e instanceof ApiError && e.code === "widget_not_found") return { message: CHAT_WIDGET_GONE, retry: false };
  const retry = !(e instanceof ApiError) || e.status === 0 || e.code === "bad_response" || (e.status >= 500 && e.code !== "source_error") || e.code === "source_unreachable";
  return { message: errorText(e, sources), retry };
}

// ---- the conversation
const ACTION = { added: "added", replaced: "changed" } as const;

// the catalog component names; the Record type makes the compiler refuse a missing or extra one (the build keeps the catalog out of the browser bundle)
const COMPONENTS: Record<Dashboard["widgets"][number]["component"], true> = { KpiCard: true, LineChart: true, BarChart: true, DataTable: true, Filter: true };

/** The type of a row: the stored one, else the widget on the shown dashboard, else none. */
function typeOf(stored: unknown, id: string, dashboard?: Dashboard | null): string | undefined {
  return typeof stored === "string" && Object.hasOwn(COMPONENTS, stored) ? stored : dashboard?.widgets.find((w) => w.id === id)?.component;
}

const TYPE_NAME: Record<string, string> = { KpiCard: "KPI", LineChart: "Line chart", BarChart: "Bar chart", DataTable: "Table", Filter: "Filter" };

/** A row stored before titles were names may carry the widget id: show the live widget's name, else the type name, else the text as stored. */
function rowTitle(stored: string, id: string, type: string | undefined, dashboard?: Dashboard | null): string {
  if (stored !== id) return stored;
  const w = dashboard?.widgets.find((x) => x.id === id);
  return w ? titleOf(w) : ((type && TYPE_NAME[type]) ?? stored);
}

/**
 * What a row says about its widget on the shown dashboard: gone (the row is inert), and, while the canvas shows it as low confidence (`low`: it has a result), the model's
 * stored assumptions.
 */
function liveOf(id: string, dashboard?: Dashboard | null, low?: ReadonlySet<string>): Pick<ChatChangeRow, "inert" | "assumption"> {
  const w = dashboard?.widgets.find((x) => x.id === id);
  if (!w) return dashboard ? { inert: true } : {};
  const text = low?.has(id) ? storedAssumptions(w).join(" ") : "";
  return text ? { assumption: text } : {};
}

export function summaryRows(m: ChatMessageView, dashboard?: Dashboard | null, low?: ReadonlySet<string>): ChatChangeRow[] {
  return (m.detail?.changes ?? []).map((c) => {
    const type = typeOf(c.type, c.id, dashboard);
    return { id: c.id, title: rowTitle(c.title, c.id, type, dashboard), action: ACTION[c.action], ...(type && { type }), ...liveOf(c.id, dashboard, low) };
  });
}

/** The rows of a removal proposal, with the type filled as for the change rows. They have no action word until the removal is applied ("removed"). */
export function removalRows(m: ChatMessageView, dashboard: Dashboard | null | undefined, applied: boolean): ChatChangeRow[] {
  return (m.detail?.widgets ?? []).map((w) => {
    const type = typeOf(w.type, w.id, dashboard);
    return { id: w.id, title: rowTitle(w.title, w.id, type, dashboard), ...(applied && { action: "removed" }), ...(type && { type }), ...liveOf(w.id, dashboard) };
  });
}

/** A removal is applied once the server kept the version it stored, or (one applied before that was kept) none of its widgets is on the dashboard any more. */
export const removalDone = (m: ChatMessageView, dashboard: Dashboard | null | undefined): boolean =>
  m.version !== undefined || (!!dashboard && removalApplied((m.detail?.widgets ?? []).map((w) => w.id), dashboard));

/** `Revenue: /props/title, /query/limit` for each widget whose pinned fields were put back. */
export function restoredLines(m: ChatMessageView, titleOf: (id: string) => string): string[] {
  return (m.detail?.restored ?? []).map((r) => `${titleOf(r.widgetId)}: ${r.paths.join(", ")}`);
}

/** A removal that was proposed is applied once none of its widgets is on the dashboard any more. */
export const removalApplied = (ids: readonly string[], dashboard: Dashboard): boolean => !dashboard.widgets.some((w) => ids.includes(w.id));

/**
 * The dashboard without the widgets `ids`. A Filter that targeted only removed widgets goes with them (it would have nothing to filter and the catalog refuses a
 * target that is not there); one that targeted some keeps the others. The layout is in rows (chat-panel "One conversation builds and edits"): a row left empty
 * goes, a row that lost a widget takes the default widths and keeps its height when that is at least the default, the others stay; written with `toLayout`.
 */
export function withoutWidgets(dashboard: Dashboard, ids: readonly string[]): Dashboard {
  const gone = new Set(ids);
  const widgets = dashboard.widgets
    .filter((w) => !gone.has(w.id))
    .flatMap((w) => {
      if (w.component !== "Filter" || !w.props.targets) return [w];
      const targets = w.props.targets.filter((t) => !gone.has(t));
      if (targets.length === w.props.targets.length) return [w];
      return targets.length === 0 ? [] : [{ ...w, props: { ...w.props, targets } }];
    });
  type Card = Exclude<Dashboard["widgets"][number], { component: "Filter" }>;
  const cards = dashboard.widgets.filter((w): w is Card => w.component !== "Filter");
  const rows = layoutRows(cards).flatMap((r): Row<Card>[] => {
    const left = r.widgets.filter((w) => !gone.has(w.id));
    if (left.length === r.widgets.length) return [r];
    if (left.length === 0) return [];
    return [{ ids: left.map((w) => w.id), w: defaultWidths(left.map((w) => w.component)), h: Math.max(r.h, defaultHeight(left)), widgets: left }];
  });
  const by = new Map(toLayout(rows, widgets.filter((w) => w.component === "Filter")).map((w) => [w.id, w.layout]));
  return { ...dashboard, widgets: widgets.map((w) => ({ ...w, layout: by.get(w.id) ?? w.layout })) };
}

// ---- ideas under an answer about the data (chat-panel "Ideas under an answer about the data")
/** The closed, English-only list of phrases that make a request "a question about what data there is". A rule of the frontend: no model, no flag in the answer. */
const DATA_QUESTIONS = [
  "what data", "which data", "what tables", "which tables", "what columns", "which columns", "what fields", "which fields",
  "what is in the source", "whats in the source", "what does the source have", "what does this source have", "what data this source has",
  "what can i ask", "what can i build", "what can you show",
];

/** True when the words of `text` (case, punctuation and extra spaces ignored) hold one of the phrases. */
export function asksAboutData(text: string): boolean {
  const words = ` ${text.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  return DATA_QUESTIONS.some((q) => words.includes(` ${q} `));
}

/** The ideas to show: the source's suggestions without those the dashboard shows (a widget titled the same, ignoring case and spaces), in order, at most three. */
export function dataIdeas(suggestions: readonly { text: string }[], widgetTitles: readonly string[]): string[] {
  const norm = (t: string) => t.trim().toLowerCase();
  const shown = new Set(widgetTitles.map(norm));
  return suggestions.map((s) => s.text).filter((t) => !shown.has(norm(t))).slice(0, 3);
}

// ---- the tables looked at (chat-panel "The panel says which tables were looked at")
/** From this many tables an admin gets the hint about views. */
export const VIEWS_HINT_FROM = 50;
export const VIEWS_HINT = "Tip for admins: on a database this size, create views for the main questions and give Paneloom's read-only user access to those views only. Fewer, clearer tables give better answers. See “Large databases” in the Paneloom docs.";

/** The muted line under an answer, or null: no `selection`, or no table in it (a failed selection or a question). */
export function selectionLine(s: Selection | undefined): string | null {
  if (!s || s.tables.length === 0 || s.total < 2) return null;
  const n = s.tables.length;
  if (s.via === "order") return `Looked at the first ${n} of ${s.total} tables. Name the table you mean in your message.`;
  const shown = s.tables.slice(0, 3).join(", ");
  const names = n > 3 ? `${shown} and ${n - 3} more` : shown;
  return `Looked at ${n} of ${s.total} tables${s.via === "filter" ? ", matched by name" : ""}: ${names}. To use another table, name it in your message.`;
}
