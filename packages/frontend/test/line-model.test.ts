import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { bucketDate, chartColumnLabel, chartDimensionText, labelsFor, lineModel, titleOf, xLabel } from "../src/canvas/line-model.js";
import type { RunResult } from "../src/types.js";

type Line = Extract<Widget, { component: "LineChart" }>;
const widget = (bucket: string | undefined, props: object = {}): Line =>
  ({ id: "l", component: "LineChart", props, query: { source: "s", table: "t", measures: [], dimensions: [{ field: "created", alias: "d", ...(bucket && { bucket }) }], filters: [], orderBy: [], limit: 50 } }) as unknown as Line;
const run = (rows: Record<string, unknown>[], over: Partial<RunResult> = {}, measures = ["n"]): RunResult => ({
  columns: [{ alias: "d", kind: "dimension", type: "timestamp" }, ...measures.map((m) => ({ alias: m, kind: "measure" as const, type: "number" }))],
  rows, rowCount: rows.length, truncated: false, durationMs: 1, sql: "", params: [], ...over,
});

describe("dates", () => {
  it("day, week and hour: '12 Jan'; month 'Jan'; quarter 'Q1'; year '2026'; never ISO", () => {
    expect(xLabel("2026-01-12T00:00:00.000Z", "week", false)).toBe("12 Jan");
    expect(xLabel("2026-01-12", "day", false)).toBe("12 Jan");
    expect(xLabel("2026-03-01", "month", false)).toBe("Mar");
    expect(xLabel("2026-04-01", "quarter", false)).toBe("Q2");
    expect(xLabel("2026-01-01", "year", false)).toBe("2026");
  });
  it("the year is added when the range crosses a year", () => {
    expect(xLabel("2026-01-12", "week", true)).toBe("12 Jan 2026");
    expect(xLabel("2026-03-01", "month", true)).toBe("Mar 2026");
    expect(xLabel("2026-04-01", "quarter", true)).toBe("Q2 2026");
  });
  it("tooltip headers: 'Week of 23 Mar', a month with its year", () => {
    expect(titleOf("2026-03-23", "week", false)).toBe("Week of 23 Mar");
    expect(titleOf("2026-03-01", "month", false)).toBe("Mar 2026");
    expect(titleOf("2026-03-23", "day", false)).toBe("23 Mar");
    expect(titleOf("2026-03-23T14:00:00Z", "hour", false)).toBe("23 Mar, 14:00");
  });
});

describe("labels by series count, width and layout", () => {
  it("one series: none", () => expect(labelsFor(568, 252, 1, 4)).toEqual({ size: "6x4", labels: "none", shown: 1 }));
  it("two to four series: end labels from 560 px, a legend below", () => {
    expect(labelsFor(568, 252, 3, 4)).toEqual({ size: "6x4", labels: "end", shown: 3 });
    expect(labelsFor(559, 252, 3, 4)).toEqual({ size: "6x4", labels: "legend", shown: 3 });
    expect(labelsFor(360, 240, 2, 4)).toEqual({ size: "6x4", labels: "legend", shown: 2 });
  });
  it("a 6x4 widget on the real canvas (a body about 150 px high, 676 px wide) is not small", () => {
    expect(labelsFor(676, 150, 3, 4)).toEqual({ size: "6x4", labels: "end", shown: 3 });
  });
  it("more than four: four drawn", () => expect(labelsFor(568, 252, 6, 4).shown).toBe(4));
  it("a widget of three rows or fewer is the small size: one series, no labels, whatever the body", () => {
    expect(labelsFor(360, 164, 3, 3)).toEqual({ size: "4x3", labels: "none", shown: 1 });
    expect(labelsFor(676, 400, 3, 2)).toEqual({ size: "4x3", labels: "none", shown: 1 });
  });
  it("a body too short for the ticks is small too", () => expect(labelsFor(676, 100, 3, 4).size).toBe("4x3"));
});

describe("lineModel", () => {
  const rows = [{ d: "2026-01-12T00:00:00.000Z", n: 3, m: 1000 }, { d: "2026-01-19T00:00:00.000Z", n: null, m: 2 }, { d: "2026-01-26T00:00:00.000Z", n: 5, m: 3 }];
  it("series per measure column, labels and headers from the dimension, missing stays missing", () => {
    const m = lineModel(widget("week"), run(rows, {}, ["n", "m"]));
    expect(m.series.map((s) => s.name)).toEqual(["N", "M"]);
    expect(m.series[0]!.values).toEqual([3, null, 5]);
    expect(m.series[0]!.texts).toEqual(["3", "–", "5"]);
    expect(m.xLabels).toEqual(["12 Jan", "19 Jan", "26 Jan"]);
    expect(m.titles[0]).toBe("Week of 12 Jan");
    expect(m.total).toBe(2);
  });
  it("a range crossing a year: labels have no year, the years go to the chart; inside one year none", () => {
    const across = lineModel(widget("week"), run([{ d: "2025-12-29", n: 1 }, { d: "2026-01-05", n: 2 }]));
    expect(across.xLabels).toEqual(["29 Dec", "5 Jan"]);
    expect(across.xYears).toEqual([2025, 2026]);
    expect(across.titles[1]).toBe("Week of 5 Jan 2026");
    expect(lineModel(widget("week"), run([{ d: "2026-01-05", n: 1 }, { d: "2026-01-12", n: 2 }])).xYears).toBeUndefined();
    expect(lineModel(widget("year"), run([{ d: "2025-01-01", n: 1 }, { d: "2026-01-01", n: 2 }])).xYears).toBeUndefined();
  });
  it("no time value is (No d)", () => {
    expect(lineModel(widget("week"), run([{ d: null, n: 1 }])).xLabels).toEqual(["(No d)"]);
  });
  it("yFormat and the currency format the ticks and the values; the axis is compact, the caption is the code", () => {
    const m = lineModel(widget("month", { yFormat: "currency" }), run([{ d: "2026-01-01", n: 1000000 }, { d: "2026-02-01", n: 2000000 }], { currency: "USD" }));
    expect(m.formatY(1000000)).toBe("1M");
    expect(m.yCaption).toBe("USD");
    expect(m.series[0]!.texts[0]).toBe("$1,000,000.00");
  });
  it("partial ends with the data's dates in the tooltip notes", () => {
    const m = lineModel(widget("week"), run(rows, { partialBuckets: { first: true, last: true, from: "2026-01-14", until: "2026-01-29" } }));
    expect(m.partial).toEqual({ first: true, last: true, firstNote: "Partial week · data from 14 Jan", lastNote: "Partial week · data until 29 Jan" });
    expect(lineModel(widget("week"), run(rows, { partialBuckets: { first: false, last: false } })).partial).toEqual({ first: false, last: false });
    expect(lineModel(widget("week"), run(rows, { partialBuckets: { first: false, last: true } })).partial.lastNote).toBe("Partial week");
  });
});

describe("dates in a chart's table view", () => {
  it("read like the axis with the year, a week by its start day", () => {
    expect(bucketDate("2025-12-01", "day")).toBe("1 Dec 2025");
    expect(bucketDate("2025-12-01", "week")).toBe("1 Dec 2025");
    expect(bucketDate("2025-12-01", "month")).toBe("Dec 2025");
    expect(bucketDate("2025-10-01", "quarter")).toBe("Q4 2025");
    expect(bucketDate("2025-01-01", "year")).toBe("2025");
  });
  it("an hour reads like the tooltip", () => {
    expect(bucketDate("2025-12-01T14:00:00", "hour")).toBe("1 Dec 2025, 14:00");
  });
  it("a blank value keeps its no-value text and a value that is not an ISO date stays", () => {
    expect(chartDimensionText(null, "month", "month")).toBe("(No month)");
    expect(chartDimensionText("next week", "week")).toBe("next week");
    expect(chartDimensionText("2025-12-01", undefined)).toBe("1 Dec 2025");
    expect(chartDimensionText("2025-12-01", "month")).toBe("Dec 2025");
  });
});

describe("chart table headers", () => {
  it("a week bucket is headed Week of, anything else is the readable name", () => {
    const w = { component: "LineChart", props: {} } as never;
    expect(chartColumnLabel(w, "week", "week")).toBe("Week of");
    expect(chartColumnLabel(w, "month", "month")).toBe("Month");
    expect(chartColumnLabel(w, "lead_count", undefined)).toBe("Lead count");
  });
});
