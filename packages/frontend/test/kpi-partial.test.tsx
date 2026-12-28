import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dataNotes } from "../src/canvas/data-notes.js";
import { KpiCard } from "../src/canvas/widgets.js";
import type { RunResult } from "../src/types.js";

const widget = {
  id: "k",
  component: "KpiCard",
  props: { title: "MRR", polarity: "higher_is_better" },
  layout: { col: 0, row: 0, w: 3, h: 3 },
  query: { table: "metrics", dimensions: [{ alias: "month", bucket: "month" }], measures: [{ alias: "total" }] },
} as never;

const result = (rows: Record<string, unknown>[], partial = true): RunResult => ({
  columns: [{ alias: "month", kind: "dimension", type: "date" }, { alias: "total", kind: "measure", type: "number" }],
  rows,
  rowCount: rows.length,
  truncated: false,
  durationMs: 1,
  sql: "",
  params: [],
  ...(partial && { partialBuckets: { first: false, last: true, from: "2026-08-01", until: "2026-11-16" } }),
});

const SEP_OCT_NOV = [{ month: "2026-09-01", total: 32 }, { month: "2026-10-01", total: 38 }, { month: "2026-11-01", total: 44 }];

describe("a KPI with a partial last bucket", () => {
  it("shows the last complete month and its change to the one before, the sparkline keeps three points, the last hollow", () => {
    const r = result(SEP_OCT_NOV);
    const { container } = render(<KpiCard widget={widget} result={r} />);
    expect(container.querySelector(".pl-kpi__value")!.textContent).toBe("38");
    expect(container.textContent).toContain("+18.8%");
    expect(container.textContent).toContain("vs Sep");
    expect(container.querySelector(".pl-spark__dot--hollow")).not.toBeNull();
    expect(container.querySelector(".pl-spark__line--partial")!.getAttribute("points")).toBeTruthy();
    expect(dataNotes(widget, r)).toEqual([]);
  });
  it("one complete bucket: its value, no comparison", () => {
    const { container } = render(<KpiCard widget={widget} result={result([{ month: "2026-08-01", total: 30 }, { month: "2026-09-01", total: 12 }])} />);
    expect(container.querySelector(".pl-kpi__value")!.textContent).toBe("30");
    expect(container.textContent).toContain("No comparison");
  });
  it("only a partial bucket: its value, no comparison, the note", () => {
    const r = result([{ month: "2026-11-01", total: 44 }]);
    const { container } = render(<KpiCard widget={widget} result={r} note={dataNotes(widget, r)[0]} />);
    expect(container.querySelector(".pl-kpi__value")!.textContent).toBe("44");
    expect(container.textContent).toContain("No comparison");
    expect(container.textContent).toContain("Partial month · data until 16 Nov");
  });
  it("two partial buckets: the last complete month against the one before, the dashed end spans both", () => {
    const rows = [...SEP_OCT_NOV, { month: "2026-12-01", total: 9 }, { month: "2027-01-01", total: 1 }];
    const r = { ...result(rows), partialBuckets: { first: false, last: true, lastCount: 2 } } as RunResult;
    const { container } = render(<KpiCard widget={widget} result={r} />);
    expect(container.querySelector(".pl-kpi__value")!.textContent).toBe("44");
    expect(container.textContent).toContain("vs Oct");
    expect(container.querySelector(".pl-spark__line--partial")!.getAttribute("points")!.split(" ")).toHaveLength(3);
    expect(dataNotes(widget, r)).toEqual([]);
  });
  it("a complete last bucket is as before", () => {
    const { container } = render(<KpiCard widget={widget} result={result(SEP_OCT_NOV, false)} />);
    expect(container.querySelector(".pl-kpi__value")!.textContent).toBe("44");
    expect(container.querySelector(".pl-spark__dot--hollow")).toBeNull();
    expect(container.textContent).not.toContain("vs Sep");
  });
  it("a date range with both ends is unchanged", () => {
    const r = { ...result(SEP_OCT_NOV), comparison: { previous: { from: "2026-07-01", to: "2026-09-30", value: 50 }, total: 114 } } as RunResult;
    const { container } = render(<KpiCard widget={widget} result={r} />);
    expect(container.querySelector(".pl-kpi__value")!.textContent).toBe("114");
    expect(container.querySelector(".pl-spark__dot--hollow")).toBeNull();
  });
});
