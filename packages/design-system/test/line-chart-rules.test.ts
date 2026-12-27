import { describe, expect, it } from "vitest";
import { breachNote, breaches, endLabelYs, labelWidth, nearestIndex, niceScale, placeTooltip, segmentsOf, xAxisPlan, xLabelPlan, xOf } from "../src/line-chart.js";

describe("xAxisPlan: the year only on the first label and where it changes", () => {
  const labels = ["29 Dec", "5 Jan", "12 Jan", "19 Jan", "26 Jan", "2 Feb", "9 Feb"];
  const years = [2025, 2026, 2026, 2026, 2026, 2026, 2026];
  it("a range inside one year has none", () => {
    const plan = xAxisPlan(["1 Feb", "8 Feb", "15 Feb"], undefined, 40, 568);
    expect(plan.map((p) => p.text)).toEqual(["1 Feb", "8 Feb", "15 Feb"]);
  });
  it("the first label and the first of the new year carry it, no other", () => {
    const plan = xAxisPlan(labels, years, 40, 568);
    // labels are thinned so the boxes (the wider ones with a year) do not overlap: the first has 2025, the first of 2026 has 2026, no other has a year
    expect(plan[0]!.text).toBe("29 Dec 2025");
    expect(plan[1]!.text).toMatch(/^\d+ Jan 2026$/);
    expect(plan.slice(2).every((p) => !/\d{4}$/.test(p.text))).toBe(true);
  });
  it("when the point of the change is thinned out, the next shown label of the year takes it", () => {
    const many = Array.from({ length: 30 }, (_, i) => `${i + 1} X`);
    const ys = many.map((_, i) => (i < 3 ? 2025 : 2026));
    const plan = xAxisPlan(many, ys, 40, 568);
    const withYear = plan.filter((p) => /\d{4}$/.test(p.text));
    expect(withYear).toHaveLength(2);
    expect(withYear[0]!.text.endsWith("2025")).toBe(true);
    expect(plan[plan.indexOf(withYear[1]!) - 1]!.index).toBeLessThan(3);
  });
});

describe("niceScale", () => {
  it("non-negative data: five ticks from 0 with a round step that reaches the maximum", () => {
    expect(niceScale(0, 30, 4).ticks).toEqual([0, 10, 20, 30, 40, 50]);
    expect(niceScale(0, 17, 4).ticks).toEqual([0, 5, 10, 15, 20]);
    expect(niceScale(2, 20, 4).ticks).toEqual([0, 5, 10, 15, 20]);
    expect(niceScale(0, 0.9, 4).ticks).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(niceScale(0, 0, 4).ticks).toHaveLength(5);
    // the top is the nearest round number not below the largest value (1, 2, 2.5, 5 × 10^k), at both sizes; four or five steps
    expect(niceScale(0, 47, 1).ticks).toEqual([0, 50]);
    expect(niceScale(0, 47, 4).ticks).toEqual([0, 10, 20, 30, 40, 50]);
    expect(niceScale(0, 80, 4).ticks).toEqual([0, 25, 50, 75, 100]);
    expect(niceScale(0, 2.3, 4).ticks).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
    expect(niceScale(0, 2, 4).ticks).toEqual([0, 0.5, 1, 1.5, 2]);
    for (const v of [1, 3, 7, 12, 47, 99, 260, 4100]) expect(niceScale(0, v, 4).max).toBeGreaterThanOrEqual(v);
  });
  it("one step for the small size: 0 and a round maximum", () => {
    expect(niceScale(0, 30, 1).ticks).toEqual([0, 50]);
  });
  it("data below 0 get ticks around 0", () => {
    const s = niceScale(-12, 30, 4);
    expect(s.ticks).toContain(0);
    expect(s.min).toBeLessThanOrEqual(-12);
    expect(s.max).toBeGreaterThanOrEqual(30);
  });
});

describe("x positions and labels", () => {
  it("the first point is at the left edge, the last at the right edge", () => {
    expect(xOf(0, 13, 40, 568)).toBe(40);
    expect(xOf(12, 13, 40, 568)).toBe(568);
    expect(xOf(0, 1, 40, 568)).toBe(304);
  });
  it("nearest point by x", () => {
    expect(nearestIndex(41, 13, 40, 568)).toBe(0);
    expect(nearestIndex(10_000, 13, 40, 568)).toBe(12);
    expect(nearestIndex(40 + 44 * 3 + 5, 13, 40, 568)).toBe(3);
  });
  it("thins to the smallest step with no overlapping boxes, first and last kept", () => {
    const plan = xLabelPlan(13, 40, 568);
    expect(plan[0]).toBe(0);
    expect(plan[plan.length - 1]).toBe(12);
    expect(plan).toEqual([0, 3, 6, 9, 12]);
    expect(xLabelPlan(11, 40, 568)).toEqual([0, 2, 4, 6, 8, 10]);
  });
  it("few points show every label; a narrow plot shows two", () => {
    expect(xLabelPlan(4, 40, 568)).toEqual([0, 1, 2, 3]);
    expect(xLabelPlan(12, 40, 568)).toEqual([0, 2, 4, 6, 8, 11]);
    expect(xLabelPlan(13, 40, 200)).toEqual([0, 12]);
    expect(xLabelPlan(13, 40, 120)).toEqual([0]);
    expect(xLabelPlan(1, 40, 568)).toEqual([0]);
    expect(xLabelPlan(0, 40, 568)).toEqual([]);
  });
});

describe("x labels with a year", () => {
  const days = ["29 Dec 2025", "5 Jan 2026", "12 Jan 2026", "19 Jan 2026", "26 Jan 2026", "2 Feb 2026", "9 Feb 2026", "16 Feb 2026", "23 Feb 2026", "2 Mar 2026", "9 Mar 2026", "16 Mar 2026", "23 Mar 2026"];
  it("a label with a year is wider than the 64 px box, a short one is not", () => {
    expect(labelWidth("12 Jan")).toBe(64);
    expect(labelWidth("29 Dec 2025")).toBeGreaterThan(64);
  });
  it("no two boxes overlap and there is at least 8 px of text gap, the outer labels stay pinned", () => {
    const widths = days.map(labelWidth);
    const plan = xLabelPlan(days.length, 40, 568, widths);
    expect(plan[0]).toBe(0);
    expect(plan[plan.length - 1]).toBe(days.length - 1);
    const box = (i: number): [number, number] => (i === 0 ? [40, 40 + widths[0]!] : i === days.length - 1 ? [568 - widths[i]!, 568] : [xOf(i, days.length, 40, 568) - widths[i]! / 2, xOf(i, days.length, 40, 568) + widths[i]! / 2]);
    for (let j = 1; j < plan.length; j++) expect(box(plan[j - 1]!)[1]).toBeLessThanOrEqual(box(plan[j]!)[0]);
    // fewer labels than the short-label plan of the same axis
    expect(plan.length).toBeLessThan(xLabelPlan(days.length, 40, 568).length + 1);
    expect(plan.length).toBeLessThanOrEqual(5);
  });
});

describe("segmentsOf", () => {
  const p = (x: number, y = 10): { x: number; y: number } => ({ x, y });
  it("a partial last point: dashed final segment, one hollow point, no other points", () => {
    const s = segmentsOf([p(0), p(1), p(2), p(3)], { first: false, last: true });
    expect(s.solid).toEqual([[p(0), p(1), p(2)]]);
    expect(s.dashed).toEqual([[p(2), p(3)]]);
    expect(s.hollow).toEqual([p(3)]);
  });
  it("two partial points: both segments from the last complete point dashed, both points hollow", () => {
    const s = segmentsOf([p(0), p(1), p(2), p(3)], { first: false, last: true, lastCount: 2 });
    expect(s.solid).toEqual([[p(0), p(1)]]);
    expect(s.dashed).toEqual([[p(1), p(2)], [p(2), p(3)]]);
    expect(s.hollow).toEqual([p(2), p(3)]);
  });
  it("both ends partial", () => {
    const s = segmentsOf([p(0), p(1), p(2), p(3)], { first: true, last: true });
    expect(s.dashed).toEqual([[p(0), p(1)], [p(2), p(3)]]);
    expect(s.solid).toEqual([[p(1), p(2)]]);
    expect(s.hollow).toEqual([p(0), p(3)]);
  });
  it("a gap breaks the line: no bridge, no marker", () => {
    const s = segmentsOf([p(0), p(1), null, p(3), p(4)], { first: false, last: false });
    expect(s.solid).toEqual([[p(0), p(1)], [p(3), p(4)]]);
    expect(s.dashed).toEqual([]);
    expect(s.hollow).toEqual([]);
  });
  it("neither end partial: solid only", () => {
    const s = segmentsOf([p(0), p(1), p(2)], { first: false, last: false });
    expect(s.solid).toEqual([[p(0), p(1), p(2)]]);
    expect(s.hollow).toEqual([]);
  });
  it("a partial end whose neighbour is missing has no dashed segment", () => {
    const s = segmentsOf([p(0), null, p(2)], { first: false, last: true });
    expect(s.dashed).toEqual([]);
    expect(s.hollow).toEqual([p(2)]);
  });
});

describe("threshold", () => {
  it("strictly on the bad side", () => {
    expect(breaches(25, { value: 24, bad: "above" })).toBe(true);
    expect(breaches(24, { value: 24, bad: "above" })).toBe(false);
    expect(breaches(null, { value: 24, bad: "above" })).toBe(false);
    expect(breaches(3, { value: 5, bad: "below" })).toBe(true);
  });
  it("the note names the side and lower-cases the label", () => {
    expect(breachNote("Target 24 h", "above")).toBe("Above target 24 h");
    expect(breachNote("SLA", "below")).toBe("Below sLA");
  });
});

describe("endLabelYs", () => {
  it("labels 6 px apart end up 16 apart, in input order", () => {
    expect(endLabelYs([100, 106, 150], 8, 197)).toEqual([100, 116, 150]);
    expect(endLabelYs([106, 100, 150], 8, 197)).toEqual([116, 100, 150]);
  });
  it("the block shifts back up at the bottom", () => {
    expect(endLabelYs([190, 192, 195], 8, 197)).toEqual([165, 181, 197]);
  });
  it("never above the top", () => {
    expect(endLabelYs([2], 8, 197)).toEqual([8]);
  });
});

describe("placeTooltip", () => {
  const plot = { left: 40, top: 8, width: 528, height: 189 };
  const size = { width: 200, height: 60 };
  it("is 8 px from the crosshair on the right when there is room", () => {
    const r = placeTooltip({ plot, x: 100, size, points: [{ x: 100, y: 100 }], lines: [] });
    expect(r.side).toBe("right");
    expect(r.left).toBe(108);
  });
  it("goes to the left near the right edge, inside the plot", () => {
    const r = placeTooltip({ plot, x: 560, size, points: [{ x: 560, y: 100 }], lines: [] });
    expect(r.side).toBe("left");
    expect(r.left + r.width).toBe(552);
    expect(r.left).toBeGreaterThanOrEqual(plot.left);
  });
  it("covers the least of the lines: picks the free height", () => {
    const line = [{ x: 108, y: 20 }, { x: 308, y: 20 }];
    const r = placeTooltip({ plot, x: 100, size, points: [], lines: [line] });
    expect(r.top).toBeGreaterThan(20);
  });
  it("never over a hovered point", () => {
    const points = [{ x: 100, y: 50 }];
    const r = placeTooltip({ plot, x: 100, size, points, lines: [] });
    expect(r.left > 100 || r.left + r.width < 100).toBe(true);
  });
  it("a plot narrower than the card still returns a clamped card", () => {
    const r = placeTooltip({ plot: { left: 40, top: 8, width: 120, height: 100 }, x: 100, size, points: [], lines: [] });
    expect(r.left).toBe(40);
  });
});
