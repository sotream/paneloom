import { compareText } from "@paneloom/design-system";
import { isBlank as blank } from "../charts/format.js";

/** What the natural order of a column's values needs: its type and, for an enum column, its labels in declaration order. */
export type ValueColumn = { type: string; enumOrder?: string[] | undefined };

const asNumber = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN);
const asBool = (v: unknown) => (v === true || v === "true" ? 1 : 0);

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
    if (blank(x) || blank(y)) return blank(x) && blank(y) ? 0 : blank(x) ? 1 : -1;
    return sign * cmp(x, y);
  });
}
