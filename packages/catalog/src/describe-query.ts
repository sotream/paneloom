import type { QuerySpec } from "./schema.js";

type Condition = QuerySpec["filters"][number];
type Scalar = string | number | boolean;

const AGG_WORD = { sum: "sum", avg: "average", min: "smallest", max: "largest", count_distinct: "number of distinct" } as const;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}/;

const show = (v: Scalar): string => String(v);
const list = (v: readonly Scalar[]): string => v.map(show).join(", ");

type Ref = { field: string; table?: string | undefined };

/** The table a reference names, or "" for the base table (absent, or the base table's own name). */
const tableKey = (query: Pick<QuerySpec, "table">, r: { table?: string | undefined }): string => (r.table === undefined || r.table === query.table ? "" : r.table);
/** A field as the lines write it: `<join>.<field>` for a joined table, the bare field for the base table. */
const qualified = (query: Pick<QuerySpec, "table">, r: Ref): string => (tableKey(query, r) === "" ? r.field : `${tableKey(query, r)}.${r.field}`);
/** The key a field is matched by: (table, field). */
const fieldKey = (query: Pick<QuerySpec, "table">, r: Ref): string => `${tableKey(query, r)}\0${r.field}`;

/**
 * Whether a condition is the period of the query: a two-bound filter on the same (table, field) as a time bucket, or one whose bounds read as dates on the
 * base table. A `between` on a joined table's field is not the period unless that very field is bucketed.
 */
function isPeriodFilter(query: QuerySpec, f: Condition, bucketed: ReadonlySet<string>): boolean {
  if (f.op !== "between") return false;
  const [a, b] = f.value;
  return bucketed.has(fieldKey(query, f)) || (tableKey(query, f) === "" && typeof a === "string" && DATE_ONLY.test(a) && typeof b === "string" && DATE_ONLY.test(b));
}

function measureLine(query: QuerySpec, m: QuerySpec["measures"][number]): string {
  if (m.agg === "count") return m.field === undefined ? `count of rows as ${m.alias}` : `count of ${qualified(query, { field: m.field, table: m.table })} as ${m.alias}`;
  return `${AGG_WORD[m.agg]} of ${qualified(query, { field: m.field, table: m.table })} as ${m.alias}`;
}

function conditionLine(query: QuerySpec, c: Condition): string {
  const f = { ...c, field: qualified(query, c) };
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
    case "is_null": return tableKey(query, c) === "" ? `${f.field} is empty` : `${f.field} is empty or has no match`;
    case "is_not_null": return `${f.field} is not empty`;
  }
}

export type QueryDetails = {
  period: string | null;
  filters: string[];
  aggregation: string;
  grouping: string | null;
  sort: string | null;
  limit: string | null;
  /** What was joined ("joined: customers, addresses (as billing)"), or null. */
  joins: string | null;
};

// the lines of a query by part; `describeQuery` and `queryDetails` both read this, so they cannot drift
function parts(query: QuerySpec) {
  const dims = query.dimensions.map((d) => {
    const field = qualified(query, d);
    return d.bucket !== undefined ? `by ${d.bucket} of ${field} as ${d.alias}` : `by ${field} as ${d.alias}`;
  });
  // in the order listed: the relations that would give the resolved order are not known here
  const joined = (query.joins ?? []).map((j) => (j.as !== undefined && j.as !== j.table ? `${j.table} (as ${j.as})` : j.table));

  // the period: see isPeriodFilter
  const bucketed = new Set(query.dimensions.filter((d) => d.bucket !== undefined).map((d) => fieldKey(query, d)));
  const periods: string[] = [];
  const isPeriod = new Set<Condition>();
  for (const f of query.filters) {
    if (f.op !== "between") continue;
    const [a, b] = f.value;
    if (isPeriodFilter(query, f, bucketed)) {
      periods.push(`period: ${qualified(query, f)} from ${show(a!)} to ${show(b!)}`);
      isPeriod.add(f);
    }
  }

  const measures = new Set(query.measures.map((m) => m.alias));
  const sorts = query.orderBy.map((o) =>
    measures.has(o.by) ? `${o.dir === "asc" ? "lowest" : "highest"} ${o.by} first` : `sorted by ${o.by}, ${o.dir === "asc" ? "ascending" : "descending"}`,
  );
  return {
    joined: joined.length === 0 ? null : `joined: ${joined.join(", ")}`,
    measures: query.measures.map((m) => measureLine(query, m)),
    dims,
    periods,
    filters: query.filters.map((f) => conditionLine(query, f)),
    otherFilters: query.filters.filter((f) => !isPeriod.has(f)).map((f) => conditionLine(query, f)),
    sorts,
    limit: query.limit === 1 ? "first 1 row" : `first ${query.limit} rows`,
  };
}

/**
 * Plain lines that say what a query reads, from the query alone: no model and no database.
 * It does not guess what a field means and does not change its input.
 */
export function describeQuery(query: QuerySpec): string[] {
  const p = parts(query);
  return [
    `from ${query.table} of ${query.source}`,
    ...(p.joined === null ? [] : [p.joined]),
    ...p.measures,
    ...p.dims,
    ...p.periods,
    ...(p.filters.length === 0 ? ["nothing is filtered"] : p.filters),
    ...p.sorts,
    p.limit,
  ];
}

/** The same lines as `describeQuery`, by part, for a panel that labels each row. Several lines of a part are joined with "; ". `filters` leaves out the conditions already shown as `period`. */
export function queryDetails(query: QuerySpec): QueryDetails {
  const p = parts(query);
  const join = (l: string[]): string | null => (l.length === 0 ? null : l.join("; "));
  return { period: join(p.periods), filters: p.otherFilters, aggregation: p.measures.join("; "), grouping: join(p.dims), sort: join(p.sorts), limit: p.limit, joins: p.joined };
}

// ---- the empty state's wording

/** The period of a query: its first filter that `isPeriodFilter` accepts, or null. */
export function periodOf(query: QuerySpec): { field: string; table?: string; from: string; to: string } | null {
  const i = periodFilterIndex(query);
  const f = i < 0 ? undefined : query.filters[i];
  if (!f || f.op !== "between") return null;
  const table = tableKey(query, f);
  return { field: f.field, ...(table === "" ? {} : { table }), from: show(f.value[0]!), to: show(f.value[1]!) };
}

/**
 * The position in `query.filters` of the filter that is the query's period (see `periodOf`), or -1. With `baseOnly` a condition that names a joined table is never
 * the period: a dashboard filter replaces the period of the base table's column and must not touch a joined one.
 */
export function periodFilterIndex(query: QuerySpec, baseOnly = false): number {
  const bucketed = new Set(query.dimensions.filter((d) => d.bucket !== undefined).map((d) => fieldKey(query, d)));
  return query.filters.findIndex((f) => (!baseOnly || tableKey(query, f) === "") && isPeriodFilter(query, f, bucketed));
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
/** The year, month (1 to 12) and day of the start of an ISO date or date-time, or undefined. */
function ymd(text: string): { y: number; m: number; d: number } | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : undefined;
}

/** The table name as a plural noun: underscores become spaces ("support_tickets" is "support tickets"). */
export const tableNoun = (table: string): string => table.replace(/_/g, " ");

/** "1 to 28 Feb 2025", "1 Jan to 28 Feb 2025", "1 Jan 2025 to 28 Feb 2026", or "28 Feb 2025" for one day; text that is not a date is used as written ("x to y"). */
export function shortDateSpan(from: string, to: string): string {
  const a = ymd(from);
  const b = ymd(to);
  if (!a || !b) return `${from} to ${to}`;
  const day = (x: typeof a) => `${x.d} ${MONTH[x.m - 1]} ${x.y}`;
  if (a.y === b.y && a.m === b.m && a.d === b.d) return day(b);
  if (a.y === b.y && a.m === b.m) return `${a.d} to ${day(b)}`;
  if (a.y === b.y) return `${a.d} ${MONTH[a.m - 1]} to ${day(b)}`;
  return `${day(a)} to ${day(b)}`;
}

/** The span with the word the empty title uses: "from 1 to 28 Feb 2025", or "on 28 Feb 2025" for one day. */
export function shortDateRange(from: string, to: string): string {
  const a = ymd(from);
  const b = ymd(to);
  const span = shortDateSpan(from, to);
  return a && b && a.y === b.y && a.m === b.m && a.d === b.d ? `on ${span}` : `from ${span}`;
}

const dayNumber = (x: { y: number; m: number; d: number }) => x.y * 10000 + x.m * 100 + x.d;

/** Whether a query's period lies wholly before or after the table's dates (`min`, `max`: ISO dates or date-times); false when either is not a date. */
export function periodOutsideData(period: { from: string; to: string }, min: string, max: string): boolean {
  const [a, b, lo, hi] = [ymd(period.from), ymd(period.to), ymd(min), ymd(max)];
  if (!a || !b || !lo || !hi) return false;
  return dayNumber(b) < dayNumber(lo) || dayNumber(a) > dayNumber(hi);
}

/** The span of a table's dates at day granularity: "3 Jan – 25 Mar 2026" (the year once when both dates share it), "28 Dec 2025 – 25 Mar 2026"; undefined when either is not a date. */
export function dataSpanText(min: string, max: string): string | undefined {
  const a = ymd(min);
  const b = ymd(max);
  if (!a || !b) return undefined;
  const day = (x: typeof a, year: boolean) => `${x.d} ${MONTH[x.m - 1]}${year ? ` ${x.y}` : ""}`;
  return a.y === b.y ? `${day(a, false)} – ${day(b, true)}` : `${day(a, true)} – ${day(b, true)}`;
}

/** A field name as a person reads it: "created_at" is "Created at". */
export function humanField(field: string): string {
  const words = field.replace(/_/g, " ").trim();
  return words === "" ? field : words[0]!.toUpperCase() + words.slice(1);
}

/** The title of an empty widget: what was asked, from the query alone ("No leads from 1 to 28 Feb 2025 where stage is won"). */
export function emptyTitle(query: QuerySpec): string {
  const period = periodOf(query);
  const periodFilter = period ? query.filters[periodFilterIndex(query)] : undefined;
  const others = query.filters.filter((f) => f !== periodFilter).map((f) => conditionLine(query, f));
  let title = `No ${tableNoun(query.table)}`;
  if (period) title += ` ${shortDateRange(period.from, period.to)}`;
  others.slice(0, 2).forEach((c, i) => (title += `${i === 0 ? " where " : " and "}${c}`));
  if (others.length > 2) title += " and more";
  return title;
}

/** "Jan–Mar 2026", "Dec 2025–Mar 2026" or "Jan 2026": the span of a table's dates at month granularity; undefined when either bound is not a date. */
export function dataCoversText(min: string, max: string): string | undefined {
  const a = ymd(min);
  const b = ymd(max);
  if (!a || !b) return undefined;
  if (a.y === b.y && a.m === b.m) return `${MONTH[a.m - 1]} ${a.y}`;
  if (a.y === b.y) return `${MONTH[a.m - 1]}–${MONTH[b.m - 1]} ${a.y}`;
  return `${MONTH[a.m - 1]} ${a.y}–${MONTH[b.m - 1]} ${b.y}`;
}
