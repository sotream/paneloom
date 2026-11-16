import type { Widget } from "@paneloom/catalog";
import type { CompileOptions, QueryResult } from "@paneloom/data";

type Query = Widget["query"];
const isFilter = (w: Pick<Widget, "component">) => w.component === "Filter";

/**
 * The query a Filter runs: its own query ordered by its dimension, ascending, whatever `orderBy` is stored (the stored query is not
 * changed), so that a list cut at the limit holds the first values A to Z. Another widget's query is returned as it is.
 */
export function filterRunQuery(widget: Pick<Widget, "component">, query: Query): Query {
  const alias = query.dimensions[0]?.alias;
  return isFilter(widget) && alias !== undefined ? { ...query, orderBy: [{ by: alias, dir: "asc" }] } : query;
}

/** SELECT DISTINCT, and one row more than the limit to tell whether the list is cut; nothing for another widget. */
export const filterCompileOptions = (widget: Pick<Widget, "component">): CompileOptions => (isFilter(widget) ? { distinct: true, extraRow: true } : {});

/** The result of a Filter's run: at most `limit` rows, and `truncated` when the extra row came (or the server's own cap was reached). */
export function trimFilterResult(widget: Pick<Widget, "component">, limit: number, result: QueryResult): QueryResult {
  if (!isFilter(widget) || result.rows.length <= limit) return result;
  return { ...result, rows: result.rows.slice(0, limit), rowCount: limit, truncated: true };
}
