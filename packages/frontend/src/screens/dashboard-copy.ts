import { ApiError, type CopyTexts } from "../api.js";
import type { RequestFilter } from "../types.js";

/** One widget's answer: its texts, or why it has none. */
export type WidgetCopy = { title: string; texts: CopyTexts } | { title: string; error: unknown };

/** A short class of the failure, never a message or a body (those may carry what the server said about a source). */
export function failureClass(e: unknown): string {
  if (!(e instanceof ApiError)) return "network error";
  if (e.status === 403 || e.status === 401) return "not allowed";
  if (e.status === 404) return "widget not found";
  if (e.status === 422) return "query rejected";
  if (e.status === 429) return "too many requests";
  return e.status >= 500 ? "server error" : "request refused";
}

/** The opening of the dashboard text (the per-widget text keeps the server's own line). */
export const DASHBOARD_OPENING = "Help me understand and check this dashboard. The query and schema of each widget are below; no data is included.";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** The filters the person chose as sentences, worded as the server words an applied one ("Plan is Pro"); the value only, never a row. */
export function chosenFilterTexts(chosen: readonly RequestFilter[], labelOf: (filterId: string) => string): string[] {
  return chosen.map(({ filterId, value }) => {
    const label = labelOf(filterId);
    if (value === null) return `${label} has no value`;
    if (typeof value === "string") return `${label} is ${value}`;
    if (Array.isArray(value)) return `${label} is one of ${value.join(", ")}`;
    return value.from !== undefined && value.to !== undefined ? `${label} is from ${dayText(value.from)} to ${dayText(value.to)}` : value.from !== undefined ? `${label} is from ${dayText(value.from)}` : `${label} is until ${dayText(value.to ?? "")}`;
  });
}

const FILTERS = "Filters (chosen by the person viewing the dashboard, not part of the widgets): ";

/**
 * The text of a whole dashboard for another AI tool, from the texts of its widgets: the title, the dashboard's opening line, the generation requests
 * and the filters once, then Source and Schema once when every widget shares them (else in each widget), then each widget, a failed one as a one-line note. `undefined` when no widget could be copied.
 * The filters are the ones the server applied (so a hidden column or a skipped filter never shows), as sentences, never rows.
 */
export function dashboardText(title: string, widgets: readonly WidgetCopy[], chosen: readonly string[] = []): string | undefined {
  const ok = widgets.flatMap((w) => ("texts" in w ? [w.texts.parts] : []));
  if (ok.length === 0) return undefined;
  const requests = [...new Set(ok.flatMap((p) => p.requests))];
  const filters = [...new Set(ok.flatMap((p) => p.filters))];
  // Source and Schema once when every widget shares them; otherwise each widget keeps its own
  const shared = ok.every((p) => p.source === ok[0]!.source && p.schema === ok[0]!.schema) ? ok[0]! : undefined;
  const tailOf = (p: { source: string; schema: string }) => `\n\nSource: ${p.source}\n\nSchema:${p.schema === "" ? "" : `\n${p.schema}`}`;
  const body = (p: { widget: string; source: string; schema: string }) => (shared && p.widget.endsWith(tailOf(p)) ? p.widget.slice(0, -tailOf(p).length) : p.widget);
  const blocks = widgets.map((w) => {
    if (!("texts" in w)) return `Widget "${w.title}": could not be copied (${failureClass(w.error)})`;
    const { parts } = w.texts;
    // a filter that reached only some widgets is said where it applies
    const same = parts.filters.length === filters.length && filters.every((f) => parts.filters.includes(f));
    if (same) return body(parts);
    const lines = body(parts).split("\n");
    const at = lines.findIndex((l) => l.startsWith("Widget: ")) + 1;
    lines.splice(at, 0, parts.filters.length > 0 ? `Filters applied to this widget: ${parts.filters.join("; ")}` : "No dashboard filter applied to this widget");
    return lines.join("\n");
  });
  const filterLine = filters.length > 0 ? FILTERS + filters.join("; ") : chosen.length > 0 ? `Filters chosen but not applied to any widget: ${chosen.join("; ")}` : "No filters applied";
  const once = shared ? ["", tailOf(shared).trimStart()] : [];
  return [`Dashboard: ${title}`, "", DASHBOARD_OPENING, "", ...requests, ...(requests.length > 0 ? [""] : []), filterLine, ...once, "", blocks.join("\n\n---\n\n")].join("\n");
}
