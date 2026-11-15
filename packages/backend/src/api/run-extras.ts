import { periodOf, type Widget } from "@paneloom/catalog";
import { idLikeColumns, isHiddenColumn, type Connection, type DataSourceAdapter, type Limits, type QueryResult, type Schema } from "@paneloom/data";

/** What a run can tell besides its rows (`empty-results-and-data-notes`). Every field is optional and may be left out. */
export type RunFacts = {
  /** The data's own range, for an empty result with a period: min and max of the period's column over the whole table. */
  dataBounds?: { column: string; min: string | null; max: string | null };
  /** For a time series of week, month, quarter or year buckets: whether the first and the last bucket are cut. */
  /** `from` and `until`: the first and last day (ISO, UTC) of the filtered data, present when an end is partial. */
  partialBuckets?: { first: boolean; last: boolean; from?: string; until?: string };
  /** For sum and avg of a field: how many of the filtered rows have no value, only where some do not. */
  missing?: { field: string; missing: number; total: number }[];
  /** For a widget that counts rows: the id-like columns of its table that repeat (`rows` above `distinct`), under its filters. */
  repeats?: { column: string; rows: number; distinct: number }[];
  /** For an avg (rows where the field is 0 or less) or else a sum (only negative rows) field: how many filtered rows. Only above 0. */
  nonPositive?: { field: string; count: number; negativeOnly: boolean };
  /** For a Filter whose rows reached the cap: how many distinct non-null values its column has under its conditions. */
  valuesTotal?: number;
};

/** What the extras may use besides the widget: the columns that are hidden (never looked at) and the moment the run must be done by. */
export type ExtrasOptions = { hidden?: readonly string[]; deadline?: number };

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

/**
 * Up to two extra single-row aggregate queries for a run, after the main query has returned and inside the same source call:
 * the data bounds for an empty result with a period, else one that carries the counts and bounds a time series, a sum/avg widget
 * or a row count needs (missing values, distinct ids), and one that counts the non-positive rows of one avg field (always) or else sum field (when fewer than two data-quality
 * notes are known). Each gets only the time that remains until `deadline` and is skipped if none
 * remains; any failure leaves its facts out. It never fails the run and never delays it past the run's own time limit.
 */
export async function runExtras(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, result: QueryResult, limits: Limits, options: ExtrasOptions = {}): Promise<RunFacts> {
  try {
    const q = widget.query;
    const base = { source: q.source, table: q.table, dimensions: [], orderBy: [], limit: 1 };
    const one = async (spec: object): Promise<Record<string, unknown> | undefined> => {
      const left = options.deadline === undefined ? limits.timeoutMs : Math.min(limits.timeoutMs, options.deadline - performance.now());
      if (left < 1) throw new Error("no time left");
      return (await adapter.execute(conn, adapter.compile(spec, schema), { ...limits, timeoutMs: Math.floor(left) })).rows[0] as Record<string, unknown> | undefined;
    };

    // A Filter lists the distinct values of one column. When its rows reach the cap (its own limit, or the server's row cap when that is lower) the list may be cut:
    // count the column's distinct non-null values under the same conditions, and only for a column that is not hidden.
    if (widget.component === "Filter") {
      const col = q.dimensions[0]?.field;
      const table = schema.tables.find((t) => t.name === q.table);
      if (col === undefined || result.rowCount < Math.min(q.limit, limits.maxRows) || (table && isHiddenColumn(table.name, col, options.hidden ?? []))) return {};
      const row = await one({ ...base, measures: [{ agg: "count_distinct", field: col, alias: "n_values" }], filters: q.filters });
      const total = Number(row?.["n_values"]);
      return Number.isFinite(total) ? { valuesTotal: total } : {};
    }

    if (result.rowCount === 0) {
      const period = periodOf(q);
      if (!period) return {};
      const row = await one({ ...base, measures: [{ agg: "min", field: period.field, alias: "lo" }, { agg: "max", field: period.field, alias: "hi" }], filters: [] });
      return row ? { dataBounds: { column: period.field, min: day(row["lo"]), max: day(row["hi"]) } } : {};
    }

    const bucketed = widget.component === "LineChart" && !result.truncated ? q.dimensions.find((d) => d.bucket !== undefined) : undefined;
    // an hour or day bucket cannot tell, so it says "not partial" without asking; a coarser bucket needs the data's bounds
    const series = bucketed !== undefined && COARSE.has(bucketed.bucket!) ? bucketed : undefined;
    const timeSeries = series !== undefined;
    const facts: RunFacts = bucketed !== undefined && !timeSeries ? { partialBuckets: { first: false, last: false } } : {};
    const fields = [...new Set(q.measures.filter((m) => (m.agg === "sum" || m.agg === "avg") && m.field !== undefined).map((m) => m.field!))];
    // a widget that counts rows can tell when an id-like column of its table repeats; a dimension of the widget is left out
    const countsRows = q.measures.some((m) => m.agg === "count" && m.field === undefined);
    const table = schema.tables.find((t) => t.name === q.table);
    const ids = countsRows && table ? idLikeColumns(table, options.hidden ?? [], q.dimensions.map((d) => d.field)) : [];

    if (timeSeries || fields.length > 0 || ids.length > 0) {
      const measures: object[] = [{ agg: "count", alias: "n_total" }];
      if (timeSeries) measures.push({ agg: "min", field: series.field, alias: "n_min" }, { agg: "max", field: series.field, alias: "n_max" });
      fields.forEach((f, i) => measures.push({ agg: "count", field: f, alias: `n_f${i}` }));
      ids.forEach((c, i) => measures.push({ agg: "count_distinct", field: c, alias: `n_d${i}` }));
      const row = await one({ ...base, measures, filters: q.filters });
      if (row) {
        if (timeSeries) {
          const values = result.rows.map((r) => day(r[series.alias])).filter((v): v is string => v !== null).sort();
          const [lo, hi] = [day(row["n_min"]), day(row["n_max"])];
          if (values.length > 0 && lo !== null && hi !== null) {
            const p = partialOf(series.bucket!, values[0]!, values[values.length - 1]!, lo, hi);
            facts.partialBuckets = p.first || p.last ? { ...p, from: lo, until: hi } : p;
          }
        }
        const total = Number(row["n_total"]);
        const missing = fields.map((field, i) => ({ field, missing: total - Number(row[`n_f${i}`]), total })).filter((m) => Number.isFinite(m.missing) && m.missing > 0);
        if (missing.length > 0) facts.missing = missing;
        const repeats = ids.map((column, i) => ({ column, rows: total, distinct: Number(row[`n_d${i}`]) })).filter((r) => Number.isFinite(r.distinct) && r.distinct < r.rows);
        if (repeats.length > 0) facts.repeats = repeats;
      }
    }

    // count the non-positive rows of the first avg field (always: its note comes first and fits the cap), else of the first sum field (only when fewer than two notes are known)
    const known = (facts.missing?.length ?? 0) + (facts.repeats?.length ?? 0);
    const avg = q.measures.find((m) => m.agg === "avg" && m.field !== undefined);
    const sum = avg ? undefined : q.measures.find((m) => m.agg === "sum" && m.field !== undefined);
    const target = avg ?? sum;
    if ((avg !== undefined || known < 2) && target?.field !== undefined) {
      const negativeOnly = target.agg === "sum";
      try {
        const row = await one({ ...base, measures: [{ agg: "count", alias: "n_bad" }], filters: [...q.filters, { field: target.field, op: negativeOnly ? "lt" : "lte", value: 0 }] });
        const count = Number(row?.["n_bad"]);
        if (Number.isFinite(count) && count > 0) facts.nonPositive = { field: target.field, count, negativeOnly };
      } catch {
        // this fact is left out; the ones already known stay
      }
    }
    return facts;
  } catch {
    return {};
  }
}
