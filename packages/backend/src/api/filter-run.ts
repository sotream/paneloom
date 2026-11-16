import { isHiddenColumn } from "@paneloom/data";
import type { CompileOptions, QueryResult } from "@paneloom/data";
import type { Widget } from "@paneloom/catalog";

type Query = Widget["query"];
const isFilter = (w: Pick<Widget, "component">) => w.component === "Filter";
type MaybeDate = Pick<Widget, "component"> & { props?: unknown };
/** A Filter whose control is a date range: its run is the bounds of its column. */
export const isDateFilter = (w: MaybeDate): boolean => isFilter(w) && (w.props as { control?: unknown } | undefined)?.control === "date_range";

/**
 * The query a Filter runs. A date-range Filter runs one aggregate, the first and last value of its column (`lo`, `hi`), under its own conditions: with a hidden
 * column it only counts rows and never reads the column. Another Filter runs its own query ordered by its dimension, ascending, whatever `orderBy` is stored
 * (the stored query is not changed), so that a list cut at the limit holds the first values A to Z. Another widget's query is returned as it is.
 */
export function filterRunQuery(widget: MaybeDate, query: Query, hidden: readonly string[] = []): Query {
  const dim = query.dimensions[0];
  if (isDateFilter(widget) && dim) {
    const measures: Query["measures"] = isHiddenColumn(query.table, dim.field, hidden)
      ? [{ agg: "count", alias: "n" }]
      : [{ agg: "min", field: dim.field, alias: "lo" }, { agg: "max", field: dim.field, alias: "hi" }];
    return { ...query, measures, dimensions: [], orderBy: [], limit: 1 };
  }
  return isFilter(widget) && dim !== undefined ? { ...query, orderBy: [{ by: dim.alias, dir: "asc" }] } : query;
}

/** SELECT DISTINCT, and one row more than the limit to tell whether the list is cut; nothing for another widget or a date range. */
export const filterCompileOptions = (widget: MaybeDate): CompileOptions => (isFilter(widget) && !isDateFilter(widget) ? { distinct: true, extraRow: true } : {});

/** The result of a Filter's run: at most `limit` rows, and `truncated` when the extra row came (or the server's own cap was reached). A date range has no rows. */
export function trimFilterResult(widget: MaybeDate, limit: number, result: QueryResult): QueryResult {
  if (isDateFilter(widget)) return { ...result, columns: [], rows: [], rowCount: 0, truncated: false };
  if (!isFilter(widget) || result.rows.length <= limit) return result;
  return { ...result, rows: result.rows.slice(0, limit), rowCount: limit, truncated: true };
}

const day = (v: unknown): string | null => (v === null || v === undefined ? null : String(v).slice(0, 10));

/** The data's bounds a date-range Filter's aggregate found (ISO days, `null` for a table with no value), or undefined for another widget or a hidden column. */
export function dateBounds(widget: MaybeDate, query: Query, raw: QueryResult, hidden: readonly string[]): { column: string; min: string | null; max: string | null } | undefined {
  const dim = query.dimensions[0];
  if (!isDateFilter(widget) || !dim || isHiddenColumn(query.table, dim.field, hidden)) return undefined;
  const row = raw.rows[0] as Record<string, unknown> | undefined;
  return { column: dim.field, min: day(row?.["lo"]), max: day(row?.["hi"]) };
}
