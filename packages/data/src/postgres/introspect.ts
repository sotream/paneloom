import type pg from "pg";
import {
  CATEGORY_CHARS, CATEGORY_COLUMN_MS, CATEGORY_MAX, CATEGORY_ROWS, CATEGORY_TOTAL_MS, DISTINCT_BAND, DISTINCT_COLUMN_MS, DISTINCT_EXACT_LIMIT,
  DISTINCT_MAX_COLUMNS, DISTINCT_TOTAL_MS, MAX_COLUMNS, MAX_ENUM_LABELS, MAX_TABLES, PERSONAL, SAMPLE_CHARS, SAMPLE_ROWS, SENSITIVE,
  isHidden, resolveOptions, type Resolved,
} from "../introspect-shared.js";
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
          c.redacted = true;
          delete c.enumValues;
        }
      }
      if (opts.samples > 0) await sample(client, namespaceOf(conn), out, opts);
      if (opts.values) await categoryValues(client, namespaceOf(conn), out, opts);
      if (opts.distinct) await distinctCounts(client, namespaceOf(conn), listed, out, opts);
      return { namespace: namespaceOf(conn), tables: out, truncated };
    });
  } catch (err) {
    throw mapPgError(err);
  }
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
        c.redacted = true;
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
