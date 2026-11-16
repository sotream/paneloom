import type { SchemaColumnInput, SchemaInput } from "./types.js";

const idLike = (name: string): boolean => /^id$|_id$|^uuid$|_uuid$/i.test(name);
const words = (name: string): string => name.replace(/[_-]+/g, " ").trim().toLowerCase();
const upFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * What to try on an empty dashboard, from the columns of the source and nothing else: no model call, no value from the data.
 * A redacted column and an id never appear. At most `max` suggestions (default 4), each a short request in English.
 */
export function suggestPrompts(schema: SchemaInput, max = 4): string[] {
  const out: string[] = [];
  const add = (s: string) => {
    if (!out.includes(s)) out.push(s);
  };
  for (const table of schema.tables) {
    const usable = table.columns.filter((c: SchemaColumnInput) => c.redacted !== true && !idLike(c.name));
    const measures = usable.filter((c) => c.type === "number");
    const times = usable.filter((c) => c.type === "date" || c.type === "timestamp");
    // a text column with few values (or of unknown size) is a category; one with many is a name or free text
    const categories = usable.filter((c) => c.type === "text" && (c.distinct === undefined || c.distinct <= 20));
    const m = measures[0];
    const t = times[0];
    const c = categories[0];
    const rows = words(table.name);
    if (m && t) add(`${upFirst(words(m.name))} per month`);
    if (m && c) add(`${upFirst(words(m.name))} by ${words(c.name)}`);
    if (c) add(`Number of ${rows} by ${words(c.name)}`);
    if (t) add(`Number of ${rows} per month`);
    if (m) add(`Total ${words(m.name)}`);
    add(t ? `The latest ${rows}` : `A table of ${rows}`);
  }
  return out.slice(0, Math.max(0, max));
}
