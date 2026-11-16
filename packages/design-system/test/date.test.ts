import { describe, expect, it } from "vitest";
import { addDays, addMonths, dayCount, dayLabel, daysBetween, endOfWeek, monthGrid, monthTitle, presetRange, rangeSummary, rangeText, startOfWeek, weekdayIndex, PRESETS } from "../src/date.js";

describe("day arithmetic", () => {
  it("adds days across month, year and leap-day edges", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });
  it("counts days between, and the days of a range inclusive", () => {
    expect(daysBetween("2026-03-01", "2026-03-22")).toBe(21);
    expect(dayCount("2026-03-02", "2026-03-22")).toBe(21);
    expect(dayCount("2026-03-02", "2026-03-02")).toBe(1);
    expect(daysBetween("2026-03-22", "2026-03-01")).toBe(-21);
  });
  it("adds months keeping the day, or the last day of a shorter month", () => {
    expect(addMonths("2026-03-15", 1)).toBe("2026-04-15");
    expect(addMonths("2026-03-31", 1)).toBe("2026-04-30");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
  });
  it("weeks start on Monday", () => {
    expect(weekdayIndex("2026-03-02")).toBe(0); // a Monday
    expect(weekdayIndex("2026-03-08")).toBe(6); // a Sunday
    expect(startOfWeek("2026-03-04")).toBe("2026-03-02");
    expect(endOfWeek("2026-03-04")).toBe("2026-03-08");
    expect(startOfWeek("2026-03-02")).toBe("2026-03-02");
    expect(endOfWeek("2026-03-08")).toBe("2026-03-08");
  });
  it("names", () => {
    expect(monthTitle("2026-03-15")).toBe("March 2026");
    expect(dayLabel("2026-03-02")).toBe("Monday 2 March 2026");
  });
});

describe("the month grid", () => {
  it("is always six weeks of seven, Monday first", () => {
    for (const [y, m] of [[2026, 3], [2026, 2], [2026, 5], [2024, 2], [2025, 12]] as const) {
      const g = monthGrid(y, m);
      expect(g).toHaveLength(6);
      for (const w of g) expect(w).toHaveLength(7);
      expect(weekdayIndex(g[0]![0]!.iso)).toBe(0);
      expect(g.flat().filter((c) => c.inMonth)).toHaveLength(new Date(Date.UTC(y, m, 0)).getUTCDate());
    }
  });
  it("March 2026: the 1st is a Sunday, so six blanks lead it; 30 and 31 Mar are in the sixth row, blanks trail", () => {
    const g = monthGrid(2026, 3);
    expect(g[0]!.map((c) => c.inMonth)).toEqual([false, false, false, false, false, false, true]);
    expect(g[0]![6]!.iso).toBe("2026-03-01");
    expect(g.flat().filter((c) => c.inMonth).map((c) => c.iso)[30]).toBe("2026-03-31");
    expect(g[5]!.map((c) => c.inMonth)).toEqual([true, true, false, false, false, false, false]); // 30 and 31 Mar, then blanks: still six rows
  });
});

describe("texts", () => {
  it("a range: same month, same year, different years, one day", () => {
    expect(rangeText("2026-03-02", "2026-03-22")).toBe("2 – 22 Mar 2026");
    expect(rangeText("2026-02-28", "2026-03-03")).toBe("28 Feb – 3 Mar 2026");
    expect(rangeText("2025-12-28", "2026-01-03")).toBe("28 Dec 2025 – 3 Jan 2026");
    expect(rangeText("2026-03-02", "2026-03-02")).toBe("2 Mar 2026");
  });
  it("the summary counts the days inclusive", () => {
    expect(rangeSummary("2026-03-02", "2026-03-22")).toBe("2 – 22 Mar 2026 · 21 days");
    expect(rangeSummary("2026-03-02", "2026-03-02")).toBe("2 Mar 2026 · 1 day");
  });
});

describe("the presets, counted from today (inclusive)", () => {
  const r = (id: Parameters<typeof presetRange>[0], today: string) => presetRange(id, today);
  it("lists the eight of the design, Per widget first", () => {
    expect(PRESETS.map((p) => p.label)).toEqual(["Per widget", "Last 7 days", "Last 30 days", "Last 90 days", "This month", "Last month", "This quarter", "Year to date"]);
    expect(r("per_widget", "2026-03-26")).toBeUndefined();
  });
  it("last 7, 30 and 90 days end today and hold that many days", () => {
    expect(r("last_7_days", "2026-03-26")).toEqual({ from: "2026-03-20", to: "2026-03-26" });
    expect(r("last_30_days", "2026-03-26")).toEqual({ from: "2026-02-25", to: "2026-03-26" });
    expect(r("last_90_days", "2026-03-26")).toEqual({ from: "2025-12-27", to: "2026-03-26" });
    for (const id of ["last_7_days", "last_30_days", "last_90_days"] as const) {
      const range = r(id, "2026-03-26")!;
      expect(dayCount(range.from, range.to)).toBe({ last_7_days: 7, last_30_days: 30, last_90_days: 90 }[id]);
    }
  });
  it("this month, this quarter and year to date start at the first day and end today", () => {
    expect(r("this_month", "2026-03-26")).toEqual({ from: "2026-03-01", to: "2026-03-26" });
    expect(r("this_quarter", "2026-03-26")).toEqual({ from: "2026-01-01", to: "2026-03-26" });
    expect(r("this_quarter", "2026-04-01")).toEqual({ from: "2026-04-01", to: "2026-04-01" });
    expect(r("this_quarter", "2026-11-15")).toEqual({ from: "2026-10-01", to: "2026-11-15" });
    expect(r("year_to_date", "2026-03-26")).toEqual({ from: "2026-01-01", to: "2026-03-26" });
  });
  it("last month is the whole previous calendar month, over a year edge and a leap February", () => {
    expect(r("last_month", "2026-03-26")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(r("last_month", "2024-03-05")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(r("last_month", "2026-01-10")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(r("last_month", "2026-05-31")).toEqual({ from: "2026-04-01", to: "2026-04-30" });
  });
  it("the first and last day of a year", () => {
    expect(r("year_to_date", "2026-01-01")).toEqual({ from: "2026-01-01", to: "2026-01-01" });
    expect(r("last_7_days", "2026-01-03")).toEqual({ from: "2025-12-28", to: "2026-01-03" });
    expect(r("this_month", "2026-12-31")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
});
