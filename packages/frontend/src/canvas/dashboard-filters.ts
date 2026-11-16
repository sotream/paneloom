/** Dashboard filters on the client: what the person chose, what is sent to the server, and what the answers say. Pure. */
import { COLUMN_TYPE_TEXT, NOT_FILTERED_REASON, notFilteredBy } from "../messages.js";
import type { Widget } from "@paneloom/catalog";
import type { DashboardFilters, RequestFilter } from "../types.js";
import { isBlank } from "../charts/format.js";

type FilterWidget = Extract<Widget, { component: "Filter" }>;

/** What a control holds: a select's value ("" is All), a multiselect's values, a date range's two dates ("" is open) and, when a preset made them, its id (the check follows it; it is never sent). */
export type FilterValue = string | string[] | { from: string; to: string; preset?: string };

/** The select option for the rows that have no value; sent as `null`. Never offered by a multiselect. */
export const BLANK = "\u0001no-value";

/** The server's limits (a value past them is a 400 for every widget, so the client never sends it). */
export const MAX_VALUES = 50;
export const MAX_VALUE_LENGTH = 200;

export type { RequestFilter };
export type ActiveFilter = RequestFilter & { label: string; targets?: string[] };

const sendable = (v: string) => v.length <= MAX_VALUE_LENGTH && !v.includes("\u0000");

/** The filters with a value, in the order of the Filter widgets: only the id and the value go to the server, never a column. */
export function activeFilters(filterWidgets: readonly FilterWidget[], choices: Readonly<Record<string, FilterValue>>): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  for (const w of filterWidgets) {
    const v = choices[w.id];
    const base = { filterId: w.id, label: w.props.label, ...(w.props.targets && { targets: w.props.targets }) };
    if (v === undefined) continue;
    if (w.props.control === "select") {
      if (v === BLANK) out.push({ ...base, value: null });
      else if (typeof v === "string" && v !== "" && sendable(v)) out.push({ ...base, value: v });
    } else if (w.props.control === "multiselect") {
      const values = Array.isArray(v) ? v.filter((x) => x !== BLANK && sendable(x)).slice(0, MAX_VALUES) : [];
      if (values.length > 0) out.push({ ...base, value: values });
    } else if (typeof v === "object" && !Array.isArray(v)) {
      const from = v.from || undefined;
      const to = v.to || undefined;
      // a range the wrong way round (while the second date is still being typed) is not sent: the server would refuse every run
      if ((from || to) && !(from && to && from > to)) out.push({ ...base, value: { ...(from && { from }), ...(to && { to }) } });
    }
  }
  return out;
}

/** The body filters of a run or a copy: the id and the value only. */
export const requestFilters = (active: readonly ActiveFilter[]): RequestFilter[] => active.map(({ filterId, value }) => ({ filterId, value }));

/** The options of a Filter widget's control, from its own result: the distinct text values, and for a select the no-value option when a row has none. */
export function filterOptions(rows: readonly Record<string, unknown>[], alias: string, control: string): { values: string[]; blank: Set<string> } {
  const values = [...new Set(rows.filter((r) => !isBlank(r[alias])).map((r) => String(r[alias])))].filter(sendable);
  const hasNull = rows.some((r) => r[alias] === null || r[alias] === undefined);
  return control === "select" && hasNull ? { values: [...values, BLANK], blank: new Set([BLANK]) } : { values, blank: new Set() };
}

/** Skipped for a reason that does not depend on the value: such a widget is not re-run when the value changes. */
const STRUCTURAL = new Set(["column_not_in_table", "column_hidden"]);
export const structuralSkips = (info: DashboardFilters | undefined): Set<string> => new Set((info?.skipped ?? []).filter((s) => STRUCTURAL.has(s.reason)).map((s) => s.filterId));

/** The filters a widget is run with for the purpose of deciding whether to run it again: the ones that target it and are not known to skip it. */
export function relevantFilters(widgetId: string, isFilterWidget: boolean, active: readonly ActiveFilter[], skips: ReadonlySet<string>): ActiveFilter[] {
  if (isFilterWidget) return [];
  return active.filter((f) => (!f.targets || f.targets.includes(widgetId)) && !skips.has(f.filterId));
}

/**
 * The header note of a widget: the chosen filters its last result says were not applied (not a target is not one: the author left the widget out),
 * "Not filtered by Stage, Owner", and one tooltip line for each with its reason. Undefined when there is none.
 */
export function filterNote(info: DashboardFilters | undefined, active: readonly ActiveFilter[]): { text: string; reasons: string[] } | undefined {
  const rows = (info?.skipped ?? []).flatMap((s) => {
    const f = active.find((a) => a.filterId === s.filterId);
    return f && s.reason !== "not_a_target" ? [{ s, f, reason: s.reason }] : [];
  });
  if (rows.length === 0) return undefined;
  const kind = (v: ActiveFilter["value"]) => (v !== null && typeof v === "object" && !Array.isArray(v) ? "a date range" : "a list");
  return {
    text: notFilteredBy(rows.map((r) => r.f.label)),
    reasons: rows.map(({ s, f, reason }) =>
      reason === "type_mismatch"
        ? NOT_FILTERED_REASON.type_mismatch(f.label, s.columnType && s.columnType !== "other" ? COLUMN_TYPE_TEXT[s.columnType] : undefined, kind(f.value))
        : NOT_FILTERED_REASON[reason](f.label),
    ),
  };
}
