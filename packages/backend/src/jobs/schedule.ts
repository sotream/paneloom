import type { Issue } from "../api/util.js";

/** Schedules are presets (spec job-scheduler): an alert every n minutes in elapsed time, a report on a local calendar in an IANA zone. Pure: no clock, no store. */
export type AlertSchedule = { everyMinutes: number };
export type ReportSchedule =
  | { frequency: "daily"; time: string }
  | { frequency: "weekly"; time: string; weekdays: number[] }
  | { frequency: "monthly"; time: string; dayOfMonth: number | "last" };

export type Parsed<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

const MINUTE = 60_000;
const DAY = 86_400_000;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

export function isTimeZone(name: unknown): name is string {
  // an offset such as "UTC+2" or "+02:00" is not an IANA name, although the runtime may accept some forms
  if (typeof name !== "string" || name === "" || /^[+-]|^(UTC|GMT)[+-]/i.test(name)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

function strictKeys(body: Record<string, unknown>, allowed: string[], issues: Issue[]): void {
  for (const k of Object.keys(body)) if (!allowed.includes(k)) issues.push({ path: `/schedule/${k}`, message: "Not a field of this schedule." });
}

export function parseAlertSchedule(input: unknown, minPeriod = 5): Parsed<AlertSchedule> {
  if (!isObject(input)) return { ok: false, issues: [{ path: "/schedule", message: "Must be an object." }] };
  const issues: Issue[] = [];
  strictKeys(input, ["everyMinutes"], issues);
  if (!isInt(input["everyMinutes"], minPeriod, 1440)) issues.push({ path: "/schedule/everyMinutes", message: `Must be an integer from ${minPeriod} to 1440.` });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: { everyMinutes: input["everyMinutes"] as number } };
}

/** `timezone` is validated here too, because a report's schedule is meaningless without it. */
export function parseReportSchedule(input: unknown, timezone: unknown): Parsed<{ schedule: ReportSchedule; timezone: string }> {
  const issues: Issue[] = [];
  if (!isTimeZone(timezone)) issues.push({ path: "/timezone", message: "Must be an IANA time zone name such as Europe/Kyiv." });
  if (!isObject(input)) return { ok: false, issues: [...issues, { path: "/schedule", message: "Must be an object." }] };
  const frequency = input["frequency"];
  if (frequency !== "daily" && frequency !== "weekly" && frequency !== "monthly") {
    return { ok: false, issues: [...issues, { path: "/schedule/frequency", message: "Must be daily, weekly or monthly." }] };
  }
  strictKeys(input, ["frequency", "time", ...(frequency === "weekly" ? ["weekdays"] : frequency === "monthly" ? ["dayOfMonth"] : [])], issues);
  const time = input["time"];
  if (typeof time !== "string" || !TIME.test(time)) issues.push({ path: "/schedule/time", message: "Must be HH:MM, 24-hour." });
  const weekdays = input["weekdays"];
  if (frequency === "weekly") {
    const ok = Array.isArray(weekdays) && weekdays.length >= 1 && weekdays.every((d) => isInt(d, 1, 7)) && new Set(weekdays).size === weekdays.length;
    if (!ok) issues.push({ path: "/schedule/weekdays", message: "Must be 1 to 7 distinct ISO weekdays (1 is Monday)." });
  }
  const dayOfMonth = input["dayOfMonth"];
  if (frequency === "monthly" && dayOfMonth !== "last" && !isInt(dayOfMonth, 1, 28)) {
    issues.push({ path: "/schedule/dayOfMonth", message: 'Must be an integer from 1 to 28 or "last".' });
  }
  if (issues.length > 0) return { ok: false, issues };
  const schedule = { frequency, time: time as string, ...(frequency === "weekly" ? { weekdays: [...(weekdays as number[])].sort((a, b) => a - b) } : {}), ...(frequency === "monthly" ? { dayOfMonth } : {}) } as ReportSchedule;
  return { ok: true, value: { schedule, timezone: timezone as string } };
}

/** First alert slot after `afterMs`: anchor + k * n minutes, k >= 0. */
export function nextIntervalSlot(anchorMs: number, everyMinutes: number, afterMs: number): number {
  const step = everyMinutes * MINUTE;
  return anchorMs + Math.max(0, Math.floor((afterMs - anchorMs) / step) + 1) * step;
}

// --- zones: the one rule of the spec, from Intl alone ---

const formatters = new Map<string, Intl.DateTimeFormat>();
function parts(zone: string, ms: number): { y: number; mo: number; d: number; h: number; mi: number } {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    formatters.set(zone, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return { y: p["year"]!, mo: p["month"]!, d: p["day"]!, h: p["hour"]!, mi: p["minute"]! };
}

/** Offset of the zone from UTC at an instant, in minutes. */
function offsetAt(zone: string, ms: number): number {
  const p = parts(zone, ms);
  return (Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - Math.floor(ms / MINUTE) * MINUTE) / MINUTE;
}

/**
 * Wall time on a local date to an instant. One instant: it. None (a gap): the wall time plus the gap, i.e. the wall time read with the
 * offset from before the jump. Two (repeated): the first. Null when the zone has no such local date (a skipped day).
 */
export function wallToInstant(zone: string, y: number, mo: number, d: number, h: number, mi: number): number | null {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // ponytail: assumes at most one offset change within a day of the wall time, true for every zone in the tz database
  const before = offsetAt(zone, wall - DAY);
  const after = offsetAt(zone, wall + DAY);
  const valid = [...new Set([before, after])].map((o) => wall - o * MINUTE).filter((t) => offsetAt(zone, t) === (wall - t) / MINUTE);
  const instant = valid.length > 0 ? Math.min(...valid) : wall - before * MINUTE;
  const got = parts(zone, instant);
  return got.y === y && got.mo === mo && got.d === d ? instant : null;
}

/** First slot of a report strictly after `afterMs`, from the local calendar (never +24 h). */
export function nextReportSlot(schedule: ReportSchedule, zone: string, afterMs: number): number | null {
  const [h, mi] = schedule.time.split(":").map(Number) as [number, number];
  const start = parts(zone, afterMs);
  // a month holds at most 31 dates, so 400 days always reach the next slot of a valid schedule
  for (let i = -1; i < 400; i++) {
    const date = new Date(Date.UTC(start.y, start.mo - 1, start.d + i));
    const [y, mo, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
    const isoWeekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
    const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const on =
      schedule.frequency === "daily" ||
      (schedule.frequency === "weekly" && schedule.weekdays.includes(isoWeekday)) ||
      (schedule.frequency === "monthly" && d === (schedule.dayOfMonth === "last" ? lastDay : schedule.dayOfMonth));
    if (!on) continue;
    const t = wallToInstant(zone, y, mo, d, h, mi);
    if (t !== null && t > afterMs) return t;
  }
  return null;
}
