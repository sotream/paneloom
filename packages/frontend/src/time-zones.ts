// The time zone rows of the report dialog (alerts-screens "Time zone rows" to "Stored and saved time zones"). Pure: the clock and the browser's list are parameters.
import type { SelectOption } from "@paneloom/design-system";

/**
 * Renamed zones, old name to current IANA name. V8 (Chrome, Node) still lists and reports the old names (`Europe/Kiev`), Firefox and Safari the current ones. A checked-in table
 * because `Intl` cannot do this: V8 canonicalises to the old name. `Europe/Uzhgorod` and `Europe/Zaporozhye` (merged into Kyiv) are for stored values; the other pairs are what
 * `Intl.supportedValuesOf("timeZone")` reports. A zone missing from here only keeps its browser label; the unit test checks the pairs.
 */
export const ZONE_RENAMES: Readonly<Record<string, string>> = {
  "Africa/Asmera": "Africa/Asmara",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Catamarca": "America/Argentina/Catamarca",
  "America/Coral_Harbour": "America/Atikokan",
  "America/Cordoba": "America/Argentina/Cordoba",
  "America/Godthab": "America/Nuuk",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Jujuy": "America/Argentina/Jujuy",
  "America/Louisville": "America/Kentucky/Louisville",
  "America/Mendoza": "America/Argentina/Mendoza",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "Europe/Uzhgorod": "Europe/Kyiv",
  "Europe/Zaporozhye": "Europe/Kyiv",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
};

/** The current IANA name of a zone id. */
export const currentZone = (id: string): string => ZONE_RENAMES[id] ?? id;

/** The city: the last segment of the current name with "_" as a space; "UTC" for `UTC`. */
export const zoneLabel = (id: string): string => (currentZone(id).split("/").pop() ?? id).replaceAll("_", " ");

/** The offset of a zone from UTC in minutes at `now` (summer time counts); `undefined` when the browser does not know the zone. */
export function utcOffset(id: string, now: Date): number | undefined {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: id, timeZoneName: "longOffset" }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value ?? "";
    const m = /^GMT(?:([+−-])(\d{2}):(\d{2}))?$/.exec(part);
    if (!m) return undefined;
    return m[1] ? (m[1] === "+" ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  } catch {
    return undefined;
  }
}

/** "UTC+2", "UTC+5:30", "UTC−3" (U+2212), "UTC+0". */
export function offsetText(minutes: number): string {
  const abs = Math.abs(minutes);
  const mm = abs % 60;
  return `UTC${minutes < 0 ? "−" : "+"}${Math.floor(abs / 60)}${mm ? `:${String(mm).padStart(2, "0")}` : ""}`;
}

export type ZoneOption = SelectOption & { offset: number | undefined };

/** The rows: every listed zone under its current name once, a `UTC` row and the viewer's and the stored zone when the list lacks them; by offset, then label, then name. */
export function zoneOptions(list: readonly string[], own: string, stored: string | undefined, now: Date): ZoneOption[] {
  const ids = new Set([...list, ...(stored ? [stored] : []), own].map(currentZone));
  ids.add("UTC");
  return [...ids]
    .map((value): ZoneOption => {
      const offset = utcOffset(value, now);
      const terms = Object.entries(ZONE_RENAMES).filter(([, to]) => to === value).map(([from]) => from);
      return { value, label: zoneLabel(value), trailing: offset === undefined ? "" : offsetText(offset), terms, offset };
    })
    .sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0) || a.label.localeCompare(b.label, "en") || (a.value < b.value ? -1 : 1));
}

const OFFSET_QUERY = /^(?:utc|gmt)?\s*([+\-−])\s*(\d{1,2})(?::(\d{2}))?$/i;
const plain = (s: string) => s.toLowerCase().replaceAll("_", " ");

/** A query matches the label, the name or an old name (case-insensitively, "_" and a space alike), or, written as an offset, the rows of that offset (hours only: that whole hour). */
export function zoneMatches(option: ZoneOption, query: string): boolean {
  const q = query.trim();
  const m = OFFSET_QUERY.exec(q);
  if (m) {
    if (option.offset === undefined) return false;
    const sign = m[1] === "+" ? 1 : -1;
    const from = Number(m[2]) * 60 + Number(m[3] ?? 0);
    const to = m[3] === undefined ? from + 59 : from;
    const abs = option.offset * sign;
    return abs >= from && abs <= to;
  }
  const n = plain(q);
  return [option.label, option.value, ...(option.terms ?? [])].some((t) => plain(t).includes(n));
}
