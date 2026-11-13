/** The value a KPI card shows, and the exact text of it when the money rule shortened it. Pure: no React, no DOM. */
import type { Widget } from "@paneloom/catalog";
import { exactCurrency, formatValue, type NumberFormat } from "../charts/format.js";
import type { RunResult } from "../types.js";

/** The row a KPI card shows: the last one, in time order (oldest first) when the query has a time bucket. */
export function kpiRows(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): Record<string, unknown>[] {
  const timeAlias = widget.query.dimensions.find((d) => d.bucket)?.alias;
  return timeAlias ? [...result.rows].sort((a, b) => String(a[timeAlias] ?? "").localeCompare(String(b[timeAlias] ?? ""))) : result.rows;
}

/**
 * The KPI value as text, and `exact` (the currency with its own fraction digits) only when the shown text is shorter than it: a
 * currency value with no unit and no `decimals`, shown without cents because it is 1,000 or more.
 */
export function kpiValue(widget: Extract<Widget, { component: "KpiCard" }>, result: RunResult): { value: string; exact?: string } {
  const col = result.columns.find((c) => c.kind === "measure") ?? result.columns[0];
  const last = kpiRows(widget, result).at(-1);
  if (!col || !last) return { value: "–" };
  const p = widget.props;
  const format = (p.format as NumberFormat | undefined) ?? "number";
  const v = last[col.alias];
  const value = formatValue(v, format, { decimals: p.decimals, unit: p.unit, currency: result.currency, fraction: "auto" });
  const exact = format === "currency" && p.unit === undefined && p.decimals === undefined ? exactCurrency(v, result.currency) : undefined;
  return exact !== undefined && exact !== value ? { value, exact } : { value };
}
