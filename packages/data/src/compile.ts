import { querySpecSchema, resolveJoins, type JoinIssue, type QuerySpec } from "@paneloom/catalog";
import { postgresDialect, type AddParam, type Dialect } from "./dialect.js";
import { DataError, type DataErrorCode } from "./errors.js";
import type { Capabilities, CompileOptions, Compiled, CompiledParam, LogicalType, ResultColumn, Schema, SchemaTable } from "./types.js";

type Measure = QuerySpec["measures"][number];
type Condition = QuerySpec["filters"][number];

const produced = new WeakSet<object>();
/** True only for objects returned by `compileQuery`. */
export const isCompiled = (x: unknown): x is Compiled => typeof x === "object" && x !== null && produced.has(x);

const TYPES: LogicalType[] = ["number", "text", "boolean", "date", "timestamp"];
const ORDERED: LogicalType[] = ["number", "date", "timestamp"];
const MEASURE_TYPES: Record<string, LogicalType[]> = { sum: ["number"], sum_last: ["number"], avg: ["number"], min: ORDERED, max: ORDERED };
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

/** One `LEFT JOIN`: `name` is `as` or the table, `parent` the name of the instance that holds the key; `keys` pair the parent's columns with this table's. */
export type JoinStep = { table: string; name: string; parent: string; keys: { from: string; to: string }[] };

/** `<ns>.<base>` and, per step, ` LEFT JOIN <ns>.<table> AS <name> ON <parent>.<k> = <name>.<k> [AND ...]`: the one join form `assertSingleSelect` accepts. Every identifier is quoted by the dialect. */
export function fromClause(dialect: Dialect, namespace: string, base: string, steps: readonly JoinStep[]): string {
  const q = dialect.quote;
  let out = `${q(namespace)}.${q(base)}`;
  for (const j of steps)
    out += ` LEFT JOIN ${q(namespace)}.${q(j.table)} AS ${q(j.name)} ON ${j.keys.map((k) => `${q(j.parent)}.${q(k.from)} = ${q(j.name)}.${q(k.to)}`).join(" AND ")}`;
  return out;
}

// the message of a join error is fixed: it names no relation, no hidden column and no table the query did not name
const JOIN_MESSAGES: Record<string, string> = {
  join_no_relation: "The tables cannot be joined: no relation connects them.",
  join_ambiguous: "More than one relation joins these tables: say which one with via.",
  join_fan_out: "The join would repeat rows of the base table: start from the table that holds the key.",
  join_limit: "The query joins more tables than allowed.",
  join_alias: "A join name is used twice.",
  join_disabled: "Joins are turned off.",
  unknown_table: "The table is not in the schema.",
};
const joinFail = (issue: JoinIssue): never => fail(issue.code, JOIN_MESSAGES[issue.code]!, issue.path);

export function compileQuery(spec: unknown, schema: Schema, capabilities: Capabilities, options: CompileOptions = {}, dialect: Dialect = postgresDialect): Compiled {
  const quote = dialect.quote;
  if (typeof schema !== "object" || schema === null || !Array.isArray((schema as Schema).tables))
    throw new DataError("invalid_config", "The schema is not a Schema.");
  const q = parseSpec(spec);
  if (q.measures.length + q.dimensions.length === 0) fail("invalid_query", "The query has no measure and no dimension.", "");

  const table = schema.tables.find((t) => t.name === q.table);
  if (!table) return fail("unknown_table", "The table is not in the schema.", "/table");

  // joins: the relations come from the introspected schema, never from the spec; one whose key column is missing or hidden does not exist
  const maxJoins = options.maxJoins;
  if (maxJoins !== undefined && !(Number.isInteger(maxJoins) && maxJoins >= 0 && maxJoins <= 4)) throw new DataError("invalid_config", "maxJoins is an integer from 0 to 4.");
  const tableOf = (name: string): SchemaTable | undefined => schema.tables.find((t) => t.name === name);
  const usable = (schema.relations ?? []).filter((r) => {
    const from = tableOf(r.from);
    const to = tableOf(r.to);
    const ok = (t: SchemaTable | undefined, c: string) => { const col = t?.columns.find((x) => x.name === c); return col !== undefined && col.redacted !== true; };
    return from !== undefined && to !== undefined && r.columns.length > 0 && r.columns.every((c) => ok(from, c.from) && ok(to, c.to));
  });
  (q.joins ?? []).forEach((j, k) => { if (!tableOf(j.table)) fail("unknown_table", "The table is not in the schema.", `/joins/${k}/table`); });
  const resolved = resolveJoins(q, usable.map(({ name, from, to }) => ({ name, from, to })), maxJoins === undefined ? {} : { maxJoins });
  if (!resolved.ok) joinFail(resolved.issue);
  const joins = resolved.ok ? resolved.joins : [];
  const joined = joins.length > 0;
  const steps: JoinStep[] = joins.map((j) => {
    const rel = usable.find((r) => r.from === j.relation.from && r.to === j.relation.to && r.name === j.relation.name);
    const k = (q.joins ?? []).findIndex((e) => (e.as ?? e.table) === j.name);
    if (!rel) return fail("join_no_relation", JOIN_MESSAGES["join_no_relation"]!, `/joins/${k}`);
    return { table: j.table, name: j.name, parent: j.parent, keys: rel.columns };
  });

  // the table (and so the columns and hidden flags) a reference names: the base table, or the real table a join's name stands for, never the alias
  const instances = new Map<string, SchemaTable>([[q.table, table]]);
  for (const j of joins) instances.set(j.name, tableOf(j.table)!);
  const refName = (ref: { table?: string | undefined }) => ref.table ?? q.table;
  const info = (ref: { table?: string | undefined }, field: string) => instances.get(refName(ref))?.columns.find((c) => c.name === field);
  // a text column of the base table that a value rule names is read through its `CASE` wherever it is a value (never a join key, which is written by `fromClause`); a call adds the parameters, so it is made once per use, in the order of the text
  const rulesFor = (ref: { table?: string | undefined }, field: string, type: LogicalType): { values: readonly string[]; name: string }[] =>
    type !== "text" || refName(ref) !== q.table ? [] : (schema.valueRules ?? []).filter((r) => r.table === q.table && r.column === field);
  const valueCol = (ref: { table?: string | undefined }, field: string, type: LogicalType, addParam: AddParam): string => {
    const rules = rulesFor(ref, field, type);
    return rules.length === 0 ? qcol(ref, field) : dialect.valueCase(qcol(ref, field), rules, addParam);
  };
  // a column is written qualified only when the query has joins, so a query without them is byte-equal to what it always was
  const qcol = (ref: { table?: string | undefined }, field: string) => (joined ? `${quote(refName(ref))}.${quote(field)}` : quote(field));
  // a hidden column is never read, whatever asks for it (a measure, a dimension, a filter); the schema carries the flag, see `introspect`
  const typeOf = (ref: { table?: string | undefined }, field: string, path: string): LogicalType => {
    const col = info(ref, field);
    if (col?.redacted === true) return fail("column_hidden", "The column is hidden and cannot be queried.", path);
    return col?.type ?? fail("unknown_column", "The column is not in the table.", path);
  };

  // a count of rows has no column, so no table to name (the validator says the same); a count with a field may name its table
  q.measures.forEach((m, k) => { if (m.field === undefined && m.table !== undefined) fail("invalid_query", "A count of rows names no table: leave table out, or name a field.", `/measures/${k}/table`); });

  const types = {
    measures: q.measures.map((m, k) => (m.field === undefined ? undefined : typeOf(m, m.field, `/measures/${k}/field`))),
    dimensions: q.dimensions.map((d, k) => typeOf(d, d.field, `/dimensions/${k}/field`)),
    filters: q.filters.map((f, k) => typeOf(f, f.field, `/filters/${k}/field`)),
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
    // sum_last is gated by the window functions it is written with, not by the list of aggregations
    if (m.agg === "sum_last" ? !capabilities.features.windowFunctions : !capabilities.aggregations.includes(m.agg)) fail("unsupported_capability", "The aggregation is not supported.", `/measures/${k}/agg`);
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
  // sum_last: every measure the same kind over the same day column of a date or timestamp type, and no hour bucket (a day has several)
  const snapshot = q.measures.find((m) => m.agg === "sum_last");
  q.measures.forEach((m, k) => {
    if (m.agg !== "sum_last") return;
    const t = typeOf(m, m.dateField, `/measures/${k}/dateField`);
    if (t !== "date" && t !== "timestamp") fail("type_mismatch", "A day needs a date or timestamp column.", `/measures/${k}/dateField`);
  });
  if (snapshot?.agg === "sum_last") {
    q.measures.forEach((m, k) => {
      if (m.agg !== "sum_last" || m.dateField !== snapshot.dateField || refName(m) !== refName(snapshot))
        fail("invalid_query", "A query with sum_last has only sum_last measures over the same date column.", `/measures/${k}/agg`);
    });
    q.dimensions.forEach((d, k) => { if (d.bucket === "hour") fail("invalid_query", "sum_last reads one value per day: an hour bucket is not allowed.", `/dimensions/${k}/bucket`); });
  }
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
  const ruled = new Set<string>(); // aliases of dimensions read through a value rule
  const selectExpr = new Map<string, string>(); // alias -> the expression it names, for the dialect that must not order by a bare alias inside an expression
  const out: ResultColumn[] = [];
  q.dimensions.forEach((d, k) => {
    const col = valueCol(d, d.field, types.dimensions[k]!, param);
    const expr = d.bucket !== undefined ? dialect.bucket(d.bucket, col, param) : col;
    select.push(`${expr} AS ${quote(d.alias)}`);
    // a ruled dimension: ORDER BY puts NULL last through the raw column (NULL stays NULL under the CASE), as MAX() of it when the query groups (the bare column is refused by ONLY_FULL_GROUP_BY); the sort key stays the alias, the merged value
    if (rulesFor(d, d.field, types.dimensions[k]!).length === 0) selectExpr.set(d.alias, expr);
    else {
      selectExpr.set(d.alias, qcol(d, d.field));
      ruled.add(d.alias);
    }
    const labels = d.bucket === undefined ? info(d, d.field)?.enumValues : undefined;
    out.push({ alias: d.alias, kind: "dimension", type: d.bucket !== undefined ? "timestamp" : types.dimensions[k]!, ...(labels && { enumOrder: [...labels] }) });
  });
  // sum_last: the day is one more column of the inner select, after the dimensions and before the measures (a `?` is bound in the order of the text)
  const dayAlias = "__day";
  if (snapshot?.agg === "sum_last") select.push(`${dialect.bucket("day", qcol(snapshot, snapshot.dateField), param)} AS ${quote(dayAlias)}`);
  q.measures.forEach((m: Measure, k) => {
    const col = m.field === undefined ? "*" : m.agg === "count_distinct" ? valueCol(m, m.field, types.measures[k]!, param) : qcol(m, m.field);
    const expr = m.agg === "count_distinct" ? `count(DISTINCT ${col})` : `${m.agg === "sum_last" ? "sum" : m.agg}(${col})`;
    select.push(`${expr} AS ${quote(m.alias)}`);
    selectExpr.set(m.alias, expr);
    const t = types.measures[k];
    out.push({ alias: m.alias, kind: "measure", type: m.agg === "min" || m.agg === "max" ? (t ?? "number") : "number" });
  });

  // an alias that is also the name of a column of a table in the query: a bare name inside an expression would be read as that column, and be ambiguous
  const collides = (name: string) => [...instances.values()].some((t) => t.columns.some((c) => c.name.toLowerCase() === name.toLowerCase()));

  // ORDER BY names an alias of the select list (checked above: every `by` is an alias of the query, and without a measure the aliases are the dimensions), as SELECT DISTINCT requires
  const distinct = options.distinct === true && q.dimensions.length > 0 && q.measures.length === 0;
  const groupAll = distinct && dialect.groupDistinct;
  // `row-rules`: the rows a person excluded, on the base table, after the query's own filters (a `?` is bound in the order of the text)
  const leftOut = (): string[] =>
    (schema.leaveOuts ?? []).flatMap((l) => {
      const column = l.table === q.table ? table.columns.find((c) => c.name === l.column && c.redacted !== true) : undefined;
      if (!column) return [];
      const col = qcol({}, l.column);
      let keep: string | undefined;
      if (l.after !== undefined && (column.type === "date" || column.type === "timestamp")) {
        const end = column.type === "timestamp" ? nextDay(l.after) : undefined;
        keep = `${col} ${end === undefined ? "<=" : "<"} ${param(dialect.dateValue(end ?? l.after))}`;
      } else if (l.not !== undefined && column.type === "number") keep = dialect.inList(col, l.not, true, param);
      return keep === undefined ? [] : [`(${col} IS NULL OR ${keep})`];
    });
  if (snapshot?.agg === "sum_last") {
    // three levels in one SELECT: the sum per group and day; the day's rank within the dimensions (by their aliases: a bucket carries a bound value in Postgres, so the same text twice would be two expressions); the rank 1 only
    const day = quote(dayAlias);
    const names = [...q.dimensions, ...q.measures].map((c) => quote(c.alias));
    const where = [...q.filters.map((f: Condition, k) => condition(f, valueCol(f, f.field, types.filters[k]!, param), param, types.filters[k]!, dialect)), `${qcol(snapshot, snapshot.dateField)} IS NOT NULL`, ...leftOut()].join(" AND ");
    const groupBy = Array.from({ length: q.dimensions.length + 1 }, (_, i) => String(i + 1)).join(", ");
    const partition = q.dimensions.length === 0 ? "" : `PARTITION BY ${q.dimensions.map((d) => quote(d.alias)).join(", ")} `;
    const inner = `SELECT ${select.join(", ")} FROM ${fromClause(dialect, schema.namespace, q.table, steps)} WHERE ${where} GROUP BY ${groupBy}`;
    const ranked = `SELECT ${names.join(", ")}, ROW_NUMBER() OVER (${partition}ORDER BY ${day} DESC) AS ${quote("__rn")} FROM (${inner}) AS ${quote("__d")}`;
    let top = `SELECT ${names.join(", ")} FROM (${ranked}) AS ${quote("__r")} WHERE ${quote("__rn")} = 1`;
    if (q.orderBy.length > 0) top += " ORDER BY " + q.orderBy.map((o) => dialect.orderItem(quote(o.by), o.by, o.dir)).join(", ");
    top += " " + dialect.limit(options.extraRow === true ? q.limit + 1 : q.limit, param);
    return freezeCompiled(top, params, out);
  }
  let sql = `SELECT ${distinct && !groupAll ? "DISTINCT " : ""}${select.join(", ")} FROM ${fromClause(dialect, schema.namespace, q.table, steps)}`;
  const where = [...q.filters.map((f: Condition, k) => condition(f, valueCol(f, f.field, types.filters[k]!, param), param, types.filters[k]!, dialect)), ...leftOut()];
  if (where.length > 0) sql += " WHERE " + where.join(" AND ");
  if ((q.measures.length > 0 && q.dimensions.length > 0) || groupAll) sql += " GROUP BY " + q.dimensions.map((_, i) => String(i + 1)).join(", ");
  const grouped = (q.measures.length > 0 && q.dimensions.length > 0) || groupAll;
  const orderExpression = (o: { by: string }): string | undefined => {
    const e = selectExpr.get(o.by);
    // a ruled dimension of a grouped query is sorted by MAX of the stored column (functionally dependent on the group; MySQL reads a bare column in ORDER BY expressions as the stored one)
    if (e !== undefined && ruled.has(o.by) && grouped) return `MAX(${e})`;
    return !joined || !collides(o.by) ? undefined : e;
  };
  if (q.orderBy.length > 0) sql += " ORDER BY " + q.orderBy.map((o) => dialect.orderItem(quote(o.by), o.by, o.dir, orderExpression(o), ruled.has(o.by))).join(", ");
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

function condition(f: Condition, col: string, addParam: AddParam, type: LogicalType, dialect: Dialect): string {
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
