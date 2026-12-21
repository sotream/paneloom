/** The notes under a widget that come from the run result's data facts. Pure: no React, no DOM. */
import type { Widget } from "@paneloom/catalog";
import { humanColumn, tableNoun } from "@paneloom/catalog/describe-query";
import { labelOfField } from "@paneloom/catalog/reading";
import { missingNote, nonPositiveNote, partialNote, repeatsNote } from "../messages.js";
import type { RunResult } from "../types.js";
import { shortDate } from "./line-model.js";
import { kpiPartialLast } from "./money.js";

/** At most two fields are named; the rest are left out. */
const MAX_FIELDS = 2;

/** "1,100 of 1,500 rows have no Amount, $", one per field that has missing values; the label is the widget's stored one, else `humanColumn` of the field. A KPI's title is free text, not a column name: it always uses `humanColumn`. */
export function missingNotes(widget: Widget, result: RunResult): string[] {
  const label = (field: string) => (widget.component === "KpiCard" ? undefined : labelOfField(widget, field)) ?? humanColumn(field);
  return (result.missing ?? []).filter((m) => m.missing > 0).slice(0, MAX_FIELDS).map((m) => missingNote(m.missing, m.total, label(m.field)));
}

/** "The first and last months may be partial" for a line chart; nothing for another widget or when no edge is cut. */
export function partialBucketsNote(widget: Widget, result: RunResult): string | undefined {
  // a KPI card shows the last complete bucket; it says so only when its one bucket is the partial one
  if (widget.component === "KpiCard") {
    const bucket = widget.query.dimensions.find((d) => d.bucket !== undefined)?.bucket;
    const until = result.partialBuckets?.until;
    return kpiPartialLast(widget, result) && result.rows.length === 1 && bucket !== undefined ? `Partial ${bucket}${until ? ` · data until ${shortDate(until)}` : ""}` : undefined;
  }
  if (widget.component !== "LineChart" || !result.partialBuckets) return undefined;
  const bucket = widget.query.dimensions.find((d) => d.bucket !== undefined)?.bucket;
  if (bucket === undefined) return undefined;
  const { from, until } = result.partialBuckets;
  const years = new Set([from, until].filter((d): d is string => d !== undefined).map((d) => d.slice(0, 4)));
  const date = (d: string | undefined) => (d === undefined ? undefined : shortDate(d, years.size > 1));
  return partialNote(bucket, result.partialBuckets, { from: date(from), until: date(until) });
}

/** Repeats, one per column. */
export function repeatsNotes(result: RunResult): string[] {
  return (result.repeats ?? []).map((r) => repeatsNote(r.column, r.rows, r.distinct));
}

/** The rows of an avg or sum field that are 0 or less. */
export function nonPositiveNotes(widget: Widget, result: RunResult): string[] {
  const n = result.nonPositive;
  return n && n.count > 0 ? [nonPositiveNote(n.count, tableNoun(widget.query.table), n.field, n.negativeOnly)] : [];
}

/** At most two data-quality notes per widget: for an avg non-positive, missing, repeats (its nulls are left out of the average, its 0-or-less rows skew it); otherwise missing, repeats, non-positive. */
const MAX_QUALITY = 2;

/** Every note of a widget, in the order they are shown: the partial-buckets note, then up to two data-quality notes. A KPI card shows only the first (its `note` is one line). */
export function dataNotes(widget: Widget, result: RunResult): string[] {
  const partial = partialBucketsNote(widget, result);
  const [missing, repeats, bad] = [missingNotes(widget, result), repeatsNotes(result), nonPositiveNotes(widget, result)];
  const quality = (result.nonPositive?.negativeOnly === false ? [...bad, ...missing, ...repeats] : [...missing, ...repeats, ...bad]).slice(0, MAX_QUALITY);
  const all = [...(partial ? [partial] : []), ...quality];
  return widget.component === "KpiCard" ? all.slice(0, 1) : all;
}
