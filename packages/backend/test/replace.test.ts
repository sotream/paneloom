import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { affectedWidgets, columnProblem, compareColumns, csvSchema } from "../src/api/replace.js";

const col = (name: string, type: string) => ({ name, type });
const OLD = [col("id", "number"), col("region", "text"), col("amount", "number")];

describe("compareColumns", () => {
  it("lists kept, retyped, added and removed by name", () => {
    expect(compareColumns(OLD, [col("id", "number"), col("region", "text"), col("amount", "text"), col("notes", "text")])).toEqual({
      kept: ["id", "region"], retyped: [{ name: "amount", from: "number", to: "text" }], added: ["notes"], removed: [],
    });
    expect(compareColumns(OLD, [col("id", "number")])).toEqual({ kept: ["id"], retyped: [], added: [], removed: ["region", "amount"] });
    expect(compareColumns(OLD, OLD)).toEqual({ kept: ["id", "region", "amount"], retyped: [], added: [], removed: [] });
  });

  it("treats a rename as a removal and an addition", () => {
    const c = compareColumns(OLD, [col("id", "number"), col("area", "text"), col("amount", "number")]);
    expect([c.added, c.removed]).toEqual([["area"], ["region"]]);
  });
});

const layout = (row: number) => ({ col: 0, row, w: 3, h: 2 });
const base = { filters: [], orderBy: [], limit: 20 };
const kpi = (id: string, title: string, measures: object[], row: number, filters: object[] = []) => ({
  id, component: "KpiCard", props: { title, format: "number" }, query: { source: "s", table: "t", ...base, measures, dimensions: [], filters, limit: 1 }, layout: layout(row), confidence: 0.9,
});
const bar = (id: string, title: string, field: string, row: number) => ({
  id, component: "BarChart", props: { title },
  query: { source: "s", table: "t", ...base, measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field, alias: "grp" }], orderBy: [{ by: "total", dir: "desc" }] },
  layout: { col: 0, row, w: 6, h: 3 }, confidence: 0.9,
});
const filterWidget = (id: string, field: string, row: number) => ({
  id, component: "Filter", props: { label: "Region", control: "select" }, query: { source: "s", table: "t", ...base, measures: [], dimensions: [{ field, alias: "v" }], limit: 50 },
  layout: { col: 0, row, w: 3, h: 1 }, confidence: 0.7,
});
const sum = { agg: "sum", field: "amount", alias: "total" };
const count = { agg: "count", alias: "n" };
const dash = (id: string, title: string, widgets: object[]): { id: string; title: string; document: unknown } => ({ id, title, document: { version: 2, title, widgets } });

const run = (dashboards: ReturnType<typeof dash>[], cols: ReturnType<typeof col>[]) => affectedWidgets(dashboards, "s", "t", cols);

describe("affectedWidgets", () => {
  it("does not count what a widget already fails on against the current columns", () => {
    const d = [dash("d1", "D", [kpi("w1", "A", [sum], 0)])];
    const cols = [col("id", "number")];
    expect(affectedWidgets(d, "s", "t", cols, OLD).affected).toBe(1);
    expect(affectedWidgets(d, "s", "t", cols, cols).affected).toBe(0);
  });

  const sales = dash("d1", "Sales", [bar("rev", "Revenue by region", "region", 0), kpi("orders", "Orders", [count], 4)]);
  const counting = dash("d9", "Counting", [kpi("rows", "Rows", [{ agg: "count", field: "amount", alias: "n" }], 0)]);

  it("names a widget whose column is missing, and only that one", () => {
    const r = run([sales], [col("id", "number"), col("region", "text")]);
    expect(r.affected).toBe(1);
    expect(r.dashboards).toEqual([{ id: "d1", title: "Sales", widgets: [{ id: "rev", title: "Revenue by region", type: "BarChart", columns: [{ name: "amount", problem: "missing" }] }] }]);
  });

  it("names a widget that sums a column that became text, not one that only counts it", () => {
    const r = run([sales], [col("id", "number"), col("region", "text"), col("amount", "text")]);
    expect(r.dashboards[0]!.widgets).toEqual([{ id: "rev", title: "Revenue by region", type: "BarChart", columns: [{ name: "amount", problem: "type_changed" }] }]);
    expect(run([counting], [col("id", "number"), col("amount", "text")]).affected).toBe(0);
  });

  it("does not name a widget for a column it does not use", () => {
    expect(run([sales], [col("id", "number"), col("region", "text"), col("amount", "number"), col("extra", "text")]).affected).toBe(0);
    expect(run([dash("d", "D", [kpi("orders", "Orders", [count], 0)])], [col("id", "number")]).affected).toBe(0);
  });

  it("names a Filter widget on a missing column by its label, and not the widgets it targets", () => {
    const d = dash("d2", "Filtered", [filterWidget("f", "region", 0), bar("by-id", "By id", "id", 2)]);
    const r = run([d], [col("id", "number"), col("amount", "number")]);
    expect(r.dashboards[0]!.widgets).toEqual([{ id: "f", title: "Region", type: "Filter", columns: [{ name: "region", problem: "missing" }] }]);
  });

  it("reads the column of a filter condition and lists each column once", () => {
    const w = kpi("k", "Filtered KPI", [sum], 0, [{ field: "region", op: "eq", value: "x" }, { field: "region", op: "neq", value: "y" }]);
    const r = run([dash("d", "D", [w])], [col("id", "number")]);
    expect(r.dashboards[0]!.widgets[0]!.columns).toEqual([{ name: "amount", problem: "missing" }, { name: "region", problem: "missing" }]);
  });

  it("counts over several dashboards and lists the ones with nothing affected", () => {
    const a = dash("a", "A", [bar("x", "X", "region", 0)]);
    const b = dash("b", "B", [kpi("y", "Y", [count], 0)]);
    const c = dash("c", "C", [bar("z", "Z", "region", 0), bar("w", "W", "region", 4)]);
    const r = run([a, b, c], [col("id", "number")]);
    expect([r.affected, r.dashboards.map((d) => d.widgets.length)]).toEqual([3, [1, 0, 2]]);
  });

  it("lists a dashboard that no longer reads, with no widgets, and carries on", () => {
    const r = run([{ id: "bad", title: "Bad", document: { version: 99 } }, sales], [col("id", "number")]);
    expect([r.dashboards[0], r.affected]).toEqual([{ id: "bad", title: "Bad", widgets: [] }, 1]);
  });
});

describe("columnProblem", () => {
  const w = bar("rev", "Revenue by region", "region", 0) as unknown as Widget;
  const schema = (cols: ReturnType<typeof col>[]) => csvSchema("s", "t", cols);
  it("names a missing column, a retyped one with its types, and nothing else", () => {
    expect(columnProblem(w, schema([col("region", "text")]))).toEqual({ problem: "column_missing", column: "amount" });
    expect(columnProblem(w, schema([col("region", "text"), col("amount", "text")]))).toEqual({ problem: "column_type_changed", column: "amount", received: "text", allowed: ["number"] });
    expect(columnProblem(w, schema([col("region", "text"), col("amount", "number")]))).toBeUndefined();
  });
});
