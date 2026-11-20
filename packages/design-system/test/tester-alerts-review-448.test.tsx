import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as ds from "../src/index.js";
import { LineChart, type LineChartProps, type LineSeriesData } from "../src/index.js";

/*
 * Black-box tests of alerts-review-448 7.2 and the timing part of 7.5, written by the tester from the change's specs
 * only (bar-chart "Bars that fit", line-chart "Tooltip and crosshair"). Until the feature is on main they are
 * `it.fails("BUG: ...")`.
 */
type Fit = (bodyHeight: number, total: number) => number;
const fit = (ds as unknown as { visibleBarCount?: Fit }).visibleBarCount as Fit;
const consts = ds as unknown as { BAR_ROW_HEIGHT?: number; BAR_NOTE_HEIGHT?: number };

describe("bar-chart: Bars that fit (7.2)", () => {
  it.fails("BUG: BAR_ROW_HEIGHT is 28 and BAR_NOTE_HEIGHT is 36", () => {
    expect([consts.BAR_ROW_HEIGHT, consts.BAR_NOTE_HEIGHT]).toEqual([28, 36]);
  });
  it.fails("BUG: everything fits: (252, 9) is 9 and (250, 8) is 8", () => {
    expect([fit(252, 9), fit(250, 8)]).toEqual([9, 8]);
  });
  it.fails("BUG: a note is needed: (252, 12), (250, 12), (250, 9) are 7 and (162, 6) is 4", () => {
    expect([fit(252, 12), fit(250, 12), fit(250, 9), fit(162, 6)]).toEqual([7, 7, 7, 4]);
  });
  it.fails("BUG: nothing usable: (30, 5), (-10, 5) and (NaN, 5) are 0", () => {
    expect([fit(30, 5), fit(-10, 5), fit(Number.NaN, 5)]).toEqual([0, 0, 0]);
  });
  it.fails("BUG: never above total, never below 0, and 0 for an infinite height", () => {
    expect(fit(10_000, 3)).toBe(3);
    expect(fit(Number.POSITIVE_INFINITY, 5)).toBe(0);
    expect(fit(100, 0)).toBe(0);
    for (const h of [0, 35, 36, 63, 64, 100, 250, 1000]) for (const n of [0, 1, 5, 12, 50]) {
      const v = fit(h, n);
      expect(v, `${h}/${n}`).toBeGreaterThanOrEqual(0);
      expect(v, `${h}/${n}`).toBeLessThanOrEqual(n);
    }
  });
});

const WEEKS = Array.from({ length: 11 }, (_, i) => `${[12, 19, 26, 2, 9, 16, 23, 2, 9, 16, 23][i]} ${i < 3 ? "Jan" : i < 7 ? "Feb" : "Mar"}`);
const make = (name: string, base: number): LineSeriesData => {
  const values = Array.from({ length: 11 }, (_, i) => base + (i % 4));
  return { name, values, texts: values.map(String) };
};
const props = (): LineChartProps => ({ width: 568, height: 252, series: [make("New leads", 10), make("Website", 5)], xLabels: WEEKS, titles: WEEKS.map((w) => `Week of ${w}`), formatY: String, ariaLabel: "New leads per week" });
const plot = () => screen.getByRole("group", { name: "New leads per week" });
const hover = (x: number) => {
  const el = plot();
  el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 568, bottom: 216, width: 568, height: 216, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.pointerMove(el, { clientX: x, clientY: 50 });
  return el;
};

describe("line-chart: points and leaving (7.5)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.fails("BUG: hovering the 9th point of a 2-series chart draws two circle.pl-lc__point, r 5, at one x", () => {
    const { container } = render(<LineChart {...props()} />);
    hover(40 + 52.8 * 8);
    const pts = [...container.querySelectorAll("circle.pl-lc__point")];
    expect(pts).toHaveLength(2);
    expect(pts.map((p) => p.getAttribute("r"))).toEqual(["5", "5"]);
    expect(new Set(pts.map((p) => p.getAttribute("cx"))).size).toBe(1);
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Week of 9 Mar");
  });

  it.fails("BUG: leaving: still shown at 50 ms", () => {
    render(<LineChart {...props()} />);
    const el = hover(40 + 52.8 * 2);
    fireEvent.pointerLeave(el);
    act(() => void vi.advanceTimersByTime(50));
    expect(screen.queryByTestId("chart-tooltip")).not.toBeNull();
  });

  it("leaving is cancelled by a move at 50 ms: still shown long after, on the new point", () => {
    render(<LineChart {...props()} />);
    const el = hover(40 + 52.8 * 2);
    fireEvent.pointerLeave(el);
    act(() => void vi.advanceTimersByTime(50));
    fireEvent.pointerMove(el, { clientX: 40 + 52.8 * 3, clientY: 50 });
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.queryByTestId("chart-tooltip")).not.toBeNull();
    expect(screen.getByTestId("chart-tooltip").textContent).toContain("Week of 2 Feb");
  });

  it("Escape hides it at once", () => {
    render(<LineChart {...props()} />);
    const el = hover(40 + 52.8 * 2);
    expect(screen.queryByTestId("chart-tooltip")).not.toBeNull();
    fireEvent.keyDown(el, { key: "Escape" });
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByTestId("chart-tooltip")).toBeNull();
  });
});
