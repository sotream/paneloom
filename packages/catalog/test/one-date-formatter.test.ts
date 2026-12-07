import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// `date-formats` "One formatter": no screen writes a date with the browser's formatters or its own month table; `@paneloom/catalog` `date-format.ts` does.
const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));
const ROOTS = ["frontend/src", "design-system/src", "backend/src"];

// Files that may name one of the calls: the time zone logic is not display. Each with the reason.
const ALLOWED: Record<string, string> = {
  "frontend/src/time-zones.ts": "the offset of a time zone for the zone picker, not a date",
  "frontend/src/screens/report-dialog.tsx": "reads the viewer's zone name with resolvedOptions, writes no date",
  "backend/src/jobs/schedule.ts": "the scheduler's time zone arithmetic (wall clock parts of an instant), not a date text",
  "design-system/src/date.ts": "the calendar's long month names (\"March 2026\" heading, day names for screen readers), not a date text",
};

const FORBIDDEN: [string, RegExp][] = [
  ["toLocaleDateString", /toLocaleDateString/],
  ["toLocaleTimeString", /toLocaleTimeString/],
  ["Intl.DateTimeFormat", /Intl\.DateTimeFormat/],
  // a number is `toLocaleString("en-US")` or has digit options; with no argument, or with a date option (month, hour, timeZone ...), or on a Date, it writes a date
  ["toLocaleString() of a date", /\.toLocaleString\(\s*\)|\.toLocaleString\([^)]*\b(year|month|day|hour|minute|weekday|timeZone|dateStyle|timeStyle)\b|\bnew Date\([^)]*\)\.toLocaleString/],
  // a time written by hand (HH:mm from the clock parts) instead of `formatTime`
  ["a hand-written time", /\.(getHours|getMinutes|getUTCHours|getUTCMinutes)\(/],
  ["a month table", /\bconst\s+(MONTHS?|MONTH_SHORT|MONTH_NAMES)\w*\s*(:[^=]+)?=\s*\[/],
];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [path] : [];
  });
}

export function offenders(files: Record<string, string>): string[] {
  return Object.entries(files).flatMap(([file, text]) => (ALLOWED[file] ? [] : FORBIDDEN.filter(([, re]) => re.test(text)).map(([what]) => `${file}: ${what}`)));
}

describe("one formatter for dates", () => {
  it("no source file under the screens, the design system or the email text writes its own date", () => {
    const files = Object.fromEntries(
      ROOTS.flatMap((root) => sources(join(PACKAGES, root))).map((f) => [relative(PACKAGES, f).split(sep).join("/"), readFileSync(f, "utf8")]),
    );
    expect(Object.keys(files).length).toBeGreaterThan(50);
    expect(offenders(files)).toEqual([]);
  });

  it("names the file that calls toLocaleDateString", () => {
    expect(offenders({ "frontend/src/screens/New.tsx": 'const d = new Date(x).toLocaleDateString("en-US");' })).toEqual(["frontend/src/screens/New.tsx: toLocaleDateString"]);
    expect(offenders({ "frontend/src/a.ts": 'const n = (1234).toLocaleString("en-US");' })).toEqual([]);
    expect(offenders({ "frontend/src/b.ts": 'when.toLocaleString("en-US", { month: "short" });' })).toEqual(["frontend/src/b.ts: toLocaleString() of a date"]);
    expect(offenders({ "frontend/src/d.ts": "d.getHours()" })).toEqual(["frontend/src/d.ts: a hand-written time"]);
    expect(offenders({ "backend/src/c.ts": "x.toLocaleString();" })).toEqual(["backend/src/c.ts: toLocaleString() of a date"]);
  });

  it("the allow list names files that exist", () => {
    for (const file of Object.keys(ALLOWED)) expect(statSync(join(PACKAGES, file)).isFile()).toBe(true);
  });
});
