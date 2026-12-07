import { describe, expect, it } from "vitest";
import { formatTime, formatBucketDate, formatDay, formatDayTime, formatRange, formatRangeInSentence, formatTimestamp, formatWeekdayDay, isoDayOf } from "../src/date-format.js";

const always = { year: "always" } as const;
const at = (iso: string) => Date.parse(iso);
const NOW = at("2026-12-06T10:00:00Z");
const app = { year: "unless-current", nowMs: NOW, zone: "UTC" } as const;

describe("date-format", () => {
  it("writes a day without a leading zero and with an English month", () => {
    expect(formatDay("2026-12-04", always)).toBe("4 Dec 2026");
    expect(formatDay("2024-02-29", always)).toBe("29 Feb 2024");
    expect(formatDay("not a day", always)).toBe("not a day");
  });

  it("leaves the year out only for the current year", () => {
    expect(formatDay("2026-11-12", app)).toBe("12 Nov");
    expect(formatDay("2025-11-12", app)).toBe("12 Nov 2025");
    // New Year in the viewer's zone: 31 Dec 23:30 UTC is already 2027 in Kyiv
    const kyiv = { year: "unless-current", nowMs: at("2026-12-31T23:30:00Z"), zone: "Europe/Kyiv" } as const;
    expect(formatDay("2027-01-01", kyiv)).toBe("1 Jan");
    expect(formatDay("2026-12-31", kyiv)).toBe("31 Dec 2026");
  });

  it("writes the three ranges, one day, and a sentence", () => {
    expect(formatRange("2026-03-02", "2026-03-22")).toBe("2 – 22 Mar 2026");
    expect(formatRange("2026-02-01", "2026-03-31")).toBe("1 Feb – 31 Mar 2026");
    expect(formatRange("2025-12-28", "2026-01-03")).toBe("28 Dec 2025 – 3 Jan 2026");
    expect(formatRange("2026-12-04", "2026-12-04")).toBe("4 Dec 2026");
    expect(formatRange("2025-12-31", "2026-01-01")).toBe("31 Dec 2025 – 1 Jan 2026");
    expect(formatRangeInSentence("2025-02-01", "2025-02-28")).toBe("from 1 to 28 Feb 2025");
    expect(formatRangeInSentence("2025-02-28", "2025-02-28")).toBe("on 28 Feb 2025");
  });

  it("writes a date with a time in 24 hours", () => {
    expect(formatDayTime(at("2026-12-04T14:30:05Z"), always, { zone: "UTC" })).toBe("4 Dec 2026, 14:30");
    expect(formatDayTime(at("2026-12-04T09:05:00Z"), always, { zone: "UTC", suffix: true })).toBe("4 Dec 2026, 09:05 UTC");
    expect(formatDayTime(at("2026-12-04T00:00:00Z"), always, { zone: "UTC" })).toBe("4 Dec 2026, 00:00");
    expect(formatDayTime(at("2026-12-04T14:30:05Z"), always, { zone: "UTC", seconds: true, suffix: true })).toBe("4 Dec 2026, 14:30:05 UTC");
    expect(formatDayTime(at("2026-11-12T14:02:00Z"), app, { zone: "UTC" })).toBe("12 Nov, 14:02");
  });

  it("writes a raw timestamp in UTC", () => {
    expect(formatTimestamp("2026-02-01T14:30:05Z")).toBe("1 Feb 2026, 14:30");
    expect(formatTimestamp("2026-02-01T20:00:00Z")).toBe("1 Feb 2026, 20:00");
    expect(formatTimestamp("2026-02-01T14:30:05Z", { full: true })).toBe("1 Feb 2026, 14:30:05 UTC");
    expect(formatTimestamp("2026-02-01T00:00:00Z", { dayOnly: true })).toBe("1 Feb 2026");
    expect(formatTimestamp("2026-02-01 14:30:00")).toBe("1 Feb 2026, 14:30");
    expect(formatTimestamp("hello")).toBe("hello");
  });

  it("writes buckets by their unit", () => {
    expect(formatBucketDate("2026-02-01", "day")).toBe("1 Feb 2026");
    expect(formatBucketDate("2026-02-01", "week")).toBe("1 Feb 2026");
    expect(formatBucketDate("2026-02-01", "month")).toBe("Feb 2026");
    expect(formatBucketDate("2026-01-01", "quarter")).toBe("Q1 2026");
    expect(formatBucketDate("2026-01-01", "year")).toBe("2026");
    expect(formatBucketDate("2026-02-01T14:00:00Z", "hour")).toBe("1 Feb 2026, 14:00");
    expect(formatBucketDate("2026-03-01")).toBe("1 Mar 2026");
    expect(formatBucketDate("(none)", "month")).toBe("(none)");
  });

  it("an instant that is not a time writes nothing, never NaN", () => {
    expect(isoDayOf(Number.NaN)).toBe("");
    expect(formatTime(Number.NaN)).toBe("");
    expect(formatDayTime(Number.NaN, always)).toBe("");
    expect(formatDay(isoDayOf(Number.NaN), always)).toBe("");
  });

  it("writes a weekday day and finds the day of an instant", () => {
    expect(formatWeekdayDay(at("2026-12-01T08:30:00Z"), app)).toBe("Tue, 1 Dec");
    expect(formatWeekdayDay(at("2027-01-04T08:30:00Z"), app)).toBe("Mon, 4 Jan 2027");
    expect(isoDayOf(at("2026-12-31T23:30:00Z"), "Europe/Kyiv")).toBe("2027-01-01");
  });
});
