/**
 * The order in which a widget shows its rows, in one place so the screen and the export agree. Pure: no DOM, no React.
 */

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
/** Text in alphabetical order: numbers by size, case ignored; equal text by code unit. */
export const compareText = (a: string, b: string): number => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

/** What the natural order of a column's values needs: its type and, for an enum column, its labels in declaration order. */
export type ValueColumn = { type: string; enumOrder?: string[] | undefined };

const asNumber = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN);
const asBool = (v: unknown) => (v === true || v === "true" ? 1 : 0);
const isBlank = (v: unknown): boolean => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/**
 * The natural order of a column's values, as a comparator of two non-empty values: an enum column in its enum order (a label the enum does not
 * have after those that it has, alphabetically); numbers by size; dates and timestamps chronologically; booleans false then true; any other
 * text alphabetically, numbers by size and case ignored. The same rule orders a filter's list and a bar chart's "Natural order".
 */
export function compareNatural(col: ValueColumn): (a: unknown, b: unknown) => number {
  const labels = col.enumOrder;
  if (labels && labels.length > 0) {
    const rank = new Map(labels.map((l, i) => [l, i]));
    return (a, b) => {
      const [x, y] = [rank.get(String(a)), rank.get(String(b))];
      return x !== undefined && y !== undefined ? x - y : x !== undefined ? -1 : y !== undefined ? 1 : compareText(String(a), String(b));
    };
  }
  if (col.type === "number") return (a, b) => (Number.isNaN(asNumber(a)) || Number.isNaN(asNumber(b)) ? compareText(String(a), String(b)) : asNumber(a) - asNumber(b));
  if (col.type === "date" || col.type === "timestamp") return (a, b) => (Date.parse(String(a)) - Date.parse(String(b))) || compareText(String(a), String(b));
  if (col.type === "boolean") return (a, b) => asBool(a) - asBool(b);
  return (a, b) => compareText(String(a), String(b));
}

/**
 * Items in the natural order of their key, ascending or descending; an item with no value is last either way. The sort is stable, so
 * items with equal keys keep the order they came in.
 */
export function naturalSort<T>(items: readonly T[], key: (item: T) => unknown, col: ValueColumn, direction: "asc" | "desc" = "asc"): T[] {
  const cmp = compareNatural(col);
  const sign = direction === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    if (isBlank(x) || isBlank(y)) return isBlank(x) && isBlank(y) ? 0 : isBlank(x) ? 1 : -1;
    return sign * cmp(x, y);
  });
}

const amount = (v: number) => (Number.isFinite(v) ? v : Number.NEGATIVE_INFINITY);
/** Comparator for "largest first"; a value that is not finite sorts last. */
export const largestFirst = (a: number, b: number): number => {
  const x = amount(a);
  const y = amount(b);
  return x === y ? 0 : y > x ? 1 : -1;
};

const num = (v: unknown): number => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? Number.NaN : Number(v));

type OrderColumn = { alias: string; kind: "dimension" | "measure"; type: string; enumOrder?: string[] | undefined };
type OrderWidget = {
  component: string;
  props: unknown;
  query: { measures: { alias: string }[]; orderBy: { by: string; dir: "asc" | "desc" }[] };
};

/**
 * The rows in the order the widget shows them. A BarChart shows its bars largest first (`categoryOrder` `value_desc`, the default; ties keep the
 * query's order) or, for `natural`, by the natural order of its category in the direction of an `orderBy` on the category (a chart ordered by
 * its measure keeps the order of the rows). Any other widget shows the rows as the query returns them (`orderBy`). The input is not changed.
 */
export function displayOrder<R extends Record<string, unknown>>(widget: OrderWidget, columns: readonly OrderColumn[], rows: readonly R[]): R[] {
  if (widget.component !== "BarChart") return [...rows];
  const dim = columns.find((c) => c.kind === "dimension");
  const measure = columns.find((c) => c.kind === "measure");
  const order = (widget.props as { categoryOrder?: string }).categoryOrder;
  if (order === "natural") {
    const first = widget.query.orderBy[0];
    const byMeasure = first !== undefined && widget.query.measures.some((m) => m.alias === first.by);
    if (!dim || byMeasure) return [...rows];
    return naturalSort(rows, (r) => r[dim.alias], { type: dim.type, enumOrder: dim.enumOrder }, first?.by === dim.alias ? first.dir : "asc");
  }
  if (!measure) return [...rows];
  return [...rows].sort((a, b) => largestFirst(num(a[measure.alias]), num(b[measure.alias])));
}

// ---- the number a card shows (one function for the screen, the alert and the report)

type ReadingColumn = { alias: string; kind: string; type: string };
type ReadingWidget = { component: string; query: { dimensions: { alias: string; bucket?: string | undefined }[]; measures: { alias: string }[] } };
export type Reading =
  | { ok: true; value: number | null; bucket?: string }
  | { ok: false; reason: "not_numeric" | "truncated" | "measure_gone" };

/**
 * The number a KpiCard shows (its one measure of the last row) or a LineChart's `measure` (default the first) at its `last` or `previous` bucket.
 * With a time bucket the rows are in ascending bucket order first. `value` is null for no data (no row, a null, a non-finite number); a measure that
 * is not a number column is `not_numeric`, a cut result `truncated`, a named measure the query lacks `measure_gone`.
 */
export function readingNumber(
  widget: ReadingWidget,
  result: { columns: readonly ReadingColumn[]; rows: readonly Record<string, unknown>[]; truncated?: boolean },
  options: { measure?: string; point?: "last" | "previous" } = {},
): Reading {
  const alias = options.measure ?? widget.query.measures[0]?.alias;
  const col = result.columns.find((c) => c.kind === "measure" && c.alias === alias) ?? (options.measure === undefined ? result.columns[0] : undefined);
  if (alias === undefined || !col || !widget.query.measures.some((m) => m.alias === col.alias)) return { ok: false, reason: "measure_gone" };
  if (col.type !== "number") return { ok: false, reason: "not_numeric" };
  if (result.truncated) return { ok: false, reason: "truncated" };
  const time = widget.query.dimensions.find((d) => d.bucket)?.alias;
  const rows = time ? [...result.rows].sort((a, b) => String(a[time] ?? "").localeCompare(String(b[time] ?? ""))) : result.rows;
  const row = rows.at(options.point === "previous" ? -2 : -1);
  const v = row?.[col.alias];
  const n = v === null || v === undefined || v === "" ? Number.NaN : Number(v);
  const bucket = time && row && row[time] !== null && row[time] !== undefined ? String(row[time]) : undefined;
  return Number.isFinite(n) ? { ok: true, value: n, ...(bucket !== undefined && { bucket }) } : { ok: true, value: null };
}

const nf = (n: number, decimals?: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals ?? 0, maximumFractionDigits: decimals ?? 2 });

/** A number as text with the rules of the frontend's `formatValue` (locale en-US; a percent is a fraction shown times 100). */
export function formatReading(
  v: unknown,
  format: "number" | "percent" | "currency" = "number",
  o: { decimals?: number | undefined; unit?: string | undefined; currency?: string | null | undefined; whole?: boolean; fraction?: "full" | "none" | "auto" } = {},
): string {
  if (v === null || v === undefined || v === "") return "–";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (format === "currency") {
    if (o.unit) return `${o.unit} ${nf(n, o.decimals)}`;
    if (o.currency) {
      try {
        const none = o.whole || o.fraction === "none" || (o.fraction === "auto" && Math.abs(n) >= 1000);
        const digits = o.decimals !== undefined ? { minimumFractionDigits: o.decimals, maximumFractionDigits: o.decimals } : none ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
        return new Intl.NumberFormat("en-US", { style: "currency", currency: o.currency, ...digits }).format(n);
      } catch {
        // an unknown code: the plain number below
      }
    }
    return nf(n, o.decimals);
  }
  const s = format === "percent" ? `${nf(n * 100, o.decimals)}%` : nf(n, o.decimals);
  return o.unit ? `${s} ${o.unit}` : s;
}
