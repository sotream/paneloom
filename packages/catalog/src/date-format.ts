/**
 * The one place that writes a date for a person (`date-formats`): a day "4 Dec 2026", a range "1 Feb – 31 Mar 2026", a date with a time "4 Dec 2026, 14:30",
 * a bucketed value "Q1 2026". Pure: the clock (`nowMs`) and the time zone are parameters. The English month names are fixed here, never the browser's locale.
 * A day is an ISO date `YYYY-MM-DD`; a longer ISO text is read by its first ten characters.
 */

export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * Where the year is written: `always` for a date from the data, `unless-current` for a date of a thing in the app (then `nowMs`, and the `zone` of the viewer,
 * say which year is the current one). There is no default: the caller decides.
 */
export type YearRule = { year: "always" } | { year: "unless-current"; nowMs: number; zone?: string };

type Ymd = { y: number; m: number; d: number };
type Clock = Ymd & { hh: number; mm: number; ss: number; weekday: number };

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})/;
/** The year, month (1 to 12) and day of the start of an ISO date or date-time, or undefined. */
export function ymdOf(text: string): Ymd | undefined {
  const m = DAY_RE.exec(text);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : undefined;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
/** The calendar and clock parts of an instant in a zone (the viewer's own when `zone` is undefined). */
function clockOf(ms: number, zone?: string): Clock {
  // an instant that is not a time (a missing field read as a number) must not throw on a screen
  if (!Number.isFinite(ms)) return { y: Number.NaN, m: Number.NaN, d: Number.NaN, hh: Number.NaN, mm: Number.NaN, ss: Number.NaN, weekday: 0 };
  if (zone === "UTC") {
    const d = new Date(ms);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds(), weekday: d.getUTCDay() };
  }
  const key = zone ?? "";
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { ...(zone && { timeZone: zone }), hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "short" });
    formatters.set(key, f);
  }
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return { y: Number(p["year"]), m: Number(p["month"]), d: Number(p["day"]), hh: Number(p["hour"]) % 24, mm: Number(p["minute"]), ss: Number(p["second"]), weekday: WEEKDAY_SHORT.indexOf(p["weekday"] as (typeof WEEKDAY_SHORT)[number]) };
}

const pad = (n: number) => String(n).padStart(2, "0");
const withYear = (y: number, rule: YearRule): boolean => rule.year === "always" || y !== clockOf(rule.nowMs, rule.zone).y;

/** The ISO day of an instant in a zone (the viewer's own when `zone` is undefined). */
export function isoDayOf(ms: number, zone?: string): string {
  if (!Number.isFinite(ms)) return "";
  const c = clockOf(ms, zone);
  return `${String(c.y).padStart(4, "0")}-${pad(c.m)}-${pad(c.d)}`;
}

const dayOf = (x: Ymd, rule: YearRule): string => `${x.d} ${MONTH_SHORT[x.m - 1]}${withYear(x.y, rule) ? ` ${x.y}` : ""}`;

/** "4 Dec 2026", or "4 Dec" when the rule leaves the year out. Text that is not an ISO day is returned as it is. */
export function formatDay(iso: string, rule: YearRule): string {
  const x = ymdOf(iso);
  return x ? dayOf(x, rule) : iso;
}

/** "Mon, 1 Dec" or "Mon, 4 Jan 2027": a day of an instant with its weekday. */
export function formatWeekdayDay(ms: number, rule: YearRule): string {
  const c = clockOf(ms, rule.year === "unless-current" ? rule.zone : undefined);
  return `${WEEKDAY_SHORT[c.weekday]}, ${dayOf(c, rule)}`;
}

/**
 * "2 – 22 Mar 2026", "1 Feb – 31 Mar 2026", "28 Dec 2025 – 3 Jan 2026"; one day is "4 Dec 2026". With `sentence` the dash is "to", for the text of a sentence
 * ("1 to 28 Feb 2025", after "from"). Text that is not an ISO day is joined as "x to y".
 */
export function formatRange(from: string, to: string, o: { sentence?: boolean } = {}): string {
  const a = ymdOf(from);
  const b = ymdOf(to);
  if (!a || !b) return `${from} to ${to}`;
  const sep = o.sentence ? " to " : " – ";
  const all = { year: "always" } as const;
  const part = (x: Ymd, month: boolean, year: boolean) => `${x.d}${month ? ` ${MONTH_SHORT[x.m - 1]}` : ""}${year ? ` ${x.y}` : ""}`;
  if (a.y === b.y && a.m === b.m && a.d === b.d) return dayOf(b, all);
  if (a.y === b.y && a.m === b.m) return `${part(a, false, false)}${sep}${dayOf(b, all)}`;
  if (a.y === b.y) return `${part(a, true, false)}${sep}${dayOf(b, all)}`;
  return `${dayOf(a, all)}${sep}${dayOf(b, all)}`;
}

/** "from 1 to 28 Feb 2025", or "on 28 Feb 2025" for one day: a range inside a sentence. */
export function formatRangeInSentence(from: string, to: string): string {
  const a = ymdOf(from);
  const b = ymdOf(to);
  const one = a && b && a.y === b.y && a.m === b.m && a.d === b.d;
  return `${one ? "on" : "from"} ${formatRange(from, to, { sentence: true })}`;
}

export type DayTimeOptions = {
  /** An IANA zone; "UTC" for a timestamp of the data and for email. The viewer's zone when undefined. */
  zone?: string;
  /** ":05" after the minutes (a tooltip). */
  seconds?: boolean;
  /** " UTC" at the end (email, tooltip of a raw timestamp). */
  suffix?: boolean;
};

/** "4 Dec 2026, 14:30": a day, a comma and the time in 24 hours with leading zeros, never AM or PM. */
export function formatDayTime(ms: number, rule: YearRule, o: DayTimeOptions = {}): string {
  if (!Number.isFinite(ms)) return "";
  const c = clockOf(ms, o.zone);
  const day = dayOf(c, rule.year === "always" ? rule : { ...rule, zone: rule.zone ?? o.zone });
  return `${day}, ${pad(c.hh)}:${pad(c.mm)}${o.seconds ? `:${pad(c.ss)}` : ""}${o.suffix ? " UTC" : ""}`;
}

/** "14:02": the time of an instant in 24 hours with leading zeros, in a zone (the viewer's own when undefined). */
export function formatTime(ms: number, zone?: string): string {
  if (!Number.isFinite(ms)) return "";
  const c = clockOf(ms, zone);
  return `${pad(c.hh)}:${pad(c.mm)}`;
}

/** The zone as an IANA name the runtime knows, or undefined (the viewer's own) for a name it does not. */
export function knownZone(zone?: string): string | undefined {
  if (!zone) return undefined;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

// a timestamp: a day, a time, an optional zone (none means UTC)
const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?$/;
/** The instant of an ISO timestamp text (a text with no zone is UTC), or undefined when the text is not one. */
export function timestampMs(text: string): number | undefined {
  if (!TIMESTAMP_RE.test(text)) return undefined;
  const iso = text.replace(" ", "T");
  const ms = Date.parse(/(Z|[+-]\d{2}(:?\d{2})?)$/.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(ms) ? undefined : ms;
}
/** Whether a text is an ISO timestamp (a day and a time). */
export const isTimestamp = (text: string): boolean => timestampMs(text) !== undefined;
/** Whether an instant is 00:00:00 UTC. */
export const isMidnightUtc = (ms: number): boolean => ms % 86_400_000 === 0;

/**
 * A raw timestamp of the data: "1 Feb 2026, 14:30" in UTC, the year always; `dayOnly` (every value of the column is at midnight) writes "1 Feb 2026";
 * `full` is the tooltip, "1 Feb 2026, 14:30:05 UTC". Text that is not a timestamp is returned as it is.
 */
export function formatTimestamp(text: string, o: { dayOnly?: boolean; full?: boolean } = {}): string {
  const ms = timestampMs(text);
  if (ms === undefined) return text;
  const all = { year: "always" } as const;
  if (o.dayOnly && !o.full) return formatDay(isoDayOf(ms, "UTC"), all);
  return formatDayTime(ms, all, { zone: "UTC", ...(o.full && { seconds: true, suffix: true }) });
}

export type Bucket = "day" | "week" | "month" | "quarter" | "year" | "hour";

/**
 * A bucketed value by its bucket: day or week "1 Feb 2026", month "Feb 2026", quarter "Q1 2026", year "2026", hour "1 Feb 2026, 14:00"; the year is always written.
 * With no known bucket a day. A value that is not an ISO date is returned as it is.
 */
export function formatBucketDate(value: string, bucket?: string): string {
  const x = ymdOf(value);
  if (!x) return value;
  const all = { year: "always" } as const;
  switch (bucket) {
    case "month": return `${MONTH_SHORT[x.m - 1]} ${x.y}`;
    case "quarter": return `Q${Math.floor((x.m - 1) / 3) + 1} ${x.y}`;
    case "year": return String(x.y);
    case "hour": return `${dayOf(x, all)}, ${value.slice(11, 13) || "00"}:00`;
    default: return dayOf(x, all);
  }
}
