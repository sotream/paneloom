import { setImmediate as yieldLoop } from "node:timers/promises";

/** A cell as the run returns it. The type is what the formula guard goes by: only a string can be prefixed. */
export type Cell = string | number | boolean | null;

/** The text with every lone surrogate replaced by U+FFFD (`String.prototype.toWellFormed`, which the compiler's library does not know yet). */
export const wellFormed = (s: string): string => s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");

/** Rows written between two yields of the event loop. */
export const CHUNK_ROWS = 500;

/** The byte-order mark: Excel reads a CSV as the system's legacy code page without it. */
export const BOM = "﻿";

/**
 * A number as text, or, when it has none (NaN, an infinity), the text of it: a spreadsheet cannot hold those as numbers, so they go through
 * the string path, formula guard included.
 */
export const normalize = (v: Cell | undefined): Cell => (v === undefined ? null : typeof v === "number" && !Number.isFinite(v) ? String(v) : v);

/** The standard formula guard: a text that starts with one of these is read by a spreadsheet as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

/** One CSV field for a cell: strings are guarded by their type (never by their look), then quoted when they hold a comma, a quote or a line break. */
export function csvField(cell: Cell | undefined): string {
  const v = normalize(cell);
  if (v === null) return "";
  if (typeof v === "number") return String(v); // shortest text that reads back as the same double; -0 is "0"
  if (typeof v === "boolean") return v ? "true" : "false";
  const text = FORMULA_START.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const record = (cells: readonly (Cell | undefined)[]): string => `${cells.map(csvField).join(",")}\r\n`;

/** The file: BOM and header, then the rows in chunks with a yield between them, so the event loop is never held. Ends when the consumer stops reading. */
export async function* csvChunks(header: readonly string[], rows: readonly (readonly Cell[])[]): AsyncGenerator<string> {
  yield BOM + record(header);
  for (let i = 0; i < rows.length; i += CHUNK_ROWS) {
    if (i > 0) await yieldLoop();
    yield rows.slice(i, i + CHUNK_ROWS).map(record).join("");
  }
}
