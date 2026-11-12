import { noCategory } from "../messages.js";

export type NumberFormat = "number" | "percent" | "currency";

const nf = (n: number, decimals?: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: decimals ?? 0, maximumFractionDigits: decimals ?? 2 });

/** English formats of the catalog: a percent is a fraction shown times 100; `unit` follows number and percent, leads currency. */
export function formatValue(v: unknown, format: NumberFormat = "number", o: { decimals?: number; unit?: string } = {}): string {
  if (v === null || v === undefined || v === "") return "–";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (format === "currency") return o.unit ? `${o.unit} ${nf(n, o.decimals)}` : nf(n, o.decimals);
  const s = format === "percent" ? `${nf(n * 100, o.decimals)}%` : nf(n, o.decimals);
  return o.unit ? `${s} ${o.unit}` : s;
}

/** Day, week, month, quarter and year buckets show `YYYY-MM-DD`; hour buckets `YYYY-MM-DD HH:00`. */
export function formatBucket(v: unknown, bucket: string): string {
  const s = String(v ?? "");
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return s;
  return bucket === "hour" ? `${s.slice(0, 10)} ${s.slice(11, 13) || "00"}:00` : s.slice(0, 10);
}

/** A table cell: bucketed dates, grouped numbers, everything else as text. */
export function formatCell(v: unknown, bucket?: string): string {
  if (v === null || v === undefined) return "";
  if (bucket) return formatBucket(v, bucket);
  if (typeof v === "number") return v.toLocaleString("en-US");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** No value: null, undefined, an empty string or only whitespace. */
export const isBlank = (v: unknown): boolean => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/** The label of a category: `(No <label>)` where there is no value (`label` names the field), otherwise like `formatCell`. */
export function categoryText(v: unknown, bucket?: string, label?: string): string {
  return isBlank(v) ? noCategory(label) : formatCell(v, bucket);
}
