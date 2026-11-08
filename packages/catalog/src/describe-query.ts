import type { QuerySpec } from "./schema.js";

type Condition = QuerySpec["filters"][number];
type Scalar = string | number | boolean;

const AGG_WORD = { sum: "sum", avg: "average", min: "smallest", max: "largest", count_distinct: "number of distinct" } as const;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}/;

const show = (v: Scalar): string => String(v);
const list = (v: readonly Scalar[]): string => v.map(show).join(", ");

function measureLine(m: QuerySpec["measures"][number]): string {
  if (m.agg === "count") return m.field === undefined ? `count of rows as ${m.alias}` : `count of ${m.field} as ${m.alias}`;
  return `${AGG_WORD[m.agg]} of ${m.field} as ${m.alias}`;
}

function conditionLine(f: Condition): string {
  switch (f.op) {
    case "eq": return `${f.field} is ${show(f.value)}`;
    case "neq": return `${f.field} is not ${show(f.value)}`;
    case "gt": return `${f.field} is greater than ${show(f.value)}`;
    case "gte": return `${f.field} is at least ${show(f.value)}`;
    case "lt": return `${f.field} is less than ${show(f.value)}`;
    case "lte": return `${f.field} is at most ${show(f.value)}`;
    case "contains": return `${f.field} contains ${show(f.value)}`;
    case "starts_with": return `${f.field} starts with ${show(f.value)}`;
    case "in": return `${f.field} is one of ${list(f.value)}`;
    case "not_in": return `${f.field} is none of ${list(f.value)}`;
    case "between": return `${f.field} between ${show(f.value[0]!)} and ${show(f.value[1]!)}`;
    case "is_null": return `${f.field} is empty`;
    case "is_not_null": return `${f.field} is not empty`;
  }
}

/**
 * Plain lines that say what a query reads, from the query alone: no model and no database.
 * It does not guess what a field means and does not change its input.
 */
export function describeQuery(query: QuerySpec): string[] {
  const lines: string[] = [`from ${query.table} of ${query.source}`];
  for (const m of query.measures) lines.push(measureLine(m));
  for (const d of query.dimensions) lines.push(d.bucket !== undefined ? `by ${d.bucket} of ${d.field} as ${d.alias}` : `by ${d.field} as ${d.alias}`);

  // a two-bound filter on a bucketed field, or on bounds that read as dates, is the period
  const bucketed = new Set(query.dimensions.filter((d) => d.bucket !== undefined).map((d) => d.field));
  for (const f of query.filters) {
    if (f.op !== "between") continue;
    const [a, b] = f.value;
    if (bucketed.has(f.field) || (typeof a === "string" && DATE_ONLY.test(a) && typeof b === "string" && DATE_ONLY.test(b)))
      lines.push(`period: ${f.field} from ${show(a!)} to ${show(b!)}`);
  }

  if (query.filters.length === 0) lines.push("nothing is filtered");
  else for (const f of query.filters) lines.push(conditionLine(f));

  const measures = new Set(query.measures.map((m) => m.alias));
  for (const o of query.orderBy)
    lines.push(measures.has(o.by) ? `${o.dir === "asc" ? "lowest" : "highest"} ${o.by} first` : `sorted by ${o.by}, ${o.dir === "asc" ? "ascending" : "descending"}`);

  lines.push(query.limit === 1 ? "first 1 row" : `first ${query.limit} rows`);
  return lines;
}
