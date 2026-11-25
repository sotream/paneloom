import type { Schema } from "@paneloom/data";
import type { Dashboard } from "@paneloom/catalog";
import type { Executed } from "./checks.js";

type W = Dashboard["widgets"][number];
type Dim = { table?: string; field: string; alias: string; bucket?: string };
type Q = { table: string; joins?: { table: string; as?: string }[]; dimensions: Dim[] };

const isName = (f: string) => f === "name" || f.endsWith("_name");

/** The column of `table` that a relation references, else `id`; none when two different columns are referenced. */
function keyOf(schema: Schema, table: string): string | undefined {
  const refd = new Set((schema.relations ?? []).filter((r) => r.to === table).flatMap((r) => r.columns.map((c) => c.to)));
  if (refd.size > 1) return undefined;
  if (refd.size === 1) return [...refd][0];
  return schema.tables.find((t) => t.name === table)?.columns.some((c) => c.name === "id") ? "id" : undefined;
}

/**
 * Whether the widget groups a name column in a way that merges records: its query is run again with the key of each name's table added,
 * and a label (the widget's own dimension values) on more than one row is a merge. Any failure gives no signal. Counts only.
 */
export async function hasMergedName(widget: W, schema: Schema, run: (query: unknown) => Promise<Executed>): Promise<boolean> {
  if (widget.component !== "DataTable" && widget.component !== "BarChart") return false;
  try {
    const q = (widget as unknown as { query: Q }).query;
    const realTable = (ref: string | undefined) => (ref === undefined || ref === q.table ? q.table : (q.joins ?? []).find((j) => (j.as ?? j.table) === ref)?.table);
    const added: Dim[] = [];
    const used = new Set(q.dimensions.map((d) => d.alias));
    for (const d of q.dimensions) {
      if (d.bucket !== undefined || !isName(d.field)) continue;
      const real = realTable(d.table);
      const key = real === undefined ? undefined : keyOf(schema, real);
      if (key === undefined || d.field === key) continue;
      if (q.dimensions.some((o) => o.table === d.table && o.field === key) || added.some((o) => o.table === d.table && o.field === key)) continue;
      let alias = `merged_key_${added.length}`;
      while (used.has(alias)) alias += "_";
      used.add(alias);
      added.push({ ...(d.table === undefined ? {} : { table: d.table }), field: key, alias });
    }
    if (added.length === 0) return false;
    // no limit or order: the largest limit the spec allows, which is also the default row cap
    const res = await run({ ...q, dimensions: [...q.dimensions, ...added], orderBy: [], limit: 10000 });
    const seen = new Set<string>();
    for (const row of res.rows) {
      const label = JSON.stringify(q.dimensions.map((d) => row[d.alias]));
      if (seen.has(label)) return true;
      seen.add(label);
    }
    return false;
  } catch {
    return false;
  }
}
