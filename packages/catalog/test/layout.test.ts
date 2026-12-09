import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalog, componentNames, layoutRules, rowRules, validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, STAGE_FILTER, clone, mutate, withWidgets } from "./helpers.js";

const errorsOf = (doc: unknown): ValidationIssue[] => {
  const r = validateDashboard(doc);
  return r.ok ? [] : r.errors;
};

describe("layout constants", () => {
  it("values, tokens and frozen", () => {
    expect(layoutRules).toMatchObject({ columns: 12, rowUnitPx: 72, gutterPx: 16, widgetPaddingPx: 20, maxRows: 200, maxWidgets: 24 });
    const tokens = JSON.parse(readFileSync(new URL("../tokens/export/dimension.json", import.meta.url), "utf8")).dimension;
    expect(layoutRules.columns).toBe(tokens["layout-columns"].$value);
    expect(`${layoutRules.rowUnitPx}px`).toBe(tokens["layout-row-unit"].$value);
    expect(`${layoutRules.gutterPx}px`).toBe(tokens["layout-gutter"].$value);
    expect(`${layoutRules.widgetPaddingPx}px`).toBe(tokens["layout-widget-padding"].$value);
    expect(Object.isFrozen(layoutRules)).toBe(true);
    expect(Object.isFrozen(layoutRules.pairings)).toBe(true);
    expect(layoutRules.pairings.find((p) => p.name === "filter-above-targets")?.description).toBeTruthy();
  });
});

describe("grid bounds", () => {
  it("right edge", () => {
    expect(errorsOf(mutate(["/widgets/1/layout/col", 4]))).toMatchObject([
      { code: "layout_out_of_bounds", path: "/widgets/1/layout", expected: 12, received: 13, widgetIndex: 1, widgetId: "leads-per-month" },
    ]);
  });
  it("exactly at the edge", () => {
    expect(validateDashboard(mutate(["/widgets/1/layout/col", 3])).ok).toBe(true);
  });
  it("bottom edge", () => {
    const doc = mutate(["/widgets/3/layout/row", 199], ["/widgets/3/layout/h", 4]);
    expect(errorsOf(doc)).toContainEqual(expect.objectContaining({ code: "layout_out_of_bounds", path: "/widgets/3/layout", expected: 200, received: 203 }));
  });
});

describe("grid bounds, widget level", () => {
  it("exactly at the bottom edge (row + h = 200) is ok", () => {
    expect(validateDashboard(mutate(["/widgets/3/layout/row", 196])).ok).toBe(true);
  });
  it("validateWidget checks bounds without others, at /layout", () => {
    const w = { ...clone(EXAMPLE.widgets[0]!), layout: { col: 10, row: 0, w: 3, h: 2 } };
    const r = validateWidget(w);
    expect(r.ok ? [] : r.errors).toMatchObject([{ code: "layout_out_of_bounds", path: "/layout", expected: 12, received: 13 }]);
  });
  it("validateWidget checks pairing against others, at /layout/row", () => {
    const r = validateWidget({ ...clone(STAGE_FILTER), layout: { col: 0, row: 8, w: 3, h: 1 } } as never, { others: clone(EXAMPLE.widgets) });
    const errors = r.ok ? [] : r.errors;
    expect(errors).toContainEqual(expect.objectContaining({ code: "pairing", path: "/layout/row", expected: 0, received: 8 }));
    for (const e of errors) expect(e).not.toHaveProperty("widgetIndex");
  });
});

describe("size limits of every component", () => {
  // a valid widget of each component at the given layout
  const widgetOf = (name: (typeof componentNames)[number], layout: object) => {
    const n = [{ agg: "count", alias: "n" }];
    const q = (measures: unknown[], dimensions: unknown[]) => ({ source: "crm", table: "leads", measures, dimensions, filters: [], orderBy: [], limit: 50 });
    const by = {
      KpiCard: [{ title: "K" }, q(n, [])],
      LineChart: [{}, q(n, [{ field: "created_at", bucket: "month", alias: "month" }])],
      BarChart: [{}, q(n, [{ field: "stage", alias: "stage" }])],
      DataTable: [{ columns: [{ field: "name", label: "Name", type: "text", priority: 1 }] }, q([], [{ field: "name", alias: "name" }])],
      Filter: [{ label: "Stage", control: "select" }, q([], [{ field: "stage", alias: "stage" }])],
    }[name];
    return { id: `w-${name.toLowerCase()}`, component: name, props: by[0], query: by[1], layout, confidence: 0.5 } as never;
  };
  const issues = (w: never) => {
    const r = validateWidget(w);
    return r.ok ? [] : r.errors;
  };
  // a Filter's bounds are the catalog's; a row widget's are the row bounds (a stored table up to 12 high)
  const bounds = (name: (typeof componentNames)[number]) =>
    name === "Filter"
      ? catalog.Filter.size
      : { min: { w: rowRules.minW[name], h: rowRules.minH[name] }, max: { w: 12, h: name === "DataTable" ? 12 : rowRules.maxH } };
  it.each(componentNames)("%s: minimum and maximum pass, one step outside fails", (name) => {
    const { min, max } = bounds(name);
    const at = (w: number, h: number) => widgetOf(name, { col: 0, row: 0, w, h });
    expect(issues(at(min.w, min.h)), "min").toEqual([]);
    expect(issues(at(max.w, max.h)), "max").toEqual([]);
    expect(issues(at(min.w - 1, min.h))).toContainEqual(
      expect.objectContaining({ code: "layout_too_small", path: "/layout", expected: { minW: min.w, minH: min.h }, received: { w: min.w - 1, h: min.h } }),
    );
    if (min.h > 1) expect(issues(at(min.w, min.h - 1))).toContainEqual(expect.objectContaining({ code: "layout_too_small", path: "/layout" }));
    if (max.w < 12) expect(issues(at(max.w + 1, max.h))).toContainEqual(expect.objectContaining({ code: "layout_too_large", path: "/layout" }));
    expect(issues(at(max.w, max.h + 1))).toContainEqual(
      expect.objectContaining({ code: "layout_too_large", path: "/layout", expected: { maxW: max.w, maxH: max.h }, received: { w: max.w, h: max.h + 1 } }),
    );
  });
});

describe("sizes", () => {
  it("too narrow", () => {
    expect(errorsOf(mutate(["/widgets/0/layout/w", 1]))).toMatchObject([
      { code: "layout_too_small", path: "/widgets/0/layout", expected: { minW: 2, minH: 2 }, received: { w: 1, h: 2 } },
    ]);
  });
  it("too large", () => {
    expect(errorsOf(mutate(["/widgets/0/layout/h", 9]))).toContainEqual(
      expect.objectContaining({ code: "layout_too_large", path: "/widgets/0/layout", expected: { maxW: 12, maxH: 8 }, received: { w: 3, h: 9 } }),
    );
    // a KPI card as high as a chart beside it
    expect(errorsOf(mutate(["/widgets/0/layout/h", 4])).filter((e) => e.code.startsWith("layout_too"))).toEqual([]);
  });
  it("both", () => {
    const codes = errorsOf(mutate(["/widgets/0/layout", { col: 0, row: 0, w: 1, h: 9 }])).map((e) => e.code);
    expect(codes).toContain("layout_too_small");
    expect(codes).toContain("layout_too_large");
  });
  it("a LineChart with several measures needs four rows (the small size draws one series)", () => {
    const line = EXAMPLE.widgets.findIndex((w) => w.component === "LineChart");
    const q = (EXAMPLE.widgets[line] as { query: { measures: { alias: string }[] } }).query;
    const second = { ...clone(q.measures[0]!), alias: "second" };
    const at = (h: number, measures: unknown[]) => errorsOf(mutate([`/widgets/${line}/query/measures`, measures], [`/widgets/${line}/layout`, { col: 0, row: 0, w: 6, h }]));
    const small = at(3, [q.measures[0], second]).filter((e) => e.code === "layout_too_small");
    expect(small).toEqual([expect.objectContaining({ path: `/widgets/${line}/layout`, expected: { minW: 3, minH: 4 }, received: { w: 6, h: 3 } })]);
    expect(at(4, [q.measures[0], second]).filter((e) => e.code === "layout_too_small")).toEqual([]);
    expect(at(3, [q.measures[0]]).filter((e) => e.code === "layout_too_small")).toEqual([]);
  });
  it("filters at the limits", () => {
    const f = (layout: object) => ({ ...clone(STAGE_FILTER), layout, props: { label: "S", control: "select", targets: ["recent-leads"] } });
    for (const layout of [{ col: 0, row: 3, w: 2, h: 1 }]) {
      const r = validateDashboard(withWidgets(f(layout)));
      expect(r.ok, JSON.stringify(r)).toBe(true);
    }
    const big = withWidgets({ ...f({ col: 6, row: 8, w: 6, h: 2 }), props: { label: "S", control: "select" } });
    expect((validateDashboard(big) as { errors: ValidationIssue[] }).errors.filter((e) => e.code.startsWith("layout_"))).toEqual([]);
  });
});

describe("overlap", () => {
  const overlapping = { col: 0, row: 3, w: 6, h: 3 };
  it("reports the later widget", () => {
    expect(errorsOf(mutate(["/widgets/2/layout", overlapping]))).toMatchObject([
      { code: "layout_overlap", path: "/widgets/2/layout", received: { overlapsWith: "leads-per-month" } },
    ]);
  });
  it("edge contact is fine", () => {
    expect(errorsOf(EXAMPLE).some((e) => e.code === "layout_overlap")).toBe(false);
  });
  it("one issue per earlier widget", () => {
    const doc = mutate(["/widgets/2/layout", { col: 0, row: 0, w: 4, h: 4 }]);
    const ov = errorsOf(doc).filter((e) => e.code === "layout_overlap");
    expect(ov.map((e) => (e.received as { overlapsWith: string }).overlapsWith)).toEqual(["leads-total", "leads-per-month"]);
    expect(new Set(ov.map((e) => e.path))).toEqual(new Set(["/widgets/2/layout"]));
  });
});

describe("pairings", () => {
  it("filter below its targets", () => {
    expect(errorsOf(withWidgets(STAGE_FILTER))).toMatchObject([
      { code: "pairing", path: "/widgets/4/layout/row", expected: 0, received: 8 },
    ]);
  });
  it("filter above its targets", () => {
    const doc = withWidgets({ ...STAGE_FILTER, layout: { col: 0, row: 0, w: 3, h: 1 } });
    doc.widgets[0]!.layout = { col: 0, row: 1, w: 3, h: 2 };
    expect(validateDashboard(doc).ok).toBe(true);
  });
  it("explicit targets limit the comparison", () => {
    const base = { ...STAGE_FILTER, layout: { col: 0, row: 3, w: 3, h: 1 } };
    const explicit = { ...base, props: { ...base.props, targets: ["recent-leads"] } };
    expect(validateDashboard(withWidgets(explicit)).ok).toBe(true);
    expect(errorsOf(withWidgets(base))).toMatchObject([{ code: "pairing", path: "/widgets/4/layout/row", expected: 0, received: 3 }]);
  });
});

describe("positions: order (a model answer)", () => {
  it("an overlap and a position outside the grid are no issue; sizes still are", () => {
    const overlap = mutate(["/widgets/2/layout", { col: 0, row: 3, w: 6, h: 3 }]);
    expect(validateDashboard(overlap, { positions: "order" }).ok).toBe(true);
    expect(errorsOf(overlap).map((e) => e.code)).toContain("layout_overlap");
    expect(validateDashboard(mutate(["/widgets/1/layout/col", 4]), { positions: "order" }).ok).toBe(true);
    const big = validateDashboard(mutate(["/widgets/0/layout/h", 9]), { positions: "order" });
    expect(big.ok ? [] : big.errors.map((e) => e.code)).toContain("layout_too_large");
    expect(validateDashboard(mutate(["/widgets/0/layout/h", 9]), { positions: "grid" }).ok).toBe(false);
  });
  it("validateWidget takes it too", () => {
    const w = { ...clone(EXAMPLE.widgets[0]!), layout: { col: 10, row: 0, w: 3, h: 2 } };
    expect(validateWidget(w, { others: clone(EXAMPLE.widgets).slice(1), positions: "order" }).ok).toBe(true);
  });
});
