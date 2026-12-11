/** A raw value as the person reads it: `{ value, rows }` is one spelling of a merged value and the rows that hold it. */
export type Spelling = { value: string; rows: number };

// white space at either end, a run of two or more white-space characters, or a non-breaking or other Unicode space anywhere
const INVISIBLE = /^\s|\s$|\s{2,}|[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/;

/** True when a value differs from what it looks like: it has a space that the eye does not see. */
export const hasInvisibleDifference = (value: string): boolean => INVISIBLE.test(value);

/** The text of a spelling: in straight double quotes when it has an invisible difference (`"Kyiv "`), else as it is. Never a `␣` glyph. */
export const spellingText = (value: string): string => (hasInvisibleDifference(value) ? `"${value}"` : value);

const grouped = (n: number): string => n.toLocaleString("en-US");
export { grouped as groupedCount };

const UNICODE_SPACE = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/;

/**
 * The one note line of a finding: what differs between the spellings of a group, in the first of these that applies to any of them (the singular for one spelling,
 * "Some spellings ..." for more). Capital letters alone come last. `undefined` when none applies (a tab in place of a space, for example).
 */
export function differenceNote(values: readonly string[]): string | undefined {
  const kinds: { test: (v: string) => boolean; one: string; many: string }[] = [
    { test: (v) => /\s$/.test(v), one: "ends with a space", many: "end with a space" },
    { test: (v) => /^\s/.test(v), one: "starts with a space", many: "start with a space" },
    { test: (v) => /\s{2,}/.test(v), one: "has a double space", many: "have a double space" },
    { test: (v) => UNICODE_SPACE.test(v), one: "has a non-breaking space", many: "have a non-breaking space" },
    { test: (v) => v.normalize("NFKC") !== v, one: "uses a different Unicode form of the same letters", many: "use a different Unicode form of the same letters" },
  ];
  for (const k of kinds) {
    const n = values.filter(k.test).length;
    if (n === 1) return `One spelling ${k.one}.`;
    if (n > 1) return `Some spellings ${k.many}.`;
  }
  const lower = new Set(values.map((v) => v.toLowerCase()));
  return values.length > 1 && lower.size < values.length ? "Spellings differ in capital letters." : undefined;
}
