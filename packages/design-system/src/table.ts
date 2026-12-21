/** Pure rules of the data table. No React, no DOM. */
import type { Polarity } from "./kpi.js";

export type ColumnType = "text" | "number" | "currency" | "percent" | "date" | "delta";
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
/** What each note after the first adds to a block of stacked notes: a 16 px text line and `space-1`. */
export const NOTE_STEP = 20;

/** The height of `count` stacked notes: 28, then 20 more for each next; 0 for a count that is not an integer of 1 or more. */
export const noteStackHeight = (count: number): number => (Number.isInteger(count) && count >= 1 ? NOTE_HEIGHT + NOTE_STEP * (count - 1) : 0);

/** The height of the block of `count` notes: the 8 px gap above it and the stack; 0 for no notes. */
export const notesBlockHeight = (count: number): number => (Number.isInteger(count) && count >= 1 ? NOTE_GAP + noteStackHeight(count) : 0);

/** What a widget needs at least for what it draws above its notes: a line chart's plot, a table's scroll area (sticky header and a row), the 2 rows of a bar chart. */
export const MIN_LINE_PLOT = 96;
export const MIN_TABLE_SCROLL = 64;
export const MIN_BAR_ROWS_HEIGHT = 56;

/**
 * The room a body of `bodyHeight` px leaves for what is drawn above `count` notes ("The notes collapse into one line"): when two or more notes would leave
 * less than `min`, they are one 28 px note (the block is then 36 px). `room` is what is left under the block; it can still be below `min` for the one line.
 */
export function noteRoom(bodyHeight: number, count: number, min: number): { collapsed: boolean; block: number; room: number } {
  const full = notesBlockHeight(count);
  if (!Number.isFinite(bodyHeight)) return { collapsed: false, block: full, room: 0 };
  const collapsed = count >= 2 && bodyHeight - full < min;
  const block = collapsed ? notesBlockHeight(1) : full;
  return { collapsed, block, room: Math.max(0, bodyHeight - block) };
}

/** Number, currency, percent, date and delta columns are right-aligned; text columns start. */
export const columnAlign = (type: ColumnType): "start" | "end" => (type === "text" ? "start" : "end");

/** floor((body height - header - gap - note) / row), never below 0. */
export function visibleRowCount(bodyHeight: number): number {
  if (!Number.isFinite(bodyHeight)) return 0;
  return Math.max(0, Math.floor((bodyHeight - ROW_HEIGHT - NOTE_GAP - NOTE_HEIGHT) / ROW_HEIGHT));
}

/** Estimated width of one character (Geist 12 px, tabular figures), in px. */
export const CHAR_WIDTH = 7;
export const SORT_ARROW_WIDTH = 20;
export const CELL_PADDING = 16;
export const MIN_CONTENT_WIDTH = 72;
export const MAX_CONTENT_WIDTH = 120;
export const MIN_TEXT_WIDTH = 120;
/** The text length a delta cell is estimated at: an arrow and a change such as "+11.0%". */
export const DELTA_CHARS = 6;
/** A delta cell with no previous period shows "No comparison". */
export const NO_COMPARISON_CHARS = 13;

/** A delta cell value that has nothing to compare with: no current value or no previous one. */
const hasNoComparison = (v: unknown): boolean => {
  if (typeof v !== "object" || v === null || "text" in v) return false;
  const d = v as { current?: unknown; previous?: unknown };
  return d.current === undefined || d.previous === undefined || d.previous === null;
};

/** The formatted text of a cell value, for the width estimate. A missing value shows "—". */
const valueChars = (v: unknown): number => {
  if (v === null || v === undefined || v === "") return 1;
  if (typeof v === "string") return v.length;
  if (typeof v === "object" && "text" in v && typeof v.text === "string") return v.text.length;
  return 1;
};

const plainContentWidth = (column: Pick<TableColumn, "field" | "label" | "type">, rows: readonly Readonly<Record<string, unknown>>[]): number => {
  const header = CHAR_WIDTH * column.label.length + SORT_ARROW_WIDTH;
  const values =
    column.type === "delta"
      ? CHAR_WIDTH * (rows.some((r) => hasNoComparison(r[column.field])) ? NO_COMPARISON_CHARS : DELTA_CHARS)
      : CHAR_WIDTH * Math.max(0, ...rows.map((r) => valueChars(r[column.field])));
  return Math.min(MAX_CONTENT_WIDTH, Math.max(MIN_CONTENT_WIDTH, Math.max(header, values) + CELL_PADDING));
};

export const MAX_CANVAS_WIDTH = 280;

/** Rows as an array, or as a length and a function that makes row `i` only when it is asked for (a caller that formats the rows it draws). */
export type RowSource<R> = readonly R[] | { length: number; row: (i: number) => R };

/** Row `i` of a source. */
export const rowAt = <R>(rows: RowSource<R>, i: number): R => (Array.isArray(rows) ? (rows as readonly R[])[i]! : (rows as { row: (i: number) => R }).row(i));

/**
 * The longest formatted value of each column over EVERY row, in characters (a delta cell is "No comparison" when any row has nothing to compare, else 6).
 * One pass over strings, no DOM; the result is keyed on the result's rows, never on their order.
 */
export function measureColumns(columns: readonly Pick<TableColumn, "field" | "type">[], rows: RowSource<Readonly<Record<string, unknown>>>): Record<string, number> {
  const longest: Record<string, number> = {};
  for (const c of columns) longest[c.field] = 0;
  const noComparison = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const row = rowAt(rows, i);
    for (const c of columns) {
      if (c.type === "delta") {
        if (hasNoComparison(row[c.field])) noComparison.add(c.field);
      } else {
        const n = valueChars(row[c.field]);
        if (n > (longest[c.field] ?? 0)) longest[c.field] = n;
      }
    }
  }
  for (const c of columns) if (c.type === "delta") longest[c.field] = noComparison.has(c.field) ? NO_COMPARISON_CHARS : DELTA_CHARS;
  return longest;
}

/** The width of a canvas column: the larger of the header (7 px a character and 20 px for the sort arrow) and the longest value (7 px a character), plus the padding, 72 to 280 px. */
export const contentWidth = (label: string, valueChars: number): number =>
  Math.min(MAX_CANVAS_WIDTH, Math.max(MIN_CONTENT_WIDTH, Math.max(CHAR_WIDTH * label.length + SORT_ARROW_WIDTH, CHAR_WIDTH * valueChars) + CELL_PADDING));

export type ColumnLayout<T> = { columns: T[]; widths: number[]; hidden: number };

/**
 * The columns that fit `width`, a width in px for each, and how many were hidden. Content columns take the width of
 * their content (72 to 120 px). Text columns share the rest, the first weighing 2 and the others 1, each at least
 * 120 px. At most 8 columns. Priority 3 goes first, then 2, the rightmost of a priority first; priority 1 is never
 * dropped for width, only by the cap (the rightmost of them). A `width` that is not finite (not known) hides nothing
 * and gives every column its minimum width. Spare width goes to the text columns by the same weights, or to the first
 * column when there is no text column.
 *
 * With `measure` (a canvas table, `measureColumns` of the whole result) every column is as wide as its content (`contentWidth`), nothing is shared or stretched,
 * and columns are hidden by priority until the widths fit.
 */
export function columnWidths<T extends Pick<TableColumn, "field" | "label" | "type" | "priority">>(
  columns: readonly T[],
  rows: readonly Readonly<Record<string, unknown>>[],
  width: number,
  measure?: Readonly<Record<string, number>>,
): ColumnLayout<T> {
  if (measure) return canvasWidths(columns, width, measure);
  const kept = columns.map((column) => ({ column, content: column.type === "text" ? 0 : plainContentWidth(column, rows) }));
  const needed = () => kept.reduce((s, k) => s + (k.column.type === "text" ? MIN_TEXT_WIDTH : k.content), 0);
  const known = Number.isFinite(width);
  while (kept.length > MAX_COLUMNS || (known && needed() > width)) {
    const worst = Math.max(...kept.map((k) => k.column.priority));
    if (worst > 1) {
      for (let i = kept.length - 1; i >= 0; i--) {
        if (kept[i]?.column.priority === worst) {
          kept.splice(i, 1);
          break;
        }
      }
    } else if (kept.length > MAX_COLUMNS) kept.pop();
    else break;
  }
  const widths = kept.map((k) => (k.column.type === "text" ? MIN_TEXT_WIDTH : k.content));
  const spare = known ? Math.floor(width) - widths.reduce((s, w) => s + w, 0) : 0;
  if (spare > 0 && kept.length > 0) {
    const textIdx = kept.flatMap((k, i) => (k.column.type === "text" ? [i] : []));
    if (textIdx.length === 0) widths[0] = (widths[0] ?? 0) + spare;
    else {
      // Share all the text width by weight; a column whose share is under the minimum keeps the minimum and the rest share again.
      const weightOf = (i: number) => (i === textIdx[0] ? 2 : 1);
      const fixed = new Set<number>();
      let free = spare + textIdx.length * MIN_TEXT_WIDTH;
      for (;;) {
        const open = textIdx.filter((i) => !fixed.has(i));
        const weight = open.reduce((s, i) => s + weightOf(i), 0);
        const low = open.find((i) => (free * weightOf(i)) / weight < MIN_TEXT_WIDTH);
        if (low === undefined) {
          let used = 0;
          for (const i of open) {
            widths[i] = Math.floor((free * weightOf(i)) / weight);
            used += widths[i] ?? 0;
          }
          const first = open[0];
          if (first !== undefined) widths[first] = (widths[first] ?? 0) + (free - used);
          break;
        }
        fixed.add(low);
        free -= MIN_TEXT_WIDTH;
      }
    }
  }
  return { columns: kept.map((k) => k.column), widths, hidden: columns.length - kept.length };
}

function canvasWidths<T extends Pick<TableColumn, "field" | "label" | "priority">>(columns: readonly T[], width: number, measure: Readonly<Record<string, number>>): ColumnLayout<T> {
  const kept = columns.map((column) => ({ column, width: contentWidth(column.label, measure[column.field] ?? 0) }));
  const known = Number.isFinite(width);
  while (kept.length > MAX_COLUMNS || (known && kept.reduce((s, k) => s + k.width, 0) > width)) {
    const worst = Math.max(...kept.map((k) => k.column.priority));
    if (worst > 1) {
      for (let i = kept.length - 1; i >= 0; i--) {
        if (kept[i]?.column.priority === worst) {
          kept.splice(i, 1);
          break;
        }
      }
    } else if (kept.length > MAX_COLUMNS) kept.pop();
    else break;
  }
  return { columns: kept.map((k) => k.column), widths: kept.map((k) => k.width), hidden: columns.length - kept.length };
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
