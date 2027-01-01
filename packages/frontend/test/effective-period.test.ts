import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { withAppliedPeriod } from "../src/canvas/effective.js";
import { kpiCompare, kpiShort, kpiValue } from "../src/canvas/money.js";
import type { RunResult } from "../src/types.js";

const kpi = (dimensions: object[] = [], filters: object[] = []) =>
  ({ id: "k", component: "KpiCard", props: { title: "T" }, query: { source: "s", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions, filters, orderBy: [], limit: 12 } }) as unknown as Extract<Widget, { component: "KpiCard" }>;
const result = (rows: object[], extra: Partial<RunResult> = {}): RunResult =>
  ({ columns: [{ alias: "n", kind: "measure", type: "number" }, ...(rows.some((r) => "m" in r) ? [{ alias: "m", kind: "dimension", type: "timestamp" }] : [])], rows, rowCount: rows.length, truncated: false, durationMs: 1, sql: "", params: [], ...extra }) as unknown as RunResult;
const applied = (period?: { field: string; from: string; to: string }) => ({ filterId: "f", field: "created_at", text: "x", ...(period && { period }) });

describe("the widget as the run saw it", () => {
  const w = kpi([], [{ field: "stage", op: "eq", value: "won" }, { field: "created_at", op: "between", value: ["2025-10-01", "2025-12-31"] }]) as unknown as Widget;
  it("the applied period replaces the stored one, in place; the stored widget is not touched", () => {
    const r = result([{ n: 1 }], { dashboardFilters: { applied: [applied({ field: "created_at", from: "2026-03-01", to: "2026-03-31" })], skipped: [] } });
    const shown = withAppliedPeriod(w, r);
    expect(shown.query.filters).toEqual([{ field: "stage", op: "eq", value: "won" }, { field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] }]);
    expect((w.query.filters[1] as { value: string[] }).value).toEqual(["2025-10-01", "2025-12-31"]);
  });
  it("no applied period, no result, or a filter that replaced nothing: the widget itself", () => {
    expect(withAppliedPeriod(w, undefined)).toBe(w);
    expect(withAppliedPeriod(w, result([{ n: 1 }]))).toBe(w);
    expect(withAppliedPeriod(w, result([{ n: 1 }], { dashboardFilters: { applied: [applied()], skipped: [] } }))).toBe(w);
  });
  it("both bounds of a stored period are replaced", () => {
    const two = kpi([], [{ field: "created_at", op: "gte", value: "2025-10-01" }, { field: "created_at", op: "lt", value: "2026-01-01" }]) as unknown as Widget;
    const r = result([{ n: 1 }], { dashboardFilters: { applied: [applied({ field: "created_at", from: "2026-03-01", to: "2026-03-31" })], skipped: [] } });
    expect(withAppliedPeriod(two, r).query.filters).toEqual([{ field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] }]);
  });
  it("a widget with no period gets the range as one", () => {
    const bare = kpi() as unknown as Widget;
    const r = result([{ n: 1 }], { dashboardFilters: { applied: [applied({ field: "created_at", from: "2026-03-01", to: "2026-03-31" })], skipped: [] } });
    expect(withAppliedPeriod(bare, r).query.filters).toEqual([{ field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] }]);
  });
});

describe("a joined widget", () => {
  it("the applied period replaces the base table's between, never a condition on a joined table", () => {
    const joined = { ...(kpi([], [{ field: "created_at", table: "customers", op: "between", value: ["2025-10-01", "2025-12-31"] }, { field: "created_at", op: "between", value: ["2025-01-01", "2025-03-31"] }]) as object) } as unknown as Widget;
    const r = result([{ n: 1 }], { dashboardFilters: { applied: [applied({ field: "created_at", from: "2026-03-01", to: "2026-03-31" })], skipped: [] } });
    expect(withAppliedPeriod(joined, r).query.filters).toEqual([
      { field: "created_at", table: "customers", op: "between", value: ["2025-10-01", "2025-12-31"] },
      { field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] },
    ]);
    const onlyJoined = kpi([], [{ field: "created_at", table: "customers", op: "between", value: ["2025-10-01", "2025-12-31"] }]) as unknown as Widget;
    expect(withAppliedPeriod(onlyJoined, r).query.filters).toEqual([
      { field: "created_at", table: "customers", op: "between", value: ["2025-10-01", "2025-12-31"] },
      { field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] },
    ]);
  });
});

describe("what a KPI card compares", () => {
  const monthly = kpi([{ field: "created_at", alias: "m", bucket: "month" }]);
  const buckets = [{ m: "2026-01-01", n: 5 }, { m: "2026-02-01", n: 8 }, { m: "2026-03-01", n: 6 }];
  it("without a range: the last bucket against the one before; a card with no bucket compares nothing", () => {
    expect(kpiCompare(monthly, result(buckets), [5, 8, 6])).toEqual({ current: 6, previous: 8 });
    expect(kpiCompare(kpi(), result([{ n: 9 }]), [9])).toEqual({ current: 9, previous: undefined });
  });
  it("under a range, a card with no bucket: its row against the previous period", () => {
    expect(kpiCompare(kpi(), result([{ n: 9 }], { comparison: { previous: { from: "a", to: "b", value: 6 } } }), [9])).toEqual({ current: 9, previous: 6 });
  });
  it("under a range, a bucketed card: the total over the range against the previous period, not the last bucket", () => {
    const r = result(buckets, { comparison: { previous: { from: "a", to: "b", value: 10 }, total: 19 } });
    expect(kpiCompare(monthly, r, [5, 8, 6])).toEqual({ current: 19, previous: 10 });
    expect(kpiValue(monthly, r).value).toBe("19");
    expect(kpiValue(monthly, result(buckets)).value).toBe("6"); // without a range: the last bucket
  });
  it("no previous value: nothing to compare with, the value stays", () => {
    expect(kpiCompare(kpi(), result([{ n: 9 }], { comparison: { previous: { from: "a", to: "b", value: null } } }), [9])).toEqual({ current: 9, previous: undefined });
  });
  it("a bucketed card whose total could not be read keeps its last bucket and compares nothing (the previous would be a different measure)", () => {
    const r = result(buckets, { comparison: { previous: { from: "a", to: "b", value: 10 }, total: null } });
    expect(kpiCompare(monthly, r, [5, 8, 6])).toEqual({ current: 6, previous: undefined });
    expect(kpiValue(monthly, r).value).toBe("6");
  });
  it("nothing in either period (0 against 0) is nothing to compare, not a change of 0; 0 against something is a change", () => {
    expect(kpiCompare(kpi(), result([{ n: 0 }], { comparison: { previous: { from: "a", to: "b", value: 0 } } }), [0])).toEqual({ current: 0, previous: undefined });
    expect(kpiCompare(kpi(), result([{ n: 5 }], { comparison: { previous: { from: "a", to: "b", value: 0 } } }), [5])).toEqual({ current: 5, previous: 0 }); // from nothing: the designer's previous-of-0 rule
    expect(kpiCompare(kpi(), result([{ n: 0 }], { comparison: { previous: { from: "a", to: "b", value: 7 } } }), [0])).toEqual({ current: 0, previous: 7 });
  });
  it("a zero total is a number: it is used", () => {
    expect(kpiCompare(monthly, result(buckets, { comparison: { previous: { from: "a", to: "b", value: 4 }, total: 0 } }), [5, 8, 6])).toEqual({ current: 0, previous: 4 });
  });
});

describe("the short form of a KPI value (a card too narrow for the full text)", () => {
  const money = (props: object) => ({ ...kpi(), props: { title: "T", ...props } }) as unknown as Extract<Widget, { component: "KpiCard" }>;
  it("is abbreviated with the currency of the source: $184.3K, 1.3M", () => {
    expect(kpiShort(money({ format: "currency" }), result([{ n: 184260 }], { currency: "USD" }))).toBe("$184.3K");
    expect(kpiShort(money({ format: "number" }), result([{ n: 1344500 }]))).toBe("1.3M");
    expect(kpiShort(money({ format: "currency", unit: "kr" }), result([{ n: 184260 }]))).toBe("kr 184.3K");
  });
  it("has none for a percent or a value under 1,000", () => {
    expect(kpiShort(money({ format: "percent" }), result([{ n: 12345 }]))).toBeUndefined();
    expect(kpiShort(money({ format: "currency" }), result([{ n: 999 }], { currency: "USD" }))).toBeUndefined();
  });
});
