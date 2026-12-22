/** Pure rules of the bar chart. No React, no DOM. */
import { textWidth } from "./line-chart.js";
import { noteStackHeight } from "./table.js";

export type BarKind = "default" | "other";
export type BarItem = { category: string; value: number; kind: BarKind };

/** value / max of the shown values; 0 for a value that is not finite or not above 0. */
export function barRatios(values: readonly number[]): number[] {
  const max = Math.max(0, ...values.filter((v) => Number.isFinite(v)));
  return values.map((v) => (Number.isFinite(v) && v > 0 && max > 0 ? v / max : 0));
}

const collator = new Intl.Collator("en", { numeric: true });
const amount = (v: number) => (Number.isFinite(v) ? v : Number.NEGATIVE_INFINITY);
const largestFirst = (a: number, b: number) => {
  const x = amount(a);
  const y = amount(b);
  return x === y ? 0 : y > x ? 1 : -1;
};

/**
 * Largest first, equal values by the tie key (`tie`, else the category) A to Z with numbers as numbers, the top `top` kept. For a summable measure the rest is summed into one `other` row
 * "Other (M)", placed last whatever its value; otherwise nothing is folded. A value that is
 * not finite sorts last and adds nothing to the sum. The input is not changed.
 */
export function foldOther(items: readonly { category: string; value: number; tie?: string }[], options: { top: number; summable: boolean }): BarItem[] {
  const top = Math.max(0, Math.floor(options.top));
  const sorted = items
    .map((i) => ({ tie: i.tie ?? i.category, item: { category: i.category, value: i.value, kind: "default" } as BarItem }))
    .sort((a, b) => largestFirst(a.item.value, b.item.value) || collator.compare(a.tie, b.tie))
    .map((x) => x.item);
  if (sorted.length <= top) return sorted;
  const kept = sorted.slice(0, top);
  if (!options.summable) return kept;
  const rest = sorted.slice(top);
  const sum = rest.reduce((s, i) => (Number.isFinite(i.value) ? s + i.value : s), 0);
  return [...kept, { category: `Other (${rest.length})`, value: sum, kind: "other" }];
}

/** The room after a bar for its value: 64 px, or the widest value label when that is more. */
export const barReserve = (values: readonly string[]): number => Math.max(64, ...values.map(textWidth));

/** A bar row is 28 px high (`size-control-s`). */
export const BAR_ROW_HEIGHT = 28;
/** The note under the rows: its 8 px gap and its 28 px. */
export const BAR_NOTE_HEIGHT = 36;

/** How many rows fit a body `bodyHeight` px high: all `total` when they fit, else the rows that fit above `notes` stacked notes (the `other` row included). */
export function visibleBarCount(bodyHeight: number, total: number, notes = 1): number {
  if (!Number.isFinite(bodyHeight)) return 0;
  if (total * BAR_ROW_HEIGHT <= bodyHeight) return Math.max(0, total);
  return Math.min(Math.max(0, Math.floor((bodyHeight - (8 + noteStackHeight(notes))) / BAR_ROW_HEIGHT)), total);
}
