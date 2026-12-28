import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  catalog, defaultHeight, defaultWidths, layoutRows, mergeLayout, modelLayout, moveWidget, resizeWidget, rowLines, rowRules, toLayout, validateDashboard,
  type Row, type Widget,
} from "../src/index.js";
import { EXAMPLE, STAGE_FILTER, clone, read } from "./helpers.js";

type C = Widget["component"];
const n = [{ agg: "count", alias: "n" }];
const q = (measures: unknown[], dimensions: unknown[], filters: unknown[] = []) => ({ source: "crm", table: "leads", measures, dimensions, filters, orderBy: [], limit: 50 });
const month = [{ field: "created_at", bucket: "month", alias: "month" }];
/** A valid widget of a component at a layout. */
function wd(id: string, component: C, col: number, row: number, w: number, h: number, extra: Partial<Widget> = {}): Widget {
  const by: Record<C, [unknown, unknown]> = {
    KpiCard: [{ title: id }, q(n, [])],
    LineChart: [{ title: id }, q(n, month)],
    BarChart: [{ title: id }, q(n, [{ field: "stage", alias: "stage" }])],
    DataTable: [{ title: id, columns: [{ field: "name", label: "Name", type: "text", priority: 1 }] }, q([], [{ field: "name", alias: "name" }])],
    Filter: [{ label: id, control: "select" }, q([], [{ field: "stage", alias: "stage" }])],
  };
  return { id, component, props: by[component][0], query: by[component][1], layout: { col, row, w, h }, confidence: 0.9, ...extra } as Widget;
}
const doc = (widgets: Widget[]) => ({ version: 2, title: "T", widgets });
const shape = (rows: Row[]) => rows.map((r) => ({ ids: r.ids, w: r.w, h: r.h }));
const layoutIssues = (widgets: Widget[]) => {
  const r = validateDashboard(doc(widgets));
  return r.ok ? [] : r.errors.filter((e) => e.code.startsWith("layout_") || e.code === "pairing");
};
const lay = (ws: Widget[]) => Object.fromEntries(ws.map((w) => [w.id, [w.layout.col, w.layout.row, w.layout.w, w.layout.h]]));

describe("rowRules", () => {
  it("values, frozen, not in catalog.v2.json", () => {
    expect(rowRules).toEqual({
      maxPerRow: 4, kpiShareW: 3,
      defaultH: { KpiCard: 2, LineChart: 4, BarChart: 4, DataTable: 5 },
      minW: { KpiCard: 2, LineChart: 3, BarChart: 3, DataTable: 3 },
      minH: { KpiCard: 2, LineChart: 3, BarChart: 3, DataTable: 3 },
      maxH: 8,
      minWidthPx: { KpiCard: 200, LineChart: 300, BarChart: 300, DataTable: 320 },
      rowsFromPx: 600,
      longLine: { lines: 3, points: 90 },
    });
    expect(Object.isFrozen(rowRules) && Object.isFrozen(rowRules.minWidthPx)).toBe(true);
    const file = readFileSync(new URL("../schema/catalog.v2.json", import.meta.url), "utf8");
    expect(file).not.toContain("minWidthPx");
    expect(catalog.DataTable.size.max.h).toBe(12);
  });
});

describe("layoutRows and toLayout", () => {
  it("a row as stored", () => {
    const ws = [0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)).concat([wd("a", "BarChart", 0, 2, 6, 4), wd("b", "BarChart", 6, 2, 6, 4)]);
    expect(shape(layoutRows(ws)).map(({ w, h }) => ({ w, h }))).toEqual([{ w: [3, 3, 3, 3], h: 2 }, { w: [6, 6], h: 4 }]);
  });
  it("a row the model sized gets the defaults", () => {
    expect(shape(layoutRows([wd("k", "KpiCard", 0, 0, 3, 2), wd("l", "LineChart", 3, 0, 9, 3)]))).toEqual([{ ids: ["k", "l"], w: [3, 9], h: 4 }]);
  });
  it("five in a row split 3 + 2; 7 is 4 + 3; 9 is 3 + 3 + 3", () => {
    const kpis = (k: number) => Array.from({ length: k }, (_, i) => wd(`k${i}`, "KpiCard", 0, 0, 2, 2));
    expect(shape(layoutRows(kpis(5))).map((r) => [r.w, r.h])).toEqual([[[4, 4, 4], 2], [[6, 6], 2]]);
    expect(layoutRows(kpis(7)).map((r) => r.ids.length)).toEqual([4, 3]);
    expect(layoutRows(kpis(9)).map((r) => r.ids.length)).toEqual([3, 3, 3]);
    expect(layoutRows(kpis(5)).flatMap((r) => r.ids)).toEqual(["k0", "k1", "k2", "k3", "k4"]);
  });
  it("a gap and a Filter close", () => {
    const ws = [wd("f", "Filter", 0, 0, 3, 1), wd("k", "KpiCard", 0, 1, 12, 2), wd("c", "BarChart", 0, 6, 12, 4)];
    const out = lay(toLayout(layoutRows(ws), [ws[0]!]));
    expect(out).toEqual({ f: [0, 0, 3, 1], k: [0, 1, 12, 2], c: [0, 3, 12, 4] });
  });
  it("Filters fill a band, a new band line past column 12", () => {
    const fs = [wd("f1", "Filter", 0, 5, 6, 1), wd("f2", "Filter", 0, 0, 4, 2), wd("f3", "Filter", 0, 0, 3, 1)];
    const out = lay(toLayout(layoutRows([wd("k", "KpiCard", 0, 0, 12, 2)]), fs));
    expect(out).toEqual({ f1: [0, 0, 6, 1], f2: [6, 0, 4, 2], f3: [0, 2, 3, 1], k: [0, 3, 12, 2] });
  });
  it("written back passes the layout checks for every fixture", () => {
    for (const f of ["crm-overview", "all-components"]) {
      const ws = (read(`fixtures/v2/${f}.json`) as { widgets: Widget[] }).widgets;
      expect(layoutIssues(toLayout(layoutRows(ws), ws.filter((w) => w.component === "Filter"))), f).toEqual([]);
    }
  });
  it("round trip of a layout in rows", () => {
    const ws = [wd("f", "Filter", 0, 0, 3, 1), wd("k", "KpiCard", 0, 1, 3, 4), wd("l", "LineChart", 3, 1, 9, 4), wd("t", "DataTable", 0, 5, 12, 12)];
    const back = toLayout(layoutRows(ws), [ws[0]!]);
    expect(lay(back)).toEqual(lay(ws));
  });
});

describe("default sizes", () => {
  it("shares", () => {
    const c = (...cs: C[]) => defaultWidths(cs);
    expect([c("BarChart"), c("BarChart", "BarChart"), c("BarChart", "BarChart", "BarChart"), c("KpiCard", "KpiCard", "KpiCard", "KpiCard"),
      c("KpiCard", "BarChart", "BarChart"), c("KpiCard", "DataTable", "DataTable", "DataTable"), c("KpiCard", "KpiCard", "BarChart")])
      .toEqual([[12], [6, 6], [4, 4, 4], [3, 3, 3, 3], [3, 5, 4], [3, 3, 3, 3], [3, 3, 6]]);
  });
  it("heights", () => {
    expect([
      defaultHeight([wd("a", "KpiCard", 0, 0, 3, 2)]),
      defaultHeight([wd("a", "KpiCard", 0, 0, 3, 2), wd("b", "BarChart", 0, 0, 3, 2)]),
      defaultHeight([wd("a", "LineChart", 0, 0, 3, 2), wd("b", "DataTable", 0, 0, 3, 2)]),
    ]).toEqual([2, 4, 5]);
  });
});

describe("rowLines", () => {
  const kpis = layoutRows([0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)))[0]!;
  it("four KPI cards at 908 px are one line of 215 px", () => {
    expect(rowLines(kpis, 908)).toEqual([{ ids: ["k0", "k1", "k2", "k3"], w: [3, 3, 3, 3], px: [215, 215, 215, 215], h: 2 }]);
  });
  it("at 760 px two lines of two", () => {
    expect(rowLines(kpis, 760).map((l) => [l.ids.length, l.px[0]])).toEqual([[2, 372], [2, 372]]);
  });
  it("two charts at 600 px", () => {
    const row = layoutRows([wd("k", "KpiCard", 0, 0, 3, 4), wd("a", "BarChart", 3, 0, 5, 4), wd("b", "BarChart", 8, 0, 4, 4)])[0]!;
    expect(row.w).toEqual([3, 5, 4]);
    expect(rowLines(row, 600).map((l) => [l.ids, l.h, l.px.reduce((s, x) => s + x, 0) + (l.ids.length - 1) * 16])).toEqual([[["k", "a"], 4, 600], [["b"], 4, 600]]);
  });
  it("equal widths before a break", () => {
    const two = layoutRows([wd("a", "BarChart", 0, 0, 8, 4), wd("b", "BarChart", 8, 0, 4, 4)])[0]!;
    expect(rowLines(two, 652)).toEqual([{ ids: ["a", "b"], w: [6, 6], px: [318, 318], h: 4 }]);
    expect(two.w).toEqual([8, 4]);
    expect(rowLines(two, 916).map((l) => l.w)).toEqual([[8, 4]]);
    const uneven = layoutRows([wd("a", "LineChart", 0, 0, 3, 4), wd("b", "LineChart", 3, 0, 9, 4)])[0]!;
    expect(rowLines(uneven, 800).map((l) => l.px)).toEqual([[392, 392]]);
  });
  it("a KPI card left alone is 2 rows; below 600 one column", () => {
    const row = layoutRows([wd("k1", "KpiCard", 0, 0, 3, 4), wd("k2", "KpiCard", 3, 0, 3, 4), wd("c", "LineChart", 6, 0, 6, 4)])[0]!;
    expect(rowLines(row, 500).map((l) => [l.ids, l.h])).toEqual([[["k1"], 2], [["k2"], 2], [["c"], 4]]);
  });
});

describe("moveWidget and resizeWidget", () => {
  it("within a row keeps sizes", () => {
    const rows = layoutRows([wd("k", "KpiCard", 0, 0, 3, 4), wd("c", "LineChart", 3, 0, 9, 4)]);
    expect(shape(moveWidget(rows, "k", { row: 0 }))).toEqual([{ ids: ["c", "k"], w: [9, 3], h: 4 }]);
  });
  it("to another row", () => {
    const rows = layoutRows([wd("a", "BarChart", 0, 0, 4, 6), wd("b", "BarChart", 4, 0, 4, 6), wd("c", "BarChart", 8, 0, 4, 6), wd("t", "DataTable", 0, 6, 12, 5)]);
    expect(shape(moveWidget(rows, "b", { row: 1 }))).toEqual([{ ids: ["a", "c"], w: [6, 6], h: 6 }, { ids: ["t", "b"], w: [6, 6], h: 5 }]);
  });
  it("a full row refuses; a new row", () => {
    const rows = layoutRows([0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)).concat([wd("k4", "KpiCard", 0, 2, 12, 2), wd("t", "DataTable", 0, 4, 12, 5)]));
    expect(shape(moveWidget(rows, "k4", { row: 0 }))).toEqual(shape(rows));
    expect(shape(moveWidget(rows, "k0", { newRow: 2 }))[2]).toEqual({ ids: ["k0"], w: [12], h: 2 });
  });
  it("width against the neighbour; the last widget; height bounds; default", () => {
    let rows = layoutRows([wd("a", "BarChart", 0, 0, 6, 4), wd("b", "BarChart", 6, 0, 6, 4)]);
    rows = resizeWidget(rows, "a", { dw: 2 });
    expect(rows[0]!.w).toEqual([8, 4]);
    expect(resizeWidget(rows, "a", { dw: 8 })[0]!.w).toEqual([9, 3]);
    expect(resizeWidget(rows, "b", { dw: 3, dh: 1 })[0]).toMatchObject({ w: [8, 4], h: 5 });
    expect(resizeWidget(rows, "a", { dh: 10 })[0]!.h).toBe(8);
    expect(resizeWidget(rows, "a", { reset: "w" })[0]!.w).toEqual([6, 6]);
    const kpis = layoutRows([wd("k", "KpiCard", 0, 0, 12, 3)]);
    expect(resizeWidget(kpis, "k", { dh: -5 })[0]!.h).toBe(2);
    const table = layoutRows([wd("t", "DataTable", 0, 0, 12, 12)]);
    expect(resizeWidget(table, "t", { dh: 1 })[0]!.h).toBe(12);
    expect(resizeWidget(table, "t", { dh: -1 })[0]!.h).toBe(11);
    const multi = layoutRows([wd("l", "LineChart", 0, 0, 12, 5, { query: q([...n, { agg: "sum", field: "amount", alias: "s" }], month) } as never)]);
    expect(resizeWidget(multi, "l", { dh: -3 })[0]!.h).toBe(4);
  });
});

describe("modelLayout", () => {
  it("a KPI card beside a chart gets its own row", () => {
    const out = lay(modelLayout([wd("k", "KpiCard", 0, 0, 3, 2), wd("b", "BarChart", 3, 0, 9, 3), wd("t", "DataTable", 0, 4, 12, 4)]));
    expect(out).toEqual({ k: [0, 0, 12, 2], b: [0, 2, 12, 4], t: [0, 6, 12, 5] });
  });
  it("a busy line chart is alone", () => {
    const three = [...n, { agg: "sum", field: "amount", alias: "s" }, { agg: "avg", field: "amount", alias: "a" }];
    const out = modelLayout([wd("l", "LineChart", 0, 0, 6, 4, { query: q(three, month) } as never), wd("b", "BarChart", 6, 0, 6, 4)]);
    expect(lay(out)).toEqual({ l: [0, 0, 12, 4], b: [0, 4, 12, 4] });
  });
  it("many points when the query tells", () => {
    const line = (bucket: string) =>
      wd("l", "LineChart", 0, 0, 6, 4, { query: q(n, [{ field: "created_at", bucket, alias: "d" }], [{ field: "created_at", op: "between", value: ["2026-01-01", "2026-06-30"] }]) } as never);
    expect(lay(modelLayout([line("day"), wd("b", "BarChart", 6, 0, 6, 4)])).l).toEqual([0, 0, 12, 4]);
    expect(lay(modelLayout([line("month"), wd("b", "BarChart", 6, 0, 6, 4)]))).toEqual({ l: [0, 0, 6, 4], b: [6, 0, 6, 4] });
  });
  it("gaps and odd sizes", () => {
    const out = modelLayout([wd("k", "KpiCard", 0, 0, 5, 2), wd("c", "BarChart", 0, 4, 12, 7)]);
    expect(lay(out)).toEqual({ k: [0, 0, 12, 2], c: [0, 2, 12, 4] });
    expect(out.map((w) => w.id)).toEqual(["k", "c"]);
  });
  it("the example dashboard passes the checks", () => {
    expect(layoutIssues(modelLayout(clone(EXAMPLE.widgets)))).toEqual([]);
    expect(layoutIssues(modelLayout([...clone(EXAMPLE.widgets), clone(STAGE_FILTER) as Widget]))).toEqual([]);
  });
});

describe("mergeLayout", () => {
  const base = () => toLayout(layoutRows([
    wd("k1", "KpiCard", 0, 0, 4, 2), wd("k2", "KpiCard", 4, 0, 4, 2), wd("k3", "KpiCard", 8, 0, 4, 2),
    wd("a", "BarChart", 0, 2, 6, 4), wd("b", "BarChart", 6, 2, 6, 4),
  ]));
  it("a KPI card added joins the KPI row", () => {
    const stored = base();
    const out = lay(mergeLayout(stored, [...stored, wd("k4", "KpiCard", 0, 6, 3, 2)]));
    expect([out.k1, out.k2, out.k3, out.k4]).toEqual([[0, 0, 3, 2], [3, 0, 3, 2], [6, 0, 3, 2], [9, 0, 3, 2]]);
    expect([out.a, out.b]).toEqual([[0, 2, 6, 4], [6, 2, 6, 4]]);
  });
  it("a second KPI card asked 12 wide shares the row and draws as one line", () => {
    const stored = toLayout(layoutRows([wd("k1", "KpiCard", 0, 0, 12, 2)]));
    const rows = layoutRows(mergeLayout(stored, [...stored, wd("k2", "KpiCard", 0, 2, 12, 2)]));
    expect(rows.map((r) => r.w)).toEqual([[6, 6]]);
    expect(rowLines(rows[0]!, 1200)).toHaveLength(1);
  });
  it("a third KPI card asked 6 wide: equal shares", () => {
    const stored = toLayout(layoutRows([wd("k1", "KpiCard", 0, 0, 6, 2), wd("k2", "KpiCard", 6, 0, 6, 2)]));
    expect(layoutRows(mergeLayout(stored, [...stored, wd("k3", "KpiCard", 0, 2, 6, 2)])).map((r) => r.w)).toEqual([[4, 4, 4]]);
  });
  it("a KPI card beside a chart keeps the width asked for", () => {
    const stored = toLayout(layoutRows([wd("b", "BarChart", 0, 0, 12, 4)]));
    expect(lay(mergeLayout(stored, [...stored, wd("k", "KpiCard", 8, 0, 4, 2)])).k![2]).toBe(4);
  });
  it("a chart beside a lonely chart; a table in a new last row", () => {
    const stored = toLayout(layoutRows([wd("k", "KpiCard", 0, 0, 12, 2), wd("b", "BarChart", 0, 2, 12, 4)]));
    expect(lay(mergeLayout(stored, [...stored, wd("l", "LineChart", 0, 6, 6, 4)]))).toMatchObject({ b: [0, 2, 6, 4], l: [6, 2, 6, 4] });
    expect(lay(mergeLayout(stored, [...stored, wd("t", "DataTable", 0, 6, 12, 5)]))).toEqual({ k: [0, 0, 12, 2], b: [0, 2, 12, 4], t: [0, 6, 12, 5] });
  });
  it("a taller chart", () => {
    const stored = toLayout(layoutRows([wd("b", "BarChart", 0, 0, 12, 4)]));
    expect(lay(mergeLayout(stored, [wd("b", "BarChart", 0, 0, 12, 6)])).b).toEqual([0, 0, 12, 6]);
  });
  it("wider in a full row", () => {
    const stored = toLayout(layoutRows([0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2))));
    const answer = stored.map((w) => (w.id === "k0" ? { ...w, layout: { ...w.layout, w: 6 } } : w));
    expect(validateDashboard(doc(answer), { positions: "order" }).ok).toBe(true);
    expect(mergeLayout(stored, answer).map((w) => w.layout.w)).toEqual([6, 2, 2, 2]);
  });
  it("a place asked for", () => {
    const stored = [wd("rev", "BarChart", 0, 2, 12, 4), wd("t", "DataTable", 0, 6, 12, 5)];
    const out = lay(mergeLayout(stored, [...stored, wd("l", "LineChart", 6, 2, 6, 4)]));
    expect(out).toEqual({ rev: [0, 0, 6, 4], l: [6, 0, 6, 4], t: [0, 4, 12, 5] });
  });
  it("moved to the top", () => {
    const stored = toLayout(layoutRows([0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)).concat([wd("t", "DataTable", 0, 2, 12, 5)])));
    const answer = stored.map((w) => (w.id === "t" ? { ...w, layout: { ...w.layout, row: 0, col: 0 } } : w));
    const out = lay(mergeLayout(stored, answer));
    expect(out.t).toEqual([0, 0, 12, 5]);
    expect(out.k0).toEqual([0, 5, 3, 2]);
  });
  it("other widgets stay", () => {
    const stored = toLayout(layoutRows([wd("t", "DataTable", 0, 0, 12, 5), wd("k", "KpiCard", 0, 5, 4, 2), wd("b", "BarChart", 4, 5, 8, 2 + 2)]));
    const answer = stored.map((w) => (w.id === "b" ? { ...w, props: { title: "New" } } as Widget : w));
    expect(lay(mergeLayout(stored, answer))).toEqual(lay(stored));
  });
  it("a KPI card replaced by a chart takes the defaults", () => {
    const stored = base();
    const answer = stored.map((w) => (w.id === "k1" ? wd("k1", "LineChart", 0, 0, 4, 2) : w));
    const out = lay(mergeLayout(stored, answer));
    expect([out.k1, out.k2, out.k3]).toEqual([[0, 0, 6, 4], [6, 0, 3, 4], [9, 0, 3, 4]]);
  });
});

describe("toLayout at the end of the grid", () => {
  it("a row that would pass row 200 is made lower to end there (only many tables stored 12 high reach it)", () => {
    const ws = Array.from({ length: 17 }, (_, i) => wd(`t${i}`, "DataTable", 0, i * 12, 12, 12));
    const out = toLayout(layoutRows(ws));
    expect(Math.max(...out.map((w) => w.layout.row + w.layout.h))).toBeLessThanOrEqual(200);
    expect(out[16]!.layout).toEqual({ col: 0, row: 192, w: 12, h: 8 });
  });
});
