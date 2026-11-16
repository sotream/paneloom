import { ApiError, type CopyTexts } from "../api.js";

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

const FILTERS = "Filters (chosen by the person viewing the dashboard, not part of the widgets): ";

/**
 * The text of a whole dashboard for another AI tool, from the texts of its widgets: the title, the opening line, the generation requests
 * and the filters once, then each widget, a failed one as a one-line note. `undefined` when no widget could be copied.
 * The filters are the ones the server applied (so a hidden column or a skipped filter never shows), as sentences, never rows.
 */
export function dashboardText(title: string, widgets: readonly WidgetCopy[]): string | undefined {
  const ok = widgets.flatMap((w) => ("texts" in w ? [w.texts.parts] : []));
  if (ok.length === 0) return undefined;
  const requests = [...new Set(ok.flatMap((p) => p.requests))];
  const filters = [...new Set(ok.flatMap((p) => p.filters))];
  const blocks = widgets.map((w) => {
    if (!("texts" in w)) return `Widget "${w.title}": could not be copied (${failureClass(w.error)})`;
    const { parts } = w.texts;
    // a filter that reached only some widgets is said where it applies
    const same = parts.filters.length === filters.length && filters.every((f) => parts.filters.includes(f));
    if (same) return parts.widget;
    const lines = parts.widget.split("\n");
    const at = lines.findIndex((l) => l.startsWith("Widget: ")) + 1;
    lines.splice(at, 0, parts.filters.length > 0 ? `Filters applied to this widget: ${parts.filters.join("; ")}` : "No dashboard filter applied to this widget");
    return lines.join("\n");
  });
  return [`Dashboard: ${title}`, "", ok[0]!.opening, "", ...requests, ...(requests.length > 0 ? [""] : []), filters.length > 0 ? FILTERS + filters.join("; ") : "No filters applied", "", blocks.join("\n\n---\n\n")].join("\n");
}
