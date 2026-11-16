import type pg from "pg";
import { DataError } from "../errors.js";
import type { IntrospectOptions, LogicalType, Schema, SchemaColumn, SchemaTable } from "../types.js";
import { assertOpen, mapPgError, namespaceOf, withTransaction, type PostgresConnection } from "./connection.js";

const MAX_TABLES = 500;
const MAX_COLUMNS = 200;
const MAX_ENUM_LABELS = 200;
export const SENSITIVE = /pass(word)?|passwd|secret|token|api[_-]?key|ssn|card|cvv|iban|private[_-]?key/i;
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
    "(first|last|middle|full|sur|user|display|customer|contact|requester|author)[-_]?name",
    "(^|[^a-z])(tel|telephone|fax|name|ip|dob|lat|lon|lng|zip|city|geo)($|[^a-z])",
    "(^|[^a-z])(subject|body|description|comments?|notes?|message|text|title|summary|content)($|[^a-z])",
    "(^|[^a-z])(owner|assignee|agent|manager|rep|author|reviewer|approver|created_by|updated_by|sales_rep)($|[^a-z])",
  ].join("|"),
  "i",
);
/** The most distinct values a category column may have, the longest value, and how many rows are looked at. */
export const CATEGORY_MAX = 20;
export const CATEGORY_CHARS = 64;
const CATEGORY_ROWS = 10000;
const CATEGORY_COLUMN_MS = 5000;
const CATEGORY_TOTAL_MS = 20000;

type Resolved = { samples: number; values: boolean; distinct: boolean; redactColumns: string[]; redactDefaults: boolean };

function resolve(options: unknown): Resolved {
  const bad = () => new DataError("invalid_config", "The introspection options are not valid.");
  if (options === undefined) return { samples: 0, values: false, distinct: false, redactColumns: [], redactDefaults: true };
  if (typeof options !== "object" || options === null || Array.isArray(options)) throw bad();
  const o = options as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!["samples", "values", "distinct", "redactColumns", "redactDefaults"].includes(k)) throw bad();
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
  return { samples, values, distinct, redactColumns: rc as string[], redactDefaults: rd };
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

export async function introspect(conn: PostgresConnection, options?: IntrospectOptions): Promise<Schema> {
  const opts = resolve(options);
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
      // a hidden column shows nothing about its values, labels included
      for (const t of out) for (const c of t.columns) if (c.enumValues && isHidden(opts, t.name, c)) delete c.enumValues;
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
      if (c.type === "other") continue;
      const listed = opts.redactColumns.includes(`${t.name}.${c.name}`) || opts.redactColumns.includes(`*.${c.name}`);
      if (listed || (opts.redactDefaults && SENSITIVE.test(c.name))) {
        c.redacted = true;
        continue;
      }
      const col = quote(c.name);
      const res = await client.query(
        `SELECT DISTINCT ${col} AS v FROM (SELECT ${col} FROM ${quote(namespace)}.${quote(t.name)} WHERE ${col} IS NOT NULL LIMIT 1000) AS s LIMIT $1`,
        [opts.samples],
      );
      const values = (res.rows as { v: string | number | boolean | null }[])
        .filter((r): r is { v: string | number | boolean } => r.v !== null) // a NaN maps to null
        .map((r) => (typeof r.v === "string" ? r.v.slice(0, 100) : r.v));
      if (values.length > 0) c.samples = values;
    }
  }
}

const isHidden = (opts: Resolved, table: string, c: SchemaColumn) =>
  opts.redactColumns.includes(`${table}.${c.name}`) || opts.redactColumns.includes(`*.${c.name}`) || (opts.redactDefaults && SENSITIVE.test(c.name));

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

/** A column is counted when its estimate is missing or in this band (the estimate cannot say whether it is above 50). */
const DISTINCT_BAND = [25, 100] as const;
const DISTINCT_EXACT_LIMIT = 51; // "more than 50" is all that is asked
const DISTINCT_COLUMN_MS = 2000;
const DISTINCT_TOTAL_MS = 10000;
const DISTINCT_MAX_COLUMNS = 40;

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
