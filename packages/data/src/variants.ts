import { isHidden, type Resolved } from "./introspect-shared.js";
import type { SchemaTable, VariantsOfColumn } from "./types.js";

/** The value variants (`value-variants`): rows read per column, distinct raw values and the longest one, tables and text columns read, groups and values kept, statement and total time. */
export const VARIANT_ROWS = 100000;
export const VARIANT_MAX_DISTINCT = 1000;
export const VARIANT_MAX_CHARS = 100;
export const VARIANT_MAX_TABLES = 40;
export const VARIANT_MAX_COLUMNS = 20;
export const VARIANT_MAX_GROUPS = 50;
export const VARIANT_MAX_VALUES = 20;
export const VARIANT_COLUMN_MS = 2000;
export const VARIANT_TOTAL_MS = 10000;

/** The normalized key of a raw value: NFKC, every run of white space (Unicode `White_Space` and U+FEFF) one space, trimmed, then `toLowerCase()` (never a locale function). */
export const variantKey = (value: string): string => value.normalize("NFKC").replace(/[\p{White_Space}\uFEFF]+/gu, " ").trim().toLowerCase();

/** Trimmed and single-spaced: no white space at either end, every white-space run one U+0020. */
const clean = (v: string): boolean => !/^[\p{White_Space}\uFEFF]|[\p{White_Space}\uFEFF]$|[^\S ]| {2}/u.test(v);
const bytes = (a: string, b: string): number => Buffer.compare(Buffer.from(a), Buffer.from(b));
const byRowsThenBytes = <T>(rows: (x: T) => number, name: (x: T) => string) => (a: T, b: T): number => rows(b) - rows(a) || bytes(name(a), name(b));

/** The suggested name of a group of raw values: the one with the most rows; on a tie a trimmed, single-spaced one, then the first in UTF-8 byte order. `values` is sorted largest first, ties by bytes (as `groupVariants` does). */
export function suggestName(values: readonly { value: string; rows: number }[]): string {
  const sorted = [...values].sort(byRowsThenBytes((x) => x.rows, (x) => x.value));
  const top = sorted.filter((x) => x.rows === sorted[0]!.rows);
  return (top.find((x) => clean(x.value)) ?? top[0]!).value;
}

/**
 * Groups raw values (each with its row count) by `variantKey`: a group has at least 2 distinct raw values; a value with an empty key is left out. Groups and values
 * are largest first (ties by UTF-8 bytes), at most 50 groups and 20 values; `more` marks a cut, `partial` a column of more than 100 000 rows read. Undefined when no group.
 */
export function groupVariants(rows: readonly { value: string; rows: number }[]): VariantsOfColumn | undefined {
  const byKey = new Map<string, { value: string; rows: number }[]>();
  for (const r of rows) {
    const k = variantKey(r.value);
    if (k === "") continue;
    byKey.set(k, [...(byKey.get(k) ?? []), r]);
  }
  const groups = [...byKey.values()]
    .filter((vs) => vs.length >= 2)
    .map((vs) => {
      const values = [...vs].sort(byRowsThenBytes((x) => x.rows, (x) => x.value));
      return { name: suggestName(values), rows: values.reduce((n, x) => n + x.rows, 0), values: values.slice(0, VARIANT_MAX_VALUES).map((x) => ({ value: x.value, rows: x.rows })), ...(values.length > VARIANT_MAX_VALUES && { more: true as const }) };
    })
    .sort(byRowsThenBytes((g) => g.rows, (g) => g.name));
  if (groups.length === 0) return undefined;
  const total = rows.reduce((n, r) => n + r.rows, 0);
  return { groups: groups.slice(0, VARIANT_MAX_GROUPS), rows: total, ...(groups.length > VARIANT_MAX_GROUPS && { more: true as const }), ...(total > VARIANT_ROWS && { partial: true as const }) };
}

/** What an adapter does with the rows of one column read: the distinct and length caps (a column over either gets nothing), then the groups. */
export function variantsOfRead(rows: readonly { value: string; rows: number }[]): VariantsOfColumn | undefined {
  if (rows.length > VARIANT_MAX_DISTINCT || rows.some((r) => [...r.value].length > VARIANT_MAX_CHARS)) return undefined;
  return groupVariants(rows);
}

/** The columns of a table read for variants: text, not hidden, not unique by the catalog (`uniques`), at most 20 in schema order. The `PERSONAL` list does not apply. */
export function variantPlan(t: SchemaTable, opts: Resolved, uniques: ReadonlySet<string>): string[] {
  if (t.kind === "view") return [];
  return t.columns.filter((c) => c.type === "text" && !c.redacted && !isHidden(opts, t.name, c) && !uniques.has(c.name)).slice(0, VARIANT_MAX_COLUMNS).map((c) => c.name);
}

/** The statement time of the next variants read: the column limit cut to what is left of the 10 s in all; 0 or less means the budget is spent. */
export const variantBudget = (started: number, now = Date.now()): number => Math.min(VARIANT_COLUMN_MS, VARIANT_TOTAL_MS - (now - started));
