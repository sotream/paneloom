import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { BarChart } from "../src/canvas/widgets.js";
import type { RunResult } from "../src/types.js";

const widget = {
  id: "b",
  component: "BarChart",
  props: { summable: true },
  query: { source: "crm", table: "t", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 },
  layout: { col: 0, row: 0, w: 6, h: 4 },
} as unknown as Extract<Widget, { component: "BarChart" }>;
const result: RunResult = {
  columns: [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }],
  rows: Array.from({ length: 8 }, (_, i) => ({ stage: `c${i + 1}`, n: 100 - i })),
  rowCount: 8, truncated: false, durationMs: 1, sql: "x", params: [],
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("first paint is the settled layout", () => {
  it("the bar chart reads its height in a layout effect: the first commit, before any ResizeObserver report, already shows all rows that fit, no fold into Other", () => {
    // a ResizeObserver that has not reported yet (in a browser it reports after the first paint)
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 560, height: 400, top: 0, left: 0, right: 560, bottom: 400, x: 0, y: 0, toJSON: () => ({}) });
    render(<BarChart widget={widget} result={result} table={false} onTable={() => {}} />);
    expect(document.querySelectorAll("li")).toHaveLength(8);
    expect(document.body.textContent).not.toContain("Other (");
  });
});
