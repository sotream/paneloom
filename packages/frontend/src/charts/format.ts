import { formatBucketDate, formatTimestamp, isTimestamp } from "@paneloom/catalog/date-format";
import { noCategory } from "../messages.js";

export type NumberFormat = "number" | "percent" | "currency";

// A formatter is built once per option set: building one per cell is what made 80,000 cells cost 300 ms (#1204).
const formatters = new Map<string, Intl.NumberFormat>();
const formatter = (key: string, options: Intl.NumberFormatOptions) => {
  let f = formatters.get(key);
  if (!f) formatters.set(key, (f = new Intl.NumberFormat("en-US", options)));
  return f;
};
const nf = (n: number, decimals?: number) => formatter(`n${decimals}`, { minimumFractionDigits: decimals ?? 0, maximumFractionDigits: decimals ?? 2 }).format(n);

/**
 * English formats of the catalog: a percent is a fraction shown times 100; `unit` follows number and percent, leads currency.
 * A currency value goes by precedence: the widget's `unit` (as `<unit> <number>`), else the source's `currency` code through
 * `Intl.NumberFormat` (the currency's own number of fraction digits, or exactly `decimals`), else the plain number. A code `Intl` does not know falls back to the plain number.
 * `fraction` decides the digits of a currency value that has no `decimals`: "full" (the default) the currency's own digits,
 * "none" a whole number, "auto" the digits only when |value| < 1000 (a big amount is rounded, not shown with cents).
 */
export function formatValue(
  v: unknown,
  format: NumberFormat = "number",
  o: { decimals?: number; unit?: string; currency?: string | null; fraction?: "full" | "none" | "auto" } = {},
): string {
  if (v === null || v === undefined || v === "") return "–";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (format === "currency") {
    if (o.unit) return `${o.unit} ${nf(n, o.decimals)}`;
    if (o.currency) {
      try {
        const none = o.fraction === "none" || (o.fraction === "auto" && Math.abs(n) >= 1000);
        const digits = o.decimals !== undefined ? { minimumFractionDigits: o.decimals, maximumFractionDigits: o.decimals } : none ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
        return formatter(`c${o.currency}${JSON.stringify(digits)}`, { style: "currency", currency: o.currency, ...digits }).format(n);
      } catch {
        // an unknown code: the plain number below
      }
    }
    return nf(n, o.decimals);
  }
  const s = format === "percent" ? `${nf(n * 100, o.decimals)}%` : nf(n, o.decimals);
  return o.unit ? `${s} ${o.unit}` : s;
}

/** At most 3 significant digits, half away from zero. */
const sig3 = (x: number) => Number(x.toPrecision(3));
const plain = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 20 });

/** The unsigned compact magnitude of `a >= 0`: "0.125", "1,634", "11.5K", "1.53M", "2.5B". */
function compactMagnitude(a: number): string {
  if (a < 1000) return plain(sig3(a)); // 999.6 gives 1000, written "1,000"
  if (a < 9999.5) return plain(Math.round(a));
  // round the unscaled value first (exact for integers, half away from zero), then pick the unit and scale
  const r = sig3(a);
  const unit = r < 1e6 ? 0 : r < 1e9 ? 1 : 2; // 0 K, 1 M, 2 B
  return `${plain(sig3(r / 1000 ** (unit + 1)))}${"KMB"[unit]}`;
}

/** The symbol or code `Intl` writes before an amount in `currency` ("$", "UAH "), or undefined for a code it does not know. */
function currencyPrefix(currency: string): string | undefined {
  try {
    const parts = new Intl.NumberFormat("en-US", { style: "currency", currency }).formatToParts(1);
    const i = parts.findIndex((p) => p.type === "currency");
    const code = parts[i]?.value;
    if (code === undefined || i > parts.findIndex((p) => p.type === "integer")) return undefined;
    return `${code}${parts[i + 1]?.type === "literal" ? "\u00a0" : ""}`;
  } catch {
    return undefined;
  }
}

/** `a >= 0` with `d` decimals, half away from zero, when it stays under 1,000; undefined otherwise (the value keeps its label). */
const roundedUnder1000 = (a: number, d: number): string | undefined => {
  const s = a.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return Number(s.replace(/,/g, "")) < 1000 ? s : undefined;
};

/**
 * The compact label of a chart ("Compact format of chart labels"): K, M, B, at most 3 significant digits, whole numbers from 1,000 to 9,999,
 * en-US. `decimals` pads and rounds the values under 1,000 (a `percent` counts times 100); a value that rounds to 1,000 keeps its label.
 * A `percent` is not compacted. `axis` writes the magnitude alone (the currency is the axis caption).
 */
export function formatCompact(
  v: unknown,
  format: NumberFormat = "number",
  o: { unit?: string; currency?: string | null; axis?: boolean; decimals?: number } = {},
): string {
  if (format === "percent") {
    const n = v === null || v === undefined || v === "" ? Number.NaN : Number(v);
    const pct = o.decimals !== undefined && Number.isFinite(n) ? roundedUnder1000(Math.abs(n) * 100, o.decimals) : undefined;
    if (pct === undefined) return formatValue(v, format, o.unit ? { unit: o.unit } : {});
    return `${n < 0 && /[1-9]/.test(pct) ? "-" : ""}${pct}%${o.unit ? ` ${o.unit}` : ""}`;
  }
  if (v === null || v === undefined || v === "") return "–";
  const n = Number(v);
  if (!Number.isFinite(n)) return "–";
  const a = Math.abs(n);
  const rounded = o.decimals !== undefined ? roundedUnder1000(a, o.decimals) : undefined;
  const mag = rounded ?? compactMagnitude(a);
  const sign = n < 0 && /[1-9]/.test(mag) ? "-" : "";
  if (o.axis) return `${sign}${mag}`;
  if (format === "currency") {
    if (o.unit) return `${o.unit} ${sign}${mag}`;
    return `${sign}${(o.currency ? currencyPrefix(o.currency) : undefined) ?? ""}${mag}`;
  }
  return o.unit ? `${sign}${mag} ${o.unit}` : `${sign}${mag}`;
}

/** The shared decimals of one chart's bar labels ("Bar labels share one number of decimals"), over the values in shown order; missing values are skipped. */
export function labelDecimals(values: readonly unknown[], format: NumberFormat = "number"): number {
  const scale = format === "percent" ? 100 : 1;
  // only the values under 1,000 (percent: times 100) take the decimals; the others keep their K, M, B or whole-number label
  const shown = values.map((v) => {
    const n = v === null || v === undefined || v === "" ? Number.NaN : Number(v) * scale;
    return Number.isFinite(n) && Math.abs(n) < 1000 ? { n, label: formatCompact(v, format) } : undefined;
  });
  const decimalsOf = (label: string) => label.match(/\.(\d+)/)?.[1]?.length ?? 0;
  const cap = Math.max(0, ...shown.flatMap((s) => (s ? [decimalsOf(s.label)] : []))); // never more than the labels show today
  const round = (x: number, d: number) => (Math.sign(x) * Math.round(Math.abs(x) * 10 ** d)) / 10 ** d;
  const fits = (d: number) => {
    const r = shown.map((s) => (s ? round(s.n, d) : undefined));
    if (shown.some((s, i) => s && s.n !== 0 && r[i] === 0)) return false;
    return shown.every((s, i) => !(s && shown[i + 1] && s.label !== shown[i + 1]?.label && r[i] === r[i + 1]));
  };
  let d = 0;
  while (d < cap && !fits(d)) d++;
  return d;
}

/** A bucketed date by its bucket ("1 Feb 2026", "Feb 2026", "Q1 2026", "2026", "1 Feb 2026, 14:00"): `date-formats`. */
export const formatBucket = (v: unknown, bucket: string): string => formatBucketDate(String(v ?? ""), bucket);

/**
 * A table cell: bucketed dates, a plain date as "1 Feb 2026", a raw timestamp as "1 Feb 2026, 14:30" in UTC (the day alone with `dayOnly`, when every value of
 * its column is at midnight), grouped numbers, everything else as text.
 */
export function formatCell(v: unknown, bucket?: string, o: { dayOnly?: boolean } = {}): string {
  if (v === null || v === undefined) return "";
  if (bucket) return formatBucket(v, bucket);
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return formatBucketDate(v);
    if (isTimestamp(v)) return formatTimestamp(v, o);
  }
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

/** The exact text of a currency value: the source's currency with its own fraction digits ("€1,344,500.00"). Undefined without a currency. */
export const exactCurrency = (v: unknown, currency: string | null | undefined): string | undefined =>
  currency ? formatValue(v, "currency", { currency, fraction: "full" }) : undefined;

/** True when a value has a non-zero fraction in the currency's own digits (so a column of them shows the digits). */
export function hasFraction(v: unknown, currency: string): boolean {
  const n = Number(v);
  if (v === null || v === undefined || v === "" || !Number.isFinite(n)) return false;
  try {
    const d = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
    const scale = 10 ** d;
    return Math.round(Math.abs(n) * scale) % scale !== 0;
  } catch {
    return false;
  }
}
