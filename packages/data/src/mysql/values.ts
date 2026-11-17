import type { JsonValue, LogicalType } from "../types.js";

const DATETIME = /^(\d{4,})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d):(\d\d)(?:\.(\d{1,9}))?)?$/;

/** A `0x` form of at most 64 bytes, for a value that has no JSON form. */
const hex = (b: Uint8Array): string => `0x${Buffer.from(b.subarray(0, 64)).toString("hex")}`;

function number(v: unknown): JsonValue {
  if (typeof v === "bigint") return Number(v);
  const n = typeof v === "number" ? v : typeof v === "string" || typeof v === "boolean" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function bool(v: unknown): JsonValue {
  if (v instanceof Uint8Array) return v.some((b) => b !== 0); // BIT(1)
  if (typeof v === "string") return v !== "0" && v !== "";
  if (typeof v === "bigint") return v !== 0n;
  return v !== 0 && v !== false;
}

/** `YYYY-MM-DD`; the zero date (and any date the calendar does not have) is `null`. */
function date(v: unknown): JsonValue {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const m = typeof v === "string" ? DATETIME.exec(v) : null;
  if (!m || Number(m[2]) < 1 || Number(m[3]) < 1) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** An ISO 8601 UTC string with milliseconds and `Z`: a `DATETIME` and a `TIMESTAMP` are both read in UTC (the session time zone is `+00:00`). */
function timestamp(v: unknown): JsonValue {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  const m = typeof v === "string" ? DATETIME.exec(v) : null;
  if (!m || Number(m[2]) < 1 || Number(m[3]) < 1) return null;
  const ms = ((m[7] ?? "") + "000").slice(0, 3);
  return `${m[1]}-${m[2]}-${m[3]}T${m[4] ?? "00"}:${m[5] ?? "00"}:${m[6] ?? "00"}.${ms}Z`;
}

/** A driver value as a JSON value, by the logical type of its result column and not by the driver's own conversion. */
export function mapValue(v: unknown, type: LogicalType): JsonValue {
  if (v === null || v === undefined) return null;
  switch (type) {
    case "number": return number(v);
    case "boolean": return bool(v);
    case "date": return date(v);
    case "timestamp": return timestamp(v);
    case "text": return v instanceof Uint8Array ? hex(v) : String(v);
    default:
      if (v instanceof Uint8Array) return hex(v);
      if (typeof v === "object") return v instanceof Date ? v.toISOString() : JSON.stringify(v);
      return String(v);
  }
}
