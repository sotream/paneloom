/** The notes under a widget that come from the run result's data facts. Pure: no React, no DOM. */
import type { Widget } from "@paneloom/catalog";
import type { KpiNote } from "@paneloom/design-system";
import { conditionText, humanColumn, inSentence } from "@paneloom/catalog/describe-query";
import { cleaningFilters, labelOfField } from "@paneloom/catalog/reading";
import { leftOutNote, missingNote, nonPositiveNote, notCountedNote, partialNote, repeatsNote } from "../messages.js";
import type { RunResult } from "../types.js";
import { shortDate } from "./line-model.js";
import { kpiPartialTail } from "./money.js";
import { unusualNotes } from "./unusual-notes.js";

/** At most two fields are named; the rest are left out. */
const MAX_FIELDS = 2;

/** The name of a field in a note: the widget's stored label, else the column's name as a word of a sentence; a joined "table.field" is named by its field. */
function labelOf(widget: Widget, name: string): string {
  const field = name.slice(name.lastIndexOf(".") + 1);
  return labelOfField(widget, field) ?? inSentence(humanColumn(field));
}

/** "54 rows with a negative amount left out", one per cleaning filter that left rows out. */
export function leftOutNotes(widget: Widget, result: RunResult): string[] {
  return (result.leftOut ?? []).filter((l) => l.count > 0).map((l) => leftOutNote(l.count, labelOf(widget, l.field), l.zeroToo));
}

const DATE = /^\d{4}-\d{2}-\d{2}/;
/** A year after the current one is never left out: "3 Mar" would read as the next one. */
const later = (d: string) => Number(d.slice(0, 4)) > new Date().getFullYear();
/** Short dates of a fact, with the year when they, or the dates `seen` beside them, are of two years. */
function shortDates({ from, until }: { from?: string | undefined; until?: string | undefined }, seen: readonly (string | undefined)[] = []) {
  const years = new Set([from, until, ...seen].filter((d) => d !== undefined).map((d) => d.slice(0, 4)));
  const date = (d: string | undefined) => (d === undefined ? undefined : shortDate(d, years.size > 1 || later(d)));
  return { from: date(from), until: date(until) };
}

/** "948 of 3,044 rows are not counted · data until 31 Aug · only rows where vat included is false": what the filters nobody asked for leave out. A date the partial note says is not said twice. */
export function notCountedNotes(widget: Widget, result: RunResult): string[] {
  const n = result.notCounted;
  if (!n) return [];
  const q = widget.query;
  const cleaning = cleaningFilters(q);
  // the conditions that were counted: not a cleaning one, nor the period a dashboard date filter took the place of
  const replaced = (f: (typeof q.filters)[number]) =>
    (f.table === undefined || f.table === q.table) && ["between", "gt", "gte", "lt", "lte"].includes(f.op) && "value" in f && DATE.test(String([f.value].flat()[0])) && (result.dashboardFilters?.applied ?? []).some((a) => a.field === f.field);
  const conditions = (widget.unasked ?? []).flatMap((i) => q.filters[i] ?? []).filter((f) => !cleaning.includes(f) && !replaced(f));
  const partial = partialBucketsNote(widget, result) === undefined ? undefined : result.partialBuckets;
  const own = (d: string | undefined, said: string | undefined) => (d === said ? undefined : d);
  const dates = shortDates({ from: own(n.from, partial?.first ? partial.from : undefined), until: own(n.until, partial?.last ? partial.until : undefined) }, [n.from, n.until, result.partialBuckets?.from, result.partialBuckets?.until]);
  return [notCountedNote(n.rows, n.total, dates, conditions.map((f) => conditionText(q, f)))];
}

/** "1,100 of 1,500 rows have no Amount, $", one per field that has missing values. */
export function missingNotes(widget: Widget, result: RunResult): string[] {
  return (result.missing ?? []).filter((m) => m.missing > 0).slice(0, MAX_FIELDS).map((m) => missingNote(m.missing, m.total, labelOf(widget, m.field), m.days?.map((d) => shortDate(d, later(d)))));
}

/** "The first and last months may be partial" for a line chart; nothing for another widget or when no edge is cut. */
export function partialBucketsNote(widget: Widget, result: RunResult): string | undefined {
  // a KPI card shows the last complete bucket; it says so only when its one bucket is the partial one
  if (widget.component === "KpiCard") {
    const bucket = widget.query.dimensions.find((d) => d.bucket !== undefined)?.bucket;
    const until = result.partialBuckets?.until;
    return result.rows.length > 0 && result.rows.length <= kpiPartialTail(widget, result) && bucket !== undefined ? `Partial ${bucket}${until ? ` · data until ${shortDate(until)}` : ""}` : undefined;
  }
  if (widget.component !== "LineChart" || !result.partialBuckets) return undefined;
  const bucket = widget.query.dimensions.find((d) => d.bucket !== undefined)?.bucket;
  if (bucket === undefined) return undefined;
  return partialNote(bucket, result.partialBuckets, shortDates(result.partialBuckets));
}

/** Repeats, one per column. */
export function repeatsNotes(result: RunResult): string[] {
  return (result.repeats ?? []).map((r) => repeatsNote(r.column, r.rows, r.distinct));
}

/** The rows of an avg or sum field that are 0 or less. */
export function nonPositiveNotes(widget: Widget, result: RunResult): string[] {
  const n = result.nonPositive;
  return n && n.count > 0 ? [nonPositiveNote(n.count, labelOf(widget, n.field), n.negativeOnly)] : [];
}

/** At most two data-quality notes per widget, the left-out ones first; then for an avg non-positive, missing, repeats (its nulls are left out of the average, its 0-or-less rows skew it); otherwise missing, repeats, non-positive. */
const MAX_QUALITY = 2;

/** The data-quality notes that are not about rows left out, in order. */
function otherQualityNotes(widget: Widget, result: RunResult): string[] {
  const [missing, repeats, bad] = [missingNotes(widget, result), repeatsNotes(result), nonPositiveNotes(widget, result)];
  return result.nonPositive?.negativeOnly === false ? [...bad, ...missing, ...repeats] : [...missing, ...repeats, ...bad];
}

/**
 * Every note of a KPI card in one list, without a limit: rows left out (one group), low confidence with its `reason`, the partial period, unusual rows,
 * then the other data-quality notes. The card shows the first and keeps the rest in a popover.
 */
export function kpiNotes(widget: Widget, result: RunResult, reason?: string): KpiNote[] {
  const unusual = unusualNotes(widget, result);
  const excluded = (_: string, i: number) => result.unusual![i]!.leftOut === true;
  const partial = partialBucketsNote(widget, result);
  return [
    ...[...notCountedNotes(widget, result), ...leftOutNotes(widget, result), ...unusual.filter(excluded)].map((text) => ({ text, leftOut: true })),
    ...(reason !== undefined ? [{ text: reason, lowConfidence: true }] : []),
    ...(partial ? [partial] : []),
    ...unusual.filter((n, i) => !excluded(n, i)),
    ...otherQualityNotes(widget, result),
  ];
}

/** Every note of a widget, in the order they are shown: the rows not counted, the partial-buckets note, the unusual rows, then up to two data-quality notes. */
export function dataNotes(widget: Widget, result: RunResult): string[] {
  const partial = partialBucketsNote(widget, result);
  const quality = [...leftOutNotes(widget, result), ...otherQualityNotes(widget, result)].slice(0, MAX_QUALITY);
  return [...notCountedNotes(widget, result), ...(partial ? [partial] : []), ...unusualNotes(widget, result), ...quality];
}
