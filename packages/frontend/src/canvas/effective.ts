import type { Widget } from "@paneloom/catalog";
import { periodFilterIndexes } from "@paneloom/catalog/describe-query";
import type { RunResult } from "../types.js";

/**
 * The widget as the run saw it, for what is read off its query on screen (the period in the inspector and the empty state, the query details): a date filter
 * that replaced the widget's period has its range in `dashboardFilters.applied[].period`, and the stored period is swapped for it. The stored widget is not
 * touched. With no such range the widget itself is returned.
 */
export function withAppliedPeriod(widget: Widget, result: RunResult | undefined): Widget {
  const period = result?.dashboardFilters?.applied.find((a) => a.period)?.period;
  if (!period) return widget;
  const replaced = { field: period.field, op: "between" as const, value: [period.from, period.to] as [string, string] };
  const at = periodFilterIndexes(widget.query, true);
  const filters = at.length > 0 ? widget.query.filters.flatMap((f, k) => (k === at[0] ? [replaced] : at.includes(k) ? [] : [f])) : [...widget.query.filters, replaced];
  return { ...widget, query: { ...widget.query, filters } } as Widget;
}
