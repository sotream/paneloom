import { describe, expect, it } from "vitest";
import { formatBucketDate, formatDay, formatDayTime, formatRange, formatRangeInSentence, formatTimestamp, formatWeekdayDay } from "../src/index.js";

/* date-formats of openspec/changes/one-date-format, written by the tester from the spec's examples (the public functions are named in design.md). */
const ms = (iso: string) => Date.parse(iso);
const NOV = (nowIso: string) => ({ year: "unless-current" as const, nowMs: ms(nowIso), zone: "UTC" });

describe("a day", () => {
  it("is '4 Dec 2026': no leading zero, English month, never ISO, never month first", () => {
    expect(formatDay("2026-12-04", { year: "always" })).toBe("4 Dec 2026");
    expect(formatDay("2026-02-01", { year: "always" })).toBe("1 Feb 2026");
    for (const [i, m] of ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].entries())
      expect(formatDay(`2026-${String(i + 1).padStart(2, "0")}-09`, { year: "always" })).toBe(`9 ${m} 2026`);
  });
  it("a leap day", () => {
    expect(formatDay("2028-02-29", { year: "always" })).toBe("29 Feb 2028");
  });
  it("the year rule: unless this year, on both sides of New Year in the viewer's zone", () => {
    const now = "2026-12-06T12:00:00Z";
    expect(formatDay("2026-11-12", NOV(now))).toBe("12 Nov");
    expect(formatDay("2025-11-12", NOV(now))).toBe("12 Nov 2025");
    expect(formatDay("2027-01-04", NOV(now))).toBe("4 Jan 2027");
    // 31 Dec 23:30 UTC is already 1 Jan in Brisbane (UTC+10): "this year" follows the viewer's zone
    const eve = ms("2026-12-31T23:30:00Z");
    expect(formatDay("2026-12-31", { year: "unless-current", nowMs: eve, zone: "UTC" })).toBe("31 Dec");
    expect(formatDay("2026-12-31", { year: "unless-current", nowMs: eve, zone: "Australia/Brisbane" })).toBe("31 Dec 2026");
  });
  it("text that is not an ISO day stays as it is", () => {
    expect(formatDay("Q1", { year: "always" })).toBe("Q1");
    expect(formatDay("", { year: "always" })).toBe("");
  });
  it("a weekday date: 'Mon, 1 Dec', and the year when not this year", () => {
    expect(formatWeekdayDay(ms("2025-12-01T08:30:00Z"), NOV("2025-11-20T00:00:00Z"))).toBe("Mon, 1 Dec");
    expect(formatWeekdayDay(ms("2027-01-04T08:30:00Z"), NOV("2026-12-06T00:00:00Z"))).toBe("Mon, 4 Jan 2027");
  });
});

describe("a range", () => {
  it("the three ranges, one day, and the sentence form", () => {
    expect(formatRange("2026-03-02", "2026-03-22")).toBe("2 – 22 Mar 2026");
    expect(formatRange("2026-02-01", "2026-03-31")).toBe("1 Feb – 31 Mar 2026");
    expect(formatRange("2025-12-28", "2026-01-03")).toBe("28 Dec 2025 – 3 Jan 2026");
    expect(formatRange("2026-12-04", "2026-12-04")).toBe("4 Dec 2026");
    expect(formatRange("2026-03-20", "2026-03-26")).toBe("20 – 26 Mar 2026");
    expect(formatRangeInSentence("2025-02-01", "2025-02-28")).toBe("from 1 to 28 Feb 2025");
    expect(formatRangeInSentence("2026-12-04", "2026-12-04")).toBe("on 4 Dec 2026");
  });
  it("the dash is an en dash with a space on each side", () => {
    expect(formatRange("2026-02-01", "2026-03-31")).toMatch(/^1 Feb – 31 Mar 2026$/);
  });
  it("a leap February and a 31 Dec to 1 Jan range", () => {
    expect(formatRange("2028-02-01", "2028-02-29")).toBe("1 – 29 Feb 2028");
    expect(formatRange("2026-12-31", "2027-01-01")).toBe("31 Dec 2026 – 1 Jan 2027");
  });
});

describe("a date with a time", () => {
  const at = ms("2026-12-04T14:30:05Z");
  it("'4 Dec 2026, 14:30' in 24 h, leading zeros, no seconds, never AM/PM", () => {
    expect(formatDayTime(at, { year: "always" }, { zone: "UTC" })).toBe("4 Dec 2026, 14:30");
    expect(formatDayTime(ms("2026-12-04T03:07:00Z"), { year: "always" }, { zone: "UTC" })).toBe("4 Dec 2026, 03:07");
    expect(formatDayTime(ms("2026-12-04T00:05:00Z"), { year: "always" }, { zone: "UTC" })).toBe("4 Dec 2026, 00:05");
    expect(formatDayTime(ms("2026-12-04T23:59:00Z"), { year: "always" }, { zone: "UTC" })).not.toMatch(/AM|PM/);
  });
  it("seconds and the UTC suffix for the tooltip and the email", () => {
    expect(formatDayTime(at, { year: "always" }, { zone: "UTC", seconds: true, suffix: true })).toBe("4 Dec 2026, 14:30:05 UTC");
    expect(formatDayTime(at, { year: "always" }, { zone: "UTC", suffix: true })).toBe("4 Dec 2026, 14:30 UTC");
  });
  it("the viewer's zone moves the day; the year follows 'unless-current'", () => {
    expect(formatDayTime(ms("2026-12-04T20:00:00Z"), { year: "always" }, { zone: "Australia/Brisbane" })).toBe("5 Dec 2026, 06:00");
    expect(formatDayTime(at, NOV("2026-12-06T00:00:00Z"), { zone: "UTC" })).toBe("4 Dec, 14:30");
    expect(formatDayTime(ms("2025-11-15T14:02:00Z"), NOV("2026-12-06T00:00:00Z"), { zone: "UTC" })).toBe("15 Nov 2025, 14:02");
  });
});

describe("a raw timestamp", () => {
  it("'1 Feb 2026, 14:30' in UTC, whatever the process zone; the tooltip with seconds and UTC; the day alone when asked", () => {
    expect(formatTimestamp("2026-02-01T14:30:05Z")).toBe("1 Feb 2026, 14:30");
    expect(formatTimestamp("2026-02-01T20:00:00Z")).toBe("1 Feb 2026, 20:00");
    expect(formatTimestamp("2026-02-01T14:30:05Z", { full: true })).toBe("1 Feb 2026, 14:30:05 UTC");
    expect(formatTimestamp("2026-02-01T00:00:00Z", { dayOnly: true })).toBe("1 Feb 2026");
    expect(formatTimestamp("2026-02-01T14:30:05+02:00")).toBe("1 Feb 2026, 12:30");
  });
  it("text that is not a timestamp stays as it is", () => {
    expect(formatTimestamp("n/a")).toBe("n/a");
  });
});

describe("a bucketed value", () => {
  it("day and week by their day, month, quarter, year, hour; the year always", () => {
    expect(formatBucketDate("2026-02-01", "day")).toBe("1 Feb 2026");
    expect(formatBucketDate("2026-02-02", "week")).toBe("2 Feb 2026");
    expect(formatBucketDate("2026-02-01", "month")).toBe("Feb 2026");
    expect(formatBucketDate("2026-01-01", "quarter")).toBe("Q1 2026");
    expect(formatBucketDate("2026-04-01", "quarter")).toBe("Q2 2026");
    expect(formatBucketDate("2026-10-01", "quarter")).toBe("Q4 2026");
    expect(formatBucketDate("2026-01-01", "year")).toBe("2026");
    expect(formatBucketDate("2026-02-01T14:00:00Z", "hour")).toBe("1 Feb 2026, 14:00");
  });
  it("no known bucket is a day; blank and non-dates stay as they are", () => {
    expect(formatBucketDate("2026-03-01")).toBe("1 Mar 2026");
    expect(formatBucketDate("", "month")).toBe("");
    expect(formatBucketDate("Web", "month")).toBe("Web");
  });
});
