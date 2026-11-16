import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { compareNatural, naturalSort } from "../src/canvas/value-order.js";
import { barChartModel } from "../src/canvas/data-widgets.js";
import { choicesOf, type FilterWidget } from "../src/canvas/filter-bar.js";
import type { RunResult } from "../src/types.js";

const order = (values: unknown[], col: Parameters<typeof naturalSort>[2], dir: "asc" | "desc" = "asc") => naturalSort(values, (v) => v, col, dir);

describe("the natural order of a column's values", () => {
  it("an enum column follows its enum order, not the alphabet; a label the enum lacks goes after", () => {
    const col = { type: "text", enumOrder: ["new", "qualified", "won", "lost"] };
    expect(order(["lost", "new", "won", "qualified"], col)).toEqual(["new", "qualified", "won", "lost"]);
    expect(order(["lost", "zzz", "new", "aaa"], col)).toEqual(["new", "lost", "aaa", "zzz"]);
  });
  it("text is alphabetical, numbers inside it by size, case ignored", () => {
    expect(order(["Pro", "enterprise", "Free", "plan 10", "plan 9"], { type: "text" })).toEqual(["enterprise", "Free", "plan 9", "plan 10", "Pro"]);
  });
  it("numbers by size, also as text", () => {
    expect(order([10, 9, 100, 2], { type: "number" })).toEqual([2, 9, 10, 100]);
    expect(order(["10", "9", "2"], { type: "number" })).toEqual(["2", "9", "10"]);
  });
  it("dates and timestamps in time", () => {
    expect(order(["2026-01-02", "2025-12-31", "2026-01-01"], { type: "date" })).toEqual(["2025-12-31", "2026-01-01", "2026-01-02"]);
    expect(order(["2026-01-01T10:00:00.000Z", "2026-01-01T02:00:00.000Z"], { type: "timestamp" })).toEqual(["2026-01-01T02:00:00.000Z", "2026-01-01T10:00:00.000Z"]);
  });
  it("booleans false then true", () => {
    expect(order([true, false, "true", "false"], { type: "boolean" })).toEqual([false, "false", true, "true"]);
  });
  it("descending reverses it, and an empty value is last either way", () => {
    expect(order(["b", null, "a", ""], { type: "text" })).toEqual(["a", "b", null, ""]);
    expect(order(["b", null, "a", ""], { type: "text" }, "desc")).toEqual(["b", "a", null, ""]);
    expect(compareNatural({ type: "text", enumOrder: [] })("a", "b")).toBeLessThan(0); // an empty enum list is not an enum
  });
});

const bar = (over: Record<string, unknown> = {}, orderBy: object[] = []) =>
  ({ id: "b", component: "BarChart", props: { categoryOrder: "natural", ...over }, query: { source: "s", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy, limit: 50 } }) as unknown as Widget;
const run = (stages: (string | null)[], enumOrder?: string[]): RunResult =>
  ({ columns: [{ alias: "stage", kind: "dimension", type: "text", ...(enumOrder && { enumOrder }) }, { alias: "n", kind: "measure", type: "number" }], rows: stages.map((stage, i) => ({ stage, n: 10 - i })), rowCount: stages.length, truncated: false, durationMs: 1, sql: "", params: [] }) as unknown as RunResult;
const cats = (w: Widget, r: RunResult) => (barChartModel(w as never, r).rows as { category: string }[]).map((x) => x.category);

describe("a bar chart's Natural order", () => {
  const enumOrder = ["new", "qualified", "won", "lost"];
  it("an enum category reads in its enum order, whatever order the rows came in", () => {
    expect(cats(bar(), run(["lost", "won", "new", "qualified"], enumOrder))).toEqual(["new", "qualified", "won", "lost"]);
  });
  it("a text category reads A to Z", () => {
    expect(cats(bar(), run(["Pro", "Free", "Enterprise"]))).toEqual(["Enterprise", "Free", "Pro"]);
  });
  it("an orderBy on the category descending reverses it; the empty category stays last", () => {
    expect(cats(bar({}, [{ by: "stage", dir: "desc" }]), run(["lost", "won", null, "new"], enumOrder))).toEqual(["lost", "won", "new", "(No stage)"]);
  });
  it("sorted by the measure it keeps the order of the rows", () => {
    expect(cats(bar({}, [{ by: "n", dir: "asc" }]), run(["lost", "won", "new"], enumOrder))).toEqual(["lost", "won", "new"]);
  });
  it("is not applied to the default largest-first chart", () => {
    expect(cats(bar({ categoryOrder: "value_desc" }), run(["lost", "won", "new"], enumOrder))).toEqual(["lost", "won", "new"]);
  });
});

describe("a filter's list", () => {
  const f = { id: "f", component: "Filter", props: { label: "Stage", control: "select" }, query: { source: "s", table: "t", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 } } as unknown as FilterWidget;
  const state = (r: RunResult) => ({ status: "ready", result: r }) as never;
  const names = (r: RunResult) => choicesOf(f, state(r))!.map((c) => c.label);
  it("lists an enum column in its enum order, the empty value last", () => {
    expect(names(run(["lost", "new", null, "won", "qualified"], ["new", "qualified", "won", "lost"]))).toEqual(["new", "qualified", "won", "lost", "(No stage)"]);
  });
  it("lists a text column A to Z", () => {
    expect(names(run(["Pro", "enterprise", "Free"]))).toEqual(["enterprise", "Free", "Pro"]);
  });
  it("lists numbers by size", () => {
    const r = run(["10", "9", "100"]);
    r.columns[0]!.type = "number";
    expect(names(r)).toEqual(["9", "10", "100"]);
  });
});
