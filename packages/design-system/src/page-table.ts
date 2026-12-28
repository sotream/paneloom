/** Column widths of a page table (`page-table-widths`). Pure; the widget table keeps `columnWidths`. */
import { CELL_PADDING, CHAR_WIDTH, MIN_CONTENT_WIDTH, MIN_TEXT_WIDTH } from "./table.js";

/** A mono character at 12 px; a little over the estimate of 7 px for the proportional font. */
const MONO_CHAR_WIDTH = 7.5;

/** The widest a name-like column grows; the text past it wraps. */
export const MAX_PAGE_COLUMN_WIDTH = 280;

export type PageColumn = {
  header: string;
  /** Every line of every cell of the column, across all the tables that share it (a two-line cell gives two lines). */
  lines: readonly string[];
  /** The one column that takes the spare width: its entry is its minimum (120 px). */
  fill?: boolean;
  /** The column is set in the mono font, whose characters are wider (7.5 px at 12 px): the estimate must not be short for it. */
  mono?: boolean;
  /** `false`: the column is as wide as its longest line, with no 280 px cap (View data's Sample values). */
  cap?: boolean;
};

/**
 * ponytail: 7 px a character is the estimate for Geist 12 px; a larger root font or a wider script underestimates. Measure the rendered text if that matters.
 *
 * A width in px for each column: the longest line (header included) at 7 px a character plus 16 px of padding,
 * from 72 to 280 px (no 280 with `cap: false`); the fill column gets its 120 px minimum.
 */
export function pageColumnWidths(columns: readonly PageColumn[]): number[] {
  return columns.map((c) => {
    if (c.fill) return MIN_TEXT_WIDTH;
    const chars = Math.max(c.header.length, ...c.lines.map((l) => l.length));
    return Math.min(c.cap === false ? Infinity : MAX_PAGE_COLUMN_WIDTH, Math.max(MIN_CONTENT_WIDTH, Math.ceil((c.mono ? MONO_CHAR_WIDTH : CHAR_WIDTH) * chars) + CELL_PADDING));
  });
}

/** An identifier cut after each underscore, the underscore staying with its part: "a_b_c" gives "a_", "b_", "c". */
export const identifierParts = (name: string): string[] => name.split(/(?<=_)/);
