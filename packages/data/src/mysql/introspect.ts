import {
  CATEGORY_CHARS, CATEGORY_COLUMN_MS, CATEGORY_MAX, CATEGORY_ROWS, CATEGORY_TOTAL_MS, DISTINCT_BAND, DISTINCT_COLUMN_MS, DISTINCT_EXACT_LIMIT,
  DISTINCT_MAX_COLUMNS, DISTINCT_TOTAL_MS, MAX_COLUMNS, SIGNAL_MAX_TABLES, SIGNAL_ROWS, signalBudget, applySignals, markCatalogUnique, signalPlan, type ColumnRead, MAX_ENUM_LABELS, MAX_TABLES, PERSONAL, SAMPLE_CHARS, SAMPLE_ROWS,
  isHidden, markHidden, resolveOptions, type Resolved,
} from "../introspect-shared.js";
import { VARIANT_COLUMN_MS, VARIANT_MAX_CHARS, VARIANT_MAX_TABLES, VARIANT_ROWS, VARIANT_MAX_DISTINCT, variantBudget, variantPlan, variantsOfRead } from "../variants.js";
import { filterRelations, type RawRelation } from "../relations.js";
import type { IntrospectOptions, LogicalType, Schema, SchemaColumn, SchemaTable } from "../types.js";
import { SESSION_HARD_MS, inReadSession, type MysqlConnection, type Reader } from "./connection.js";
import { mapValue } from "./values.js";

const NUMBERS = new Set(["tinyint", "smallint", "mediumint", "int", "integer", "bigint", "decimal", "numeric", "float", "double", "real", "year"]);
const TEXTS = new Set(["char", "varchar", "tinytext", "text", "mediumtext", "longtext", "enum", "set", "uuid"]);

/** The logical type of a column from `DATA_TYPE` and `COLUMN_TYPE`; `tinyint(1)` and `bit(1)` are booleans (MariaDB's JSON is `longtext`, so text). */
export function logicalType(dataType: string, columnType: string): LogicalType {
  const dt = dataType.toLowerCase();
  const ct = columnType.toLowerCase();
  if (ct.startsWith("tinyint(1)") || ct === "bit(1)") return "boolean";
  if (NUMBERS.has(dt)) return "number";
  if (TEXTS.has(dt)) return "text";
  if (dt === "date") return "date";
  if (dt === "datetime" || dt === "timestamp") return "timestamp";
  return "other";
}

/** The labels of `enum('a','b','it''s')` in the order written (a doubled quote is one quote; a comma or parenthesis inside quotes is part of the label), or `undefined` when the text is not that form. */
export function parseEnumLabels(columnType: string): string[] | undefined {
  if (!/^enum\(/i.test(columnType)) return undefined;
  const out: string[] = [];
  let i = 5;
  for (;;) {
    if (columnType[i] !== "'") return undefined;
    let label = "";
    i++;
    for (;;) {
      const ch = columnType[i];
      if (ch === undefined) return undefined;
      if (ch === "\\" && i + 1 < columnType.length) {
        label += columnType[i + 1];
        i += 2;
      } else if (ch === "'") {
        if (columnType[i + 1] === "'") {
          label += "'";
          i += 2;
        } else break;
      } else {
        label += ch;
        i++;
      }
    }
    out.push(label);
    i++; // the closing quote
    if (columnType[i] === ",") i++;
    else return columnType[i] === ")" && i === columnType.length - 1 ? out : undefined;
  }
}

const quote = (name: string) => `\`${name.replace(/`/g, "``")}\``;
const text = (v: unknown) => (v instanceof Uint8Array ? Buffer.from(v).toString("utf8") : String(v));

export async function introspect(conn: MysqlConnection, options?: IntrospectOptions): Promise<Schema> {
  const opts = resolveOptions(options);
  return inReadSession(conn, SESSION_HARD_MS, async (r, database) => {
    const tableRows = await r.run(
      `SELECT TABLE_NAME AS n, TABLE_TYPE AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE IN ('BASE TABLE', 'VIEW', 'SYSTEM VERSIONED') ORDER BY CAST(TABLE_NAME AS BINARY) LIMIT ${MAX_TABLES + 1}`,
      [database],
    );
    let truncated = tableRows.length > MAX_TABLES;
    const out: SchemaTable[] = tableRows.slice(0, MAX_TABLES).map((t) => ({ name: text(t["n"]), kind: text(t["t"]) === "VIEW" ? "view" : "table", columns: [] }));
    const byName = new Map(out.map((t) => [t.name, t]));
    if (out.length > 0) {
      const COLUMN_BOUND = MAX_TABLES * MAX_COLUMNS;
      const colRows = await r.run(
        `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS dt, COLUMN_TYPE AS ct, IS_NULLABLE AS nl FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, ORDINAL_POSITION LIMIT ${COLUMN_BOUND + 1}`,
        [database],
      );
      if (colRows.length > COLUMN_BOUND) truncated = true;
      for (const c of colRows.slice(0, COLUMN_BOUND)) {
        const table = byName.get(text(c["t"]));
        if (!table) continue;
        if (table.columns.length >= MAX_COLUMNS) {
          truncated = true;
          continue;
        }
        const ct = text(c["ct"]);
        const col: SchemaColumn = { name: text(c["c"]), type: logicalType(text(c["dt"]), ct), nativeType: ct, nullable: text(c["nl"]) === "YES" };
        const labels = text(c["dt"]).toLowerCase() === "enum" ? parseEnumLabels(ct) : undefined;
        if (labels && labels.length <= MAX_ENUM_LABELS) col.enumValues = labels;
        table.columns.push(col);
      }
    }
    // a hidden column is flagged whatever the options and shows nothing about its values, labels included
    for (const t of out)
      for (const c of t.columns) {
        if (!isHidden(opts, t.name, c)) continue;
        markHidden(opts, t.name, c);
        delete c.enumValues;
      }
    const relations = opts.relations && out.length > 0 ? filterRelations(await rawRelations(r, database), out) : opts.relations ? [] : undefined;
    if (opts.samples > 0) await sample(r, database, out, opts);
    if (opts.values) await categoryValues(r, database, out, opts);
    if (opts.distinct) await distinctCounts(r, database, out, opts);
    if (opts.signals) await qualitySignals(r, database, out, opts);
    if (opts.variants) await valueVariants(r, database, out, opts);
    return { namespace: database, tables: out, truncated, ...(relations && { relations }) };
  });
}

/**
 * The foreign keys of the database (`KEY_COLUMN_USAGE`, both sides in this database) and, from `STATISTICS`, which of them reference a unique key (InnoDB
 * accepts a foreign key to a non-unique key, which would fan out a join: such a key is not unique here, so the shared filter drops it) and whether the child
 * table has an index that starts with the key columns in order. A prefix index (`SUB_PART`), a full-text or spatial index and an expression index do not count.
 * ponytail: an invisible index (MySQL 8 `IS_VISIBLE`) still counts, the column does not exist on MariaDB; the hint is advice only. At most 5 000 key-column rows
 * and 100 000 index-column rows are read.
 */
async function rawRelations(r: Reader, database: string): Promise<RawRelation[]> {
  const fks = await r.run(
    `SELECT TABLE_NAME AS t, CONSTRAINT_NAME AS n, COLUMN_NAME AS c, ORDINAL_POSITION AS o, REFERENCED_TABLE_NAME AS rt, REFERENCED_COLUMN_NAME AS rc
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL
     ORDER BY CAST(TABLE_NAME AS BINARY), CAST(CONSTRAINT_NAME AS BINARY), ORDINAL_POSITION LIMIT 5000`,
    [database, database],
  );
  if (fks.length === 0) return [];
  const stats = await r.run(
    `SELECT TABLE_NAME AS t, INDEX_NAME AS i, NON_UNIQUE AS nu, SEQ_IN_INDEX AS s, COLUMN_NAME AS c, SUB_PART AS sp, INDEX_TYPE AS ty
     FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ?
     ORDER BY CAST(TABLE_NAME AS BINARY), CAST(INDEX_NAME AS BINARY), SEQ_IN_INDEX LIMIT 100000`,
    [database],
  );
  // per table, per index, the key columns in order; null for a part that is a prefix or an expression, which makes the index no use for either question
  const indexes = new Map<string, { unique: boolean; cols: (string | null)[]; plain: boolean }[]>();
  const byIndex = new Map<string, { unique: boolean; cols: (string | null)[]; plain: boolean }>();
  for (const x of stats) {
    const table = text(x["t"]);
    const key = `${table}\0${text(x["i"])}`;
    let ix = byIndex.get(key);
    if (!ix) {
      ix = { unique: Number(x["nu"]) === 0, cols: [], plain: ["BTREE", "HASH"].includes(text(x["ty"]).toUpperCase()) };
      byIndex.set(key, ix);
      indexes.set(table, [...(indexes.get(table) ?? []), ix]);
    }
    ix.cols.push(x["c"] === null || x["sp"] !== null ? null : text(x["c"]));
  }
  const grouped = new Map<string, RawRelation>();
  for (const k of fks) {
    const id = `${text(k["t"])}\0${text(k["n"])}`;
    const g = grouped.get(id) ?? { name: text(k["n"]), from: text(k["t"]), to: text(k["rt"]), columns: [], childIndexed: false, parentUnique: false };
    g.columns.push({ from: text(k["c"]), to: text(k["rc"]) });
    grouped.set(id, g);
  }
  return [...grouped.values()].map((g) => {
    const parentCols = new Set(g.columns.map((c) => c.to));
    const parentUnique = (indexes.get(g.to) ?? []).some((ix) => ix.unique && ix.plain && ix.cols.length === parentCols.size && ix.cols.every((c) => c !== null && parentCols.has(c)));
    const childIndexed = (indexes.get(g.from) ?? []).some((ix) => ix.plain && g.columns.every((c, i) => ix.cols[i] === c.from));
    return { ...g, parentUnique, childIndexed };
  });
}

/** A read that fails or times out skips its column: a failing statement does not abort a MySQL transaction, so there is no savepoint. */
async function tolerate<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch {
    return undefined;
  }
}

async function sample(r: Reader, database: string, tables: SchemaTable[], opts: Resolved): Promise<void> {
  await r.statementTime(5000);
  for (const t of tables)
    for (const c of t.columns) {
      if (c.type === "other" || c.redacted) continue;
      const col = quote(c.name);
      const rows = await tolerate(() =>
        r.run(`SELECT DISTINCT ${col} AS v FROM (SELECT ${col} FROM ${quote(database)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${SAMPLE_ROWS}) AS s LIMIT ${opts.samples}`),
      );
      const values = (rows ?? [])
        .map((x) => mapValue(x["v"], c.type))
        .filter((v): v is string | number | boolean => v !== null) // a NaN maps to null
        .map((v) => (typeof v === "string" ? v.slice(0, SAMPLE_CHARS) : v));
      if (values.length > 0) c.samples = values;
    }
}

/**
 * The distinct values of the category columns: text columns (not uuid, not `char(36)`) with at most CATEGORY_MAX distinct values, none longer than
 * CATEGORY_CHARS, among the first CATEGORY_ROWS non-null rows. Hidden columns and columns with a personal-looking name get none. Under a
 * case-insensitive collation the database counts case variants as one value.
 */
async function categoryValues(r: Reader, database: string, tables: SchemaTable[], opts: Resolved): Promise<void> {
  const started = Date.now();
  await r.statementTime(CATEGORY_COLUMN_MS);
  for (const t of tables)
    for (const c of t.columns) {
      if (isHidden(opts, t.name, c)) {
        markHidden(opts, t.name, c);
        delete c.samples;
        continue;
      }
      if (c.type !== "text" || c.nativeType === "uuid" || c.nativeType.toLowerCase() === "char(36)" || PERSONAL.test(c.name)) continue;
      if (Date.now() - started > CATEGORY_TOTAL_MS) return;
      const col = quote(c.name);
      const rows = await tolerate(() =>
        r.run(`SELECT DISTINCT CAST(${col} AS CHAR) AS v FROM (SELECT ${col} FROM ${quote(database)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${CATEGORY_ROWS}) AS s LIMIT ${CATEGORY_MAX + 1}`),
      );
      if (rows === undefined) continue;
      const values = rows.map((x) => text(x["v"]));
      if (values.length === 0 || values.length > CATEGORY_MAX || values.some((v) => v.length > CATEGORY_CHARS)) continue;
      c.values = values;
      delete c.samples; // the values include any sample
    }
}

/**
 * How many distinct non-null values each column has. First the statistics of the indexes (`STATISTICS.CARDINALITY` of the largest index that starts with the
 * column; an estimate that can be stale, absent for an unindexed column); then, for a column with no estimate or one in the band 25 to 100, an exact count
 * bounded at 51, at most 40 columns, 2 s each and 10 s in all. `TABLE_ROWS` is not read. Only a number is read: no value leaves the source.
 */
async function distinctCounts(r: Reader, database: string, tables: SchemaTable[], opts: Resolved): Promise<void> {
  const estimate = new Map<string, number>();
  const stats = await tolerate(() =>
    r.run("SELECT TABLE_NAME AS t, COLUMN_NAME AS c, MAX(CARDINALITY) AS card FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND SEQ_IN_INDEX = 1 GROUP BY TABLE_NAME, COLUMN_NAME", [database]),
  );
  for (const s of stats ?? []) {
    const n = Number(s["card"]);
    if (s["card"] !== null && Number.isFinite(n)) estimate.set(`${text(s["t"])}.${text(s["c"])}`, Math.max(0, Math.round(n)));
  }
  const exact: { t: SchemaTable; c: SchemaColumn }[] = [];
  for (const t of tables)
    for (const c of t.columns) {
      if (c.type === "other" || isHidden(opts, t.name, c)) continue;
      const e = estimate.get(`${t.name}.${c.name}`);
      if (e !== undefined) c.distinct = e;
      if (e === undefined || (e >= DISTINCT_BAND[0] && e <= DISTINCT_BAND[1])) exact.push({ t, c });
    }
  const started = Date.now();
  await r.statementTime(DISTINCT_COLUMN_MS);
  for (const { t, c } of exact.slice(0, DISTINCT_MAX_COLUMNS)) {
    if (Date.now() - started > DISTINCT_TOTAL_MS) return;
    const col = quote(c.name);
    const rows = await tolerate(() =>
      r.run(`SELECT count(*) AS n FROM (SELECT DISTINCT ${col} FROM ${quote(database)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${DISTINCT_EXACT_LIMIT}) AS s`),
    );
    const n = Number(rows?.[0]?.["n"]);
    if (Number.isFinite(n)) c.distinct = n >= DISTINCT_EXACT_LIMIT ? Math.max(n, c.distinct ?? 0) : n;
  }
}

/** The columns that are the only column of a unique index (no prefix, no expression), per table name, from `STATISTICS`: catalog only, no table read. */
async function catalogKeys(r: Reader, database: string): Promise<Map<string, string[]>> {
  const stats = await tolerate(() =>
    r.run(
      `SELECT TABLE_NAME AS t, INDEX_NAME AS i, SEQ_IN_INDEX AS s, COLUMN_NAME AS c, SUB_PART AS sp, INDEX_TYPE AS ty
       FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND NON_UNIQUE = 0
       ORDER BY CAST(TABLE_NAME AS BINARY), CAST(INDEX_NAME AS BINARY), SEQ_IN_INDEX LIMIT 100000`,
      [database],
    ),
  );
  const parts = new Map<string, { table: string; cols: (string | null)[]; plain: boolean }>();
  for (const x of stats ?? []) {
    const key = `${text(x["t"])}\0${text(x["i"])}`;
    const p = parts.get(key) ?? { table: text(x["t"]), cols: [], plain: ["BTREE", "HASH"].includes(text(x["ty"]).toUpperCase()) };
    p.cols.push(x["c"] === null || x["sp"] !== null ? null : text(x["c"]));
    parts.set(key, p);
  }
  const keys = new Map<string, string[]>();
  for (const p of parts.values()) {
    const only = p.cols[0];
    if (p.plain && p.cols.length === 1 && only) keys.set(p.table, [...(keys.get(p.table) ?? []), only]);
  }
  return keys;
}

/**
 * The data checks (`quality-signals`). First the unique keys from `STATISTICS` (`NON_UNIQUE = 0`, one column, no prefix, no expression), no table read. Then,
 * for each base table (never a view, at most 40, 8 s in all), one bounded query under a 2 s statement time: `count(*)`, and for the id-like columns `count(c)`
 * and `count(DISTINCT c)`, for the other number columns `max(c < 0)` and `max(c = 0)`, all over `LIMIT 100001`. A table that fails or times out keeps what the
 * catalog gave. `TABLE_ROWS` is never read; only counts and booleans leave the table.
 */
async function qualitySignals(r: Reader, database: string, tables: SchemaTable[], opts: Resolved): Promise<void> {
  const keys = await catalogKeys(r, database);
  for (const t of tables) markCatalogUnique(t, keys.get(t.name) ?? [], opts);
  const started = Date.now();
  let read = 0;
  for (const t of tables) {
    if (t.kind === "view") continue;
    const ms = signalBudget(started);
    if (read >= SIGNAL_MAX_TABLES || ms <= 0) return;
    read++;
    if (!(await r.statementTime(ms).then(() => true, () => false))) continue;
    const { ids, numbers } = signalPlan(t, opts);
    const picks = ["count(*) AS n"];
    ids.forEach((c, i) => picks.push(`count(${quote(c)}) AS nn${i}`, `count(DISTINCT ${quote(c)}) AS d${i}`));
    numbers.forEach((c, i) => picks.push(`max(${quote(c)} < 0) AS neg${i}`, `max(${quote(c)} = 0) AS zero${i}`));
    const inner = [...ids, ...numbers].map(quote).join(", ") || "1";
    const rows = await tolerate(() => r.run(`SELECT ${picks.join(", ")} FROM (SELECT ${inner} FROM ${quote(database)}.${quote(t.name)} LIMIT ${SIGNAL_ROWS + 1}) AS s`));
    const row = rows?.[0];
    if (!row) continue;
    const reads = new Map<string, ColumnRead>();
    ids.forEach((c, i) => reads.set(c, { nn: Number(row[`nn${i}`]), d: Number(row[`d${i}`]) }));
    numbers.forEach((c, i) => reads.set(c, { negative: Number(row[`neg${i}`]) === 1, zero: Number(row[`zero${i}`]) === 1 }));
    applySignals(t, Number(row["n"]), reads);
  }
}

/**
 * The value variants (`value-variants`): for each text column that is not hidden and not unique by the catalog (the `PERSONAL` list does not apply), of a base table (at most 40,
 * 20 columns each, 2 s per statement, 10 s in all), one read: the non-null values of at most the first 100 001 rows grouped by the binary value, so that a case-insensitive or
 * pad-space collation does not merge `Kyiv`, `kyiv` and `Kyiv ` before the code sees them, at most 1 001 groups; the bytes are decoded as UTF-8. A failed or timed-out column gets nothing.
 */
async function valueVariants(r: Reader, database: string, tables: SchemaTable[], opts: Resolved): Promise<void> {
  const keys = await catalogKeys(r, database);
  const started = Date.now();
  let read = 0;
  for (const t of tables) {
    const plan = variantPlan(t, opts, new Set(keys.get(t.name) ?? []));
    if (plan.length === 0) continue;
    if (read++ >= VARIANT_MAX_TABLES) return;
    for (const name of plan) {
      const ms = variantBudget(started);
      if (ms <= 0) return;
      if (!(await r.statementTime(ms).then(() => true, () => false))) continue;
      const col = quote(name);
      const rows = await tolerate(() =>
        r.run(`SELECT v, count(*) AS n FROM (SELECT CAST(CONVERT(${col} USING utf8mb4) AS BINARY) AS v FROM ${quote(database)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${VARIANT_ROWS + 1}) AS s GROUP BY v LIMIT ${VARIANT_MAX_DISTINCT + 1}`),
      );
      if (rows === undefined) continue;
      const variants = variantsOfRead(rows.map((x) => ({ value: text(x["v"]), rows: Number(x["n"]) })));
      if (variants) t.columns.find((c) => c.name === name)!.variants = variants;
    }
  }
}

/** The distinct raw values of one column with their counts (`DataSourceAdapter.readValues`): the read of `valueVariants`, alone, by binary value. */
export async function readValues(conn: MysqlConnection, table: string, column: string, timeoutMs = VARIANT_COLUMN_MS, rowLimit = VARIANT_ROWS + 1): Promise<{ value: string; rows: number }[] | undefined> {
  try {
    return await inReadSession(conn, SESSION_HARD_MS, async (r, database) => {
      await r.statementTime(Math.max(1, Math.trunc(timeoutMs)));
      const col = quote(column);
      const got = await r.run(`SELECT v, count(*) AS n FROM (SELECT CAST(CONVERT(${col} USING utf8mb4) AS BINARY) AS v FROM ${quote(database)}.${quote(table)} WHERE ${col} IS NOT NULL LIMIT ${Math.max(1, Math.trunc(rowLimit))}) AS s GROUP BY v LIMIT ${VARIANT_MAX_DISTINCT + 1}`);
      const rows = got.map((x) => ({ value: text(x["v"]), rows: Number(x["n"]) }));
      return rows.length > VARIANT_MAX_DISTINCT || rows.some((x) => [...x.value].length > VARIANT_MAX_CHARS) ? undefined : rows;
    });
  } catch {
    return undefined;
  }
}

/** The columns of one table that are the only column of a unique index (`DataSourceAdapter.uniqueColumns`): catalog only, no table read. Undefined when the read fails. */
export async function uniqueColumns(conn: MysqlConnection, table: string): Promise<string[] | undefined> {
  try {
    return await inReadSession(conn, SESSION_HARD_MS, async (r, database) => (await catalogKeys(r, database)).get(table) ?? []);
  } catch {
    return undefined;
  }
}
