/** The notes under a widget that come from the run result's data facts. Pure: no React, no DOM. */
import type { Widget } from "@paneloom/catalog";
import { tableNoun } from "@paneloom/catalog/describe-query";
import { missingNote, partialNote } from "../messages.js";
import type { RunResult } from "../types.js";

/** At most two fields are named; the rest are left out. */
const MAX_FIELDS = 2;

/** "1,100 of 1,500 leads have no amount", one per field that has missing values. */
export function missingNotes(widget: Widget, result: RunResult): string[] {
  return (result.missing ?? []).filter((m) => m.missing > 0).slice(0, MAX_FIELDS).map((m) => missingNote(m.missing, m.total, tableNoun(widget.query.table), m.field));
}

/** "The first and last months may be partial" for a line chart; nothing for another widget or when no edge is cut. */
export function partialBucketsNote(widget: Widget, result: RunResult): string | undefined {
  if (widget.component !== "LineChart" || !result.partialBuckets) return undefined;
  const bucket = widget.query.dimensions.find((d) => d.bucket !== undefined)?.bucket;
  return bucket === undefined ? undefined : partialNote(bucket, result.partialBuckets);
}

/** Every note of a widget, in the order they are shown. A KPI card shows only the first (its `note` is one line). */
export function dataNotes(widget: Widget, result: RunResult): string[] {
  const partial = partialBucketsNote(widget, result);
  const all = [...(partial ? [partial] : []), ...missingNotes(widget, result)];
  return widget.component === "KpiCard" ? all.slice(0, 1) : all;
}
