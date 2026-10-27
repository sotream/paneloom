import { DataError } from "../errors.js";
import { isIsoDate } from "../compile.js";
import { sanitizeIdentifier } from "./sanitize.js";

export type CsvLimits = { maxBytes: number; maxRows: number; maxColumns: number; maxCellBytes: number };
export const csvDefaultLimits: Readonly<CsvLimits> = Object.freeze({
  maxBytes: 52_428_800,
  maxRows: 1_000_000,
  maxColumns: 200,
  maxCellBytes: 65_536,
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

function decode(bytes: Uint8Array): { text: string; encoding: CsvAnalysis["encoding"] } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "utf-8" };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "utf-16le" };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "utf-16be" };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" };
  }
}

type Parsed = { records: string[][]; skipped: number };
type ParseOptions = { maxRecords?: number; limits?: CsvLimits };

const malformed = (row: number, reason: string): never => {
  throw new DataError("csv_malformed", `The file is malformed at record ${row}.`, { details: { row, reason } });
};

function parse(text: string, delimiter: string, opts: ParseOptions = {}): Parsed {
  const records: string[][] = [];
  let skipped = 0;
  const n = text.length;
  let i = 0;
  const limits = opts.limits;
  const checkCell = (cell: string) => {
    if (limits && (cell.length > limits.maxCellBytes || Buffer.byteLength(cell) > limits.maxCellBytes))
      throw new DataError("csv_cell_too_large", "A cell is larger than the limit.");
  };
  while (i < n) {
    if (opts.maxRecords !== undefined && records.length >= opts.maxRecords) break;
    const row = records.length + 1;
    // an empty line is skipped
    if (text[i] === "\n") { skipped++; i++; continue; }
    if (text[i] === "\r") { skipped++; i += text[i + 1] === "\n" ? 2 : 1; continue; }
    const fields: string[] = [];
    for (;;) {
      let cell = "";
      if (text[i] === '"') {
        i++;
        for (;;) {
          if (i >= n) return malformed(row, "unterminated_quote");
          if (text[i] === '"') {
            if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
            i++;
            break;
          }
          cell += text[i];
          i++;
        }
        const after = text[i];
        if (!(i >= n || after === delimiter || after === "\n" || after === "\r")) return malformed(row, "bad_quote");
      } else {
        const start = i;
        while (i < n && text[i] !== delimiter && text[i] !== "\n" && text[i] !== "\r") i++;
        cell = text.slice(start, i);
      }
      checkCell(cell);
      fields.push(cell);
      if (limits && records.length === 0 && fields.length > limits.maxColumns)
        throw new DataError("csv_too_many_columns", "The file has more columns than the limit.");
      if (i < n && text[i] === delimiter) { i++; continue; }
      break;
    }
    if (i < n) i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
    if (records.length > 0 && fields.length > records[0]!.length) return malformed(row, "too_many_fields");
    records.push(fields);
    if (limits && records.length - 1 > limits.maxRows) throw new DataError("csv_too_many_rows", "The file has more rows than the limit.");
  }
  return { records, skipped };
}

function detectDelimiter(text: string): string {
  let best = ",";
  let bestScore = 0;
  for (const d of DELIMITERS) {
    let score = 0;
    try {
      const { records } = parse(text, d, { maxRecords: 20 });
      const h = records[0]?.length ?? 0;
      if (h >= 2) score = records.filter((r) => r.length === h).length;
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

function inferType(values: string[]): CsvColumn["type"] {
  if (values.length === 0) return "text";
  if (values.every((v) => BOOL.test(v))) return "boolean";
  if (values.every(fitsBigint)) return "bigint";
  if (values.every((v) => v.length <= 100 && DEC.test(v))) return "numeric";
  if (values.every((v) => DATE.test(v) && isIsoDate(v))) return "date";
  if (values.every((v) => (DATE.test(v) && isIsoDate(v)) || isTimestamp(v))) return "timestamptz";
  return "text";
}

const LOGICAL: Record<CsvColumn["type"], CsvColumn["logicalType"]> = {
  boolean: "boolean", bigint: "number", numeric: "number", date: "date", timestamptz: "timestamp", text: "text",
};

/** Pure: bytes in, encoding, delimiter, typed columns and rows out. */
export function analyzeCsv(input: Uint8Array, options: { delimiter?: string; limits?: Partial<CsvLimits> } = {}): CsvAnalysis {
  const limits = resolveLimits(options.limits);
  if (options.delimiter !== undefined && !DELIMITERS.includes(options.delimiter))
    throw new DataError("invalid_config", "The delimiter must be a comma, semicolon, tab or pipe.");
  if (input.length > limits.maxBytes) throw new DataError("csv_too_large", "The file is larger than the limit.");
  const { text, encoding } = decode(input);
  if (text.includes("\0")) throw new DataError("csv_invalid_encoding", "The file contains NUL characters.");
  if (text.replace(/[\r\n]/g, "") === "") throw new DataError("csv_empty", "The file has no content.");
  const delimiter = options.delimiter ?? detectDelimiter(text);
  const { records, skipped } = parse(text, delimiter, { limits });
  const header = records[0]!;
  const used = new Set<string>();
  const columns: CsvColumn[] = header.map((h) => {
    // eslint-disable-next-line no-control-regex
    const label = h.replace(new RegExp("[\\u0000-\\u001F\\u007F\\u2028\\u2029]", "g"), " ").trim().slice(0, 200);
    return { name: sanitizeIdentifier(h, used), label, type: "text", logicalType: "text" };
  });
  const rows = records.slice(1).map((r) => {
    const row: (string | null)[] = r.map((c) => (c === "" ? null : c));
    while (row.length < columns.length) row.push(null);
    return row;
  });
  columns.forEach((c, k) => {
    c.type = inferType(rows.flatMap((r) => (r[k] === null ? [] : [r[k] as string])));
    c.logicalType = LOGICAL[c.type];
  });
  return { encoding, delimiter, columns, rows, rowCount: rows.length, skippedEmptyLines: skipped };
}
