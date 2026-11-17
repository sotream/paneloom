import { describe, expect, it } from "vitest";
import { nextIntervalSlot, nextReportSlot, parseAlertSchedule, parseReportSchedule, wallToInstant, type ReportSchedule } from "../src/jobs/schedule.js";

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString().replace(".000Z", "Z"));
const utc = (s: string) => Date.parse(s);
const daily = (time: string): ReportSchedule => ({ frequency: "daily", time });
/** The slots after `from`, one per call. */
const slots = (s: ReportSchedule, zone: string, from: string, n: number) => {
  const out: string[] = [];
  let t = utc(from);
  for (let i = 0; i < n; i++) {
    t = nextReportSlot(s, zone, t)!;
    out.push(iso(t)!);
  }
  return out;
};

describe("daily slots across a clock change (the vectors of specs/job-scheduler, run, not worked by hand)", () => {
  it("America/New_York 02:30, spring forward on 2026-03-08: a time that does not exist moves forward by the gap", () => {
    expect(slots(daily("02:30"), "America/New_York", "2026-03-06T12:00:00Z", 3)).toEqual(["2026-03-07T07:30:00Z", "2026-03-08T07:30:00Z", "2026-03-09T06:30:00Z"]);
  });
  it("America/New_York 01:30, fall back on 2026-11-01: a time that happens twice is the first, and fires once", () => {
    expect(slots(daily("01:30"), "America/New_York", "2026-10-31T12:00:00Z", 3)).toEqual(["2026-11-01T05:30:00Z", "2026-11-02T06:30:00Z", "2026-11-03T06:30:00Z"]);
    // after the first 01:30 the same local date has no second slot, even though 01:30 EST is still ahead
    expect(iso(nextReportSlot(daily("01:30"), "America/New_York", utc("2026-11-01T05:30:00Z")))).toBe("2026-11-02T06:30:00Z");
  });
  it("Europe/Kyiv 03:30, 2026-03-29 (03:00 to 04:00) and 2026-10-25 (04:00 back to 03:00)", () => {
    expect(slots(daily("03:30"), "Europe/Kyiv", "2026-03-27T12:00:00Z", 3)).toEqual(["2026-03-28T01:30:00Z", "2026-03-29T01:30:00Z", "2026-03-30T00:30:00Z"]);
    expect(slots(daily("03:30"), "Europe/Kyiv", "2026-10-23T12:00:00Z", 3)).toEqual(["2026-10-24T00:30:00Z", "2026-10-25T00:30:00Z", "2026-10-26T01:30:00Z"]);
  });
  it("a time that is not in the gap or the overlap is plain, and the day is never 24 hours added", () => {
    expect(slots(daily("08:00"), "America/New_York", "2026-03-07T00:00:00Z", 3)).toEqual(["2026-03-07T13:00:00Z", "2026-03-08T12:00:00Z", "2026-03-09T12:00:00Z"]);
  });
  it("a zone with a 30-minute offset and UTC", () => {
    expect(slots(daily("08:30"), "Asia/Kolkata", "2026-06-01T00:00:00Z", 2)).toEqual(["2026-06-01T03:00:00Z", "2026-06-02T03:00:00Z"]);
    expect(slots(daily("23:59"), "UTC", "2026-06-01T23:59:00Z", 1)).toEqual(["2026-06-02T23:59:00Z"]);
  });
  it("a day the zone does not have has no slot (Pacific/Apia skipped 2011-12-30)", () => {
    expect(wallToInstant("Pacific/Apia", 2011, 12, 30, 8, 0)).toBeNull();
    expect(slots(daily("08:00"), "Pacific/Apia", "2011-12-29T00:00:00Z", 2)).toEqual(["2011-12-29T18:00:00Z", "2011-12-30T18:00:00Z"]); // 08:00 at -10 on the 29th, then 08:00 on the 31st at +14
  });
});

describe("weekly and monthly", () => {
  it("weekly Monday and Thursday 08:30 in Kyiv, after 2026-02-26 12:00 UTC", () => {
    const s: ReportSchedule = { frequency: "weekly", weekdays: [1, 4], time: "08:30" };
    expect(slots(s, "Europe/Kyiv", "2026-02-26T12:00:00Z", 3)).toEqual(["2026-03-02T06:30:00Z", "2026-03-05T06:30:00Z", "2026-03-09T06:30:00Z"]);
  });
  it("monthly last: February, a leap February, a 31-day month", () => {
    const s: ReportSchedule = { frequency: "monthly", dayOfMonth: "last", time: "23:30" };
    expect(slots(s, "UTC", "2026-02-26T12:00:00Z", 2)).toEqual(["2026-02-28T23:30:00Z", "2026-03-31T23:30:00Z"]);
    expect(slots(s, "UTC", "2028-02-01T00:00:00Z", 1)).toEqual(["2028-02-29T23:30:00Z"]);
    expect(slots(s, "UTC", "2027-12-31T23:30:00Z", 1)).toEqual(["2028-01-31T23:30:00Z"]);
  });
  it("monthly day 28 and day 1, crossing the year", () => {
    expect(slots({ frequency: "monthly", dayOfMonth: 28, time: "09:00" }, "UTC", "2026-02-28T09:00:00Z", 2)).toEqual(["2026-03-28T09:00:00Z", "2026-04-28T09:00:00Z"]);
    expect(slots({ frequency: "monthly", dayOfMonth: 1, time: "00:00" }, "Europe/Kyiv", "2026-12-15T00:00:00Z", 1)).toEqual(["2026-12-31T22:00:00Z"]);
  });
  it("a monthly slot in a gap moves forward on the same date", () => {
    expect(slots({ frequency: "monthly", dayOfMonth: "last", time: "03:30" }, "Europe/Kyiv", "2026-03-01T00:00:00Z", 1)).toEqual(["2026-03-31T00:30:00Z"]);
  });
  it("far future (year 2100) and the exact instant of a slot is not 'after'", () => {
    expect(iso(nextReportSlot(daily("12:00"), "America/New_York", utc("2100-07-04T00:00:00Z")))).toBe("2100-07-04T16:00:00Z");
    expect(iso(nextReportSlot(daily("12:00"), "UTC", utc("2026-01-01T12:00:00Z")))).toBe("2026-01-02T12:00:00Z");
  });
  it("a whole year of daily slots has one per local date across both New York changes", () => {
    const s = daily("02:30");
    let t = utc("2026-01-01T00:00:00Z");
    const dates = new Set<string>();
    for (let i = 0; i < 365; i++) {
      t = nextReportSlot(s, "America/New_York", t)!;
      dates.add(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(t));
    }
    expect(dates.size).toBe(365);
  });
});

describe("alert slots are elapsed time from the anchor", () => {
  const anchor = utc("2026-11-17T10:03:00Z");
  it("first slot after an instant", () => {
    expect(iso(nextIntervalSlot(anchor, 5, utc("2026-11-17T10:03:00Z")))).toBe("2026-11-17T10:08:00Z");
    expect(iso(nextIntervalSlot(anchor, 5, utc("2026-11-17T10:07:59Z")))).toBe("2026-11-17T10:08:00Z");
    expect(iso(nextIntervalSlot(anchor, 1440, utc("2026-11-19T00:00:00Z")))).toBe("2026-11-19T10:03:00Z");
    expect(iso(nextIntervalSlot(anchor, 5, utc("2026-11-17T09:00:00Z")))).toBe("2026-11-17T10:03:00Z"); // before the anchor
  });
});

describe("validation", () => {
  const bad = (r: { ok: boolean; issues?: { path: string }[] }) => (r.ok ? null : r.issues!.map((i) => i.path));
  it("a valid weekly report in Kyiv", () => {
    const r = parseReportSchedule({ frequency: "weekly", weekdays: [4, 1], time: "08:30" }, "Europe/Kyiv");
    expect(r).toEqual({ ok: true, value: { schedule: { frequency: "weekly", weekdays: [1, 4], time: "08:30" }, timezone: "Europe/Kyiv" } });
  });
  it("each bad report value names its path", () => {
    const cases: [unknown, unknown, string][] = [
      [{ frequency: "monthly", dayOfMonth: 31, time: "08:00" }, "UTC", "/schedule/dayOfMonth"],
      [{ frequency: "monthly", dayOfMonth: 29, time: "08:00" }, "UTC", "/schedule/dayOfMonth"],
      [{ frequency: "monthly", dayOfMonth: 0, time: "08:00" }, "UTC", "/schedule/dayOfMonth"],
      [{ frequency: "monthly", time: "08:00" }, "UTC", "/schedule/dayOfMonth"],
      [{ frequency: "daily", time: "24:00" }, "UTC", "/schedule/time"],
      [{ frequency: "daily", time: "8:00" }, "UTC", "/schedule/time"],
      [{ frequency: "daily", time: "08:00:00" }, "UTC", "/schedule/time"],
      [{ frequency: "weekly", weekdays: [], time: "08:00" }, "UTC", "/schedule/weekdays"],
      [{ frequency: "weekly", weekdays: [1, 1], time: "08:00" }, "UTC", "/schedule/weekdays"],
      [{ frequency: "weekly", weekdays: [0], time: "08:00" }, "UTC", "/schedule/weekdays"],
      [{ frequency: "weekly", weekdays: [8], time: "08:00" }, "UTC", "/schedule/weekdays"],
      [{ frequency: "weekly", time: "08:00" }, "UTC", "/schedule/weekdays"],
      [{ frequency: "daily", time: "08:00", weekdays: [1] }, "UTC", "/schedule/weekdays"],
      [{ frequency: "daily", time: "08:00", extra: 1 }, "UTC", "/schedule/extra"],
      [{ frequency: "hourly", time: "08:00" }, "UTC", "/schedule/frequency"],
      [{ frequency: "daily", time: "08:00" }, "UTC+2", "/timezone"],
      [{ frequency: "daily", time: "08:00" }, "+02:00", "/timezone"],
      [{ frequency: "daily", time: "08:00" }, "", "/timezone"],
      [{ frequency: "daily", time: "08:00" }, undefined, "/timezone"],
      [{ frequency: "daily", time: "08:00" }, "Mars/Olympus", "/timezone"],
      ["daily", "UTC", "/schedule"],
    ];
    for (const [schedule, tz, path] of cases) expect(bad(parseReportSchedule(schedule, tz)), JSON.stringify([schedule, tz])).toContain(path);
  });
  it("alert intervals: 5 to 1440, integers, no other key", () => {
    for (const n of [5, 60, 1440]) expect(parseAlertSchedule({ everyMinutes: n }).ok).toBe(true);
    for (const n of [1, 4, 1441, 5.5, "5", null, undefined]) expect(bad(parseAlertSchedule({ everyMinutes: n })), String(n)).toEqual(["/schedule/everyMinutes"]);
    expect(parseAlertSchedule({ everyMinutes: 1 }, 1).ok).toBe(true); // JOBS_MIN_PERIOD
    expect(bad(parseAlertSchedule({ everyMinutes: 5, timezone: "UTC" }))).toEqual(["/schedule/timezone"]);
  });
});
