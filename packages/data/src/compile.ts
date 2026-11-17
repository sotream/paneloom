import { querySpecSchema, type QuerySpec } from "@paneloom/catalog";
import { postgresDialect, type AddParam, type Dialect } from "./dialect.js";
import { DataError, type DataErrorCode } from "./errors.js";
import type { Capabilities, CompileOptions, Compiled, CompiledParam, LogicalType, ResultColumn, Schema } from "./types.js";

type Measure = QuerySpec["measures"][number];
type Condition = QuerySpec["filters"][number];

const produced = new WeakSet<object>();
/** True only for objects returned by `compileQuery`. */
export const isCompiled = (x: unknown): x is Compiled => typeof x === "object" && x !== null && produced.has(x);

const TYPES: LogicalType[] = ["number", "text", "boolean", "date", "timestamp"];
const ORDERED: LogicalType[] = ["number", "date", "timestamp"];
const MEASURE_TYPES: Record<string, LogicalType[]> = { sum: ["number"], avg: ["number"], min: ORDERED, max: ORDERED };
const OP_TYPES: Record<string, LogicalType[]> = {
  eq: TYPES, neq: TYPES, in: TYPES, not_in: TYPES,
  gt: ORDERED, gte: ORDERED, lt: ORDERED, lte: ORDERED, between: ORDERED,
  contains: ["text"], starts_with: ["text"],
};
const COMPARE: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

const fail = (code: DataErrorCode, message: string, path: string): never => {
  throw new DataError(code, message, { path });
};
const pointer = (path: readonly PropertyKey[]) => path.map((k) => "/" + String(k).replace(/~/g, "~0").replace(/\//g, "~1")).join("");

export function isIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-](\d{2}):(\d{2}))?)?$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  if (days === undefined || d < 1 || d > days) return false;
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59)) return false;
  if (m[6] !== undefined && Number(m[6]) > 59) return false;
  if (m[8] !== undefined && (Number(m[8]) > 23 || Number(m[9]) > 59)) return false;
  return true;
}

function parseSpec(spec: unknown): QuerySpec {
  let parsed;
  try {
    parsed = querySpecSchema.safeParse(spec);
  } catch {
    return fail("invalid_query", "The query could not be read.", "");
  }
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0]!;
  const path =
    issue.code === "unrecognized_keys" ? pointer([...issue.path, issue.keys[0] ?? ""]) : pointer(issue.path);
  return fail("invalid_query", "The query is not a valid QuerySpec.", path);
}

function freezeCompiled(sql: string, params: CompiledParam[], columns: ResultColumn[]): Compiled {
  for (const p of params) if (Array.isArray(p)) Object.freeze(p);
  for (const c of columns) {
    if (c.enumOrder) Object.freeze(c.enumOrder);
    Object.freeze(c);
  }
  const out = Object.freeze({ sql, params: Object.freeze(params), columns: Object.freeze(columns) });
  produced.add(out);
  return out;
}

export function compileQuery(spec: unknown, schema: Schema, capabilities: Capabilities, options: CompileOptions = {}, dialect: Dialect = postgresDialect): Compiled {
  const quote = dialect.quote;
  if (typeof schema !== "object" || schema === null || !Array.isArray((schema as Schema).tables))
    throw new DataError("invalid_config", "The schema is not a Schema.");
  const q = parseSpec(spec);
  if (q.measures.length + q.dimensions.length === 0) fail("invalid_query", "The query has no measure and no dimension.", "");

  const table = schema.tables.find((t) => t.name === q.table);
  if (!table) return fail("unknown_table", "The table is not in the schema.", "/table");
  const columns = new Map(table.columns.map((c) => [c.name, c.type]));
  const columnsInfo = new Map(table.columns.map((c) => [c.name, c]));
  // a hidden column is never read, whatever asks for it (a measure, a dimension, a filter); the schema carries the flag, see `introspect`
  const typeOf = (field: string, path: string): LogicalType => {
    if (columnsInfo.get(field)?.redacted === true) return fail("column_hidden", "The column is hidden and cannot be queried.", path);
    return columns.get(field) ?? fail("unknown_column", "The column is not in the table.", path);
  };

  const types = {
    measures: q.measures.map((m, k) => (m.field === undefined ? undefined : typeOf(m.field, `/measures/${k}/field`))),
    dimensions: q.dimensions.map((d, k) => typeOf(d.field, `/dimensions/${k}/field`)),
    filters: q.filters.map((f, k) => typeOf(f.field, `/filters/${k}/field`)),
  };

  const seen = new Set<string>();
  const alias = (a: string, path: string) => {
    if (seen.has(a)) fail("duplicate_alias", "The alias is used twice.", path);
    seen.add(a);
  };
  q.measures.forEach((m, k) => alias(m.alias, `/measures/${k}/alias`));
  q.dimensions.forEach((d, k) => alias(d.alias, `/dimensions/${k}/alias`));
  q.orderBy.forEach((o, k) => {
    if (!seen.has(o.by)) fail("unknown_alias", "The order is not by an alias of the query.", `/orderBy/${k}/by`);
  });

  q.measures.forEach((m, k) => {
    if (!capabilities.aggregations.includes(m.agg)) fail("unsupported_capability", "The aggregation is not supported.", `/measures/${k}/agg`);
  });
  q.dimensions.forEach((d, k) => {
    if (d.bucket !== undefined && !capabilities.buckets.includes(d.bucket)) fail("unsupported_capability", "The bucket is not supported.", `/dimensions/${k}/bucket`);
  });
  q.filters.forEach((f, k) => {
    if (!capabilities.operators.includes(f.op)) fail("unsupported_capability", "The operator is not supported.", `/filters/${k}/op`);
  });

  q.measures.forEach((m, k) => {
    const t = types.measures[k];
    const need = MEASURE_TYPES[m.agg];
    if (t !== undefined && need && !need.includes(t)) fail("type_mismatch", "The column type does not fit the aggregation.", `/measures/${k}/field`);
  });
  q.dimensions.forEach((d, k) => {
    const t = types.dimensions[k]!;
    if (d.bucket !== undefined && t !== "date" && t !== "timestamp") fail("type_mismatch", "A bucket needs a date or timestamp column.", `/dimensions/${k}/field`);
  });
  q.filters.forEach((f, k) => {
    const t = types.filters[k]!;
    if (!("value" in f)) return; // is_null and is_not_null fit every type
    if (!(OP_TYPES[f.op] ?? []).includes(t)) fail("type_mismatch", "The operator does not fit the column type.", `/filters/${k}/op`);
    const fits = (v: unknown) =>
      t === "number" ? typeof v === "number"
      : t === "text" ? typeof v === "string"
      : t === "boolean" ? typeof v === "boolean"
      : typeof v === "string" && isIsoDate(v);
    const base = `/filters/${k}/value`;
    if (Array.isArray(f.value)) f.value.forEach((v, i) => { if (!fits(v)) fail("type_mismatch", "The value does not fit the column type.", `${base}/${i}`); });
    else if (!fits(f.value)) fail("type_mismatch", "The value does not fit the column type.", base);
  });

  // ---- build
  const params: CompiledParam[] = [];
  const param: AddParam = (v) => dialect.placeholder(params.push(v));
  const select: string[] = [];
  const out: ResultColumn[] = [];
  q.dimensions.forEach((d, k) => {
    const col = quote(d.field);
    const expr = d.bucket !== undefined ? dialect.bucket(d.bucket, col, param) : col;
    select.push(`${expr} AS ${quote(d.alias)}`);
    const labels = d.bucket === undefined ? columnsInfo.get(d.field)?.enumValues : undefined;
    out.push({ alias: d.alias, kind: "dimension", type: d.bucket !== undefined ? "timestamp" : types.dimensions[k]!, ...(labels && { enumOrder: [...labels] }) });
  });
  q.measures.forEach((m: Measure, k) => {
    const col = m.field === undefined ? "*" : quote(m.field);
    const expr = m.agg === "count_distinct" ? `count(DISTINCT ${col})` : `${m.agg === "count" ? "count" : m.agg}(${col})`;
    select.push(`${expr} AS ${quote(m.alias)}`);
    const t = types.measures[k];
    out.push({ alias: m.alias, kind: "measure", type: m.agg === "min" || m.agg === "max" ? (t ?? "number") : "number" });
  });

  // ORDER BY names an alias of the select list (checked above: every `by` is an alias of the query, and without a measure the aliases are the dimensions), as SELECT DISTINCT requires
  const distinct = options.distinct === true && q.dimensions.length > 0 && q.measures.length === 0;
  const groupAll = distinct && dialect.groupDistinct;
  let sql = `SELECT ${distinct && !groupAll ? "DISTINCT " : ""}${select.join(", ")} FROM ${quote(schema.namespace)}.${quote(q.table)}`;
  if (q.filters.length > 0) sql += " WHERE " + q.filters.map((f: Condition, k) => condition(f, param, types.filters[k]!, dialect)).join(" AND ");
  if ((q.measures.length > 0 && q.dimensions.length > 0) || groupAll) sql += " GROUP BY " + q.dimensions.map((_, i) => String(i + 1)).join(", ");
  if (q.orderBy.length > 0) sql += " ORDER BY " + q.orderBy.map((o) => dialect.orderItem(quote(o.by), o.by, o.dir)).join(", ");
  sql += " " + dialect.limit(options.extraRow === true ? q.limit + 1 : q.limit, param);
  return freezeCompiled(sql, params, out);
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** The calendar day after a date-only value (UTC arithmetic, no time zone), or undefined where there is none (9999-12-31). */
function nextDay(d: string): string | undefined {
  if (!DATE_ONLY.test(d) || d === "9999-12-31") return undefined;
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}

function condition(f: Condition, addParam: AddParam, type: LogicalType, dialect: Dialect): string {
  const col = dialect.quote(f.field);
  // a date or timestamp value is bound in the form the dialect reads
  const param: AddParam = (v) => addParam(typeof v === "string" && (type === "date" || type === "timestamp") ? dialect.dateValue(v) : v);
  // a date-only value on a timestamp column names a whole day, not its first instant (midnight)
  if (type === "timestamp") {
    if (f.op === "between") {
      const end = typeof f.value[1] === "string" ? nextDay(f.value[1]) : undefined;
      if (end !== undefined) return `${col} >= ${param(f.value[0]!)} AND ${col} < ${param(end)}`;
    } else if ((f.op === "lte" || f.op === "gt") && typeof f.value === "string") {
      const end = nextDay(f.value);
      if (end !== undefined) return `${col} ${f.op === "lte" ? "<" : ">="} ${param(end)}`;
    }
  }
  const escape = (s: string) => s.replace(/[\\%_]/g, "\\$&");
  switch (f.op) {
    case "is_null": return `${col} IS NULL`;
    case "is_not_null": return `${col} IS NOT NULL`;
    case "in": return dialect.inList(col, f.value, false, param);
    case "not_in": return dialect.inList(col, f.value, true, param);
    case "between": return `${col} BETWEEN ${param(f.value[0]!)} AND ${param(f.value[1]!)}`;
    case "contains": return dialect.textMatch(col, `%${escape(String(f.value))}%`, param);
    case "starts_with": return dialect.textMatch(col, `${escape(String(f.value))}%`, param);
    default: return `${col} ${COMPARE[f.op]} ${param(f.value)}`;
  }
}
