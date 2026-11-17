import { validateWidget, type SourceSchema, type Widget } from "@paneloom/catalog";
import { widgetTitle } from "../copy.js";
import { readDocument } from "./store.js";

type ColumnType = SourceSchema["sources"][string]["tables"][number]["columns"][number]["type"];
export type Col = { name: string; type: string };
export type Comparison = {
  kept: string[];
  retyped: { name: string; from: string; to: string }[];
  added: string[];
  removed: string[];
};
export type AffectedColumn = { name: string; problem: "missing" | "type_changed" };
export type DashboardAffected = { id: string; title: string; widgets: { id: string; title: string; columns: AffectedColumn[] }[] };

/** The columns of a new file against the old dataset, by name (the sanitised identifier a widget refers to). */
export function compareColumns(oldColumns: readonly Col[], newColumns: readonly Col[]): Comparison {
  const before = new Map(oldColumns.map((c) => [c.name, c.type]));
  const after = new Map(newColumns.map((c) => [c.name, c.type]));
  const out: Comparison = { kept: [], retyped: [], added: [], removed: [] };
  for (const [name, to] of after) {
    const from = before.get(name);
    if (from === undefined) out.added.push(name);
    else if (from === to) out.kept.push(name);
    else out.retyped.push({ name, from, to });
  }
  for (const name of before.keys()) if (!after.has(name)) out.removed.push(name);
  return out;
}

/** The column a validator issue is about: the `field` of the measure, dimension or filter at the issue's path. */
const PARTS = ["measures", "dimensions", "filters"] as const;
const PATH = /^\/query\/(measures|dimensions|filters)\/(\d+)\//;
const order = (path: string): number => {
  const m = PATH.exec(path);
  return m ? PARTS.indexOf(m[1] as (typeof PARTS)[number]) * 1000 + Number(m[2]) : -1;
};
function fieldAt(widget: Widget, path: string): string | undefined {
  const m = PATH.exec(path);
  if (!m) return undefined;
  return (widget.query[m[1] as (typeof PARTS)[number]][Number(m[2])] as { field?: string } | undefined)?.field;
}

/**
 * Per dashboard, the widgets that would break on the new columns: the existing validator, one call per widget (a call on the
 * whole dashboard stops at 50 issues), counting only `unknown_column` (missing) and `type_mismatch` (type changed). The schema is
 * the new file's own columns, hidden ones included: a column the file still has is not missing, hidden or not. Pure.
 */
export function affectedWidgets(
  dashboards: readonly { id: string; title: string; document: unknown }[],
  key: string,
  table: string,
  newColumns: readonly Col[],
): { dashboards: DashboardAffected[]; affected: number } {
  const schema: SourceSchema = { sources: { [key]: { tables: [{ name: table, columns: newColumns.map((c) => ({ name: c.name, type: c.type as ColumnType })) }] } } };
  let affected = 0;
  const out = dashboards.map((d): DashboardAffected => {
    const row: DashboardAffected = { id: d.id, title: d.title, widgets: [] };
    let doc;
    try {
      doc = readDocument(d.document);
    } catch {
      return row; // a stored version that no longer reads is listed without widgets
    }
    for (const w of doc.widgets) {
      const result = validateWidget(w, { schema, others: doc.widgets });
      if (result.ok) continue;
      const columns: AffectedColumn[] = [];
      for (const i of [...result.errors].sort((a, b) => order(a.path) - order(b.path))) {
        if (i.code !== "unknown_column" && i.code !== "type_mismatch") continue;
        const name = fieldAt(w, i.path);
        if (name === undefined) continue;
        const problem = i.code === "unknown_column" ? "missing" : "type_changed";
        if (!columns.some((c) => c.name === name && c.problem === problem)) columns.push({ name, problem });
      }
      if (columns.length > 0) row.widgets.push({ id: w.id, title: widgetTitle(w), columns });
    }
    affected += row.widgets.length;
    return row;
  });
  return { dashboards: out, affected };
}
