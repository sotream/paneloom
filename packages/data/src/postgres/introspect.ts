import type pg from "pg";
import {
  CATEGORY_CHARS, CATEGORY_COLUMN_MS, CATEGORY_MAX, CATEGORY_ROWS, CATEGORY_TOTAL_MS, DISTINCT_BAND, DISTINCT_COLUMN_MS, DISTINCT_EXACT_LIMIT,
  DISTINCT_MAX_COLUMNS, DISTINCT_TOTAL_MS, MAX_COLUMNS, SIGNAL_MAX_TABLES, SIGNAL_ROWS, signalBudget, applySignals, markCatalogUnique, signalPlan, type ColumnRead, MAX_ENUM_LABELS, MAX_TABLES, PERSONAL, SAMPLE_CHARS, SAMPLE_ROWS, SENSITIVE,
  isHidden, markHidden, resolveOptions, type Resolved,
} from "../introspect-shared.js";
import { VARIANT_COLUMN_MS, VARIANT_MAX_CHARS, VARIANT_MAX_TABLES, VARIANT_ROWS, VARIANT_MAX_DISTINCT, variantBudget, variantPlan, variantsOfRead } from "../variants.js";
import { filterRelations, type RawRelation } from "../relations.js";
import type { IntrospectOptions, LogicalType, Schema, SchemaColumn, SchemaTable } from "../types.js";
import { assertOpen, mapPgError, namespaceOf, withTransaction, type PostgresConnection } from "./connection.js";

const NUMBERS = new Set(["int2", "int4", "int8", "float4", "float8", "numeric"]);
const TEXTS = new Set(["text", "varchar", "bpchar", "name", "uuid"]);

function logicalType(typname: string, typtype: string): LogicalType {
  if (NUMBERS.has(typname)) return "number";
  if (TEXTS.has(typname) || typtype === "e") return "text";
  if (typname === "bool") return "boolean";
  if (typname === "date") return "date";
  if (typname === "timestamp" || typname === "timestamptz") return "timestamp";
  return "other";
}

export { SENSITIVE, PERSONAL, CATEGORY_MAX, CATEGORY_CHARS };

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

export async function introspect(conn: PostgresConnection, options?: IntrospectOptions): Promise<Schema> {
  const opts = resolveOptions(options);
  assertOpen(conn);
  try {
    return await withTransaction(conn, "READ ONLY", async (client) => {
      await client.query("SELECT set_config('statement_timeout', '10000', true)");
      const tables = await client.query<{ oid: string; relname: string; relkind: string; reltuples: number }>(
        `SELECT c.oid::text AS oid, c.relname, c.relkind::text AS relkind, c.reltuples::float8 AS reltuples
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = $1 AND c.relkind IN ('r', 'p', 'v', 'm') AND has_any_column_privilege(c.oid, 'SELECT')
         ORDER BY c.relname COLLATE "C" LIMIT ${MAX_TABLES + 1}`,
        [namespaceOf(conn)],
      );
      let truncated = tables.rows.length > MAX_TABLES;
      const listed = tables.rows.slice(0, MAX_TABLES);
      const cols = listed.length === 0 ? { rows: [] } : await client.query<{
        attrelid: string; attname: string; attnotnull: boolean; native: string; typname: string; typtype: string; baseoid: string;
      }>(
        `SELECT a.attrelid::text AS attrelid, a.attname, a.attnotnull, format_type(a.atttypid, a.atttypmod) AS native,
                bt.typname, bt.typtype::text AS typtype, bt.oid::text AS baseoid
         FROM pg_attribute a
         JOIN pg_type t ON t.oid = a.atttypid
         JOIN pg_type bt ON bt.oid = CASE WHEN t.typtype = 'd' THEN t.typbasetype ELSE t.oid END
         WHERE a.attrelid = ANY($1::oid[]) AND a.attnum > 0 AND NOT a.attisdropped AND has_column_privilege(a.attrelid, a.attnum, 'SELECT')
         ORDER BY a.attrelid, a.attnum`,
        [listed.map((t) => t.oid)],
      );
      const out: SchemaTable[] = listed.map((t) => ({
        name: t.relname,
        kind: t.relkind === "v" ? "view" : t.relkind === "m" ? "materialized_view" : "table",
        columns: [],
      }));
      const byOid = new Map(listed.map((t, i) => [t.oid, out[i]!]));
      // the labels of every enum type used, in declaration order
      const enumOids = [...new Set(cols.rows.filter((c) => c.typtype === "e").map((c) => c.baseoid))];
      const labels = new Map<string, string[]>();
      if (enumOids.length > 0) {
        const res = await client.query<{ oid: string; label: string }>(
          "SELECT enumtypid::text AS oid, enumlabel AS label FROM pg_enum WHERE enumtypid = ANY($1::oid[]) ORDER BY enumtypid, enumsortorder",
          [enumOids],
        );
        for (const r of res.rows) labels.set(r.oid, [...(labels.get(r.oid) ?? []), r.label]);
      }
      for (const c of cols.rows) {
        const table = byOid.get(c.attrelid)!;
        if (table.columns.length >= MAX_COLUMNS) {
          truncated = true;
          continue;
        }
        const col: SchemaColumn = {
          name: c.attname,
          type: logicalType(c.typname, c.typtype),
          nativeType: c.native,
          nullable: !c.attnotnull,
        };
        const enumLabels = c.typtype === "e" ? labels.get(c.baseoid) : undefined;
        if (enumLabels && enumLabels.length <= MAX_ENUM_LABELS) col.enumValues = enumLabels;
        table.columns.push(col);
      }
      // a hidden column is flagged whatever the options (the validator, the prompt and the compiler go by the flag) and shows nothing about its values, labels included
      for (const t of out) {
        for (const c of t.columns) {
          if (!isHidden(opts, t.name, c)) continue;
          markHidden(opts, t.name, c);
          delete c.enumValues;
        }
      }
      const relations = opts.relations ? filterRelations(await rawRelations(client, listed.filter((t) => t.relkind === "r" || t.relkind === "p").map((t) => t.oid), byOid), out) : undefined;
      if (opts.samples > 0) await sample(client, namespaceOf(conn), out, opts);
      if (opts.values) await categoryValues(client, namespaceOf(conn), out, opts);
      if (opts.distinct) await distinctCounts(client, namespaceOf(conn), listed, out, opts);
      if (opts.signals) await qualitySignals(client, namespaceOf(conn), listed, out, opts);
      if (opts.variants) await valueVariants(client, namespaceOf(conn), listed, out, opts);
      return { namespace: namespaceOf(conn), tables: out, truncated, ...(relations && { relations }) };
    });
  } catch (err) {
    throw mapPgError(err);
  }
}

/**
 * The foreign keys among the listed tables (`pg_constraint`, top-level constraints only, so a partition's clone is not one) and, from `pg_index`, whether the
 * child table has a valid, plain (not partial, no expression) index whose leading key columns are the constraint's columns in order. Two catalog reads,
 * no user table. A Postgres foreign key always references a unique key, so `parentUnique` is true; the shared filter applies every other rule.
 * ponytail: at most 5 000 key-column rows are read; a namespace with more constraints than that is cut in oid order before the filter.
 */
async function rawRelations(client: pg.PoolClient, oids: string[], byOid: Map<string, SchemaTable>): Promise<RawRelation[]> {
  if (oids.length === 0) return [];
  const fks = await client.query<{ oid: string; name: string; from_oid: string; to_oid: string; att: number; from_col: string; to_col: string }>(
    `SELECT c.oid::text AS oid, c.conname::text AS name, c.conrelid::text AS from_oid, c.confrelid::text AS to_oid, k.f::int AS att, fa.attname::text AS from_col, ta.attname::text AS to_col
     FROM pg_constraint c
     CROSS JOIN LATERAL unnest(c.conkey, c.confkey) WITH ORDINALITY AS k(f, t, ord)
     JOIN pg_attribute fa ON fa.attrelid = c.conrelid AND fa.attnum = k.f
     JOIN pg_attribute ta ON ta.attrelid = c.confrelid AND ta.attnum = k.t
     WHERE c.contype = 'f' AND c.conparentid = 0 AND c.conrelid = ANY($1::oid[]) AND c.confrelid = ANY($1::oid[])
     ORDER BY c.oid, k.ord LIMIT 5000`,
    [oids],
  );
  const idx = await client.query<{ rel: string; keys: string; n: number }>(
    `SELECT i.indrelid::text AS rel, i.indkey::text AS keys, i.indnkeyatts::int AS n
     FROM pg_index i WHERE i.indrelid = ANY($1::oid[]) AND i.indisvalid AND i.indpred IS NULL AND i.indexprs IS NULL LIMIT 20000`,
    [oids],
  );
  const indexes = new Map<string, number[][]>();
  for (const i of idx.rows) indexes.set(i.rel, [...(indexes.get(i.rel) ?? []), i.keys.split(" ").slice(0, i.n).map(Number)]);
  const grouped = new Map<string, { raw: RawRelation; atts: number[]; fromOid: string }>();
  for (const r of fks.rows) {
    const from = byOid.get(r.from_oid);
    const to = byOid.get(r.to_oid);
    if (!from || !to) continue;
    const g = grouped.get(r.oid) ?? { raw: { name: r.name, from: from.name, to: to.name, columns: [], childIndexed: false, parentUnique: true }, atts: [], fromOid: r.from_oid };
    g.raw.columns.push({ from: r.from_col, to: r.to_col });
    g.atts.push(r.att);
    grouped.set(r.oid, g);
  }
  return [...grouped.values()].map((g) => ({ ...g.raw, childIndexed: (indexes.get(g.fromOid) ?? []).some((keys) => g.atts.every((a, i) => keys[i] === a)) }));
}

async function sample(client: pg.PoolClient, namespace: string, tables: SchemaTable[], opts: Resolved): Promise<void> {
  for (const t of tables) {
    for (const c of t.columns) {
      if (c.type === "other" || c.redacted) continue;
      const col = quote(c.name);
      const res = await client.query(
        `SELECT DISTINCT ${col} AS v FROM (SELECT ${col} FROM ${quote(namespace)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${SAMPLE_ROWS}) AS s LIMIT $1`,
        [opts.samples],
      );
      const values = (res.rows as { v: string | number | boolean | null }[])
        .filter((r): r is { v: string | number | boolean } => r.v !== null) // a NaN maps to null
        .map((r) => (typeof r.v === "string" ? r.v.slice(0, SAMPLE_CHARS) : r.v));
      if (values.length > 0) c.samples = values;
    }
  }
}

/**
 * The distinct values of the category columns: text columns (not uuid) with at most CATEGORY_MAX distinct values, none longer than
 * CATEGORY_CHARS, among the first CATEGORY_ROWS non-null rows. Hidden columns and columns with a personal-looking name get none.
 * Each read runs in its own savepoint with its own timeout, so a slow or failing column is skipped, never an error of the introspection.
 */
async function categoryValues(client: pg.PoolClient, namespace: string, tables: SchemaTable[], opts: Resolved): Promise<void> {
  const started = Date.now();
  await client.query(`SELECT set_config('statement_timeout', '${CATEGORY_COLUMN_MS}', true)`);
  for (const t of tables) {
    for (const c of t.columns) {
      if (isHidden(opts, t.name, c)) {
        markHidden(opts, t.name, c);
        delete c.samples;
        continue;
      }
      if (c.type !== "text" || c.nativeType === "uuid" || PERSONAL.test(c.name)) continue;
      if (Date.now() - started > CATEGORY_TOTAL_MS) return;
      const col = quote(c.name);
      await client.query("SAVEPOINT category");
      try {
        const res = await client.query(
          `SELECT DISTINCT ${col}::text AS v FROM (SELECT ${col} FROM ${quote(namespace)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${CATEGORY_ROWS}) AS s LIMIT ${CATEGORY_MAX + 1}`,
        );
        await client.query("RELEASE SAVEPOINT category");
        const values = (res.rows as { v: string }[]).map((r) => r.v);
        if (values.length === 0 || values.length > CATEGORY_MAX || values.some((v) => v.length > CATEGORY_CHARS)) continue;
        c.values = values;
        delete c.samples; // the values include any sample
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT category");
        await client.query("RELEASE SAVEPOINT category");
      }
    }
  }
}


/**
 * How many distinct non-null values each column has, for the rule that a list filter is only for a column with few. First the planner's
 * statistics (`pg_stats.n_distinct`, in one query, no table is read; a negative value is a fraction of the table's rows): an estimate, absent for a table
 * that was never analysed and for a column the role may not read. Then, only for a column with no estimate or one in the band 25 to 100, an exact
 * bounded count (`SELECT count(*) FROM (SELECT DISTINCT col ... LIMIT 51)`), each in its own savepoint with its own timeout, at most 40 columns and 10 s in all;
 * a count that times out leaves the estimate as it was. A hidden column gets none. Only a number is read: no value leaves the source.
 */
async function distinctCounts(client: pg.PoolClient, namespace: string, listed: { oid: string; relname: string; reltuples: number }[], tables: SchemaTable[], opts: Resolved): Promise<void> {
  const rows = new Map(listed.map((t) => [t.relname, t.reltuples]));
  const stats = await client.query<{ tablename: string; attname: string; n_distinct: number }>("SELECT tablename, attname, n_distinct::float8 AS n_distinct FROM pg_stats WHERE schemaname = $1", [namespace]);
  const estimate = new Map<string, number>();
  for (const s of stats.rows) {
    const n = s.n_distinct >= 0 ? s.n_distinct : (rows.get(s.tablename) ?? 0) > 0 ? -s.n_distinct * rows.get(s.tablename)! : undefined;
    if (n !== undefined && Number.isFinite(n)) estimate.set(`${s.tablename}.${s.attname}`, Math.max(0, Math.round(n)));
  }
  const exact: { t: SchemaTable; c: SchemaColumn }[] = [];
  for (const t of tables) {
    for (const c of t.columns) {
      if (c.type === "other" || isHidden(opts, t.name, c)) continue;
      const e = estimate.get(`${t.name}.${c.name}`);
      if (e !== undefined) c.distinct = e;
      if (e === undefined || (e >= DISTINCT_BAND[0] && e <= DISTINCT_BAND[1])) exact.push({ t, c });
    }
  }
  const started = Date.now();
  await client.query(`SELECT set_config('statement_timeout', '${DISTINCT_COLUMN_MS}', true)`);
  for (const { t, c } of exact.slice(0, DISTINCT_MAX_COLUMNS)) {
    if (Date.now() - started > DISTINCT_TOTAL_MS) return;
    const col = quote(c.name);
    await client.query("SAVEPOINT distinct_count");
    try {
      const res = await client.query<{ n: string }>(`SELECT count(*)::text AS n FROM (SELECT DISTINCT ${col} FROM ${quote(namespace)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${DISTINCT_EXACT_LIMIT}) AS s`);
      await client.query("RELEASE SAVEPOINT distinct_count");
      const n = Number(res.rows[0]?.n);
      if (Number.isFinite(n)) c.distinct = n >= DISTINCT_EXACT_LIMIT ? Math.max(n, c.distinct ?? 0) : n;
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT distinct_count");
      await client.query("RELEASE SAVEPOINT distinct_count");
    }
  }
}


/** The columns that are the only column of a valid, non-partial unique index, per table oid (catalog only, no table read); a failed read gives none. */
async function catalogKeys(client: pg.PoolClient, listed: { oid: string }[]): Promise<Map<string, string[]>> {
  const keys = new Map<string, string[]>();
  await client.query("SAVEPOINT signal_keys");
  try {
    const unique = await client.query<{ rel: string; col: string }>(
      `SELECT i.indrelid::text AS rel, a.attname::text AS col
       FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
       WHERE i.indrelid = ANY($1::oid[]) AND i.indisunique AND i.indisvalid AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnkeyatts = 1 AND i.indkey[0] > 0
       LIMIT 20000`,
      [listed.map((t) => t.oid)],
    );
    await client.query("RELEASE SAVEPOINT signal_keys");
    for (const u of unique.rows) keys.set(u.rel, [...(keys.get(u.rel) ?? []), u.col]);
  } catch {
    await client.query("ROLLBACK TO SAVEPOINT signal_keys");
    await client.query("RELEASE SAVEPOINT signal_keys");
  }
  return keys;
}

/**
 * The data checks (`quality-signals`). First the unique keys from `pg_index` (valid, not partial, one key column, no expression), no table read. Then, for
 * each table or materialized view (never a view, at most 40, 8 s in all), one bounded query in its own savepoint under a 2 s statement timeout:
 * `count(*)`, and for the id-like columns `count(c)` and `count(DISTINCT c)`, for the other number columns `bool_or(c < 0)` and `bool_or(c = 0)`, all over
 * `LIMIT 100001`. A table that fails or times out keeps what the catalog gave. No planner estimate is read; only counts and booleans leave the table.
 */
async function qualitySignals(client: pg.PoolClient, namespace: string, listed: { oid: string; relkind: string }[], tables: SchemaTable[], opts: Resolved): Promise<void> {
  const keys = await catalogKeys(client, listed);
  tables.forEach((t, i) => markCatalogUnique(t, keys.get(listed[i]!.oid) ?? [], opts));
  const started = Date.now();
  let read = 0;
  for (const t of tables) {
    if (t.kind === "view") continue;
    const ms = signalBudget(started);
    if (read >= SIGNAL_MAX_TABLES || ms <= 0) return;
    read++;
    const { ids, numbers } = signalPlan(t, opts);
    const picks = ["count(*)::text AS n"];
    ids.forEach((c, i) => picks.push(`count(${quote(c)})::text AS nn${i}`, `count(DISTINCT ${quote(c)})::text AS d${i}`));
    numbers.forEach((c, i) => picks.push(`bool_or(${quote(c)} < 0) AS neg${i}`, `bool_or(${quote(c)} = 0) AS zero${i}`));
    const inner = [...ids, ...numbers].map(quote).join(", ") || "1";
    await client.query("SAVEPOINT signals");
    try {
      await client.query(`SELECT set_config('statement_timeout', '${ms}', true)`);
      const res = await client.query<Record<string, string | boolean | null>>(`SELECT ${picks.join(", ")} FROM (SELECT ${inner} FROM ${quote(namespace)}.${quote(t.name)} LIMIT ${SIGNAL_ROWS + 1}) AS s`);
      await client.query("RELEASE SAVEPOINT signals");
      const row = res.rows[0]!;
      const reads = new Map<string, ColumnRead>();
      ids.forEach((c, i) => reads.set(c, { nn: Number(row[`nn${i}`]), d: Number(row[`d${i}`]) }));
      numbers.forEach((c, i) => reads.set(c, { negative: row[`neg${i}`] === true, zero: row[`zero${i}`] === true }));
      applySignals(t, Number(row["n"]), reads);
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT signals");
      await client.query("RELEASE SAVEPOINT signals");
    }
  }
}

/**
 * The value variants (`value-variants`): for each text column that is not hidden and not unique by the catalog (the `PERSONAL` list does not apply: nothing goes to a
 * model), of a table or materialized view (at most 40, 20 columns each, 2 s per statement, 10 s in all), one read in its own savepoint: the non-null values of at most the
 * first 100 001 rows grouped by the exact stored value, at most 1 001 groups. A failed or timed-out column gets nothing. Grouping by key is done in code.
 */
async function valueVariants(client: pg.PoolClient, namespace: string, listed: { oid: string }[], tables: SchemaTable[], opts: Resolved): Promise<void> {
  const keys = await catalogKeys(client, listed);
  const started = Date.now();
  let read = 0;
  for (const [i, t] of tables.entries()) {
    const plan = variantPlan(t, opts, new Set(keys.get(listed[i]!.oid) ?? []));
    if (plan.length === 0) continue;
    if (read++ >= VARIANT_MAX_TABLES) return;
    for (const name of plan) {
      const ms = variantBudget(started);
      if (ms <= 0) return;
      const col = quote(name);
      await client.query("SAVEPOINT variants");
      try {
        await client.query(`SELECT set_config('statement_timeout', '${ms}', true)`);
        const res = await client.query<{ v: string; n: string }>(
          `SELECT v, count(*)::text AS n FROM (SELECT ${col}::text AS v FROM ${quote(namespace)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT ${VARIANT_ROWS + 1}) AS s GROUP BY v LIMIT ${VARIANT_MAX_DISTINCT + 1}`,
        );
        await client.query("RELEASE SAVEPOINT variants");
        const variants = variantsOfRead(res.rows.map((r) => ({ value: r.v, rows: Number(r.n) })));
        if (variants) t.columns.find((c) => c.name === name)!.variants = variants;
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT variants");
        await client.query("RELEASE SAVEPOINT variants");
      }
    }
  }
}

/** The distinct raw values of one column with their counts (`DataSourceAdapter.readValues`): the read of `valueVariants`, alone. */
export async function readValues(conn: PostgresConnection, table: string, column: string, timeoutMs = VARIANT_COLUMN_MS, rowLimit = VARIANT_ROWS + 1): Promise<{ value: string; rows: number }[] | undefined> {
  assertOpen(conn);
  try {
    return await withTransaction(conn, "READ ONLY", async (client) => {
      await client.query(`SELECT set_config('statement_timeout', '${Math.max(1, Math.trunc(timeoutMs))}', true)`);
      const col = quote(column);
      const res = await client.query<{ v: string; n: string }>(
        `SELECT v, count(*)::text AS n FROM (SELECT ${col}::text AS v FROM ${quote(namespaceOf(conn))}.${quote(table)} WHERE ${col} IS NOT NULL LIMIT ${Math.max(1, Math.trunc(rowLimit))}) AS s GROUP BY v LIMIT ${VARIANT_MAX_DISTINCT + 1}`,
      );
      const rows = res.rows.map((r) => ({ value: r.v, rows: Number(r.n) }));
      return rows.length > VARIANT_MAX_DISTINCT || rows.some((r) => [...r.value].length > VARIANT_MAX_CHARS) ? undefined : rows;
    });
  } catch {
    return undefined;
  }
}

/** The columns of one table that are the only column of a valid unique index (`DataSourceAdapter.uniqueColumns`): catalog only, no table read. Undefined when the table is not found or the read fails. */
export async function uniqueColumns(conn: PostgresConnection, table: string): Promise<string[] | undefined> {
  assertOpen(conn);
  try {
    return await withTransaction(conn, "READ ONLY", async (client) => {
      const oid = (await client.query<{ o: string | null }>("SELECT to_regclass($1)::oid::text AS o", [`${quote(namespaceOf(conn))}.${quote(table)}`])).rows[0]?.o;
      return oid ? (await catalogKeys(client, [{ oid }])).get(oid) ?? [] : undefined;
    });
  } catch {
    return undefined;
  }
}
