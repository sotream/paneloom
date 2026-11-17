import { isUtf8 } from "node:buffer";
import { DataError } from "../errors.js";
import { isIsoDate } from "../compile.js";
import { sanitizeIdentifier } from "./sanitize.js";

export type CsvLimits = { maxBytes: number; maxRows: number; maxColumns: number; maxCellBytes: number; maxCells: number };
export const csvDefaultLimits: Readonly<CsvLimits> = Object.freeze({
  maxBytes: 52_428_800,
  maxRows: 1_000_000,
  maxColumns: 200,
  maxCellBytes: 65_536,
  // rows x columns, padding included. A file within maxBytes has at most 26,214,400 cells that hold a value (one character and one
  // delimiter each), so this only refuses files whose short rows are padded to a wide header.
  maxCells: 30_000_000,
});

export type CsvColumn = {
  name: string;
  label: string;
  type: "boolean" | "bigint" | "numeric" | "date" | "timestamptz" | "text";
  logicalType: "boolean" | "number" | "date" | "timestamp" | "text";
};
export type CsvAnalysis = {
  encoding: "utf-8" | "utf-16le" | "utf-16be" | "windows-1252";
  delimiter: string;
  columns: CsvColumn[];
  rows: (string | null)[][];
  rowCount: number;
  skippedEmptyLines: number;
};

const DELIMITERS = [",", ";", "\t", "|"];

export function resolveLimits(partial: unknown): CsvLimits {
  const out: CsvLimits = { ...csvDefaultLimits };
  if (partial === undefined) return out;
  if (typeof partial !== "object" || partial === null) throw new DataError("invalid_config", "The limits must be an object.");
  for (const k of Object.keys(csvDefaultLimits) as (keyof CsvLimits)[]) {
    const v = (partial as Record<string, unknown>)[k];
    if (v === undefined) continue;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw new DataError("invalid_config", `The limit ${k} must be a positive integer.`);
    out[k] = v;
  }
  return out;
}

type Source = { bytes: Buffer; encoding: CsvAnalysis["encoding"] };

/** UTF-16 to UTF-8, in slices into one buffer of the largest possible size (3 bytes per 2 input bytes), so no whole-file string exists. */
function utf16ToUtf8(bytes: Buffer, from: number, label: "utf-16le" | "utf-16be"): Buffer {
  const out = Buffer.allocUnsafe(Math.ceil(((bytes.length - from) * 3) / 2));
  const dec = new TextDecoder(label);
  let at = 0;
  const SLICE = 1 << 20;
  for (let i = from; i < bytes.length; i += SLICE) at += out.write(dec.decode(bytes.subarray(i, Math.min(i + SLICE, bytes.length)), { stream: i + SLICE < bytes.length }), at, "utf8");
  return out.subarray(0, at);
}

/**
 * The bytes the parser reads. UTF-8 (the usual case) and windows-1252 are read in place: the parser works on bytes (the delimiters
 * and quotes are ASCII in both) and decodes one cell at a time, so the file is never held a second time as a string. UTF-16 is
 * converted once.
 */
function sourceOf(input: Uint8Array): Source {
  const bytes = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { bytes: bytes.subarray(3), encoding: "utf-8" };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { bytes: utf16ToUtf8(bytes, 2, "utf-16le"), encoding: "utf-16le" };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { bytes: utf16ToUtf8(bytes, 2, "utf-16be"), encoding: "utf-16be" };
  return { bytes, encoding: isUtf8(bytes) ? "utf-8" : "windows-1252" };
}

const malformed = (row: number, reason: string): never => {
  throw new DataError("csv_malformed", `The file is malformed at record ${row}.`, { details: { row, reason } });
};
const tooLarge = () => new DataError("csv_cell_too_large", "A cell is larger than the limit.");

// windows-1252 differs from Latin-1 only in 0x80-0x9F
const HIGH = /[\u0080-\u009f]/;
const w1252 = new TextDecoder("windows-1252");
const Q = 0x22;
const LF = 0x0a;
const CR = 0x0d;

/**
 * The records of a UTF-8 file, one at a time (nothing is kept); a cell is decoded when it is read. With `limits` the cell size is
 * checked while a cell is read, so a huge or unterminated cell is refused before it is built, and rows, columns and
 * rows x columns are checked as the records arrive.
 */
function* records(src: Source, delimiter: string, limits?: CsvLimits, stats?: { skipped: number }): Generator<string[], void> {
  const buf = src.bytes;
  const latin = src.encoding === "windows-1252";
  const cellOf = (from: number, to: number): string => {
    if (!latin) return buf.toString("utf8", from, to);
    const t = buf.toString("latin1", from, to);
    return HIGH.test(t) ? w1252.decode(buf.subarray(from, to)) : t;
  };
  const d = delimiter.charCodeAt(0);
  const n = buf.length;
  const maxCell = limits?.maxCellBytes ?? Infinity;
  let i = 0;
  let count = 0;
  let width = 0;
  while (i < n) {
    const row = count + 1;
    // an empty line is skipped
    if (buf[i] === LF) { if (stats) stats.skipped++; i++; continue; }
    if (buf[i] === CR) { if (stats) stats.skipped++; i += buf[i + 1] === LF ? 2 : 1; continue; }
    const fields: string[] = [];
    for (;;) {
      let cell: string;
      if (buf[i] === Q) {
        i++;
        cell = "";
        let size = 0;
        for (;;) {
          const q = buf.indexOf(Q, i);
          if (q < 0) return malformed(row, "unterminated_quote");
          if (size + q - i > maxCell) throw tooLarge();
          const piece = cellOf(i, q);
          size += latin ? Buffer.byteLength(piece) : q - i;
          if (size > maxCell) throw tooLarge();
          cell += piece;
          if (buf[q + 1] === Q) { cell += '"'; size++; i = q + 2; continue; }
          i = q + 1;
          break;
        }
        const after = buf[i];
        if (!(i >= n || after === d || after === LF || after === CR)) return malformed(row, "bad_quote");
      } else {
        const start = i;
        while (i < n && buf[i] !== d && buf[i] !== LF && buf[i] !== CR) i++;
        if (i - start > maxCell) throw tooLarge();
        cell = cellOf(start, i);
        if (latin && Buffer.byteLength(cell) > maxCell) throw tooLarge();
      }
      fields.push(cell);
      if (limits && count === 0 && fields.length > limits.maxColumns) throw new DataError("csv_too_many_columns", "The file has more columns than the limit.");
      if (i < n && buf[i] === d) { i++; continue; }
      break;
    }
    if (i < n) i += buf[i] === CR && buf[i + 1] === LF ? 2 : 1;
    if (count === 0) width = fields.length;
    else if (fields.length > width) return malformed(row, "too_many_fields");
    count++;
    if (limits && count > 1) {
      if (count - 1 > limits.maxRows) throw new DataError("csv_too_many_rows", "The file has more rows than the limit.");
      if ((count - 1) * width > limits.maxCells) throw new DataError("csv_too_many_cells", "The file has more cells (rows times columns) than the limit.");
    }
    yield fields;
  }
}

function detectDelimiter(src: Source, limits: CsvLimits): string {
  let best = ",";
  let bestScore = 0;
  for (const d of DELIMITERS) {
    let score = 0;
    try {
      const recs: string[][] = [];
      for (const r of records(src, d, limits)) if (recs.push(r) >= 20) break;
      const h = recs[0]?.length ?? 0;
      if (h >= 2) score = recs.filter((r) => r.length === h).length;
    } catch {
      score = 0;
    }
    if (score > bestScore) {
      best = d;
      bestScore = score;
    }
  }
  return best;
}

const BOOL = /^(true|false|yes|no)$/i;
const INT = /^[+-]?(0|[1-9][0-9]*)$/;
const DEC = /^[+-]?((0|[1-9][0-9]*)(\.[0-9]+)?|\.[0-9]+)([eE][+-]?[0-9]+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STAMP = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?)(Z|[+-]\d{2}(?::\d{2})?)?$/;
const MIN64 = -(2n ** 63n);
const MAX64 = 2n ** 63n - 1n;

function fitsBigint(v: string): boolean {
  if (!INT.test(v) || v.length > 25) return false;
  const b = BigInt(v);
  return b >= MIN64 && b <= MAX64;
}
function isTimestamp(v: string): boolean {
  const m = STAMP.exec(v);
  if (!m) return false;
  const off = m[3];
  const iso = `${m[1]}T${m[2]}${off === undefined || off === "Z" ? "" : off.length === 3 ? `${off}:00` : off}`;
  return isIsoDate(iso);
}

/** The type of a column, decided cell by cell: a flag stays true while every cell so far fits (the first that still fits in the order below wins). */
class TypeState {
  private seen = false;
  private bool = true;
  private big = true;
  private num = true;
  private date = true;
  private stamp = true;
  add(v: string): void {
    this.seen = true;
    if (this.bool && !BOOL.test(v)) this.bool = false;
    if (this.big && !fitsBigint(v)) this.big = false;
    if (this.num && !(v.length <= 100 && DEC.test(v))) this.num = false;
    if (!this.date && !this.stamp) return;
    const d = DATE.test(v) && isIsoDate(v);
    if (!d) this.date = false;
    if (!d && !isTimestamp(v)) this.stamp = false;
  }
  type(): CsvColumn["type"] {
    if (!this.seen) return "text";
    return this.bool ? "boolean" : this.big ? "bigint" : this.num ? "numeric" : this.date ? "date" : this.stamp ? "timestamptz" : "text";
  }
}

const LOGICAL: Record<CsvColumn["type"], CsvColumn["logicalType"]> = {
  boolean: "boolean", bigint: "number", numeric: "number", date: "date", timestamptz: "timestamp", text: "text",
};

type Options = { delimiter?: string; limits?: Partial<CsvLimits> };
type Prepared = { src: Source; delimiter: string; limits: CsvLimits };

function prepare(input: Uint8Array, options: Options): Prepared {
  const limits = resolveLimits(options.limits);
  if (options.delimiter !== undefined && !DELIMITERS.includes(options.delimiter))
    throw new DataError("invalid_config", "The delimiter must be a comma, semicolon, tab or pipe.");
  if (input.length > limits.maxBytes) throw new DataError("csv_too_large", "The file is larger than the limit.");
  const src = sourceOf(input);
  if (src.bytes.includes(0)) throw new DataError("csv_invalid_encoding", "The file contains NUL characters.");
  if (!src.bytes.some((b) => b !== LF && b !== CR)) throw new DataError("csv_empty", "The file has no content.");
  return { src, delimiter: options.delimiter ?? detectDelimiter(src, limits), limits };
}

/** Takes the records of a file in order: the first is the header, the others feed the column types. Holds O(columns), never the rows. */
class Scanner {
  columns: CsvColumn[] = [];
  rowCount = 0;
  private types: TypeState[] = [];
  feed(rec: string[]): void {
    if (this.columns.length === 0) {
      const used = new Set<string>();
      this.columns = rec.map((h) => {
        // eslint-disable-next-line no-control-regex
        const label = h.replace(new RegExp("[\\u0000-\\u001F\\u007F\\u2028\\u2029]", "g"), " ").trim().slice(0, 200);
        return { name: sanitizeIdentifier(h, used), label, type: "text", logicalType: "text" };
      });
      this.types = rec.map(() => new TypeState());
      return;
    }
    this.rowCount++;
    for (let k = 0; k < rec.length; k++) if (rec[k] !== "") this.types[k]!.add(rec[k]!);
  }
  done(): CsvColumn[] {
    this.columns.forEach((c, k) => {
      c.type = this.types[k]!.type();
      c.logicalType = LOGICAL[c.type];
    });
    return this.columns;
  }
}

const padded = (rec: string[], width: number): (string | null)[] => {
  const row: (string | null)[] = new Array<string | null>(width).fill(null);
  for (let k = 0; k < rec.length; k++) if (rec[k] !== "") row[k] = rec[k]!;
  return row;
};

/**
 * Pure: bytes in, encoding, delimiter, typed columns and ALL rows out, in one parse. The rows are held in memory, so this is for
 * small files and tests; a server uses `scanCsv`, which keeps no rows.
 */
export function analyzeCsv(input: Uint8Array, options: Options = {}): CsvAnalysis {
  const { src, delimiter, limits } = prepare(input, options);
  const encoding = src.encoding;
  const stats = { skipped: 0 };
  const sc = new Scanner();
  const rows: (string | null)[][] = [];
  for (const rec of records(src, delimiter, limits, stats)) {
    sc.feed(rec);
    if (sc.rowCount > 0) rows.push(padded(rec, sc.columns.length));
  }
  return { encoding, delimiter, columns: sc.done(), rows, rowCount: sc.rowCount, skippedEmptyLines: stats.skipped };
}

export type CsvScan = Omit<CsvAnalysis, "rows"> & {
  /** A second parse of the file, row by row, padded to the header width: nothing is kept, so a caller can insert in batches. */
  rows(): Generator<(string | null)[], void>;
};

const RECORDS_PER_TURN = 2048;

/**
 * The same analysis as `analyzeCsv` without the rows: the memory is the decoded file plus O(columns), and the event loop gets a turn
 * every few thousand records. Every limit and every `DataError` is the same. `rows()` of the result re-reads the file.
 */
export async function scanCsv(input: Uint8Array, options: Options = {}): Promise<CsvScan> {
  const { src, delimiter, limits } = prepare(input, options);
  const encoding = src.encoding;
  const stats = { skipped: 0 };
  const sc = new Scanner();
  let n = 0;
  for (const rec of records(src, delimiter, limits, stats)) {
    sc.feed(rec);
    if (++n % RECORDS_PER_TURN === 0) await new Promise<void>((resolve) => setImmediate(resolve));
  }
  const columns = sc.done();
  const width = columns.length;
  function* rows(): Generator<(string | null)[], void> {
    let first = true;
    for (const rec of records(src, delimiter)) {
      if (first) first = false;
      else yield padded(rec, width);
    }
  }
  return { encoding, delimiter, columns, rowCount: sc.rowCount, skippedEmptyLines: stats.skipped, rows };
}
