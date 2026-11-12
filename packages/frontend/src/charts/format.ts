import { noCategory } from "../messages.js";

export type NumberFormat = "number" | "percent" | "currency";

const nf = (n: number, decimals?: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: decimals ?? 0, maximumFractionDigits: decimals ?? 2 });

/**
 * English formats of the catalog: a percent is a fraction shown times 100; `unit` follows number and percent, leads currency.
 * A currency value goes by precedence: the widget's `unit` (as `<unit> <number>`), else the source's `currency` code through
 * `Intl.NumberFormat` (the currency's own number of fraction digits, or exactly `decimals`; `whole` drops them for a
 * crowded axis), else the plain number. A code `Intl` does not know falls back to the plain number.
 */
export function formatValue(v: unknown, format: NumberFormat = "number", o: { decimals?: number; unit?: string; currency?: string | null; whole?: boolean } = {}): string {
  if (v === null || v === undefined || v === "") return "–";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (format === "currency") {
    if (o.unit) return `${o.unit} ${nf(n, o.decimals)}`;
    if (o.currency) {
      try {
        const digits = o.decimals !== undefined ? { minimumFractionDigits: o.decimals, maximumFractionDigits: o.decimals } : o.whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
        return new Intl.NumberFormat("en-US", { style: "currency", currency: o.currency, ...digits }).format(n);
      } catch {
        // an unknown code: the plain number below
      }
    }
    return nf(n, o.decimals);
  }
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
