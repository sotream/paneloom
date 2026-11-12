import { periodOf, type Widget } from "@paneloom/catalog";
import type { Connection, DataSourceAdapter, Limits, QueryResult, Schema } from "@paneloom/data";

/** What a run can tell besides its rows (`empty-results-and-data-notes`). Every field is optional and may be left out. */
export type RunFacts = {
  /** The data's own range, for an empty result with a period: min and max of the period's column over the whole table. */
  dataBounds?: { column: string; min: string | null; max: string | null };
  /** For a time series of week, month, quarter or year buckets: whether the first and the last bucket are cut. */
  partialBuckets?: { first: boolean; last: boolean };
  /** For sum and avg of a field: how many of the filtered rows have no value, only where some do not. */
  missing?: { field: string; missing: number; total: number }[];
};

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
 * At most one extra single-row aggregate query for a run: the data bounds for an empty result with a period, else the
 * bounds and counts a time series or a sum/avg widget needs. Any failure leaves the facts out; it never fails the run.
 */
export async function runExtras(adapter: Adapter, conn: Connection, schema: Schema, widget: Widget, result: QueryResult, limits: Limits): Promise<RunFacts> {
  try {
    const q = widget.query;
    const base = { source: q.source, table: q.table, dimensions: [], orderBy: [], limit: 1 };
    const one = async (spec: object): Promise<Record<string, unknown> | undefined> =>
      (await adapter.execute(conn, adapter.compile(spec, schema), limits)).rows[0] as Record<string, unknown> | undefined;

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
    const fine: RunFacts = bucketed !== undefined && !timeSeries ? { partialBuckets: { first: false, last: false } } : {};
    const fields = [...new Set(q.measures.filter((m) => (m.agg === "sum" || m.agg === "avg") && m.field !== undefined).map((m) => m.field!))];
    if (!timeSeries && fields.length === 0) return fine;
    const measures: object[] = [{ agg: "count", alias: "n_total" }];
    if (timeSeries) measures.push({ agg: "min", field: series.field, alias: "n_min" }, { agg: "max", field: series.field, alias: "n_max" });
    fields.forEach((f, i) => measures.push({ agg: "count", field: f, alias: `n_f${i}` }));
    const row = await one({ ...base, measures, filters: q.filters });
    if (!row) return fine;
    const facts: RunFacts = { ...fine };
    if (timeSeries) {
      const values = result.rows.map((r) => day(r[series.alias])).filter((v): v is string => v !== null).sort();
      const [lo, hi] = [day(row["n_min"]), day(row["n_max"])];
      if (values.length > 0 && lo !== null && hi !== null) facts.partialBuckets = partialOf(series.bucket!, values[0]!, values[values.length - 1]!, lo, hi);
    }
    const total = Number(row["n_total"]);
    const missing = fields.map((field, i) => ({ field, missing: total - Number(row[`n_f${i}`]), total })).filter((m) => Number.isFinite(m.missing) && m.missing > 0);
    if (missing.length > 0) facts.missing = missing;
    return facts;
  } catch {
    return {};
  }
}
