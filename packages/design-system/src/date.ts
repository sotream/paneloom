/** Pure date functions of the date filter. A day is an ISO date, `YYYY-MM-DD`; nothing here reads a clock or a time zone: "today" is always a parameter. */

export const DAY_MS = 86_400_000;
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const WEEKDAY_SHORT = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const toIso = (t: number): string => new Date(t).toISOString().slice(0, 10);
export const isoOf = (y: number, m: number, d: number): string => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;

/** Year, month (1 to 12) and day of an ISO day. */
export function parts(iso: string): { y: number; m: number; d: number } {
  return { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)), d: Number(iso.slice(8, 10)) };
}

export const addDays = (iso: string, n: number): string => toIso(utc(iso) + n * DAY_MS);
/** Days from `a` to `b` (negative when `b` is before `a`). */
export const daysBetween = (a: string, b: string): number => Math.round((utc(b) - utc(a)) / DAY_MS);
/** The days of a range, both ends included. */
export const dayCount = (from: string, to: string): number => daysBetween(from, to) + 1;
export const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Add months, keeping the day when the month has it and the last day of the month when it has not (31 Mar + 1 month is 30 Apr). */
export function addMonths(iso: string, n: number): string {
  const { y, m, d } = parts(iso);
  const t = y * 12 + (m - 1) + n;
  const ny = Math.floor(t / 12);
  const nm = (t % 12 + 12) % 12 + 1;
  return isoOf(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

/** 0 for Monday to 6 for Sunday. */
export const weekdayIndex = (iso: string): number => (new Date(utc(iso)).getUTCDay() + 6) % 7;
export const startOfWeek = (iso: string): string => addDays(iso, -weekdayIndex(iso));
export const endOfWeek = (iso: string): string => addDays(iso, 6 - weekdayIndex(iso));
export const monthStart = (iso: string): string => `${iso.slice(0, 7)}-01`;

/** "March 2026". */
export const monthTitle = (iso: string): string => `${MONTH_NAMES[parts(iso).m - 1]} ${parts(iso).y}`;
/** "Monday 2 March 2026": the accessible name of a day. */
export const dayLabel = (iso: string): string => `${WEEKDAY_NAMES[weekdayIndex(iso)]} ${parts(iso).d} ${MONTH_NAMES[parts(iso).m - 1]} ${parts(iso).y}`;

/** The six weeks of a month, Monday first, as 42 cells; a day that is not in the month is `inMonth: false` (the calendar draws those blank). */
export function monthGrid(year: number, month: number): { iso: string; inMonth: boolean }[][] {
  const first = isoOf(year, month, 1);
  const start = startOfWeek(first);
  return Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const iso = addDays(start, w * 7 + d);
      return { iso, inMonth: parts(iso).m === month && parts(iso).y === year };
    }),
  );
}

/** "2 Mar 2026" for one day, "2 – 22 Mar 2026", "28 Feb – 3 Mar 2026" or "28 Dec 2025 – 3 Jan 2026" for a range: an en dash with spaces. */
export function rangeText(from: string, to: string): string {
  const a = parts(from);
  const b = parts(to);
  const day = (x: typeof a, month: boolean, year: boolean) => `${x.d}${month ? ` ${MONTH_SHORT[x.m - 1]}` : ""}${year ? ` ${x.y}` : ""}`;
  if (from === to) return day(a, true, true);
  if (a.y === b.y && a.m === b.m) return `${a.d} – ${day(b, true, true)}`;
  if (a.y === b.y) return `${day(a, true, false)} – ${day(b, true, true)}`;
  return `${day(a, true, true)} – ${day(b, true, true)}`;
}

/** "2 – 22 Mar 2026 · 21 days". */
export const rangeSummary = (from: string, to: string): string => `${rangeText(from, to)} · ${dayCount(from, to)} ${dayCount(from, to) === 1 ? "day" : "days"}`;

export type PresetId = "per_widget" | "last_7_days" | "last_30_days" | "last_90_days" | "this_month" | "last_month" | "this_quarter" | "year_to_date";
export const PRESETS: readonly { id: PresetId; label: string }[] = [
  { id: "per_widget", label: "Per widget" },
  { id: "last_7_days", label: "Last 7 days" },
  { id: "last_30_days", label: "Last 30 days" },
  { id: "last_90_days", label: "Last 90 days" },
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "this_quarter", label: "This quarter" },
  { id: "year_to_date", label: "Year to date" },
];
export const presetLabel = (id: PresetId): string => PRESETS.find((p) => p.id === id)?.label ?? id;

/**
 * The days of a preset, counted from `today` (an ISO day, the viewer's, inclusive): Last 7/30/90 days end today; This month, This quarter and Year to date
 * start on the first day of the period and end today; Last month is the whole previous calendar month. "Per widget" has no range.
 */
export function presetRange(id: PresetId, today: string): { from: string; to: string } | undefined {
  const { y, m } = parts(today);
  switch (id) {
    case "per_widget": return undefined;
    case "last_7_days": return { from: addDays(today, -6), to: today };
    case "last_30_days": return { from: addDays(today, -29), to: today };
    case "last_90_days": return { from: addDays(today, -89), to: today };
    case "this_month": return { from: isoOf(y, m, 1), to: today };
    case "last_month": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      return { from: isoOf(py, pm, 1), to: isoOf(py, pm, daysInMonth(py, pm)) };
    }
    case "this_quarter": return { from: isoOf(y, Math.floor((m - 1) / 3) * 3 + 1, 1), to: today };
    case "year_to_date": return { from: isoOf(y, 1, 1), to: today };
  }
}

/** The value of the date filter: nothing is "Per widget"; a preset keeps its id so the check follows it; a custom range has none. */
export type DateRangeValue = { preset?: PresetId; from: string; to: string };
