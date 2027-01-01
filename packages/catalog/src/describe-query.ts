import { MONTH_SHORT, formatDay, formatRange, formatRangeInSentence, formatTimestamp, isTimestamp, ymdOf } from "./date-format.js";
import type { QuerySpec } from "./schema.js";

type Condition = QuerySpec["filters"][number];
type Scalar = string | number | boolean;

const AGG_WORD = { sum: "sum", avg: "average", min: "smallest", max: "largest", count_distinct: "number of distinct" } as const;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}/;

const show = (v: Scalar): string => String(v);
/** A value as a person reads it: a day as "1 Feb 2026", a timestamp as "1 Feb 2026, 14:30" (UTC); anything else as stored. */
const readableValue = (v: Scalar): string =>
  typeof v === "string" ? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDay(v, { year: "always" }) : isTimestamp(v) ? formatTimestamp(v) : v) : String(v);
const list = (v: readonly Scalar[], value: (v: Scalar) => string = show): string => v.map((x) => value(x)).join(", ");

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

/** How `parts` names things: the keys as stored (`KEY_NAMING`, for `describeQuery` and `queryDetails`) or in words a person reads (`readableQueryDetails`). */
export type Naming = {
  field: (r: Ref) => string;
  /** `bucket`: the query's time bucket, if any (only `sum_last` reads it). */
  measure: (m: QuerySpec["measures"][number], bucket?: string) => string;
  dim: (d: QuerySpec["dimensions"][number]) => string;
  /** One end is undefined only for a naming with `bounds`. */
  period: (field: string, from: string | undefined, to: string | undefined) => string;
  /** Also read a period written as bounds (see `periodFilterIndexes`); the keyed lines list those as conditions, as stored. */
  bounds?: boolean;
  /** A value of a condition as the lines write it: as stored, or in words (a date). */
  value: (v: Scalar) => string;
  sort: (o: QuerySpec["orderBy"][number], isMeasure: boolean) => string;
  join: (j: NonNullable<QuerySpec["joins"]>[number]) => string;
  joined: (list: string[]) => string;
};

const keyNaming = (query: QuerySpec): Naming => {
  const field = (r: Ref) => qualified(query, r);
  return {
    field,
    measure: (m, bucket) => (m.agg === "sum_last" ? `sum of ${field({ field: m.field, table: m.table })} per day, ${lastDay(bucket)} as ${m.alias}` : m.agg === "count" ? (m.field === undefined ? `count of rows as ${m.alias}` : `count of ${field({ field: m.field, table: m.table })} as ${m.alias}`) : `${AGG_WORD[m.agg]} of ${field({ field: m.field, table: m.table })} as ${m.alias}`),
    dim: (d) => (d.bucket !== undefined ? `by ${d.bucket} of ${field(d)} as ${d.alias}` : `by ${field(d)} as ${d.alias}`),
    period: (f, a, b) => `period: ${f} from ${a} to ${b}`,
    value: show,
    sort: (o, isMeasure) => (isMeasure ? `${o.dir === "asc" ? "lowest" : "highest"} ${o.by} first` : `sorted by ${o.by}, ${o.dir === "asc" ? "ascending" : "descending"}`),
    join: (j) => (j.as !== undefined && j.as !== j.table ? `${j.table} (as ${j.as})` : j.table),
    joined: (l) => `joined: ${l.join(", ")}`,
  };
};

const lastDay = (bucket: string | undefined): string => (bucket === undefined ? "last day of the period" : `last day of each ${bucket}`);

const READABLE_AGG = { sum: "Sum", avg: "Average", min: "Smallest", max: "Largest", count_distinct: "Distinct count" } as const;

/** The naming of `readableQueryDetails`: no alias, no key; `sort` is given by the caller because it reads the widget's column labels. */
export const readableNaming = (query: QuerySpec, sort: Naming["sort"], label?: (m: QuerySpec["measures"][number]) => string | undefined): Naming => {
  const field = (r: Ref) => (tableKey(query, r) === "" ? humanColumn(r.field) : `${humanColumn(r.field)} (${humanField(tableKey(query, r))})`);
  // a stored label (the widget's own) names the measure as written; without one, the human name of the field
  const measure = (m: QuerySpec["measures"][number]): string => {
    if (m.agg === "count" && m.field === undefined) return "Count of rows";
    const verb = m.agg === "count" ? "Count" : READABLE_AGG[m.agg as keyof typeof READABLE_AGG];
    return `${verb} of ${label?.(m) ?? field({ field: m.field!, table: m.table })}`;
  };
  return {
    field,
    measure: (m, bucket) => (m.agg === "sum_last" ? `Sum per day, ${lastDay(bucket)}` : measure(m)),
    dim: (d) => (d.bucket !== undefined ? `${humanField(d.bucket)} of ${field(d)}` : field(d)),
    // the range alone: the column is its own row (`dateColumn`)
    period: (_f, a, b) => periodRange(a, b),
    bounds: true,
    value: readableValue,
    sort,
    join: (j) => (j.as !== undefined && j.as !== j.table ? `${humanField(j.table)} (as ${humanField(j.as)})` : humanField(j.table)),
    joined: (l) => l.join(", "),
  };
};

function conditionLine(query: QuerySpec, c: Condition, field: (r: Ref) => string = (r) => qualified(query, r), value: (v: Scalar) => string = show): string {
  const f = { ...c, field: field(c) };
  switch (f.op) {
    case "eq": return `${f.field} is ${value(f.value)}`;
    case "neq": return `${f.field} is not ${value(f.value)}`;
    case "gt": return `${f.field} is greater than ${value(f.value)}`;
    case "gte": return `${f.field} is at least ${value(f.value)}`;
    case "lt": return `${f.field} is less than ${value(f.value)}`;
    case "lte": return `${f.field} is at most ${value(f.value)}`;
    case "contains": return `${f.field} contains ${value(f.value)}`;
    case "starts_with": return `${f.field} starts with ${value(f.value)}`;
    case "in": return `${f.field} is one of ${list(f.value, value)}`;
    case "not_in": return `${f.field} is none of ${list(f.value, value)}`;
    case "between": return `${f.field} between ${value(f.value[0]!)} and ${value(f.value[1]!)}`;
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
function parts(query: QuerySpec, n: Naming = keyNaming(query)) {
  const dims = query.dimensions.map(n.dim);
  // in the order listed: the relations that would give the resolved order are not known here
  const joined = (query.joins ?? []).map(n.join);

  // the period: see isPeriodFilter
  const bucketed = new Set(query.dimensions.filter((d) => d.bucket !== undefined).map((d) => fieldKey(query, d)));
  const periods: string[] = [];
  const isPeriod = new Set<Condition>();
  const main = n.bounds ? periodFilterIndexes(query).map((i) => query.filters[i]!) : [];
  if (main.length > 0) {
    const p = periodOf(query)!;
    periods.push(n.period(n.field(p), p.from, p.to));
    for (const f of main) isPeriod.add(f);
  }
  for (const f of query.filters) {
    if (f.op !== "between" || isPeriod.has(f)) continue;
    const [a, b] = f.value;
    if (isPeriodFilter(query, f, bucketed)) {
      periods.push(n.period(n.field(f), show(a!), show(b!)));
      isPeriod.add(f);
    }
  }

  const measures = new Set(query.measures.map((m) => m.alias));
  const sorts = query.orderBy.map((o) => n.sort(o, measures.has(o.by)));
  return {
    joined: joined.length === 0 ? null : n.joined(joined),
    measures: query.measures.map((m) => n.measure(m, query.dimensions.find((d) => d.bucket !== undefined)?.bucket)),
    dims,
    periods,
    filters: query.filters.map((f) => conditionLine(query, f, n.field, n.value)),
    otherFilters: query.filters.filter((f) => !isPeriod.has(f)).map((f) => conditionLine(query, f, n.field, n.value)),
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
export function queryDetails(query: QuerySpec, naming?: Naming): QueryDetails {
  const p = parts(query, naming);
  const join = (l: string[]): string | null => (l.length === 0 ? null : l.join("; "));
  return { period: join(p.periods), filters: p.otherFilters, aggregation: p.measures.join("; "), grouping: join(p.dims), sort: join(p.sorts), limit: p.limit, joins: p.joined };
}

// ---- the empty state's wording

const BOUND_OPS: ReadonlySet<string> = new Set(["gt", "gte", "lt", "lte"]);
/** A `gt`, `gte`, `lt` or `lte` on a date, where a `between` would count: the base table, or a bucketed field. */
const isDateBound = (query: QuerySpec, f: Condition, bucketed: ReadonlySet<string>): boolean =>
  BOUND_OPS.has(f.op) && "value" in f && typeof f.value === "string" && DATE_ONLY.test(f.value) && (bucketed.has(fieldKey(query, f)) || tableKey(query, f) === "");

/**
 * The positions in `query.filters` of the conditions that are the query's period, or none. The period's column is that of the first `between` that
 * `isPeriodFilter` accepts, else of the first date bound (a bucketed column first); every `between` and bound on that column is part of it. With `baseOnly` a
 * condition that names a joined table is never the period: a dashboard filter replaces the period of the base table's column and must not touch a joined one.
 */
export function periodFilterIndexes(query: QuerySpec, baseOnly = false): number[] {
  const bucketed = new Set(query.dimensions.filter((d) => d.bucket !== undefined).map((d) => fieldKey(query, d)));
  const usable = query.filters.filter((f) => !baseOnly || tableKey(query, f) === "");
  const bounds = usable.filter((f) => isDateBound(query, f, bucketed));
  const first = usable.find((f) => isPeriodFilter(query, f, bucketed)) ?? bounds.find((f) => bucketed.has(fieldKey(query, f))) ?? bounds[0];
  if (!first) return [];
  const key = fieldKey(query, first);
  return query.filters.flatMap((f, i) => (fieldKey(query, f) === key && (isPeriodFilter(query, f, bucketed) || isDateBound(query, f, bucketed)) ? [i] : []));
}

const shiftDay = (day: string, by: number): string => new Date(Date.parse(`${day.slice(0, 10)}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

/** The first and last day (or stored value) a period condition lets in. A date alone names its whole day, on a timestamp column too (as the compiled SQL reads it). */
function endsOf(f: Condition): { from?: string; to?: string } {
  if (f.op === "between") return { from: show(f.value[0]!), to: show(f.value[1]!) };
  const v = show((f as { value: Scalar }).value);
  const dayOnly = v.length === 10;
  if (f.op === "gte") return { from: v };
  if (f.op === "lte") return { to: v };
  if (f.op === "gt") return { from: dayOnly ? shiftDay(v, 1) : v };
  // `lt` leaves its bound out: a date, or a midnight, ends the day before
  return { to: dayOnly || /^.{10}[T ]00:00(:00(\.0+)?)?(Z|\+00(:?00)?)?$/.test(v) ? shiftDay(v, -1) : v };
}

/** The period of a query (see `periodFilterIndexes`): the narrowest ends of its conditions, one of them absent when it has no bound there; or null. */
export function periodOf(query: QuerySpec): { field: string; table?: string; from?: string; to?: string } | null {
  const found = periodFilterIndexes(query).map((i) => query.filters[i]!);
  if (found.length === 0) return null;
  const ends = found.map(endsOf);
  const from = ends.flatMap((e) => e.from ?? []).sort().at(-1);
  const to = ends.flatMap((e) => e.to ?? []).sort()[0];
  const table = tableKey(query, found[0]!);
  return { field: found[0]!.field, ...(table === "" ? {} : { table }), ...(from !== undefined && { from }), ...(to !== undefined && { to }) };
}

/** A period as a person reads it: a range, or "From 1 Feb 2026" / "Until 28 Feb 2026" for one with a single end. */
export function periodRange(from: string | undefined, to: string | undefined): string {
  if (from !== undefined && to !== undefined) return formatRange(from, to);
  return from !== undefined ? `From ${formatDay(from, { year: "always" })}` : `Until ${formatDay(to!, { year: "always" })}`;
}

const ymd = ymdOf;

/** The table name as a plural noun: underscores become spaces ("support_tickets" is "support tickets"). */
// a file name's tail ("support_tickets_export") is not part of the noun
export const tableNoun = (table: string): string => table.replace(/_/g, " ").replace(/(?: (?:data|dataset|table|sheet|export|file|csv|raw|temp|tmp|view))+$/i, "");

// ponytail: an English plural rule good enough for table names; a table whose name is no regular plural reads oddly at 1
// "es" goes only after these; anything else loses just the "s" ("warehouses", "caches")
const takesEs = /(ss|x|(?<!ca|heada|ni)ch|sh|status|(?<![a-z])bus|bonus|campus|virus)es$/;
export const singularNoun = (noun: string): string => (takesEs.test(noun) ? noun.slice(0, -2) : noun.replace(/ies$/, "y").replace(/([^s])s$/, "$1"));

/** The rows of a row finding or rule: "3 tickets dated after today", "4 tickets with first response minutes of 99,999". */
export function rowsPhrase(table: string, column: string, test: "after_today" | "nines", value: number | null | undefined, count: number): string {
  const noun = count === 1 ? singularNoun(tableNoun(table)) : tableNoun(table);
  const which = test === "after_today" ? "dated after today" : `with ${inSentence(humanColumn(column))} of ${Number(value).toLocaleString("en-US")}`;
  return `${count.toLocaleString("en-US")} ${noun} ${which}`;
}

/** "1 to 28 Feb 2025", "1 Jan to 28 Feb 2025", "1 Jan 2025 to 28 Feb 2026", or "28 Feb 2025" for one day; text that is not a date is used as written ("x to y"). See `date-formats`. */
export const shortDateSpan = (from: string, to: string): string => formatRange(from, to, { sentence: true });

/** The span with the word the empty title uses: "from 1 to 28 Feb 2025", or "on 28 Feb 2025" for one day. */
export const shortDateRange = formatRangeInSentence;

const dayNumber = (x: { y: number; m: number; d: number }) => x.y * 10000 + x.m * 100 + x.d;

/** Whether a query's period lies wholly before or after the table's dates (`min`, `max`: ISO dates or date-times); false when either is not a date. */
export function periodOutsideData(period: { from?: string; to?: string }, min: string, max: string): boolean {
  const [lo, hi] = [ymd(min), ymd(max)];
  if (!lo || !hi) return false;
  const a = period.from === undefined ? undefined : ymd(period.from);
  const b = period.to === undefined ? undefined : ymd(period.to);
  // a missing end is open; an end that is not a date says nothing
  if ((period.from !== undefined && !a) || (period.to !== undefined && !b)) return false;
  return (!!b && dayNumber(b) < dayNumber(lo)) || (!!a && dayNumber(a) > dayNumber(hi));
}

/** The span of a table's dates at day granularity: "3 Jan – 25 Mar 2026" (the year once when both dates share it), "28 Dec 2025 – 25 Mar 2026"; undefined when either is not a date. */
export function dataSpanText(min: string, max: string): string | undefined {
  return ymd(min) && ymd(max) ? formatRange(min, max) : undefined;
}

const ACRONYMS = new Set(["id", "url", "ip", "sku", "uuid", "api", "mrr", "arr", "kpi", "roi"]);

/** The one rule that turns a key into a name a person reads ("created_at" is "Created at", "SalesOrderID" is "Sales Order ID", "mrr_usd" is "MRR usd"); the acronyms are `ACRONYMS`; see the `readable-names` spec. */
export function humanField(key: string): string {
  const words = splitKey(key);
  return words === undefined ? key : name(words);
}

/** The words of a key, or undefined for a key `humanField` leaves as written (a spaced phrase, or only separators). */
function splitKey(key: string): string[] | undefined {
  if (/\s/.test(key) && !/[_\-.]/.test(key)) return undefined;
  const spaced = key.replace(/[_\-.\s]+/g, " ").trim();
  if (spaced === "") return undefined;
  return spaced.replace(/(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/gu, " ").split(" ");
}

const name = (words: string[]): string => {
  const text = words.map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w)).join(" ");
  return text[0]!.toUpperCase() + text.slice(1);
};

/** The currency a last word of a column key stands for, as its sign. */
const CURRENCY_SIGNS: Record<string, string> = { usd: "$", eur: "€", gbp: "£", uah: "UAH", pln: "PLN", chf: "CHF", cad: "CAD", aud: "AUD", jpy: "JPY" };

/** `humanField` of a column, with a currency suffix as the format: "mrr_usd" is "MRR, $" ("Price, €", "Cost, £", "Revenue, UAH", "MRR, PLN"). The nine codes are usd, eur, gbp, uah, pln, chf, cad, aud, jpy. Only the last word of a key of two or more words counts. See `readable-names`. */
export function humanColumn(key: string): string {
  const words = splitKey(key);
  const sign = words && words.length >= 2 ? CURRENCY_SIGNS[words[words.length - 1]!.toLowerCase()] : undefined;
  return words && sign !== undefined ? `${name(words.slice(0, -1))}, ${sign}` : humanField(key);
}

/** A readable name inside a sentence: a name whose first character is its only capital gets a lower-case first letter. */
export function inSentence(name: string): string {
  return /^\p{Lu}[^\p{Lu}]*$/u.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name;
}

/** A field of the empty title: "lead source", or "region (customers)" for a joined table. */
const sentenceField = (query: QuerySpec, r: Ref): string =>
  tableKey(query, r) === "" ? inSentence(humanColumn(r.field)) : `${inSentence(humanColumn(r.field))} (${inSentence(humanField(tableKey(query, r)))})`;

/** The title of an empty widget: what was asked, from the query alone ("No leads from 1 to 28 Feb 2025 where stage is won"). */
export function emptyTitle(query: QuerySpec): string {
  const period = periodOf(query);
  const periodAt = new Set(periodFilterIndexes(query));
  const others = query.filters.filter((_, i) => !periodAt.has(i)).map((f) => conditionLine(query, f, (r) => sentenceField(query, r), readableValue));
  let title = `No ${tableNoun(query.table)}`;
  if (period) title += ` ${period.from !== undefined && period.to !== undefined ? shortDateRange(period.from, period.to) : periodRange(period.from, period.to).replace(/^./, (c) => c.toLowerCase())}`;
  others.slice(0, 2).forEach((c, i) => (title += `${i === 0 ? " where " : " and "}${c}`));
  if (others.length > 2) title += " and more";
  return title;
}

/** "Jan–Mar 2026", "Dec 2025–Mar 2026" or "Jan 2026": the span of a table's dates at month granularity; undefined when either bound is not a date. */
export function dataCoversText(min: string, max: string): string | undefined {
  const a = ymd(min);
  const b = ymd(max);
  if (!a || !b) return undefined;
  if (a.y === b.y && a.m === b.m) return `${MONTH_SHORT[a.m - 1]} ${a.y}`;
  if (a.y === b.y) return `${MONTH_SHORT[a.m - 1]}–${MONTH_SHORT[b.m - 1]} ${a.y}`;
  return `${MONTH_SHORT[a.m - 1]} ${a.y}–${MONTH_SHORT[b.m - 1]} ${b.y}`;
}
