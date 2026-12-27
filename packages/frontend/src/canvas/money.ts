/** The value a KPI card shows, and the exact text of it when the money rule shortened it. Pure: no React, no DOM. */
import type { Widget } from "@paneloom/catalog";
import { exactCurrency, formatValue, type NumberFormat } from "../charts/format.js";
import type { RunResult } from "../types.js";
import { xLabel } from "./line-model.js";

/**
 * What a KPI card compares. Without a date range: its last time bucket and the one before it. Under a date range with both ends (`result.comparison`): the measure
 * over the whole range (the one row of a card with no bucket, or the run's `total` for a card with one) against the previous period of the same length;
 * with no previous value, nothing to compare (the delta reads "No comparison"). A bucketed card whose total could not be read keeps its last bucket and compares nothing.
 */
export function kpiCompare(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult, values: (number | null | undefined)[]): { current: number | undefined; previous: number | undefined } {
  const c = result.comparison;
  const at = (i: number) => values[i] ?? undefined;
  if (!c) return { current: at(values.length - 1), previous: values.length >= 2 ? at(values.length - 2) : undefined };
  const bucketed = widget.query.dimensions.some((d) => d.bucket !== undefined);
  const current = bucketed ? (typeof c.total === "number" ? c.total : at(values.length - 1)) : at(values.length - 1);
  let previous = typeof c.previous.value === "number" && (!bucketed || typeof c.total === "number") ? c.previous.value : undefined;
  // nothing in either period is nothing to compare, not a change of 0
  if (previous === 0 && (current === 0 || current === undefined)) previous = undefined;
  return { current, previous };
}

/** The row a KPI card shows: the last one, in time order (oldest first) when the query has a time bucket. */
export function kpiRows(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): Record<string, unknown>[] {
  const timeAlias = widget.query.dimensions.find((d) => d.bucket)?.alias;
  return timeAlias ? [...result.rows].sort((a, b) => String(a[timeAlias] ?? "").localeCompare(String(b[timeAlias] ?? ""))) : result.rows;
}

/** Whether a KPI card with a time bucket ends in a partial bucket and has no date range with both ends (that one compares the range with the previous period, which is like for like). */
export const kpiPartialLast = (widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): boolean =>
  result.comparison === undefined && result.partialBuckets?.last === true && widget.query.dimensions.some((d) => d.bucket !== undefined);

/** How many rows at the end of a KPI card's series are partial (0 for none). */
export const kpiPartialTail = (widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): number =>
  kpiPartialLast(widget, result) ? (result.partialBuckets?.lastCount ?? 1) : 0;

/**
 * The rows a KPI card reads its value and its change from: `kpiRows` without the trailing partial buckets (never a partial period against a full one). When no
 * bucket is complete the earliest one stays: its value, with nothing to compare. The sparkline keeps every row.
 */
export function kpiComplete(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): Record<string, unknown>[] {
  const rows = kpiRows(widget, result);
  const tail = kpiPartialTail(widget, result);
  return tail > 0 ? rows.slice(0, Math.max(1, rows.length - tail)) : rows;
}

/** "vs Sep": the bucket the change is against, named only when a partial last bucket was left out of the comparison (else the card has no label of its own). */
export function kpiComparisonLabel(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): string | undefined {
  const dim = widget.query.dimensions.find((d) => d.bucket !== undefined);
  const rows = kpiComplete(widget, result);
  if (!dim || !kpiPartialLast(widget, result) || rows.length < 2) return undefined;
  const iso = rows[rows.length - 2]![dim.alias];
  return typeof iso === "string" ? `vs ${xLabel(iso, dim.bucket, false)}` : undefined;
}

/**
 * The KPI value as text, and `exact` (the currency with its own fraction digits) only when the shown text is shorter than it: a
 * currency value with no unit and no `decimals`, shown without cents because it is 1,000 or more.
 */
export function kpiValue(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): { value: string; exact?: string } {
  const col = result.columns.find((c) => c.kind === "measure") ?? result.columns[0];
  const last = kpiComplete(widget, result).at(-1);
  if (!col || !last) return { value: "–" };
  const p = widget.props;
  const format = (p.format as NumberFormat | undefined) ?? "number";
  // under a date range a card with a time bucket shows the measure over the whole range, not its last bucket
  const total = result.comparison?.total;
  const v = typeof total === "number" ? total : last[col.alias];
  const value = formatValue(v, format, { decimals: p.decimals, unit: p.unit, currency: result.currency, fraction: "auto" });
  const exact = format === "currency" && p.unit === undefined && p.decimals === undefined ? exactCurrency(v, result.currency) : undefined;
  return exact !== undefined && exact !== value ? { value, exact } : { value };
}

/**
 * The KPI value in its short form ("$184.3K", "1.3M"), for a card too narrow for the full text; undefined when it has none (a percent, a value under 1,000, a text).
 * The currency follows the same precedence as `formatValue`: the widget's `unit`, else the source's code, else the plain number.
 */
export function kpiShort(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): string | undefined {
  const col = result.columns.find((c) => c.kind === "measure") ?? result.columns[0];
  const last = kpiComplete(widget, result).at(-1);
  const p = widget.props;
  const format = (p.format as NumberFormat | undefined) ?? "number";
  if (!col || !last || format === "percent") return undefined;
  const total = result.comparison?.total;
  const n = Number(typeof total === "number" ? total : last[col.alias]);
  if (!Number.isFinite(n) || Math.abs(n) < 1000) return undefined;
  const opts: Intl.NumberFormatOptions = { notation: "compact", maximumFractionDigits: 1 };
  try {
    if (format === "currency" && !p.unit && result.currency) return new Intl.NumberFormat("en-US", { ...opts, style: "currency", currency: result.currency }).format(n);
    const short = new Intl.NumberFormat("en-US", opts).format(n);
    if (p.unit) return format === "currency" ? `${p.unit} ${short}` : `${short} ${p.unit}`;
    return short;
  } catch {
    return undefined;
  }
}
