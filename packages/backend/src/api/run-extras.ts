import { cleaningFilters, periodOf, type Widget } from "@paneloom/catalog";
import { idLikeColumns, isHiddenColumn, type Connection, type DataSourceAdapter, type Limits, type QueryResult, type Schema } from "@paneloom/data";
import { dateColumnsOf, onlyDateColumn, unusualRows, type Ask, type Unusual } from "./unusual.js";

/** What a run can tell besides its rows (`empty-results-and-data-notes`). Every field is optional and may be left out. */
export type RunFacts = {
  /** The data's own range, for an empty result with a period: min and max of the period's column over the whole table. */
  dataBounds?: { column: string; min: string | null; max: string | null };
  /** For a time series (a LineChart, or a KpiCard with a time bucket) of week, month, quarter or year buckets: whether the first and the last bucket are cut. */
  /** `from` and `until`: the first day of the filtered data and its latest day not after today (ISO, UTC), present when an end is partial. `lastCount`: how many trailing buckets are partial, only when 2 or more. */
  partialBuckets?: { first: boolean; last: boolean; lastCount?: number; from?: string; until?: string };
  /** For sum and avg of a field: how many of the filtered rows have no value, only where some do not. */
  missing?: { field: string; missing: number; total: number; /** sum_last only: the used days (YYYY-MM-DD) with a gap; `total` is their rows. */ days?: string[] }[];
  /** For a cleaning filter (see `cleaningFilters`): how many rows that pass the other filters it left out as negative (`zeroToo`: 0 or less). Only above 0. */
  leftOut?: { field: string; count: number; zeroToo: boolean }[];
  /** For a widget that counts rows: the id-like columns of its table that repeat (`rows` above `distinct`), under its filters. */
  repeats?: { column: string; rows: number; distinct: number }[];
  /** For an avg (rows where the field is 0 or less) or else a sum (only negative rows) field: how many filtered rows. Only above 0. */
  nonPositive?: { field: string; count: number; negativeOnly: boolean };
  /** For a KpiCard under a date range with both ends: the measure over the previous period of the same length, and, for a card with a time bucket, over the range itself. */
  comparison?: { previous: { from: string; to: string; value: number | null }; total?: number | null };
  /** Rows dated after today and repeated values made of nines (`unusual-rows`), under the widget's filters; absent when there is none. */
  unusual?: Unusual[];
  /** The rows that the filters nobody asked for (`unasked`) drop together, of the rows that pass every other filter; `from` and `until` (ISO days) when the rows that stay start later or end earlier. Only above 0. */
  notCounted?: { rows: number; total: number; from?: string; until?: string };
};

/** What the extras may use besides the widget: the columns that are hidden (never looked at) and the moment the run must be done by. */
export type ExtrasOptions = { hidden?: readonly string[]; deadline?: number; dateRange?: { field: string; from: string; to: string }; /** YYYY-MM-DD (UTC); defaults to now. */ today?: string; /** The dashboard's widgets (see `unusualRows`). */ widgets?: readonly Widget[]; /** The widget as stored, when the one that ran has the dashboard filters in its query: its `unasked` are indexes of these filters. */ stored?: Widget };

const COARSE = new Set(["week", "month", "quarter", "year"]);
const day = (v: unknown): string | null => (v === null || v === undefined ? null : String(v).slice(0, 10));

/** The last day (UTC) of the bucket that starts on `start` (a `YYYY-MM-DD`). */
export function lastDayOf(bucket: string, start: string): string {
  const d = new Date(`${start}T00:00:00Z`);
  if (bucket === "week") d.setUTCDate(d.getUTCDate() + 6);
  else if (bucket === "month") d.setUTCMonth(d.getUTCMonth() + 1, 0);
  else if (bucket === "quarter") d.setUTCMonth(d.getUTCMonth() + 3, 0);
  else if (bucket === "year") d.setUTCMonth(11, 31);
  return d.toISOString().slice(0, 10);
}

/**
 * Whether the first and the last bucket of a time series are partial, from the data's own bounds (day granularity, UTC).
 * Only week, month, quarter and year buckets can tell; an hour or day bucket is never reported as partial.
 */
export function partialOf(bucket: string, firstBucket: string, lastBucket: string, minDate: string, maxDate: string): { first: boolean; last: boolean } {
  if (!COARSE.has(bucket)) return { first: false, last: false };
  return { first: minDate > firstBucket.slice(0, 10), last: maxDate < lastDayOf(bucket, lastBucket.slice(0, 10)) };
}

type Adapter = DataSourceAdapter<{ url: string; schema?: string }>;
type Query = Widget["query"];
/** A reference to a column of a joined table is `{ field, table }` with `table` the join's name; no `table` is the base table. */
type Ref = { field: string; table?: string | undefined };

/** The joins of a query as a part of a statement the extras build: each statement copies them, so a reference to a joined column reads that column (never the base table's of the same name). */
const joinsOf = (q: Query): { joins?: Query["joins"] } => (q.joins !== undefined && q.joins.length > 0 ? { joins: q.joins } : {});
/** `table` of a reference, only when it names a joined table (the base table is the default). */
const tableOf = (q: Query, r: { table?: string | undefined }): { table?: string } => (r.table === undefined || r.table === q.table ? {} : { table: r.table });
/** The real table a reference reads: the base table, or the table a join's name stands for (never the alias, so a hidden column is judged by its own table). */
const realTable = (q: Query, r: { table?: string | undefined }): string => (r.table === undefined || r.table === q.table ? q.table : (q.joins ?? []).find((j) => (j.as ?? j.table) === r.table)?.table ?? r.table);
/** The name a fact shows for a reference: `table.field` for a joined one. */
const nameOf = (q: Query, r: Ref): string => (tableOf(q, r).table === undefined ? r.field : `${r.table}.${r.field}`);
const sameRef = (q: Query, a: Ref, b: Ref): boolean => a.field === b.field && (tableOf(q, a).table ?? "") === (tableOf(q, b).table ?? "");

const otherFilters = (q: Query) => {
  const cleaning: unknown[] = cleaningFilters(q);
  return q.filters.filter((f) => !cleaning.includes(f));
};

/** One query within the time that remains until `deadline`; throws when none remains. */
async function execute(adapter: Adapter, conn: Connection, schema: Schema, spec: object, limits: Limits, options: ExtrasOptions): Promise<QueryResult> {
  const left = options.deadline === undefined ? limits.timeoutMs : Math.min(limits.timeoutMs, options.deadline - performance.now());
  if (left < 1) throw new Error("no time left");
  return adapter.execute(conn, adapter.compile(spec, schema), { ...limits, timeoutMs: Math.floor(left) });
}

/** How many rows pass `filters`, and the first and last day of `date` among them (null without a date). */
export type RowSpan = { rows: number; first: string | null; last: string | null };

/** The rows of a table (and its joins) that pass `filters`, in one single-row aggregate through `ask`; `date` is a column of the base table. Throws when the query fails. */
export async function countRows(ask: Ask, from: Pick<Query, "source" | "table" | "joins">, filters: Query["filters"], date?: string): Promise<RowSpan> {
  const measures = [{ agg: "count", alias: "n" }, ...(date === undefined ? [] : [{ agg: "min", field: date, alias: "lo" }, { agg: "max", field: date, alias: "hi" }])];
  const [row] = await ask({ source: from.source, table: from.table, ...(from.joins?.length && { joins: from.joins }), measures, dimensions: [], filters, orderBy: [], limit: 1 });
  const rows = Number(row?.["n"]);
  if (row === undefined || !Number.isFinite(rows)) throw new Error("no count");
  return { rows, first: day(row["lo"]), last: day(row["hi"]) };
}

/** What the unasked filters leave out (`widget-run`): two aggregates, without them and with them. A failure leaves the fact out. */
async function notCountedFact(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, limits: Limits, options: ExtrasOptions): Promise<RunFacts["notCounted"]> {
  if (widget.component === "Filter") return undefined;
  const q = widget.query;
  const stored = options.stored ?? widget;
  const cleaning = cleaningFilters(q);
  // by identity: a dashboard filter keeps the stored conditions it does not replace, and an equal one it adds is the viewer's own
  const marked = new Set((stored.unasked ?? []).map((i) => stored.query.filters[i]!).filter((f) => q.filters.includes(f) && !cleaning.includes(f)));
  if (marked.size === 0) return undefined;
  try {
    const hidden = options.hidden ?? [];
    const date = dateColumnsOf(schema, widget, hidden, options.widgets)[0] ?? onlyDateColumn(schema, q.table, hidden);
    const ask: Ask = async (spec) => (await execute(adapter, conn, schema, spec, limits, options)).rows as Record<string, unknown>[];
    const all = await countRows(ask, q, q.filters.filter((f) => !marked.has(f)), date);
    if (all.rows === 0) return undefined;
    const stay = await countRows(ask, q, q.filters, date);
    if (stay.rows >= all.rows) return undefined;
    return {
      rows: all.rows - stay.rows,
      total: all.rows,
      ...(stay.first !== null && all.first !== null && stay.first > all.first && { from: stay.first }),
      ...(stay.last !== null && all.last !== null && stay.last < all.last && { until: stay.last }),
    };
  } catch {
    return undefined;
  }
}

/** One single-row count for each of the first two cleaning filters: the rows the other filters keep and this one dropped as negative (or 0). */
async function leftOutFact(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, limits: Limits, options: ExtrasOptions): Promise<RunFacts["leftOut"]> {
  if (widget.component === "Filter") return undefined;
  const q = widget.query;
  const out: NonNullable<RunFacts["leftOut"]> = [];
  for (const f of cleaningFilters(q).slice(0, 2)) {
    const zeroToo = f.op === "gt";
    try {
      const spec = { source: q.source, table: q.table, ...joinsOf(q), measures: [{ agg: "count", alias: "n_out" }], dimensions: [], filters: [...otherFilters(q), { field: f.field, ...tableOf(q, f), op: zeroToo ? "lte" : "lt", value: 0 }], orderBy: [], limit: 1 };
      const count = Number(((await execute(adapter, conn, schema, spec, limits, options)).rows[0] as Record<string, unknown> | undefined)?.["n_out"]);
      if (Number.isFinite(count) && count > 0) out.push({ field: nameOf(q, f), count, zeroToo });
    } catch {
      // this entry is left out
    }
  }
  return out.length > 0 ? out : undefined;
}

/**
 * The gaps of the sum_last measures on the days the shown values use: the latest day with data of each row of the result (its dimension values),
 * from one query grouped by those dimensions and the day. A truncated answer says nothing, since older groups would be missing from it.
 */
async function lastDayGaps(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, result: QueryResult, partial: RunFacts["partialBuckets"], limits: Limits, options: ExtrasOptions): Promise<NonNullable<RunFacts["missing"]>> {
  const q = widget.query;
  const fields: Ref[] = [];
  let date: Ref | undefined;
  for (const m of q.measures) {
    if (m.agg !== "sum_last") continue;
    date ??= { field: m.dateField, ...tableOf(q, m) };
    if (!fields.some((f) => sameRef(q, f, { field: m.field, table: m.table }))) fields.push({ field: m.field, ...tableOf(q, m) });
  }
  if (!date) return [];
  // the day is the one the shown value uses, so it has a row the cleaning filters keep; the gaps on it are counted without them
  // ponytail: a max per cleaning filter keeps this one query; with two, different rows of a day could each pass one
  const cleaning = cleaningFilters(q);
  const spec = {
    source: q.source,
    table: q.table,
    ...joinsOf(q),
    measures: [{ agg: "count", alias: "n_total" }, ...fields.map((f, i) => ({ agg: "count", ...f, alias: `n_f${i}` })), ...cleaning.map((f, i) => ({ agg: "max", field: f.field, ...tableOf(q, f), alias: `n_c${i}` }))],
    dimensions: [...q.dimensions, { ...date, alias: "n_day", bucket: "day" }],
    filters: [...otherFilters(q), { ...date, op: "is_not_null" }],
    orderBy: [{ by: "n_day", dir: "desc" }],
    limit: 10000,
  };
  const answer = await execute(adapter, conn, schema, spec, limits, options);
  if (answer.truncated || answer.rows.length >= 10000) return [];

  // the rows of the result whose values are shown; a KpiCard with a time bucket shows one bucket (see the canvas `kpiComplete`), or the whole date range
  let shown = result.rows as Record<string, unknown>[];
  const time = widget.component === "KpiCard" ? q.dimensions.find((d) => d.bucket !== undefined) : undefined;
  if (time) {
    const sorted = [...shown].sort((a, b) => String(a[time.alias] ?? "").localeCompare(String(b[time.alias] ?? "")));
    const tail = !options.dateRange && partial?.last ? (partial.lastCount ?? 1) : 0;
    shown = sorted.slice(0, Math.max(1, sorted.length - tail)).slice(-1);
  }
  const key = (r: Record<string, unknown>) => JSON.stringify(q.dimensions.map((d) => r[d.alias]));
  const wanted = new Set(shown.map(key));
  const used: Record<string, unknown>[] = [];
  const kept = (r: Record<string, unknown>) => cleaning.every((f, i) => r[`n_c${i}`] !== null && (f.op === "gt" ? Number(r[`n_c${i}`]) > 0 : Number(r[`n_c${i}`]) >= 0));
  // newest first: the first kept row of a group is its latest day
  for (const r of (answer.rows as Record<string, unknown>[]).filter(kept)) if (wanted.delete(key(r))) used.push(r);

  return fields.flatMap((f, i) => {
    const gaps = used.map((r) => ({ day: day(r["n_day"])!, total: Number(r["n_total"]), missing: Number(r["n_total"]) - Number(r[`n_f${i}`]) })).filter((g) => g.missing > 0);
    if (gaps.length === 0) return [];
    const days = [...new Set(gaps.map((g) => g.day))].sort();
    // the rows of those days, over every used group
    const total = used.filter((r) => days.includes(day(r["n_day"])!)).reduce((n, r) => n + Number(r["n_total"]), 0);
    return [{ field: nameOf(q, f), missing: gaps.reduce((n, g) => n + g.missing, 0), total, days }];
  });
}

/**
 * Up to two extra single-row aggregate queries for a run, after the main query has returned and inside the same source call:
 * the data bounds for an empty result with a period, else one that carries the counts and bounds a time series, a sum/avg widget,
 * a row count or a total needs (missing values, distinct ids), and one that counts the non-positive rows of one avg field (always) or else sum field (when fewer than two data-quality
 * notes are known). Besides these: one count per cleaning filter (at most two), two counts for the unasked filters, one grouped query for sum_last gaps, and the unusual-row checks. Each gets only the time that remains until `deadline` and is skipped if none
 * remains; any failure leaves its facts out. It never fails the run and never delays it past the run's own time limit.
 */
export async function runExtras(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, result: QueryResult, limits: Limits, options: ExtrasOptions = {}): Promise<RunFacts> {
  const facts = await ownFacts(adapter, conn, schema, widget, result, limits, options);
  // under a date range the canvas must tell a range wholly outside the data from an empty one (a count over no rows is still a row of 0): the bounds of the period column
  const bounds = facts.dataBounds === undefined ? await boundsFact(adapter, conn, schema, widget, limits, options) : undefined;
  const comparison = await comparisonFact(adapter, conn, schema, widget, limits, options);
  const leftOut = await leftOutFact(adapter, conn, schema, widget, limits, options);
  const notCounted = await notCountedFact(adapter, conn, schema, widget, limits, options);
  const excluded = await excludedFact(adapter, conn, schema, widget, limits, options);
  // an excluded finding stands in place of its unflagged entry
  const unusual = [
    ...excluded,
    ...(result.rowCount === 0 ? [] : await unusualFact(adapter, conn, schema, widget, limits, options))
      .filter((u) => !excluded.some((e) => e.kind === u.kind && e.column === u.column && (e.kind !== "nines" || (u.kind === "nines" && u.value === e.value)))),
  ];
  return { ...facts, ...(leftOut && { leftOut }), ...(notCounted && { notCounted }), ...(bounds && { dataBounds: bounds }), ...(comparison && { comparison }), ...(unusual.length > 0 && { unusual }) };
}

function unusualFact(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, limits: Limits, options: ExtrasOptions): Promise<Unusual[]> {
  const ask = async (spec: object) => {
    const left = options.deadline === undefined ? limits.timeoutMs : Math.min(limits.timeoutMs, options.deadline - performance.now());
    if (left < 1) throw new Error("no time left");
    return (await adapter.execute(conn, adapter.compile(spec, schema), { ...limits, timeoutMs: Math.floor(left) })).rows as Record<string, unknown>[];
  };
  return unusualRows(ask, schema, widget, options.hidden ?? [], options.today ?? new Date().toISOString().slice(0, 10), { ...(options.widgets && { widgets: options.widgets }) });
}

/** The rows each row rule of the widget's table dropped under the widget's own filters (`row-rules`): counted with the exclusions taken off the schema. */
async function excludedFact(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, limits: Limits, options: ExtrasOptions): Promise<Unusual[]> {
  if (widget.component === "Filter") return [];
  const q = widget.query;
  const { leaveOuts, ...bare } = schema;
  const out: Unusual[] = [];
  for (const l of leaveOuts ?? []) {
    if (l.table !== q.table) continue;
    try {
      const value = l.not?.[0];
      const filter = value === undefined ? { field: l.column, op: "gt", value: l.after! } : { field: l.column, op: "eq", value };
      const measures = [{ agg: "count", alias: "n" }, ...(value === undefined ? [{ agg: "min", field: l.column, alias: "lo" }, { agg: "max", field: l.column, alias: "hi" }] : [])];
      const spec = { source: q.source, table: q.table, ...joinsOf(q), measures, dimensions: [], filters: [...q.filters, filter], orderBy: [], limit: 1 };
      const row = (await execute(adapter, conn, bare, spec, limits, options)).rows[0] as Record<string, unknown> | undefined;
      const count = Number(row?.["n"]);
      if (!(count > 0)) continue;
      out.push(value === undefined
        ? { kind: "after_today", column: l.column, count, from: day(row!["lo"])!, to: day(row!["hi"])!, leftOut: true }
        : { kind: "nines", column: l.column, value, count, agg: q.measures.some((m) => m.field === l.column && m.agg === "avg") ? "avg" : "sum", leftOut: true });
    } catch {
      // this entry is left out
    }
  }
  return out;
}

/** The table's own first and last day of the range's column, no filter, for a widget a date range was applied to (not a Filter, whose own run is that aggregate); never fails the run. */
async function boundsFact(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, limits: Limits, options: ExtrasOptions): Promise<RunFacts["dataBounds"] | undefined> {
  const range = options.dateRange;
  if (!range || widget.component === "Filter") return undefined;
  const q = widget.query;
  if (isHiddenColumn(q.table, range.field, options.hidden ?? [])) return undefined;
  try {
    const left = options.deadline === undefined ? limits.timeoutMs : Math.min(limits.timeoutMs, options.deadline - performance.now());
    if (left < 1) return undefined;
    const spec = { source: q.source, table: q.table, measures: [{ agg: "min", field: range.field, alias: "lo" }, { agg: "max", field: range.field, alias: "hi" }], dimensions: [], filters: [], orderBy: [], limit: 1 };
    const row = (await adapter.execute(conn, adapter.compile(spec, schema), { ...limits, timeoutMs: Math.floor(left) })).rows[0] as Record<string, unknown> | undefined;
    const day = (v: unknown) => (v === null || v === undefined ? null : String(v).slice(0, 10));
    return { column: range.field, min: day(row?.["lo"]), max: day(row?.["hi"]) };
  } catch {
    return undefined;
  }
}

const DAY_MS = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** The days of a range, both ends included. */
const daysIn = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;

/**
 * A KpiCard under a date range with both ends: the measure over the previous period of the same length ([from - len, from - 1], len = the days of the range,
 * inclusive) and, for a card with a time bucket (its rows are buckets, so none holds the total), over the range itself. One single-row aggregate each, within
 * the run's remaining time; a hidden measure column is never read; a failure leaves that value null. It never fails the run.
 */
async function comparisonFact(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, limits: Limits, options: ExtrasOptions): Promise<RunFacts["comparison"] | undefined> {
  const range = options.dateRange;
  if (widget.component !== "KpiCard" || !range) return undefined;
  const q = widget.query;
  const m = q.measures[0];
  if (!m || (m.field !== undefined && isHiddenColumn(realTable(q, m), m.field, options.hidden ?? []))) return undefined;
  const length = daysIn(range.from, range.to);
  if (!Number.isFinite(length) || length < 1) return undefined;
  const previous = { from: addDays(range.from, -length), to: addDays(range.from, -1) };
  const swap = (from: string, to: string) => q.filters.map((f) => (f.op === "between" && f.field === range.field && tableOf(q, f).table === undefined && f.value[0] === range.from && f.value[1] === range.to ? { ...f, value: [from, to] as [string, string] } : f));
  const value = async (filters: typeof q.filters): Promise<number | null> => {
    try {
      const left = options.deadline === undefined ? limits.timeoutMs : Math.min(limits.timeoutMs, options.deadline - performance.now());
      if (left < 1) return null;
      const spec = { source: q.source, table: q.table, ...joinsOf(q), measures: [m], dimensions: [], filters, orderBy: [], limit: 1 };
      const row = (await adapter.execute(conn, adapter.compile(spec, schema), { ...limits, timeoutMs: Math.floor(left) })).rows[0] as Record<string, unknown> | undefined;
      const n = row?.[m.alias] === null || row?.[m.alias] === undefined ? Number.NaN : Number(row[m.alias]);
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  };
  const out: NonNullable<RunFacts["comparison"]> = { previous: { ...previous, value: await value(swap(previous.from, previous.to)) } };
  if (q.dimensions.some((d) => d.bucket !== undefined)) out.total = await value(q.filters);
  return out;
}

async function ownFacts(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, result: QueryResult, limits: Limits, options: ExtrasOptions): Promise<RunFacts> {
  try {
    const q = widget.query;
    const base = { source: q.source, table: q.table, ...joinsOf(q), dimensions: [], orderBy: [], limit: 1 };
    const one = async (spec: object) => (await execute(adapter, conn, schema, spec, limits, options)).rows[0] as Record<string, unknown> | undefined;
    // missing values and repeats (and the data's dates) are counted before the cleaning filters, which would hide them
    const filters = otherFilters(q);

    // a Filter lists values: nothing more is asked of the source (its list is cut by the extra row of its own run)
    if (widget.component === "Filter") return {};

    if (result.rowCount === 0) {
      const period = periodOf(q);
      if (!period) return {};
      const at = tableOf(q, period);
      const row = await one({ ...base, measures: [{ agg: "min", field: period.field, ...at, alias: "lo" }, { agg: "max", field: period.field, ...at, alias: "hi" }], filters: [] });
      return row ? { dataBounds: { column: period.field, min: day(row["lo"]), max: day(row["hi"]) } } : {};
    }

    const bucketed = (widget.component === "LineChart" || widget.component === "KpiCard") && !result.truncated ? q.dimensions.find((d) => d.bucket !== undefined) : undefined;
    // an hour or day bucket cannot tell, so it says "not partial" without asking; a coarser bucket needs the data's bounds
    const series = bucketed !== undefined && COARSE.has(bucketed.bucket!) ? bucketed : undefined;
    const timeSeries = series !== undefined;
    const facts: RunFacts = bucketed !== undefined && !timeSeries ? { partialBuckets: { first: false, last: false } } : {};
    const fields: Ref[] = [];
    for (const m of q.measures) if ((m.agg === "sum" || m.agg === "avg") && m.field !== undefined && !fields.some((f) => sameRef(q, f, { field: m.field!, table: m.table }))) fields.push({ field: m.field, ...tableOf(q, m) });
    // a widget that counts rows, sums or counts distinct values can tell when an id-like column of its table repeats; a dimension of the widget is left out
    const countsRows = q.measures.some((m) => (m.agg === "count" && m.field === undefined) || m.agg === "sum" || m.agg === "count_distinct");
    const table = schema.tables.find((t) => t.name === q.table);
    const ids = countsRows && table ? idLikeColumns(table, options.hidden ?? [], q.dimensions.filter((d) => tableOf(q, d).table === undefined).map((d) => d.field)) : [];

    if (timeSeries || fields.length > 0 || ids.length > 0) {
      const measures: object[] = [{ agg: "count", alias: "n_total" }];
      if (timeSeries) measures.push({ agg: "min", field: series.field, ...tableOf(q, series), alias: "n_min" }, { agg: "max", field: series.field, ...tableOf(q, series), alias: "n_max" });
      fields.forEach((f, i) => measures.push({ agg: "count", field: f.field, ...tableOf(q, f), alias: `n_f${i}` }));
      ids.forEach((c, i) => measures.push({ agg: "count_distinct", field: c, alias: `n_d${i}` }));
      const row = await one({ ...base, measures, filters });
      if (row) {
        if (timeSeries) {
          const values = result.rows.map((r) => day(r[series.alias])).filter((v): v is string => v !== null).sort();
          const [lo, hi] = [day(row["n_min"]), day(row["n_max"])];
          if (values.length > 0 && lo !== null && hi !== null) {
            const today = options.today ?? new Date().toISOString().slice(0, 10);
            // the latest date that is not after today; asked for only when the data goes past today
            let until: string | null = hi;
            if (hi > today) {
              try {
                const upTo = { field: series.field, ...tableOf(q, series), op: "lte", value: today };
                until = day((await one({ ...base, measures: [{ agg: "max", field: series.field, ...tableOf(q, series), alias: "n_until" }], filters: [...filters, upTo] }))?.["n_until"]);
              } catch {
                until = null;
              }
            }
            // a trailing bucket is partial when today has not left it, or when it ends after the data does
            const buckets = [...new Set(values)];
            let tail = 0;
            while (tail < buckets.length) {
              const end = lastDayOf(series.bucket!, buckets[buckets.length - 1 - tail]!);
              if (end < today && !(until !== null && end > until)) break;
              tail++;
            }
            const first = partialOf(series.bucket!, values[0]!, values[values.length - 1]!, lo, hi).first;
            const p = { first, last: tail > 0, ...(tail > 1 && { lastCount: tail }) };
            facts.partialBuckets = p.first || p.last ? { ...p, from: lo, ...(until !== null && { until }) } : p;
          }
        }
        const total = Number(row["n_total"]);
        const missing = fields.map((f, i) => ({ field: nameOf(q, f), missing: total - Number(row[`n_f${i}`]), total })).filter((m) => Number.isFinite(m.missing) && m.missing > 0);
        if (missing.length > 0) facts.missing = missing;
        const repeats = ids.map((column, i) => ({ column, rows: total, distinct: Number(row[`n_d${i}`]) })).filter((r) => Number.isFinite(r.distinct) && r.distinct < r.rows);
        if (repeats.length > 0) facts.repeats = repeats;
      }
    }

    try {
      const gaps = await lastDayGaps(adapter, conn, schema, widget, result, facts.partialBuckets, limits, options);
      if (gaps.length > 0) facts.missing = gaps;
    } catch {
      // this fact is left out; the ones already known stay
    }

    // count the non-positive rows of the first avg field (always: its note comes first and fits the cap), else of the first sum field (only when fewer than two notes are known)
    const known = (facts.missing?.length ?? 0) + (facts.repeats?.length ?? 0);
    const avg = q.measures.find((m) => m.agg === "avg" && m.field !== undefined);
    const sum = avg ? undefined : q.measures.find((m) => m.agg === "sum" && m.field !== undefined);
    const target = avg ?? sum;
    if ((avg !== undefined || known < 2) && target?.field !== undefined) {
      const negativeOnly = target.agg === "sum";
      try {
        const row = await one({ ...base, measures: [{ agg: "count", alias: "n_bad" }], filters: [...q.filters, { field: target.field, ...tableOf(q, target), op: negativeOnly ? "lt" : "lte", value: 0 }] });
        const count = Number(row?.["n_bad"]);
        if (Number.isFinite(count) && count > 0) facts.nonPositive = { field: nameOf(q, { field: target.field, table: target.table }), count, negativeOnly };
      } catch {
        // this fact is left out; the ones already known stay
      }
    }
    return facts;
  } catch {
    return {};
  }
}
