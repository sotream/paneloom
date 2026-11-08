/** Pure rules of the data table. No React, no DOM. */
import type { Polarity } from "./kpi.js";

export type ColumnType = "text" | "muted" | "number" | "currency" | "percent" | "date" | "delta";
export type Priority = 1 | 2 | 3;
export type TableColumn = {
  field: string;
  /** The header text: the label with the unit after a comma ("MRR, $"), never the field name. */
  label: string;
  type: ColumnType;
  /** 1 is never dropped; 3 goes first. */
  priority: Priority;
  /** For a delta column. */
  polarity?: Polarity;
};
export type SortDirection = "asc" | "desc";
export type Sort = { field: string; direction: SortDirection };

export const MAX_COLUMNS = 8;
export const ROW_HEIGHT = 32;
export const NOTE_HEIGHT = 28;
export const NOTE_GAP = 8;

/** Fixed column widths by content type (px, padding included). */
export const COLUMN_WIDTH: Record<ColumnType, number> = { text: 200, muted: 88, number: 100, currency: 100, percent: 72, date: 96, delta: 100 };

/** Number, currency, percent, date and delta columns are right-aligned; text and muted start. */
export const columnAlign = (type: ColumnType): "start" | "end" => (type === "text" || type === "muted" ? "start" : "end");

/** floor((body height - header - gap - note) / row), never below 0. */
export function visibleRowCount(bodyHeight: number): number {
  if (!Number.isFinite(bodyHeight)) return 0;
  return Math.max(0, Math.floor((bodyHeight - ROW_HEIGHT - NOTE_GAP - NOTE_HEIGHT) / ROW_HEIGHT));
}

/**
 * The columns that fit `width`, in their original order, and how many were hidden. At most 8. Priority 3
 * goes first, then 2, the rightmost of a priority first; priority 1 is never dropped for width. Only when more
 * than 8 columns are priority 1 does the cap drop the rightmost of them.
 */
export function visibleColumns<T extends Pick<TableColumn, "type" | "priority">>(columns: readonly T[], width: number): { columns: T[]; hidden: number } {
  const kept = columns.map((column, index) => ({ column, index }));
  const total = () => kept.reduce((s, k) => s + COLUMN_WIDTH[k.column.type], 0);
  const drop = (pick: (k: (typeof kept)[number]) => boolean) => {
    for (let i = kept.length - 1; i >= 0; i--) {
      const k = kept[i];
      if (k && pick(k)) {
        kept.splice(i, 1);
        return true;
      }
    }
    return false;
  };
  const worst = () => Math.max(...kept.map((k) => k.column.priority));
  while (kept.length > MAX_COLUMNS || (Number.isFinite(width) && total() > width)) {
    const p = worst();
    if (p > 1) drop((k) => k.column.priority === p);
    else if (kept.length > MAX_COLUMNS) kept.pop();
    else break;
  }
  return { columns: kept.map((k) => k.column), hidden: columns.length - kept.length };
}

/** A column that is not sorted starts `desc`; the sorted column flips. A third click toggles again. */
export function nextSort(current: Sort | null | undefined, field: string): Sort {
  if (current && current.field === field) return { field, direction: current.direction === "desc" ? "asc" : "desc" };
  return { field, direction: "desc" };
}

const missing = (v: unknown) => v === null || v === undefined || (typeof v === "number" && !Number.isFinite(v)) || v === "";

/** A sorted copy. A missing value (null, undefined, NaN, empty text) is last in both directions. */
export function sortRows<R>(rows: readonly R[], sort: Sort, get: (row: R, field: string) => number | string | null | undefined): R[] {
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = get(a, sort.field);
    const y = get(b, sort.field);
    if (missing(x)) return missing(y) ? 0 : 1;
    if (missing(y)) return -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return sign * c;
  });
}
