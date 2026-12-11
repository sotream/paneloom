import { DataError } from "./errors.js";
import { idLikeColumns } from "./id-like.js";
import type { SchemaColumn, SchemaTable } from "./types.js";

/** The rules every adapter's introspection shares: which columns are hidden, personal-looking or category columns, and the budgets of samples, category values and distinct counts. */
export const MAX_TABLES = 500;
export const MAX_COLUMNS = 200;
export const MAX_ENUM_LABELS = 200;
/** Samples: rows looked at and the longest kept sample. */
export const SAMPLE_ROWS = 1000;
export const SAMPLE_CHARS = 100;
export const SENSITIVE = /pass(word)?|passwd|secret|token|api[_-]?key|ssn|card|cvv|iban|private[_-]?key/i;

/**
 * A column that gets no category values (the owner's list, `default-samples-for-naming-columns`). The short words match as whole words
 * (separated by anything that is not a letter, so `_` and `-` count), so `capacity` or `template` are not caught. Three groups:
 * names that suggest personal data (e-mail, phone, name, address, ip, birth, salary ...), free text, where a value may carry an instruction
 * for the model (subject, body, description, comment, note, message, text, title, summary, content), and people (owner, assignee, agent,
 * manager, rep, author, reviewer, approver, created_by, updated_by, sales_rep).
 */
export const PERSONAL = new RegExp(
  [
    "e[-_]?mail|phone|mobile|address|street|postal|birth|passport|licen[sc]e|account[-_]?(no|number)|salary|income",
    "(first|last|middle|full|sur|user|display|customer|contact|requester|author|reviewer)[-_]?name",
    "(^|[^a-z])(tel|telephone|fax|name|ip|dob|lat|lon|lng|zip|city|geo)($|[^a-z])",
    "(^|[^a-z])(subject|body|description|comments?|notes?|message|text|title|summary|content)($|[^a-z])",
    "(^|[^a-z])(owner|assignee|agent|manager|rep|author|reviewer|approver|created_by|updated_by|sales_rep)($|[^a-z])",
  ].join("|"),
  "i",
);
/** The most distinct values a category column may have, the longest value, and how many rows are looked at. */
export const CATEGORY_MAX = 20;
export const CATEGORY_CHARS = 64;
export const CATEGORY_ROWS = 10000;
export const CATEGORY_COLUMN_MS = 5000;
export const CATEGORY_TOTAL_MS = 20000;

export type Resolved = { samples: number; values: boolean; distinct: boolean; redactColumns: string[]; redactDefaults: boolean; relations: boolean; signals: boolean; variants: boolean };

export function resolveOptions(options: unknown): Resolved {
  const bad = () => new DataError("invalid_config", "The introspection options are not valid.");
  if (options === undefined) return { samples: 0, values: false, distinct: false, redactColumns: [], redactDefaults: true, relations: false, signals: false, variants: false };
  if (typeof options !== "object" || options === null || Array.isArray(options)) throw bad();
  const o = options as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!["samples", "values", "distinct", "redactColumns", "redactDefaults", "relations", "signals", "variants"].includes(k)) throw bad();
  const samples = o["samples"] ?? 0;
  if (typeof samples !== "number" || !Number.isInteger(samples) || samples < 0 || samples > 10) throw bad();
  const values = o["values"] ?? false;
  if (typeof values !== "boolean") throw bad();
  const distinct = o["distinct"] ?? false;
  if (typeof distinct !== "boolean") throw bad();
  const rc = o["redactColumns"] ?? [];
  if (!Array.isArray(rc) || !rc.every((x) => typeof x === "string")) throw bad();
  const rd = o["redactDefaults"] ?? true;
  if (typeof rd !== "boolean") throw bad();
  const relations = o["relations"] ?? false;
  if (typeof relations !== "boolean") throw bad();
  const signals = o["signals"] ?? false;
  if (typeof signals !== "boolean") throw bad();
  const variants = o["variants"] ?? false;
  if (typeof variants !== "boolean") throw bad();
  return { samples, values, distinct, redactColumns: rc as string[], redactDefaults: rd, relations, signals, variants };
}

/** A column is hidden when `redactColumns` lists it as `column` (in every table), `table.column` or `*.column`, or when the default pattern matches (unless `redactDefaults` is off). */
export const isHidden = (opts: Resolved, table: string, c: SchemaColumn) =>
  opts.redactColumns.includes(c.name) || opts.redactColumns.includes(`${table}.${c.name}`) || opts.redactColumns.includes(`*.${c.name}`) || (opts.redactDefaults && SENSITIVE.test(c.name));

/** Flags a hidden column as `redacted` and says why: `pattern` (the built-in name pattern, always on, wins) or `setting` (`redactColumns`). */
export function markHidden(opts: Resolved, table: string, c: SchemaColumn): void {
  c.redacted = true;
  c.hiddenBy = opts.redactDefaults && SENSITIVE.test(c.name) ? "pattern" : "setting";
}

/** A column is counted when its estimate is missing or in this band (the estimate cannot say whether it is above 50). */
export const DISTINCT_BAND = [25, 100] as const;
export const DISTINCT_EXACT_LIMIT = 51; // "more than 50" is all that is asked
export const DISTINCT_COLUMN_MS = 2000;
export const DISTINCT_TOTAL_MS = 10000;
export const DISTINCT_MAX_COLUMNS = 40;

/** The data checks (`quality-signals`): rows read per table, milliseconds per statement and in all, tables and number columns looked at, and the share of distinct values that makes an id column "nearly unique". */
export const SIGNAL_ROWS = 100000;
export const SIGNAL_TABLE_MS = 2000;
export const SIGNAL_TOTAL_MS = 8000;
export const SIGNAL_MAX_TABLES = 40;
export const SIGNAL_MAX_NUMBER_COLUMNS = 20;
export const NEAR_UNIQUE = 0.9;

/** What one bounded read of a column gives: `nn` non-null and `d` distinct values (id-like columns), and whether a value below 0 or equal to 0 was found (number columns). Counts and booleans only. */
export type ColumnRead = { nn?: number; d?: number; negative?: boolean; zero?: boolean };

/** The columns of a table a data check may read: the id-like ones (not already unique by the catalog) and at most 20 number columns that are none of those, hidden or personal-looking. */
export function signalPlan(t: SchemaTable, opts: Resolved): { ids: string[]; numbers: string[] } {
  const idLike = idLikeColumns(t, opts.redactColumns);
  const ok = (c: SchemaColumn) => !c.redacted && !isHidden(opts, t.name, c) && !PERSONAL.test(c.name);
  const ids = t.columns.filter((c) => idLike.includes(c.name) && ok(c) && !c.unique).map((c) => c.name);
  const numbers = t.columns.filter((c) => c.type === "number" && !idLike.includes(c.name) && ok(c)).slice(0, SIGNAL_MAX_NUMBER_COLUMNS).map((c) => c.name);
  return { ids, numbers };
}

/** Marks the columns that are the only column of a unique key (from the catalog, no table read): never a hidden or personal-looking one. */
export function markCatalogUnique(t: SchemaTable, names: Iterable<string>, opts: Resolved): void {
  const set = new Set(names);
  for (const c of t.columns) if (set.has(c.name) && !c.redacted && !isHidden(opts, t.name, c) && !PERSONAL.test(c.name)) c.unique = true;
}

/**
 * Turns what the bounded read of a table gave into the fields. `n` is the count over at most SIGNAL_ROWS + 1 rows: above SIGNAL_ROWS the table gets
 * `rows: 100000, rowsMore: true` and no uniqueness (it was found on a cut). `unique` needs `d = nn > 0`; `duplicates = nn - d` needs `d >= 0.9 * nn`
 * (integer arithmetic, so no rounding). A flag that was not found is never set to `false`. Both adapters call this.
 */
export function applySignals(t: SchemaTable, n: number, reads: ReadonlyMap<string, ColumnRead>): void {
  const more = n > SIGNAL_ROWS;
  t.rows = more ? SIGNAL_ROWS : n;
  if (more) t.rowsMore = true;
  for (const c of t.columns) {
    const r = reads.get(c.name);
    if (!r) continue;
    if (!more && r.nn !== undefined && r.d !== undefined && r.nn > 0) {
      if (r.d === r.nn) c.unique = true;
      else if (r.d < r.nn && r.d * 10 >= r.nn * Math.round(NEAR_UNIQUE * 10)) c.duplicates = r.nn - r.d;
    }
    if (r.negative === true) c.hasNegative = true;
    if (r.zero === true) c.hasZero = true;
  }
}

/** The statement time of the next data-check read: the table limit, cut to what is left of the 8 s in all; 0 or less means the budget is spent and the checks stop. */
export const signalBudget = (started: number, now = Date.now()): number => Math.min(SIGNAL_TABLE_MS, SIGNAL_TOTAL_MS - (now - started));
