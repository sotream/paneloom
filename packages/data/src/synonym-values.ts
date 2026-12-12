import type { DataSourceAdapter, Connection, SchemaColumn, SchemaTable } from "./types.js";
import { PERSONAL } from "./introspect-shared.js";
import { suggestName, variantKey } from "./variants.js";

/** The cap and bounds of the values sent for synonyms (`value-synonyms`): the cap of category values, at most 20 keys of at most 64 characters, the first 10 000 rows, 5 s. */
export const SYNONYM_MAX_KEYS = 20;
export const SYNONYM_MAX_CHARS = 64;
export const SYNONYM_ROWS = 10000;
export const SYNONYM_READ_MS = 5000;

const WORD = (w: string) => new RegExp(`(?<![a-z])${w}(?![a-z])`, "gi");
const PERSON_NAME = /(first|last|middle|full|sur|user|display|customer|contact|requester|author|reviewer)[-_]?name/i;

/**
 * The one exception to the personal-data list: a column named `city`. The word `city` (and a lone `name` word, as in `city_name`) is taken out of the name and what is left must match
 * nothing in `PERSONAL`: `city`, `city_name`, `billing_city` qualify; `city_email`, `home_city_street`, `city_notes`, `first_name_city` do not. No content test.
 */
export function isCityName(name: string): boolean {
  if (!WORD("city").test(name)) return false;
  const rest = name.replace(WORD("city"), " ");
  if (PERSON_NAME.test(rest)) return false;
  return !PERSONAL.test(rest.replace(WORD("name"), " "));
}

/** A column whose values may be read for synonyms by its schema entry: a city column of text type, of a table or materialized view, not hidden. Uniqueness is asked of the catalog in `readCityKeys` (the `unique` flag skips the personal-data names, so it is not set for a city). */
export const synonymColumn = (t: Pick<SchemaTable, "kind">, c: SchemaColumn): boolean =>
  t.kind !== "view" && c.type === "text" && c.redacted !== true && isCityName(c.name);

/** One key of the column: the representative spelling that is sent and every raw spelling it stands for. */
export type CityKey = { rep: string; values: { value: string; rows: number }[] };

/** The keys of raw values by `variantKey`, or undefined over the cap (more than 20 keys, a value of more than 64 characters). Sorted by representative (UTF-8 bytes) so the same values give the same list. */
export function cityKeysOf(rows: readonly { value: string; rows: number }[]): CityKey[] | undefined {
  if (rows.some((r) => [...r.value].length > SYNONYM_MAX_CHARS)) return undefined;
  const by = new Map<string, { value: string; rows: number }[]>();
  for (const r of rows) {
    const k = variantKey(r.value);
    if (k !== "") by.set(k, [...(by.get(k) ?? []), r]);
  }
  if (by.size > SYNONYM_MAX_KEYS) return undefined;
  return [...by.values()].map((values) => ({ rep: suggestName(values), values })).sort((a, b) => Buffer.compare(Buffer.from(a.rep), Buffer.from(b.rep)));
}

/**
 * The keys of a city column, by one read-only query (`DataSourceAdapter.readValues`: the first 10 000 non-null rows, 5 s). Undefined when the column is not one that may be sent
 * (checked here against the schema and the catalog), the read fails, or the column is over the cap. The result is never logged or stored by this function.
 */
export async function readCityKeys(adapter: DataSourceAdapter, conn: Connection, table: SchemaTable, column: string): Promise<CityKey[] | undefined> {
  const c = table.columns.find((x) => x.name === column);
  if (!c || !synonymColumn(table, c) || !adapter.readValues || !adapter.uniqueColumns) return undefined;
  // fail closed: a column unique by the catalog, or one that cannot be told, is not read
  const unique = await adapter.uniqueColumns(conn, table.name);
  if (!unique || c.unique === true || unique.includes(column)) return undefined;
  const rows = await adapter.readValues(conn, table.name, column, { timeoutMs: SYNONYM_READ_MS, rows: SYNONYM_ROWS });
  return rows && cityKeysOf(rows);
}
