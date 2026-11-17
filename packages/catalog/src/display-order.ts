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
