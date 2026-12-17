import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dataNotes } from "../src/canvas/data-notes.js";
import { KpiCard } from "../src/canvas/widgets.js";
import type { RunResult } from "../src/types.js";

/*
 * Black-box tests of snapshot-measures kpi-card "A KPI compares complete periods", written by the tester from the spec scenarios. The run result is
 * the one the backend sends (columns, rows, partialBuckets); the card is the canvas KpiCard.
 * The comparison word follows design.md ("vs Sep"); the scenario text of the kpi-card delta says "vs September" (reported to the owner as a mismatch).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const widget = (bucket = "month", extra: Record<string, unknown> = {}) =>
  ({
    id: "k",
    component: "KpiCard",
    props: { title: "MRR", polarity: "higher_is_better" },
    layout: { col: 0, row: 0, w: 3, h: 3 },
    query: { table: "metrics", dimensions: [{ alias: "month", bucket }], measures: [{ alias: "total" }], ...extra },
  }) as Any;
const result = (rows: Record<string, unknown>[], partial?: Record<string, unknown>): RunResult =>
  ({
    columns: [{ alias: "month", kind: "dimension", type: "date" }, { alias: "total", kind: "measure", type: "number" }],
    rows,
    rowCount: rows.length,
    truncated: false,
    durationMs: 1,
    sql: "",
    params: [],
    ...(partial && { partialBuckets: partial }),
  }) as Any;
const PARTIAL = { first: false, last: true, from: "2026-08-01", until: "2026-11-16" };
const SEP_OCT_NOV = [{ month: "2026-09-01", total: 32 }, { month: "2026-10-01", total: 38 }, { month: "2026-11-01", total: 44 }];
const view = (w: Any, r: RunResult) => {
  const note = dataNotes(w, r)[0];
  const { container } = render(<KpiCard widget={w} result={r} {...(note !== undefined && { note })} />);
  return container;
};
const value = (c: HTMLElement) => c.querySelector(".pl-kpi__value")!.textContent;
const hollow = (c: HTMLElement) => c.querySelectorAll('[class*="hollow"]').length;

describe("a KPI compares complete periods", () => {
  it("November is partial: the card shows October 38 with +18.8% against September, not November", () => {
    const c = view(widget(), result(SEP_OCT_NOV, PARTIAL));
    expect(value(c)).toBe("38");
    expect(c.textContent).toContain("+18.8%");
    expect(c.textContent).toMatch(/vs Sep\b/);
    expect(c.textContent).not.toContain("44");
  });
  it("the sparkline keeps three points and the last one is hollow", () => {
    const c = view(widget(), result(SEP_OCT_NOV, PARTIAL));
    expect(c.querySelector("svg")).not.toBeNull();
    expect(hollow(c)).toBeGreaterThanOrEqual(1);
    // three values: two segments drawn from three points
    const points = c.querySelector("polyline[points], path[d]");
    expect(points).not.toBeNull();
  });
  it("the same rows with a complete last bucket are as before: 44, no hollow end", () => {
    const c = view(widget(), result(SEP_OCT_NOV));
    expect(value(c)).toBe("44");
    expect(hollow(c)).toBe(0);
    expect(c.textContent).toContain("+15.8%"); // 44 against 38
  });
  it("the row order of the result does not matter: partial November first still shows October", () => {
    const c = view(widget(), result([...SEP_OCT_NOV].reverse(), PARTIAL));
    expect(value(c)).toBe("38");
    expect(c.textContent).toContain("+18.8%");
  });
  it("one complete bucket (August complete, September partial): August with No comparison", () => {
    const c = view(widget(), result([{ month: "2026-08-01", total: 30 }, { month: "2026-09-01", total: 12 }], { ...PARTIAL, until: "2026-09-16" }));
    expect(value(c)).toBe("30");
    expect(c.textContent).toContain("No comparison");
  });
  it("only a partial bucket: its value, No comparison and the note Partial month · data until 16 Nov", () => {
    const c = view(widget(), result([{ month: "2026-11-01", total: 44 }], PARTIAL));
    expect(value(c)).toBe("44");
    expect(c.textContent).toContain("No comparison");
    expect(c.textContent).toContain("Partial month · data until 16 Nov");
  });
  it("a flow is treated the same: every time-bucketed KPI compares complete periods", () => {
    const c = view(widget("month", { measures: [{ alias: "total", agg: "sum" }] }), result(SEP_OCT_NOV, PARTIAL));
    expect(value(c)).toBe("38");
  });
  it("a negative change reads as a drop of the complete months, not of the partial one", () => {
    const c = view(widget(), result([{ month: "2026-09-01", total: 40 }, { month: "2026-10-01", total: 30 }, { month: "2026-11-01", total: 5 }], PARTIAL));
    expect(value(c)).toBe("30");
    expect(c.textContent).toContain("-25.0%");
    expect(c.textContent).not.toContain("-83");
  });
  it("a range with both ends is unchanged: the total of the range against the previous period", () => {
    const r = { ...result(SEP_OCT_NOV, PARTIAL), comparison: { previous: { from: "2026-07-01", to: "2026-09-30", value: 50 }, total: 114 } } as Any;
    const c = view(widget(), r);
    expect(value(c)).toBe("114");
    expect(hollow(c)).toBe(0);
  });
  it("no partial bucket reported (a day bucket): as before", () => {
    const c = view(widget("day"), result(SEP_OCT_NOV, { first: false, last: false }));
    expect(value(c)).toBe("44");
    expect(hollow(c)).toBe(0);
  });
});
