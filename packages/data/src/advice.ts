import type { ResolvedJoin } from "@paneloom/catalog";
import type { IndexAdvice, PlanNode, SchemaRelation } from "./types.js";

/** The most entries `indexAdvice` returns. */
export const MAX_INDEX_ADVICE = 4;

/**
 * Where an index on a foreign key may help a joined query: for each resolved join whose relation has no index on its key (`childIndexed === false`), one entry
 * when some node of the plan reads that very table in full (`fullScan`) and has at least `hintRows` rows. Pure. It uses only the nodes' `relation` (to match a table
 * of the query), `fullScan` and `rows`: never a node type, an index name or a cost, and it returns no name from a plan (`table` and `columns` come from the schema).
 * A heuristic: a full scan is also what an aggregate over a whole table does, so the text that shows it says "may".
 */
export function indexAdvice(joins: readonly ResolvedJoin[], relations: readonly SchemaRelation[], nodes: readonly PlanNode[] | undefined, hintRows: number): IndexAdvice[] {
  if (!(hintRows > 0) || nodes === undefined || nodes.length === 0) return [];
  const out: IndexAdvice[] = [];
  for (const j of joins) {
    const rel = relations.find((r) => r.name === j.relation.name && r.from === j.relation.from && r.to === j.relation.to);
    if (rel === undefined || rel.childIndexed !== false) continue;
    const big = nodes.filter((n) => n.fullScan === true && n.relation === rel.from && n.rows >= hintRows).map((n) => n.rows);
    if (big.length === 0) continue;
    const columns = rel.columns.map((c) => c.from);
    if (out.some((a) => a.table === rel.from && a.columns.join("\0") === columns.join("\0"))) continue;
    out.push({ table: rel.from, columns, rows: Math.floor(Math.max(...big)) });
    if (out.length >= MAX_INDEX_ADVICE) break;
  }
  return out;
}
