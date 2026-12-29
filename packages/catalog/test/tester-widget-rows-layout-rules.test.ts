import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as api from "../src/index.js";
import * as rowsApi from "../src/rows.js";
import { EXAMPLE, clone, mutate, read } from "./helpers.js";

/*
 * Black-box tests written by the tester from openspec/changes/widget-rows (layout-rules, dashboard-validation) only,
 * against the public API (src entry points). Not fitted to the implementation.
 */

const { catalog, defaultHeight, defaultWidths, layoutRows, mergeLayout, modelLayout, moveWidget, resizeWidget, rowLines, rowRules, toLayout, validateDashboard, validateWidget } = api;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type C = "KpiCard" | "LineChart" | "BarChart" | "DataTable" | "Filter";

const cnt = (i: number) => ({ agg: "count", alias: `n${i}` });
const q = (measures: unknown[], dimensions: unknown[], filters: unknown[] = []) => ({ source: "crm", table: "leads", measures, dimensions, filters, orderBy: [], limit: 50 });
const month = [{ field: "created_at", bucket: "month", alias: "month" }];
function wd(id: string, component: C, col: number, row: number, w: number, h: number, extra: Record<string, unknown> = {}): Any {
  const by: Record<C, [unknown, unknown]> = {
    KpiCard: [{ title: id }, q([cnt(0)], [])],
    LineChart: [{ title: id }, q([cnt(0)], month)],
    BarChart: [{ title: id }, q([cnt(0)], [{ field: "stage", alias: "stage" }])],
    DataTable: [{ title: id, columns: [{ field: "name", label: "Name", type: "text", priority: 1 }] }, q([], [{ field: "name", alias: "name" }])],
    Filter: [{ label: id, control: "select" }, q([], [{ field: "stage", alias: "stage" }])],
  };
  return { id, component, props: by[component][0], query: by[component][1], layout: { col, row, w, h }, confidence: 0.9, ...extra };
}
const doc = (widgets: Any[]) => ({ version: 2, title: "T", widgets });
const shape = (rows: Any[]) => rows.map((r) => ({ ids: r.ids, w: r.w, h: r.h }));
const rowOf = (ws: Any[]) => layoutRows(ws);
const L = (ws: Any[], id: string) => ws.find((w) => w.id === id).layout;
const issueCodes = (input: unknown, options?: Any) => {
  const r = validateDashboard(input, options);
  return r.ok ? [] : r.errors.map((e) => e.code);
};
const layoutIssues = (ws: Any[]) => issueCodes(doc(ws)).filter((c) => c.startsWith("layout_") || c === "pairing");
const sizeCodes = (ws: Any[]) => issueCodes(doc(ws)).filter((c) => c === "layout_too_small" || c === "layout_too_large");
const kpis = (k: number, row = 0, w = 2) => Array.from({ length: k }, (_, i) => wd(`k${i}`, "KpiCard", 0, row, w, 2));
const asBar = (id: string, col: number, row: number, w: number, h: number) => wd(id, "BarChart", col, row, w, h);

describe("exports", () => {
  it("the root and the rows entry export the same functions", () => {
    for (const k of ["rowRules", "layoutRows", "toLayout", "rowLines", "modelLayout", "mergeLayout", "moveWidget", "resizeWidget"] as const) {
      expect(typeof (rowsApi as Any)[k]).toBe(k === "rowRules" ? "object" : "function");
      expect((api as Any)[k]).toBe((rowsApi as Any)[k]);
    }
    const exp = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).exports;
    expect(exp["./rows"]).toBeTruthy();
  });
});

describe("Sizes per component", () => {
  it("too narrow", () => {
    const r = validateDashboard(mutate(["/widgets/0/layout/w", 1]));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toHaveLength(1);
      expect(r.errors[0]).toMatchObject({ code: "layout_too_small", path: "/widgets/0/layout", expected: { minW: 2, minH: 2 }, received: { w: 1, h: 2 } });
    }
  });
  it("too large; h 4 for a KPI card is fine", () => {
    const r = validateDashboard(mutate(["/widgets/0/layout/h", 9]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContainEqual(expect.objectContaining({ code: "layout_too_large", path: "/widgets/0/layout", expected: { maxW: 12, maxH: 8 }, received: { w: 3, h: 9 } }));
    expect(sizeCodes(mutate(["/widgets/0/layout/h", 4]).widgets)).toEqual([]);
  });
  it("both minimum and maximum", () => {
    const r = validateDashboard(mutate(["/widgets/0/layout", { col: 0, row: 0, w: 1, h: 9 }]));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const at = r.errors.filter((e) => e.path === "/widgets/0/layout").map((e) => e.code);
      expect(at).toContain("layout_too_small");
      expect(at).toContain("layout_too_large");
    }
  });
  it("sizes at the limits", () => {
    const ws = [
      wd("f1", "Filter", 0, 0, 2, 1), wd("f2", "Filter", 2, 0, 6, 2),
      wd("l", "LineChart", 0, 2, 3, 3), wd("t", "DataTable", 0, 5, 12, 12),
    ];
    expect(sizeCodes(ws)).toEqual([]);
    const tall = [wd("l", "LineChart", 0, 0, 6, 9)];
    const r = validateDashboard(doc(tall));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContainEqual(expect.objectContaining({ code: "layout_too_large", expected: { maxW: 12, maxH: 8 } }));
  });
  it("a DataTable is not valid above 12 and a KPI card is 2x2 to 12x8", () => {
    expect(sizeCodes([wd("t", "DataTable", 0, 0, 12, 13)])).toContain("layout_too_large");
    expect(sizeCodes([wd("k", "KpiCard", 0, 0, 12, 8)])).toEqual([]);
    expect(sizeCodes([wd("k", "KpiCard", 0, 0, 12, 1)])).toContain("layout_too_small");
  });
  it("a LineChart with several measures needs 4 rows", () => {
    const l = wd("l", "LineChart", 0, 0, 6, 3, { query: q([cnt(0), cnt(1)], month) });
    expect(sizeCodes([l]).length + issueCodes(doc([l])).filter((c) => c.startsWith("layout_")).length).toBeGreaterThan(0);
    expect(issueCodes(doc([wd("l", "LineChart", 0, 0, 6, 4, { query: q([cnt(0), cnt(1)], month) })])).filter((c) => c.startsWith("layout_"))).toEqual([]);
  });
  it("catalog sizes stay as they were (DataTable max h 12)", () => {
    expect(catalog.DataTable.size.max.h).toBe(12);
  });
});

describe("Row rules", () => {
  it("values", () => {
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
  });
  it("deeply frozen", () => {
    expect(Object.isFrozen(rowRules)).toBe(true);
    for (const v of Object.values(rowRules)) if (typeof v === "object") expect(Object.isFrozen(v), JSON.stringify(v)).toBe(true);
  });
  it("catalog.v2.json is unchanged from main and has no rowRules", () => {
    const file = readFileSync(new URL("../schema/catalog.v2.json", import.meta.url), "utf8");
    expect(file).not.toMatch(/rowRules|minWidthPx|kpiShareW|rowsFromPx|longLine/);
    let main: string | undefined;
    try {
      main = execFileSync("git", ["show", "origin/main:packages/catalog/schema/catalog.v2.json"], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch { /* no origin/main here: only the content check above runs */ }
    if (main !== undefined) expect(JSON.parse(file)).toEqual(JSON.parse(main));
  });
});

describe("Rows of a layout", () => {
  it("a row as stored", () => {
    const ws = [0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)).concat([asBar("a", 0, 2, 6, 4), asBar("b", 6, 2, 6, 4)]);
    expect(shape(rowOf(ws)).map(({ w, h }) => ({ w, h }))).toEqual([{ w: [3, 3, 3, 3], h: 2 }, { w: [6, 6], h: 4 }]);
  });
  it("a row the model sized", () => {
    expect(shape(rowOf([wd("k", "KpiCard", 0, 0, 3, 2), wd("l", "LineChart", 3, 0, 9, 3)]))).toEqual([{ ids: ["k", "l"], w: [3, 9], h: 4 }]);
  });
  it("five in a row", () => {
    const ws = [0, 1, 2, 3, 4].map((i) => wd(`k${i}`, "KpiCard", i * 2, 0, 2, 2));
    expect(shape(rowOf(ws))).toEqual([{ ids: ["k0", "k1", "k2"], w: [4, 4, 4], h: 2 }, { ids: ["k3", "k4"], w: [6, 6], h: 2 }]);
  });
  it("6 is 3 + 3, 7 is 4 + 3, 9 is 3 + 3 + 3", () => {
    const sizes = (k: number) => rowOf(kpis(k)).map((r: Any) => r.ids.length);
    expect(sizes(6)).toEqual([3, 3]);
    expect(sizes(7)).toEqual([4, 3]);
    expect(sizes(9)).toEqual([3, 3, 3]);
    expect(sizes(4)).toEqual([4]);
  });
  it("order is by (row, col), ties in document order", () => {
    const ws = [wd("b", "BarChart", 6, 0, 6, 4), wd("c", "BarChart", 0, 2, 6, 4), wd("a", "BarChart", 0, 0, 6, 4), wd("d", "BarChart", 0, 0, 6, 4)];
    expect(rowOf(ws).flatMap((r: Any) => r.ids)).toEqual(["a", "d", "b", "c"]);
  });
  it("a full valid row keeps widths and height; widths not adding to 12 or unequal heights get defaults", () => {
    expect(shape(rowOf([asBar("a", 0, 0, 8, 6), wd("t", "LineChart", 8, 0, 4, 6)]))).toEqual([{ ids: ["a", "t"], w: [8, 4], h: 6 }]);
    expect(shape(rowOf([asBar("a", 0, 0, 5, 6), asBar("b", 5, 0, 4, 6)]))).toEqual([{ ids: ["a", "b"], w: [6, 6], h: 4 }]);
    expect(shape(rowOf([asBar("a", 0, 0, 6, 6), asBar("b", 6, 0, 6, 5)]))).toEqual([{ ids: ["a", "b"], w: [6, 6], h: 4 }]);
  });
  it("a row out of its bounds gets defaults; a table up to 12 keeps its height", () => {
    expect(shape(rowOf([asBar("a", 0, 0, 12, 9)]))).toEqual([{ ids: ["a"], w: [12], h: 4 }]);
    expect(shape(rowOf([wd("t", "DataTable", 0, 0, 12, 12)]))).toEqual([{ ids: ["t"], w: [12], h: 12 }]);
  });
  it("the default height is at least the largest minimum", () => {
    const l = wd("l", "LineChart", 0, 0, 12, 3, { query: q([cnt(0), cnt(1)], month) });
    expect(rowOf([l])[0]!.h).toBeGreaterThanOrEqual(4);
  });
  it("Filters are not in the rows", () => {
    expect(rowOf([wd("f", "Filter", 0, 0, 3, 1), wd("k", "KpiCard", 0, 1, 12, 2)]).flatMap((r: Any) => r.ids)).toEqual(["k"]);
  });
  it("reading does not change the stored layout", () => {
    const ws = [wd("k", "KpiCard", 0, 0, 3, 2), wd("l", "LineChart", 3, 0, 9, 3)];
    const before = clone(ws);
    rowOf(ws);
    expect(ws).toEqual(before);
  });
  it("a gap and a Filter", () => {
    const f = wd("f", "Filter", 0, 0, 3, 1);
    const ws = [f, wd("k", "KpiCard", 0, 1, 12, 2), wd("c", "BarChart", 0, 6, 12, 4)];
    const out = toLayout(rowOf(ws), [f]) as Any[];
    expect(L(out, "f")).toMatchObject({ row: 0 });
    expect(L(out, "k").row).toBe(1);
    expect(L(out, "c").row).toBe(L(out, "k").row + L(out, "k").h);
    expect(layoutIssues(out)).toEqual([]);
  });
  it("Filters first with their own sizes, left to right, a new band line past column 12", () => {
    const fs = [wd("f1", "Filter", 0, 5, 6, 1), wd("f2", "Filter", 0, 0, 4, 2), wd("f3", "Filter", 0, 0, 3, 1)];
    const out = toLayout(rowOf([...fs, wd("k", "KpiCard", 0, 9, 12, 2)]), fs) as Any[];
    expect(out.slice(0, 3).map((w) => w.id)).toEqual(["f1", "f2", "f3"]);
    expect(L(out, "f1")).toMatchObject({ col: 0, row: 0, w: 6, h: 1 });
    expect(L(out, "f2")).toMatchObject({ col: 6, row: 0, w: 4, h: 2 });
    expect(L(out, "f3").row).toBeGreaterThan(0);
    expect(L(out, "f3").col).toBe(0);
    expect(layoutIssues(out)).toEqual([]);
  });
  it("toLayout of a layout already in this form equals it", () => {
    const ws = [0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)).concat([asBar("a", 0, 2, 6, 4), asBar("b", 6, 2, 6, 4), wd("t", "DataTable", 0, 6, 12, 5)]);
    const out = toLayout(rowOf(ws), []) as Any[];
    for (const w of ws) expect(L(out, w.id), w.id).toEqual(w.layout);
    const again = toLayout(rowOf(out), []) as Any[];
    for (const w of out) expect(L(again, w.id)).toEqual(w.layout);
  });
  it("written back: every fixture passes the layout and pairing checks", () => {
    const dir = new URL("../fixtures/v2/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(1);
    for (const f of files) {
      const d = read(`fixtures/v2/${f}`) as { widgets: Any[] };
      const out = toLayout(rowOf(d.widgets), d.widgets.filter((w) => w.component === "Filter")) as Any[];
      expect(out.length, f).toBe(d.widgets.length);
      expect(layoutIssues(out), f).toEqual([]);
    }
  });
});

describe("Default sizes", () => {
  const names = { k: "KpiCard", c: "LineChart", b: "BarChart", t: "DataTable" } as const;
  const widths = (s: string) => defaultWidths([...s].map((x) => names[x as keyof typeof names]));
  it("shares", () => {
    expect(widths("c")).toEqual([12]);
    expect(widths("cb")).toEqual([6, 6]);
    expect(widths("ccc")).toEqual([4, 4, 4]);
    expect(widths("kkkk")).toEqual([3, 3, 3, 3]);
    expect(widths("kcb")).toEqual([3, 5, 4]);
    expect(widths("kkc")).toEqual([3, 3, 6]);
  });
  it("a KPI card with 3 tables is [3, 3, 3, 3]", () => {
    expect(widths("kttt")).toEqual([3, 3, 3, 3]);
  });
  it("heights", () => {
    expect(defaultHeight([wd("a", "KpiCard", 0, 0, 3, 2), wd("b", "KpiCard", 3, 0, 3, 2)])).toBe(2);
    expect(defaultHeight([wd("a", "KpiCard", 0, 0, 3, 2), wd("b", "BarChart", 3, 0, 9, 2)])).toBe(4);
    expect(defaultHeight([wd("a", "LineChart", 0, 0, 3, 2), wd("b", "DataTable", 3, 0, 9, 2)])).toBe(5);
  });
  it("a default width is never below minW", () => {
    for (const mix of ["kccc", "kttt", "kkct", "kkkc", "kkkt", "kkkk", "tttt", "cccc"]) {
      expect(widths(mix).reduce((a, b) => a + b, 0), mix).toBe(12);
      widths(mix).forEach((w, i) => expect(w, `${mix}[${i}]`).toBeGreaterThanOrEqual(mix[i] === "k" ? 2 : 3));
    }
  });
});

describe("Lines at a narrow width", () => {
  const row = (ws: Any[]) => rowOf(ws)[0]!;
  const four = () => row(kpis(4, 0, 3));
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  it("four KPI cards at 908 px: one line of 215 px", () => {
    const lines = rowLines(four(), 908);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.px.map(Math.round)).toEqual([215, 215, 215, 215]);
  });
  it("at 760 px two lines of two, filling the width", () => {
    const lines = rowLines(four(), 760);
    expect(lines.map((l) => l.ids)).toEqual([["k0", "k1"], ["k2", "k3"]]);
    for (const l of lines) {
      expect(sum(l.px) + 16 * (l.px.length - 1)).toBeCloseTo(760, 0);
      expect(l.h).toBe(2);
    }
  });
  it("at 600 px a KPI card with two charts is two lines", () => {
    const r = row([wd("k", "KpiCard", 0, 0, 3, 4), asBar("a", 3, 0, 5, 4), asBar("b", 8, 0, 4, 4)]);
    expect(r.w).toEqual([3, 5, 4]);
    const lines = rowLines(r, 600);
    expect(lines.map((l) => l.ids)).toEqual([["k", "a"], ["b"]]);
    expect(lines.map((l) => l.h)).toEqual([4, 4]);
    expect(lines[1]!.px[0]).toBeCloseTo(600, 0);
    expect(sum(lines[0]!.px) + 16).toBeCloseTo(600, 0);
    expect(lines[0]!.px[0]! / lines[0]!.px[1]!).toBeCloseTo(3 / 5, 1);
  });
  it("a KPI card left alone: KPI lines 160 px (2 rows), the chart keeps the row's height", () => {
    const r = row([wd("k1", "KpiCard", 0, 0, 3, 4), wd("k2", "KpiCard", 3, 0, 3, 4), asBar("a", 6, 0, 6, 4)]);
    const lines = rowLines(r, 500);
    expect(lines.map((l) => l.ids)).toEqual([["k1"], ["k2"], ["a"]]);
    expect(lines.map((l) => l.h)).toEqual([2, 2, 4]);
    for (const l of lines) expect(l.px[0]).toBeCloseTo(500, 0);
  });
  it("below 600 px every widget is a line of its own, in reading order", () => {
    const lines = rowLines(four(), 500);
    expect(lines.map((l) => l.ids)).toEqual([["k0"], ["k1"], ["k2"], ["k3"]]);
    expect(lines.every((l) => l.h === 2)).toBe(true);
  });
  it("one line when everything fits; the stored rows do not change", () => {
    const r = row([asBar("a", 0, 0, 6, 4), asBar("b", 6, 0, 6, 4)]);
    const before = clone(shape([r]));
    expect(rowLines(r, 700)).toHaveLength(1);
    expect(rowLines(r, 600).length).toBe(2); // (600-16)/2 = 292 < 300
    expect(shape([r])).toEqual(before);
  });
  it("canvas-wide-screens: equal widths before a break ([8, 4] at 652 px is one line of 318 px each); the stored w stays", () => {
    const r = row([asBar("a", 0, 0, 8, 4), asBar("b", 8, 0, 4, 4)]);
    const lines = rowLines(r, 652);
    expect(lines.map((l) => l.ids)).toEqual([["a", "b"]]);
    expect(lines[0]!.px.map(Math.round)).toEqual([318, 318]);
    expect(lines[0]!.h).toBe(4);
    expect(r.w).toEqual([8, 4]);
    // back to proportions once 4 of 12 is 300 px or more
    const wide = rowLines(r, 916);
    expect(wide[0]!.px.map(Math.round)).toEqual([600, 300]);
  });
  it("k is the smallest number of lines for which every widget fits (3 is 2 + 1)", () => {
    const r = row([asBar("a", 0, 0, 4, 4), asBar("b", 4, 0, 4, 4), asBar("c", 8, 0, 4, 4)]);
    expect(rowLines(r, 700).map((l) => l.ids)).toEqual([["a", "b"], ["c"]]);
  });
});

describe("A layout from the model (modelLayout)", () => {
  it("a KPI card beside a chart", () => {
    const ws = [wd("k", "KpiCard", 0, 0, 3, 2), asBar("b", 3, 0, 9, 4), wd("t", "DataTable", 0, 4, 12, 5)];
    const out = modelLayout(ws) as Any[];
    expect(out.map((w) => w.id)).toEqual(["k", "b", "t"]);
    expect(L(out, "k")).toEqual({ col: 0, row: 0, w: 12, h: 2 });
    expect(L(out, "b")).toEqual({ col: 0, row: 2, w: 12, h: 4 });
    expect(L(out, "t")).toEqual({ col: 0, row: 6, w: 12, h: 5 });
    expect(layoutIssues(out)).toEqual([]);
  });
  it("more than four KPI cards moved out of a mixed row split", () => {
    const ws = [...[0, 1, 2, 3, 4].map((i) => wd(`k${i}`, "KpiCard", i, 0, 2, 2)), asBar("b", 5, 0, 5, 4)];
    const out = modelLayout(ws) as Any[];
    expect(layoutRows(out).map((r: Any) => r.ids)).toEqual([["k0", "k1", "k2"], ["k3", "k4"], ["b"]]);
  });
  it("a busy line chart is alone", () => {
    const l = wd("l", "LineChart", 0, 0, 6, 4, { query: q([cnt(0), cnt(1), cnt(2)], month) });
    const out = modelLayout([l, asBar("b", 6, 0, 6, 4)]) as Any[];
    expect(L(out, "l")).toMatchObject({ row: 0, w: 12 });
    expect(L(out, "b").row).toBeGreaterThan(0);
    expect(L(out, "b").w).toBe(12);
  });
  it("a busy line chart in the middle splits the row around it", () => {
    const l = wd("l", "LineChart", 3, 0, 6, 4, { query: q([cnt(0), cnt(1), cnt(2)], month) });
    const out = modelLayout([asBar("a", 0, 0, 3, 4), l, asBar("b", 9, 0, 3, 4)]) as Any[];
    expect(layoutRows(out).map((r: Any) => r.ids)).toEqual([["a"], ["l"], ["b"]]);
  });
  const trend = (bucket: string, filters: unknown[]) => wd("l", "LineChart", 0, 0, 6, 4, { query: q([cnt(0)], [{ field: "created_at", bucket, alias: "d" }], filters) });
  const between = (field = "created_at") => [{ field, op: "between", value: ["2026-01-01", "2026-06-30"] }];
  it("many points: day bucket over 181 days is alone, month stays", () => {
    const day = modelLayout([trend("day", between()), asBar("b", 6, 0, 6, 4)]) as Any[];
    expect(L(day, "l").w).toBe(12);
    expect(L(day, "b").row).toBeGreaterThan(0);
    const mon = modelLayout([trend("month", between()), asBar("b", 6, 0, 6, 4)]) as Any[];
    expect(L(mon, "l")).toMatchObject({ row: 0, w: 6 });
    expect(L(mon, "b")).toMatchObject({ row: 0, w: 6 });
  });
  it("the number of points is unknown without a between on the same field, so the chart is not moved", () => {
    const other = modelLayout([trend("day", between("closed_at")), asBar("b", 6, 0, 6, 4)]) as Any[];
    expect(L(other, "l")).toMatchObject({ row: 0, w: 6 });
    const none = modelLayout([trend("day", []), asBar("b", 6, 0, 6, 4)]) as Any[];
    expect(L(none, "l")).toMatchObject({ row: 0, w: 6 });
  });
  it("gaps and odd sizes from the model", () => {
    const ws = [wd("k", "KpiCard", 0, 0, 5, 2), asBar("a", 0, 1, 12, 7), wd("t", "DataTable", 0, 4, 12, 5)];
    const out = modelLayout(ws) as Any[];
    expect(layoutRows(out).map((r: Any) => ({ ids: r.ids, w: r.w, h: r.h }))).toEqual([
      { ids: ["k"], w: [12], h: 2 }, { ids: ["a"], w: [12], h: 4 }, { ids: ["t"], w: [12], h: 5 },
    ]);
    expect([L(out, "k").row, L(out, "a").row, L(out, "t").row]).toEqual([0, 2, 6]);
  });
  it("the model's w and h are not used", () => {
    const out = modelLayout([asBar("a", 0, 0, 3, 8), asBar("b", 3, 0, 9, 8)]) as Any[];
    expect([L(out, "a").w, L(out, "b").w, L(out, "a").h]).toEqual([6, 6, 4]);
  });
});

describe("A widget added or changed later (mergeLayout)", () => {
  const stored = (ws: Any[]) => ws;
  const rowsOfOut = (out: Any[]) => shape(rowOf(out));
  it("a KPI card added", () => {
    const st = stored([...[0, 1, 2].map((i) => wd(`k${i}`, "KpiCard", i * 4, 0, 4, 2)), asBar("a", 0, 2, 6, 4), asBar("b", 6, 2, 6, 4)]);
    const out = mergeLayout(st, [...clone(st), wd("kn", "KpiCard", 0, 6, 3, 2)]) as Any[];
    expect(rowsOfOut(out)).toEqual([
      { ids: ["k0", "k1", "k2", "kn"], w: [3, 3, 3, 3], h: 2 },
      { ids: ["a", "b"], w: [6, 6], h: 4 },
    ]);
    expect(L(out, "a")).toEqual(L(st, "a"));
    expect(L(out, "b")).toEqual(L(st, "b"));
  });
  it("a chart added beside a lonely chart", () => {
    const st = stored([asBar("a", 0, 0, 12, 4)]);
    const out = mergeLayout(st, [...clone(st), wd("l", "LineChart", 0, 4, 6, 4)]) as Any[];
    const r = rowOf(out);
    expect(r).toHaveLength(1);
    expect(r[0]!.ids).toEqual(["a", "l"]);
    expect(r[0]!.w).toEqual([6, 6]);
    expect(r[0]!.h).toBeGreaterThanOrEqual(4);
  });
  it("a table added is alone in a new last row", () => {
    const st = stored([wd("k", "KpiCard", 0, 0, 12, 2), asBar("a", 0, 2, 6, 5), asBar("b", 6, 2, 6, 5)]);
    const out = mergeLayout(st, [...clone(st), wd("t", "DataTable", 0, 7, 12, 5)]) as Any[];
    expect(L(out, "t")).toEqual({ col: 0, row: 7, w: 12, h: 5 });
    for (const id of ["k", "a", "b"]) expect(L(out, id), id).toEqual(L(st, id));
  });
  it("a taller chart", () => {
    const st = stored([asBar("a", 0, 0, 12, 4)]);
    const out = mergeLayout(st, [{ ...clone(st[0]), layout: { col: 0, row: 0, w: 12, h: 6 } }]) as Any[];
    expect(rowOf(out)[0]!.h).toBe(6);
    expect(L(out, "a").h).toBe(6);
  });
  it("wider in a full row: the answer is valid with positions order, the row is [6, 2, 2, 2]", () => {
    const st = stored([wd("rev", "KpiCard", 0, 0, 3, 2), wd("k1", "KpiCard", 3, 0, 3, 2), wd("k2", "KpiCard", 6, 0, 3, 2), wd("k3", "KpiCard", 9, 0, 3, 2)]);
    const answer = clone(st);
    answer[0].layout.w = 6;
    expect(issueCodes(doc(answer), { positions: "order" })).toEqual([]);
    expect(issueCodes(doc(answer))).toContain("layout_overlap");
    const out = mergeLayout(st, answer) as Any[];
    const r = rowOf(out);
    expect(r).toHaveLength(1);
    expect(r[0]!.ids).toEqual(["rev", "k1", "k2", "k3"]);
    expect(r[0]!.w).toEqual([6, 2, 2, 2]);
  });
  it("a place asked for", () => {
    const st = stored([wd("k", "KpiCard", 0, 0, 12, 2), asBar("rev", 0, 2, 12, 4), wd("t", "DataTable", 0, 6, 12, 5)]);
    const out = mergeLayout(st, [...clone(st), wd("l", "LineChart", 6, 2, 6, 4)]) as Any[];
    const r = rowOf(out);
    expect(r.map((x: Any) => x.ids)).toEqual([["k"], ["rev", "l"], ["t"]]);
    expect(r[1]!.w).toEqual([6, 6]);
    expect(L(out, "t").h).toBe(5);
    expect(L(out, "t").w).toBe(12);
    expect(L(out, "k")).toEqual(L(st, "k"));
  });
  it("a full row asked for gets a new row above it", () => {
    const st = stored([...[0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)), asBar("a", 0, 2, 12, 4)]);
    const out = mergeLayout(st, [...clone(st), wd("kn", "KpiCard", 6, 0, 3, 2)]) as Any[];
    const r = rowOf(out);
    expect(r.every((x: Any) => x.ids.length <= 4)).toBe(true);
    expect(r.map((x: Any) => x.ids)).toContainEqual(["kn"]);
    expect(r.findIndex((x: Any) => x.ids.includes("kn"))).toBeLessThan(r.findIndex((x: Any) => x.ids.includes("a")));
  });
  it("moved to the top", () => {
    const st = stored([...[0, 1, 2, 3].map((i) => wd(`k${i}`, "KpiCard", i * 3, 0, 3, 2)), wd("t", "DataTable", 0, 2, 12, 5)]);
    const answer = clone(st);
    answer[4].layout = { col: 0, row: 0, w: 12, h: 5 };
    const out = mergeLayout(st, answer) as Any[];
    expect(rowOf(out).map((r: Any) => r.ids)).toEqual([["t"], ["k0", "k1", "k2", "k3"]]);
    expect(L(out, "t")).toEqual({ col: 0, row: 0, w: 12, h: 5 });
    expect(L(out, "k0")).toMatchObject({ row: 5, w: 3, h: 2 });
  });
  it("other widgets stay", () => {
    const st2 = stored([wd("t", "DataTable", 0, 0, 12, 5), asBar("a", 0, 5, 6, 6), asBar("b", 6, 5, 6, 6)]);
    const answer = clone(st2);
    answer[1].props.title = "Changed";
    const out = mergeLayout(st2, answer) as Any[];
    for (const w of st2) expect(L(out, w.id), w.id).toEqual(w.layout);
  });
});

describe("Moves and resizes", () => {
  it("within a row", () => {
    const rows = rowOf([wd("k", "KpiCard", 0, 0, 3, 4), asBar("c", 3, 0, 9, 4)]);
    const out = moveWidget(rows, "k", { row: 0 });
    expect(shape(out)).toEqual([{ ids: ["c", "k"], w: [9, 3], h: 4 }]);
  });
  it("within a row, before a widget", () => {
    const rows = rowOf([asBar("a", 0, 0, 3, 4), asBar("b", 3, 0, 3, 4), asBar("c", 6, 0, 6, 4)]);
    expect(shape(moveWidget(rows, "c", { row: 0, before: "a" }))[0]!.ids).toEqual(["c", "a", "b"]);
  });
  it("to another row", () => {
    const rows = rowOf([asBar("a", 0, 0, 4, 6), asBar("b", 4, 0, 4, 6), asBar("c", 8, 0, 4, 6), wd("t", "DataTable", 0, 6, 12, 5)]);
    const out = moveWidget(rows, "c", { row: 1 });
    expect(shape(out)).toEqual([{ ids: ["a", "b"], w: [6, 6], h: 6 }, { ids: ["t", "c"], w: [6, 6], h: 5 }]);
  });
  it("a full row refuses the move", () => {
    const rows = rowOf([...kpis(4, 0, 3), asBar("c", 0, 2, 12, 4)]);
    expect(shape(moveWidget(rows, "c", { row: 0 }))).toEqual(shape(rows));
  });
  it("a new row", () => {
    const rows = rowOf([wd("k", "KpiCard", 0, 0, 3, 4), asBar("a", 3, 0, 9, 4), asBar("b", 0, 4, 12, 4)]);
    const out = moveWidget(rows, "k", { newRow: 1 });
    expect(shape(out)).toEqual([{ ids: ["a"], w: [12], h: 4 }, { ids: ["k"], w: [12], h: 2 }, { ids: ["b"], w: [12], h: 4 }]);
  });
  it("a new row at the start and at the end", () => {
    const rows = rowOf([asBar("a", 0, 0, 6, 4), asBar("b", 6, 0, 6, 4), wd("t", "DataTable", 0, 4, 12, 5)]);
    expect(moveWidget(rows, "t", { newRow: 0 }).map((r) => r.ids)).toEqual([["t"], ["a", "b"]]);
    expect(moveWidget(rows, "a", { newRow: 2 }).map((r) => r.ids)).toEqual([["b"], ["t"], ["a"]]);
  });
  it("width against the neighbour", () => {
    const rows = rowOf([asBar("a", 0, 0, 6, 4), asBar("b", 6, 0, 6, 4)]);
    const a = resizeWidget(rows, "a", { dw: 2 });
    expect(a[0]!.w).toEqual([8, 4]);
    expect(resizeWidget(a, "a", { dw: 8 })[0]!.w).toEqual([9, 3]);
    expect(resizeWidget(rows, "a", { dw: -10 })[0]!.w).toEqual([3, 9]);
  });
  it("the last widget: only the height changes", () => {
    const rows = rowOf([asBar("a", 0, 0, 6, 4), asBar("b", 6, 0, 6, 4)]);
    expect(resizeWidget(rows, "b", { dw: 2 })[0]).toMatchObject({ w: [6, 6], h: 4 });
    expect(resizeWidget(rows, "b", { dw: 2, dh: 1 })[0]).toMatchObject({ w: [6, 6], h: 5 });
  });
  it("height bounds", () => {
    const k = rowOf([wd("k", "KpiCard", 0, 0, 12, 2)]);
    expect(resizeWidget(k, "k", { dh: -1 })[0]!.h).toBe(2);
    const c = rowOf([asBar("a", 0, 0, 12, 8)]);
    expect(resizeWidget(c, "a", { dh: 1 })[0]!.h).toBe(8);
    expect(resizeWidget(c, "a", { dh: -10 })[0]!.h).toBe(3);
    expect(resizeWidget(rowOf([asBar("a", 0, 0, 12, 4)]), "a", { dh: 2 })[0]!.h).toBe(6);
  });
  it("a LineChart with several measures stops at 4 rows", () => {
    const l = wd("l", "LineChart", 0, 0, 12, 5, { query: q([cnt(0), cnt(1)], month) });
    expect(resizeWidget(rowOf([l]), "l", { dh: -3 })[0]!.h).toBe(4);
  });
  it("an old table taller than 8 can be made lower, never higher", () => {
    const rows = rowOf([wd("t", "DataTable", 0, 0, 12, 12)]);
    expect(resizeWidget(rows, "t", { dh: 1 })[0]!.h).toBeLessThanOrEqual(12);
    expect(resizeWidget(rows, "t", { dh: -1 })[0]!.h).toBe(11);
  });
  it("Default sets the widths or the height", () => {
    const rows = rowOf([asBar("a", 0, 0, 8, 6), asBar("b", 8, 0, 4, 6)]);
    expect(resizeWidget(rows, "a", { reset: "w" })[0]).toMatchObject({ w: [6, 6], h: 6 });
    expect(resizeWidget(rows, "a", { reset: "h" })[0]).toMatchObject({ w: [8, 4], h: 4 });
  });
  it("inputs are not mutated", () => {
    const rows = rowOf([asBar("a", 0, 0, 6, 4), asBar("b", 6, 0, 6, 4)]);
    const before = shape(rows);
    moveWidget(rows, "a", { newRow: 1 });
    resizeWidget(rows, "a", { dw: 1, dh: 1 });
    expect(shape(rows)).toEqual(before);
  });
});

describe("Model answers are checked without positions", () => {
  it("an overlap", () => {
    const d = mutate(["/widgets/2/layout", { col: 0, row: 3, w: 6, h: 3 }]);
    expect(validateDashboard(d, { positions: "order" }).ok).toBe(true);
    expect(issueCodes(d)).toContain("layout_overlap");
    expect(issueCodes(d, { positions: "grid" })).toContain("layout_overlap");
  });
  it("outside the grid", () => {
    const d = mutate(["/widgets/1/layout/col", 4]);
    expect(issueCodes(d, { positions: "order" })).not.toContain("layout_out_of_bounds");
    expect(issueCodes(d)).toContain("layout_out_of_bounds");
  });
  it("sizes still count", () => {
    const d = mutate(["/widgets/0/layout/h", 9]);
    const r = validateDashboard(d, { positions: "order" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContainEqual(expect.objectContaining({ code: "layout_too_large" }));
  });
  it("the structure of layout and other checks still run", () => {
    expect(issueCodes(mutate(["/widgets/0/layout/w", 1]), { positions: "order" })).toContain("layout_too_small");
    const l = wd("l", "LineChart", 0, 0, 6, 3, { query: q([cnt(0), cnt(1)], month) });
    expect(issueCodes(doc([l]), { positions: "order" }).some((c) => c.startsWith("layout_"))).toBe(true);
  });
  it("validateWidget takes the option too", () => {
    const base = clone(EXAMPLE.widgets);
    const w = { ...clone(base[2]), layout: { col: 0, row: 0, w: 3, h: 3 } }; // on the cells of the first widget
    const grid = validateWidget(w, { others: [base[0]!] });
    const order = validateWidget(w, { others: [base[0]!], positions: "order" });
    expect(grid.ok).toBe(false);
    if (!grid.ok) expect(grid.errors.map((e) => e.code)).toContain("layout_overlap");
    expect(order.ok).toBe(true);
    const off = { ...clone(base[1]), layout: { ...base[1]!.layout, col: 11 } };
    const r = validateWidget(off, { positions: "order" });
    expect(r.ok ? [] : r.errors.map((e) => e.code)).not.toContain("layout_out_of_bounds");
    const tall = validateWidget({ ...clone(base[0]), layout: { col: 0, row: 0, w: 3, h: 9 } }, { positions: "order" });
    expect(tall.ok).toBe(false);
  });
});

/* Property-style checks over generated layouts (seeded, so a failure repeats). */
describe("properties over generated layouts", () => {
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const types: C[] = ["KpiCard", "LineChart", "BarChart", "DataTable"];
  function gen(seed: number): { all: Any[]; filters: Any[]; plain: Any[] } {
    const r = rng(seed);
    const pick = (n: number) => Math.floor(r() * n);
    const n = 1 + pick(14);
    const plain = Array.from({ length: n }, (_, i) => {
      const c = types[pick(4)]!;
      const extra = c === "LineChart" && pick(3) === 0 ? { query: q([cnt(0), cnt(1)], month) } : {};
      return wd(`w${i}`, c, pick(12), pick(10), 1 + pick(12), 1 + pick(10), extra);
    });
    const filters = Array.from({ length: pick(4) }, (_, i) => wd(`f${i}`, "Filter", pick(10), pick(5), 2 + pick(5), 1 + pick(2)));
    const all = [...filters, ...plain].sort(() => r() - 0.5);
    return { all, filters, plain };
  }
  const orderOf = (plain: Any[]) =>
    plain.map((w, i) => ({ w, i })).sort((a, b) => a.w.layout.row - b.w.layout.row || a.w.layout.col - b.w.layout.col || a.i - b.i).map((x) => x.w.id);
  const cells = (w: Any) => w.layout;
  const overlap = (a: Any, b: Any) => {
    const x = cells(a), y = cells(b);
    return x.col < y.col + y.w && y.col < x.col + x.w && x.row < y.row + y.h && y.row < x.row + x.h;
  };
  for (let seed = 1; seed <= 150; seed++) {
    it(`seed ${seed}`, () => {
      const { all, filters, plain } = gen(seed);
      const rows = layoutRows(all) as Any[];
      const ids = rows.flatMap((r) => r.ids);
      expect(ids).toEqual(orderOf(all.filter((w) => w.component !== "Filter")));
      expect(new Set(ids).size).toBe(plain.length);
      for (const r of rows) {
        expect(r.ids.length).toBeGreaterThan(0);
        expect(r.ids.length).toBeLessThanOrEqual(4);
        expect(r.w).toHaveLength(r.ids.length);
        expect(r.w.reduce((a: number, b: number) => a + b, 0)).toBe(12);
        expect(r.h).toBeGreaterThanOrEqual(2);
        expect(r.h).toBeLessThanOrEqual(12);
      }
      const out = toLayout(rows, filters) as Any[];
      expect(out).toHaveLength(all.length);
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(overlap(out[i], out[j]), `${out[i].id}/${out[j].id}`).toBe(false);
      expect(layoutIssues(out)).toEqual([]);
      expect(issueCodes(doc(out))).toEqual([]);
      // order of the widgets kept: reading the written layout gives the same rows
      expect(shape(layoutRows(out))).toEqual(shape(rows).map((r) => ({ ids: r.ids, w: r.w, h: r.h })));
      for (const f of filters) expect(L(out, f.id).w).toBe(f.layout.w);
      // a second pass changes nothing
      const again = toLayout(layoutRows(out), filters) as Any[];
      for (const w of out) expect(L(again, w.id), w.id).toEqual(w.layout);
      // the model's layout: rows of at most four and no empty row, order of non-moved widgets kept, valid in grid mode
      const m = modelLayout(all.filter((w) => w.component !== "Filter")) as Any[];
      expect(m.map((w) => w.id).sort()).toEqual(plain.map((w) => w.id).sort());
      expect(layoutRows(m).every((r: Any) => r.ids.length >= 1 && r.ids.length <= 4)).toBe(true);
      expect(issueCodes(doc(m))).toEqual([]);
      // lines: ids in order, widths fill the line at any canvas width
      for (const px of [500, 600, 760, 908, 1200]) {
        for (const r of rows) {
          const lines = rowLines(r, px);
          expect(lines.flatMap((l: Any) => l.ids)).toEqual(r.ids);
          for (const l of lines) expect(l.px.reduce((a: number, b: number) => a + b, 0) + 16 * (l.px.length - 1)).toBeCloseTo(px, 0);
        }
      }
    });
  }
  it("moves and resizes keep the invariants", () => {
    for (let seed = 200; seed < 260; seed++) {
      const r = rng(seed);
      let rows = layoutRows(gen(seed).plain) as Any[];
      const all = rows.flatMap((x) => x.ids);
      for (let step = 0; step < 8; step++) {
        const id = all[Math.floor(r() * all.length)]!;
        rows = r() < 0.5
          ? moveWidget(rows, id, r() < 0.5 ? { newRow: Math.floor(r() * (rows.length + 1)) } : { row: Math.floor(r() * rows.length) })
          : resizeWidget(rows, id, { dw: Math.floor(r() * 7) - 3, dh: Math.floor(r() * 5) - 2 });
        expect(rows.flatMap((x: Any) => x.ids).sort()).toEqual([...all].sort());
        for (const x of rows) {
          expect(x.ids.length).toBeGreaterThan(0);
          expect(x.ids.length).toBeLessThanOrEqual(4);
          expect(x.w.reduce((a: number, b: number) => a + b, 0)).toBe(12);
        }
      }
    }
  });
});
