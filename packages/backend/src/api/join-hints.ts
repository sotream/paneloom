import { resolveJoins, type QuerySpec } from "@paneloom/catalog";
import { indexAdvice, mysqlDialect, postgresDialect, suggestIndexSql, suggestViewSql, type PlanNode, type Schema } from "@paneloom/data";
import type { ApiDeps } from "./context.js";

/** `hints` of a run answer: `indexes` (at most 4) from the plan's full scans of a child table whose foreign key has no index, `view` only on a refusal. */
export type JoinHints = { indexes?: { table: string; columns: string[]; rows: number; sql: string }[]; view?: { sql: string } };

/** The longest suggested text that is returned; a longer one is left out. */
export const MAX_HINT_SQL = 4000;

/**
 * The hints of a joined run, from the nodes of the one plan the cost guard asked for (`guard.nodes`) and the schema of the same run. `undefined` when the query has no
 * join, hints are off, no plan was read, or there is nothing to say. The texts are built from introspected identifiers by `@paneloom/data` and are only returned: nothing
 * of the plan (a node type, an index name, a table the query does not name) goes into the result, and nothing here is ever sent to a source. Counts each kind once.
 */
export function joinHints(
  deps: Pick<ApiDeps, "config" | "metrics">,
  input: { sourceType: string; schema: Schema; query: QuerySpec; nodes: readonly PlanNode[] | undefined; withView: boolean },
): JoinHints | undefined {
  const { schema, query, nodes } = input;
  const hintRows = deps.config.queryJoins.indexHintRows;
  if (hintRows <= 0 || nodes === undefined || (query.joins ?? []).length === 0) return undefined;
  const relations = schema.relations ?? [];
  const resolved = resolveJoins(query, relations.map(({ name, from, to }) => ({ name, from, to })), { maxJoins: deps.config.queryJoins.maxJoins });
  if (!resolved.ok) return undefined;
  const dialect = input.sourceType === "mysql" ? mysqlDialect : postgresDialect;
  const out: JoinHints = {};
  const indexes = indexAdvice(resolved.joins, relations, nodes, hintRows).flatMap((a) => {
    const sql = suggestIndexSql(dialect, schema.namespace, a);
    return sql === undefined || sql.length > MAX_HINT_SQL ? [] : [{ table: a.table, columns: a.columns, rows: a.rows, sql }];
  });
  if (indexes.length > 0) out.indexes = indexes;
  if (input.withView) {
    const sql = suggestViewSql(dialect, schema.namespace, schema, query, resolved.joins);
    if (sql !== undefined && sql.length <= MAX_HINT_SQL) out.view = { sql };
  }
  if (out.indexes === undefined && out.view === undefined) return undefined;
  if (out.indexes !== undefined) deps.metrics.joinHint("index");
  if (out.view !== undefined) deps.metrics.joinHint("view");
  return out;
}
