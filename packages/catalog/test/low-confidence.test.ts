import { describe, expect, it } from "vitest";
import { LOW_CONFIDENCE, directionLines, shownAssumptions, validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, SCHEMA, STAGE_FILTER, clone, mutate, withWidgets } from "./helpers.js";

const codes = (r: ReturnType<typeof validateDashboard>): ValidationIssue[] => (r.ok ? [] : r.errors);
const low = (confidence: number, assumptions?: unknown) => mutate(["/widgets/0/confidence", confidence], ["/widgets/0/assumptions", assumptions]);

describe("a low-confidence widget carries a reason (model output only)", () => {
  it("the threshold is one exported constant, 0.6", () => {
    expect(LOW_CONFIDENCE).toBe(0.6);
  });
  it("0.4 without assumptions is invalid with the one code at the assumptions path", () => {
    for (const a of [undefined, []]) {
      const errs = codes(validateDashboard(low(0.4, a), { schema: SCHEMA, requireReason: true }));
      expect(errs).toHaveLength(1);
      expect(errs[0]).toMatchObject({ code: "missing_assumptions", path: "/widgets/0/assumptions", widgetIndex: 0, expected: "1 to 6 assumptions" });
      expect(errs[0]!.message).toContain("Add 1 to 6 short assumptions");
    }
  });
  it("the boundary: 0.6 needs no reason, 0.59 with one is valid", () => {
    expect(validateDashboard(low(0.6), { schema: SCHEMA, requireReason: true }).ok).toBe(true);
    expect(validateDashboard(low(0.59, ["Unsure which period."]), { schema: SCHEMA, requireReason: true }).ok).toBe(true);
    expect(codes(validateDashboard(low(0.59), { schema: SCHEMA, requireReason: true }))).toHaveLength(1);
  });
  it("a Filter is exempt", () => {
    const doc = withWidgets({ ...clone(STAGE_FILTER), confidence: 0.3, layout: { col: 0, row: 0, w: 3, h: 1 } });
    doc.widgets[0]!.layout = { col: 0, row: 1, w: 3, h: 2 };
    expect(validateDashboard(doc, { schema: SCHEMA, requireReason: true }).ok).toBe(true);
  });
  it("validateWidget checks the single widget at /assumptions", () => {
    const w = { ...clone(EXAMPLE.widgets[0]!), confidence: 0.2 } as Record<string, unknown>;
    delete w["assumptions"];
    const r = validateWidget(w, { schema: SCHEMA, requireReason: true });
    expect(r.ok).toBe(false);
    expect(r.ok ? [] : r.errors).toMatchObject([{ code: "missing_assumptions", path: "/assumptions" }]);
  });
  it("without the option nothing changes: a stored-style widget stays valid", () => {
    expect(validateDashboard(low(0.1), { schema: SCHEMA }).ok).toBe(true);
    expect(validateWidget({ ...clone(EXAMPLE.widgets[0]!), confidence: 0.1 }, { schema: SCHEMA }).ok).toBe(true);
  });
});

describe("directionLines and shownAssumptions", () => {
  const kpi = (polarity?: string) => ({ component: "KpiCard", props: { title: "T", ...(polarity ? { polarity } : {}) }, query: { filters: [] } }) as unknown as { component: "KpiCard"; props: never; query: never };
  const NEUTRAL = "Direction unclear: a rise is not marked as good or bad";
  it("a KpiCard has one line for each direction, neutral when unset", () => {
    expect(directionLines(kpi("higher_is_better"))).toEqual(["Higher is better"]);
    expect(directionLines(kpi("lower_is_better"))).toEqual(["Lower is better"]);
    expect(directionLines(kpi("neutral"))).toEqual([NEUTRAL]);
    expect(directionLines(kpi())).toEqual([NEUTRAL]);
  });
  it("a DataTable has one line per delta column, with its label, in order", () => {
    const columns = [
      { field: "a", label: "A", type: "text", priority: 1 },
      { field: "n", label: "Total vs average", type: "delta", priority: 1, previous: "p", polarity: "higher_is_better" },
      { field: "r", label: "Rate", type: "delta", priority: 1, previous: "p" },
    ];
    expect(directionLines({ component: "DataTable", props: { title: "T", columns } } as never)).toEqual(["Total vs average: Higher is better", `Rate: ${NEUTRAL}`]);
  });
  it("other components have none", () => {
    for (const component of ["BarChart", "LineChart", "Filter"]) expect(directionLines({ component, props: {} } as never)).toEqual([]);
  });
  it("the legacy sentence is hidden on a KpiCard and DataTable only, other notes stay, generated lines come last", () => {
    const legacy = "Direction unclear: a rise is not marked as good or bad.";
    expect(shownAssumptions({ ...kpi("higher_is_better"), assumptions: ["Counts leads.", legacy] })).toEqual(["Counts leads.", "Higher is better"]);
    expect(shownAssumptions({ ...kpi("neutral"), assumptions: [` ${legacy.slice(0, -1)} `] })).toEqual([NEUTRAL]);
    expect(shownAssumptions({ ...kpi("neutral"), assumptions: ["Direction unclear: a gap is not good or bad."] })).toEqual(["Direction unclear: a gap is not good or bad.", NEUTRAL]);
    expect(shownAssumptions({ component: "BarChart", props: {}, query: { filters: [] }, assumptions: [legacy] } as never)).toEqual([legacy]);
  });
});
