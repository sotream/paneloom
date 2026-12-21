/**
 * The mapping from a bar chart or table widget and its rows to the props of the design-system components
 * and the text of their notes. Pure: no React, no DOM.
 */
import type { Widget } from "@paneloom/catalog";
import { foldOther, measureColumns, sortRows, visibleBarCount, visibleRowCount, type BarChartRow, type CellValue, type MergedMarkerProps, type Priority, type RowSource, type Sort, type TableColumn } from "@paneloom/design-system";
import { naturalSort } from "./value-order.js";
import { isMidnightUtc, formatTimestamp, isTimestamp, timestampMs } from "@paneloom/catalog/date-format";
import { categoryText, formatCell, formatCompact, formatValue, hasFraction, isBlank, type NumberFormat } from "../charts/format.js";
import { noCategory } from "../messages.js";
import { chartColumnLabel, chartDimensionText } from "./line-model.js";
import type { RunResult } from "../types.js";

type Row = Record<string, unknown>;
type Of<C extends Widget["component"]> = Extract<Widget, { component: C }>;

/** How many categories a bar chart shows when the widget sets no `top`. */
export const DEFAULT_TOP = 7;

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const missing = (v: unknown) => v === null || v === undefined || v === "";
const grouped = (n: number) => n.toLocaleString("en-US");

/** A note: what was done, and the label of its one action when there is more to show. */
export type Note = { summary: string; actionLabel?: string };

export type BarModel = { rows: BarChartRow[]; note?: Note };

/** The marker of a value a merge rule made: given the text a widget shows for a value of the dimension (or text column) `alias`, the data of its popover, or undefined. */
export type MergedLookup = (alias: string, text: string) => MergedMarkerProps | undefined;

/** One format for a whole chart or column of money: no fraction digits when the largest absolute value is 1,000 or more, else the currency's own. */
const chartFraction = (values: readonly number[]): "full" | "none" => (values.some((v) => Math.abs(v) >= 1000) ? "none" : "full");

/**
 * Rows and note of a bar chart. The note's action ("Show all") switches the widget to a table of every row (`allRowsModel`).
 * The labels are compact ("UAH 147K"), each by its own value; the exact value rides along when the label is shortened.
 * `options.height` is the measured height of the widget's body: only the rows that fit are shown ("Bars that fit"). `null` (not measured yet)
 * cuts a value-ordered chart at `top` (`DEFAULT_TOP`) and shows every row of a natural-ordered one. `options.notes` (default 1) is the number of notes the body reserves room for.
 */
export function barChartModel(widget: Of<"BarChart">, result: RunResult, options: { height: number | null; notes?: number; merged?: MergedLookup } = { height: null }): BarModel {
  const p = widget.props;
  const dim = result.columns.find((c) => c.kind === "dimension");
  const measure = result.columns.find((c) => c.kind === "measure");
  const bucket = widget.query.dimensions.find((d) => d.alias === dim?.alias)?.bucket;
  const items = result.rows.map((r, index) => ({
    index,
    key: dim ? r[dim.alias] : undefined,
    category: dim ? categoryText(r[dim.alias], bucket, dim.alias) : "",
    empty: !!dim && isBlank(r[dim.alias]),
    raw: measure ? r[measure.alias] : undefined,
    value: measure ? (num(r[measure.alias]) ?? Number.NaN) : Number.NaN,
  }));
  const n = items.length;
  const notes = options.notes ?? 1;
  const mark = (category: string, empty: boolean) => {
    const m = dim && !empty ? options.merged?.(dim.alias, category) : undefined;
    return m ? { merged: m } : {};
  };
  // a height that is not measured, or has no room for even one row (a body that is 0 px or hidden), is as good as unknown: no "Top 0 of N"
  const height = options.height !== null && visibleBarCount(options.height, Math.max(n, 1), notes) >= 1 ? options.height : null;
  const format = (p.yFormat as NumberFormat | undefined) ?? "number";
  // the compact label, and the exact value when the label is shortened (the tooltip on the bar's value)
  const fmt = (v: unknown) => {
    const value = formatCompact(v, format, { currency: result.currency });
    const exact = format === "currency" && result.currency ? formatValue(v, format, { currency: result.currency, fraction: "full" }) : formatValue(v, format);
    return { value, ...(exact.replace(/\s/g, "") !== value.replace(/\s/g, "") && v !== null && v !== undefined && v !== "" && { exact }) };
  };
  if (p.categoryOrder === "natural") {
    // "Natural order" is the natural order of the category (an enum column in its enum order), in the direction of an orderBy on the category;
    // a chart sorted by its measure keeps the order of the rows
    const first = widget.query.orderBy[0];
    const byMeasure = first !== undefined && widget.query.measures.some((m) => m.alias === first.by);
    const ordered = !dim || byMeasure ? items : naturalSort(items, (i) => i.key, { type: dim.type, enumOrder: dim.enumOrder }, first?.by === dim.alias ? first.dir : "asc");
    const fit = height === null ? n : visibleBarCount(height, n, notes);
    const shown = ordered.slice(0, fit);
    return {
      rows: shown.map((i) => ({ category: i.category, ...fmt(i.raw), amount: i.value, ...(i.empty && { empty: true }), ...mark(i.category, i.empty) })),
      ...(fit < n && { note: { summary: `${fit} of ${n} categories`, actionLabel: "Show all" } }),
    };
  }
  // the categories kept: the rest is folded into Other or cut
  const limit = p.top ?? Number.POSITIVE_INFINITY;
  const summable = p.summable === true;
  let top: number;
  if (height === null) top = p.top ?? DEFAULT_TOP;
  else if (n <= limit && visibleBarCount(height, n, notes) === n) top = n;
  else top = Math.min(limit, Math.max(0, visibleBarCount(height, n <= limit ? n : Number.POSITIVE_INFINITY, notes) - (summable ? 1 : 0)));
  // foldOther knows categories, not rows: keep the item by position in a map keyed on the item itself
  const keyed = items.map((i) => ({ category: `${i.index}`, value: i.value, tie: i.category }));
  const byKey = new Map(items.map((i) => [`${i.index}`, i]));
  const folded = foldOther(keyed, { top, summable: p.summable === true });
  const rows: BarChartRow[] = folded.map((f) => {
    const item = byKey.get(f.category);
    if (f.kind === "other") return { category: f.category, ...fmt(f.value), amount: f.value, kind: "other" };
    return { category: item?.category ?? "", ...(item ? fmt(item.raw) : { value: "–" }), amount: f.value, ...(item?.empty && { empty: true }), ...(item ? mark(item.category, item.empty) : {}) };
  });
  if (n <= top) return { rows };
  const parts = [`Top ${top} of ${n} categories`];
  const kept = new Set(folded.filter((f) => f.kind !== "other").map((f) => f.category));
  const keptItems = items.filter((i) => kept.has(`${i.index}`));
  const rest = items.filter((i) => !kept.has(`${i.index}`));
  const values = items.map((i) => i.value);
  const valueText = (i: (typeof items)[number] | undefined) => (i ? fmt(i.raw).value : "");
  if (n > 1 && values.every((v) => v === values[0] && Number.isFinite(v))) {
    return { rows, note: { summary: `${n} categories, all at ${valueText(items[0])}`, actionLabel: "Show all" } };
  }
  if (summable && values.every((v) => Number.isFinite(v) && v >= 0)) {
    const total = values.reduce((a, b) => a + b, 0);
    if (total > 0) parts.push(`${shareText(keptItems.reduce((a, i) => a + i.value, 0) / total)} of total`);
  }
  const last = keptItems.length > 0 ? folded.filter((f) => f.kind !== "other").at(-1) : undefined;
  const lastItem = last && byKey.get(last.category);
  const tied = lastItem ? rest.filter((i) => i.value === lastItem.value) : [];
  if (lastItem && tied.length > 0) parts.push(`${tied.length} more tied at ${valueText(lastItem)}`);
  return { rows, note: { summary: parts.join(" · "), actionLabel: "Show all" } };
}

/** A share of a total (0 to 1) in whole percent: "<1%" for a share above 0 that rounds to 0, "99%" for one below 1 that rounds to 100 (`number-formats`). */
export function shareText(share: number): string {
  const r = Math.round(share * 100);
  if (share > 0 && r === 0) return "<1%";
  if (share < 1 && r >= 100) return "99%";
  return `${grouped(r)}%`;
}

/** The note of a table counts the data, not the view: "15 rows", or "First 10,000 rows" when the query returned fewer rows than exist. */
const rowsText = (result: RunResult, n: number) => (result.truncated ? `First ${grouped(result.rowCount)} rows` : `${grouped(n)} rows`);

/** The table view of a chart, its rows made when asked for: the columns, the rows `{ length, row(i) }` (formatted only when drawn) and the note. */
export type LazyTableModel = { columns: TableColumn[]; rows: Extract<RowSource<Record<string, CellValue>>, { row: unknown }>; summary: string };

/** Every fetched row of a bar or line chart as a table ("Show all", "Show as table"): the columns of the run result, the alias as header ("Week of" for a week bucket), every measure in the chart's `yFormat`. Rows are formatted when `row(i)` is called. */
export function allRowsSource(widget: Of<"BarChart"> | Of<"LineChart">, result: RunResult, merged?: MergedLookup): LazyTableModel {
  const yFormat = (widget.props.yFormat as NumberFormat | undefined) ?? "number";
  const columns: TableColumn[] = result.columns.map((c) => {
    const bucket = c.kind === "dimension" ? widget.query.dimensions.find((d) => d.alias === c.alias)?.bucket : undefined;
    // a date is written out as text ("1 Dec 2025"), so it is a text column: left-aligned, and the one that takes the spare width
    const type = c.kind === "measure" ? yFormat : "text";
    return { field: c.alias, label: chartColumnLabel(widget, c.alias, bucket), type, priority: 1 as Priority };
  });
  const measureAliases = result.columns.filter((c) => c.kind === "measure").map((c) => c.alias);
  const fraction = chartFraction(result.rows.flatMap((r) => measureAliases.map((a) => num(r[a]) ?? Number.NaN)));
  const row = (r: Row) =>
    Object.fromEntries(
      result.columns.map((c) => {
        const v = r[c.alias];
        if (c.kind === "dimension") {
          const text = chartDimensionText(v, widget.query.dimensions.find((d) => d.alias === c.alias)?.bucket, c.alias);
          const m = isBlank(v) ? undefined : merged?.(c.alias, text);
          return [c.alias, isBlank(v) ? { text, muted: true } : m ? { text, merged: m } : text];
        }
        if (missing(v)) return [c.alias, null];
        return [c.alias, formatValue(v, yFormat, { currency: result.currency, fraction })];
      }),
    );
  return { columns, rows: { length: result.rows.length, row: (i) => row(result.rows[i] as Row) }, summary: rowsText(result, result.rows.length) };
}

/** `allRowsSource` with every row made. */
export function allRowsModel(widget: Of<"BarChart"> | Of<"LineChart">, result: RunResult, merged?: MergedLookup): TableModel {
  const { columns, rows, summary } = allRowsSource(widget, result, merged);
  return { columns, rows: Array.from({ length: rows.length }, (_, i) => rows.row(i)), summary };
}

type Column = Of<"DataTable">["props"]["columns"][number];

/** The number a sort compares: the value, or for a delta column the change `current - previous`; text and dates as text. */
function sortKey(columns: readonly Column[], row: Row, field: string): number | string | null {
  const col = columns.find((c) => c.field === field);
  if (!col) return null;
  if (col.type === "number" || col.type === "currency" || col.type === "percent") return num(row[field]);
  if (col.type === "delta") {
    const cur = num(row[field]);
    const prev = col.previous ? num(row[col.previous]) : null;
    return cur === null || prev === null ? null : cur - prev;
  }
  return missing(row[field]) ? null : String(row[field]);
}

function cell(widget: Of<"DataTable">, col: Column, row: Row, currency?: string | null, fraction?: "full" | "none", dayOnly = false, merged?: MergedLookup): CellValue {
  const v = row[col.field];
  if (col.type === "delta") {
    const current = num(v);
    const previous = col.previous ? num(row[col.previous]) : null;
    return { ...(current !== null && { current }), previous };
  }
  if (col.type === "text" && isBlank(v)) return { text: noCategory(col.label), muted: true };
  if (missing(v)) return null;
  let text: string;
  let tooltip: string | undefined;
  if (col.type === "number" || col.type === "currency" || col.type === "percent") text = formatValue(v, col.type, { currency, ...(fraction !== undefined && { fraction }) });
  else if (col.type === "date") {
    const bucket = widget.query.dimensions.find((d) => d.alias === col.field)?.bucket;
    text = formatCell(v, bucket, { dayOnly });
    // a raw timestamp: the tooltip has the full value, with the seconds and "UTC" (`date-formats` "A raw timestamp")
    if (!bucket && typeof v === "string" && isTimestamp(v)) tooltip = formatTimestamp(v, { full: true });
  } else text = String(v);
  const t = widget.props.threshold;
  if (t && t.field === col.field) {
    const n = num(v);
    if (n !== null && (t.direction === "above" ? n > t.value : n < t.value)) return { text, threshold: true, ...(tooltip !== undefined && { tooltip }) };
  }
  const m = col.type === "text" ? merged?.(col.field, text) : undefined;
  return tooltip === undefined && !m ? text : { text, ...(tooltip !== undefined && { tooltip }), ...(m && { merged: m }) };
}

export type TableModel = {
  columns: TableColumn[];
  rows: Record<string, CellValue>[];
  /** The note at the end of the rows. */
  summary: string;
  actionLabel?: string;
};

/** What a canvas table needs from a result: the columns, the formatting of a row, and the sorted rows made when drawn. */
function tableFormat(widget: Of<"DataTable">, result: RunResult, merged: MergedLookup | undefined, scope: readonly Row[]) {
  const cols = widget.props.columns;
  const columns: TableColumn[] = cols.map((c) => ({ field: c.field, label: c.label, type: c.type, priority: c.priority as Priority, ...(c.polarity && { polarity: c.polarity }) }));
  // one format per currency column: the currency's digits for every value when any value of the column has a fraction, else none
  const fractions = new Map<string, "full" | "none">();
  if (result.currency) for (const c of cols) if (c.type === "currency") fractions.set(c.field, result.rows.some((r) => hasFraction(r[c.field], result.currency!)) ? "full" : "none");
  // a raw timestamp column whose shown values are all at midnight UTC writes the day alone (`date-formats` "A raw timestamp")
  const dayOnly = new Set(
    cols
      .filter((c) => c.type === "date" && !widget.query.dimensions.find((d) => d.alias === c.field)?.bucket)
      .filter((c) => {
        const stamps = scope.map((r) => r[c.field]).filter((v): v is string => typeof v === "string" && isTimestamp(v));
        return stamps.length > 0 && stamps.every((v) => isMidnightUtc(timestampMs(v)!));
      })
      .map((c) => c.field),
  );
  const format = (r: Row) => Object.fromEntries(cols.map((c) => [c.field, cell(widget, c, r, result.currency, fractions.get(c.field), dayOnly.has(c.field), merged)])) as Record<string, CellValue>;
  return { cols, columns, format };
}

const sortText = (cols: readonly Column[], sort: Sort | null) => (sort ? ` · sorted by ${cols.find((c) => c.field === sort.field)?.label ?? sort.field}, ${sort.direction === "desc" ? "highest" : "lowest"} first` : "");

/**
 * A canvas table of every row, made once per result (and value rules): `measure` is the width rule's input over EVERY row, read once and never from a sorted array;
 * `view(sort)` is the rows in that order, formatted only when `row(i)` is called (the table draws a few of them).
 */
export function dataTableSource(widget: Of<"DataTable">, result: RunResult, merged?: MergedLookup) {
  const all = result.rows as Row[];
  const { cols, columns, format } = tableFormat(widget, result, merged, all);
  let measured: Record<string, number> | undefined;
  return {
    columns,
    /** The longest value of each column over every row (one pass over the formatted cells, the first time it is read). */
    measure: () => (measured ??= measureColumns(columns, { length: all.length, row: (i) => format(all[i] as Row) })),
    view: (sort: Sort | null): LazyTableModel => {
      const sorted = sort ? sortRows(all, sort, (r, f) => sortKey(cols, r, f)) : all;
      return { columns, rows: { length: sorted.length, row: (i) => format(sorted[i] as Row) }, summary: `${rowsText(result, all.length)}${sortText(cols, sort)}` };
    },
  };
}

/**
 * `height` is the measured height of the body, or null while unknown (all rows show). `sort` is the view state
 * (start it with `props.sort`). Sorting runs over every fetched row, before the rows are cut.
 */
export function dataTableModel(
  widget: Of<"DataTable">,
  result: RunResult,
  options: { sort: Sort | null; height: number | null; showAll: boolean; merged?: MergedLookup },
): TableModel {
  const n = result.rows.length;
  const sorted = options.sort ? sortRows(result.rows as Row[], options.sort, (r, f) => sortKey(widget.props.columns, r, f)) : (result.rows as Row[]);
  const fit = options.height === null ? n : Math.min(n, visibleRowCount(options.height));
  const shown = options.showAll ? n : fit;
  const onScreen = sorted.slice(0, shown);
  const { columns, format } = tableFormat(widget, result, options.merged, onScreen);
  const rows = onScreen.map(format);
  const summary = `${rowsText(result, n)}${sortText(widget.props.columns, options.sort)}`;
  if (fit >= n) return { columns, rows, summary };
  return { columns, rows, summary, actionLabel: options.showAll ? "Show fewer" : "Show all" };
}
