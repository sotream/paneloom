import { periodFilterIndex, type Widget } from "@paneloom/catalog";
import { isHiddenColumn, type Schema } from "@paneloom/data";
import { ApiError, type Issue } from "./util.js";

type FilterWidget = Extract<Widget, { component: "Filter" }>;
type Query = Widget["query"];
type Bound = Query["filters"][number];

export const MAX_FILTERS = 24;
export const MAX_VALUES = 50;
export const MAX_VALUE_LENGTH = 200;

export type FilterValue = { control: "select"; value: string | null } | { control: "multiselect"; values: string[] } | { control: "date_range"; from?: string; to?: string };
export type ParsedFilter = { widget: FilterWidget; value: FilterValue };
export type SkipReason = "not_a_target" | "column_not_in_table" | "column_hidden" | "type_mismatch";
/** `period`: a date range that replaced the widget's own period (the range that ran and its column, ISO days). */
export type AppliedFilter = { filterId: string; field: string; text: string; period?: { field: string; from: string; to: string } };
export type DashboardFilters = { applied: AppliedFilter[]; skipped: { filterId: string; reason: SkipReason; columnType?: ColumnType }[] };
/** The type of the widget's column, named for a `type_mismatch` (a timestamp is a date; `other` when the source has no logical type for it). */
export type ColumnType = "text" | "number" | "boolean" | "date" | "other";

const invalidFilters = (issues: Issue[]) => new ApiError(400, "invalid_filters", "The filters are not valid.", { issues });
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const goodString = (v: unknown): v is string => typeof v === "string" && v.length <= MAX_VALUE_LENGTH && !v.includes("\u0000");
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const goodDate = (v: unknown): v is string => typeof v === "string" && ISO.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/**
 * The filters of a run or copy request body, validated against the Filter widgets of the stored dashboard. Only the id of a Filter widget and a value
 * are taken from the client; an empty value (an empty string, an empty array, a range with no bound) is dropped. Any problem is a 400 with the issues.
 */
export function parseFilters(body: unknown, widgets: readonly Widget[]): ParsedFilter[] {
  if (body === undefined || body === null) return [];
  if (!isRecord(body)) throw invalidFilters([{ path: "", message: "The body must be a JSON object." }]);
  const issues: Issue[] = [];
  for (const k of Object.keys(body)) if (k !== "filters") issues.push({ path: `/${k}`, message: "Unknown key." });
  const list = body["filters"];
  if (list === undefined) {
    if (issues.length > 0) throw invalidFilters(issues);
    return [];
  }
  if (!Array.isArray(list) || list.length > MAX_FILTERS) {
    throw invalidFilters([...issues, { path: "/filters", message: `Must be an array of at most ${MAX_FILTERS} filters.` }]);
  }
  const out: ParsedFilter[] = [];
  const seen = new Set<string>();
  list.forEach((entry, i) => {
    const at = `/filters/${i}`;
    if (!isRecord(entry)) return void issues.push({ path: at, message: "Must be an object { filterId, value }." });
    for (const k of Object.keys(entry)) if (k !== "filterId" && k !== "value") issues.push({ path: `${at}/${k}`, message: "Unknown key." });
    const id = entry["filterId"];
    const widget = typeof id === "string" ? widgets.find((w): w is FilterWidget => w.component === "Filter" && w.id === id) : undefined;
    if (!widget) return void issues.push({ path: `${at}/filterId`, message: "Not a Filter widget of this dashboard." });
    if (seen.has(widget.id)) return void issues.push({ path: `${at}/filterId`, message: "Given twice." });
    seen.add(widget.id);
    const v = entry["value"];
    const here = `${at}/value`;
    const control = widget.props.control;
    if (control === "select") {
      if (v === null) out.push({ widget, value: { control, value: null } });
      else if (typeof v === "string" && v === "") return;
      else if (goodString(v)) out.push({ widget, value: { control, value: v } });
      else issues.push({ path: here, message: `Must be a string of at most ${MAX_VALUE_LENGTH} characters, or null for no value.` });
    } else if (control === "multiselect") {
      if (Array.isArray(v) && v.length === 0) return;
      if (Array.isArray(v) && v.length <= MAX_VALUES && v.every(goodString)) out.push({ widget, value: { control, values: v as string[] } });
      else issues.push({ path: here, message: `Must be an array of 1 to ${MAX_VALUES} strings of at most ${MAX_VALUE_LENGTH} characters.` });
    } else {
      if (!isRecord(v) || Object.keys(v).some((k) => k !== "from" && k !== "to")) return void issues.push({ path: here, message: "Must be { from?, to? } with ISO dates." });
      const from = v["from"];
      const to = v["to"];
      if (from !== undefined && !goodDate(from)) return void issues.push({ path: `${here}/from`, message: "Must be an ISO date (YYYY-MM-DD)." });
      if (to !== undefined && !goodDate(to)) return void issues.push({ path: `${here}/to`, message: "Must be an ISO date (YYYY-MM-DD)." });
      if (from === undefined && to === undefined) return;
      if (from !== undefined && to !== undefined && from > to) return void issues.push({ path: here, message: "`from` must not be after `to`." });
      out.push({ widget, value: { control, ...(from !== undefined && { from }), ...(to !== undefined && { to }) } });
    }
  });
  if (issues.length > 0) throw invalidFilters(issues);
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** "Plan is Pro", "Plan is one of Pro, Team", "Plan has no value", "Created is from 1 Jan 2026 to 26 Mar 2026". */
export function filterText(label: string, v: FilterValue): string {
  if (v.control === "select") return v.value === null ? `${label} has no value` : `${label} is ${v.value}`;
  if (v.control === "multiselect") return `${label} is one of ${v.values.join(", ")}`;
  if (v.from !== undefined && v.to !== undefined) return `${label} is from ${dayText(v.from)} to ${dayText(v.to)}`;
  return v.from !== undefined ? `${label} is from ${dayText(v.from)}` : `${label} is until ${dayText(v.to!)}`;
}

/** The bound condition for a column of this logical type, or undefined when the value does not fit it. */
function bound(field: string, type: string, v: FilterValue): Bound | undefined {
  if (v.control === "select" && v.value === null) return { field, op: "is_null" };
  if (v.control === "date_range") {
    if (type !== "date" && type !== "timestamp") return undefined;
    if (v.from !== undefined && v.to !== undefined) return { field, op: "between", value: [v.from, v.to] };
    return v.from !== undefined ? { field, op: "gte", value: v.from } : { field, op: "lte", value: v.to! };
  }
  const convert = (s: string): string | number | boolean | undefined => {
    if (type === "text") return s;
    if (type === "number") return s.trim() !== "" && Number.isFinite(Number(s)) ? Number(s) : undefined;
    if (type === "boolean") return s === "true" ? true : s === "false" ? false : undefined;
    return undefined;
  };
  if (v.control === "select") {
    const c = convert(v.value!);
    return c === undefined ? undefined : { field, op: "eq", value: c };
  }
  const all = v.values.map(convert);
  return all.every((c) => c !== undefined) ? { field, op: "in", value: all as (string | number | boolean)[] } : undefined;
}

/**
 * The query a widget runs with the dashboard filters: the stored query plus one bound filter for each applicable filter, and what was applied or
 * skipped (the first reason that holds: not a target, the column is not in the widget's table, the column is hidden, the value does not fit the type).
 * The stored widget is not changed. A Filter widget takes none.
 */
export function applyFilters(widget: Widget, filters: readonly ParsedFilter[], schema: Schema, hidden: readonly string[]): { query: Query; result: DashboardFilters | undefined; dateRange?: { field: string; from: string; to: string } } {
  // a Filter widget's own run (its options) takes no dashboard filter and reports none
  if (filters.length === 0 || widget.component === "Filter") return { query: widget.query, result: undefined };
  const result: DashboardFilters = { applied: [], skipped: [] };
  const extra: Bound[] = [];
  let kept = widget.query.filters;
  let dateRange: { field: string; from: string; to: string } | undefined;
  const table = schema.tables.find((t) => t.name === widget.query.table);
  for (const f of filters) {
    const id = f.widget.id;
    const skip = (reason: SkipReason, columnType?: ColumnType) => void result.skipped.push({ filterId: id, reason, ...(columnType && { columnType }) });
    const targets = f.widget.props.targets;
    const field = f.widget.query.dimensions[0]?.field ?? "";
    // a date range replaces the widget's own period: it is applied on the widget's period column, and the period leaves the query
    const pi = f.value.control === "date_range" ? periodFilterIndex({ ...widget.query, filters: kept }, true) : -1;
    const periodFilter = pi >= 0 ? kept[pi] : undefined;
    const column = table?.columns.find((c) => c.name === (periodFilter ? periodFilter.field : field));
    if (targets && !targets.includes(widget.id)) { skip("not_a_target"); continue; }
    if (!table || !column) { skip("column_not_in_table"); continue; }
    if (isHiddenColumn(table.name, column.name, hidden)) { skip("column_hidden"); continue; }
    const b = bound(column.name, column.type, f.value);
    if (!b) { skip("type_mismatch", column.type === "timestamp" ? "date" : column.type); continue; }
    if (periodFilter) kept = kept.filter((_, i) => i !== pi);
    extra.push(b);
    const v = f.value;
    const range = v.control === "date_range" && v.from !== undefined && v.to !== undefined ? { field: column.name, from: v.from, to: v.to } : undefined;
    if (range && dateRange === undefined) dateRange = range;
    result.applied.push({ filterId: id, field: column.name, text: filterText(f.widget.props.label, f.value), ...(periodFilter && range && { period: range }) });
  }
  const query = extra.length > 0 ? { ...widget.query, filters: [...kept, ...extra] } : widget.query;
  return { query, result, ...(dateRange && { dateRange }) };
}
