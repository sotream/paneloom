import type { SchemaColumnInput, SchemaInput } from "./types.js";

const idLike = (name: string): boolean => /^id$|_id$|^uuid$|_uuid$/i.test(name);
const words = (name: string): string => name.replace(/[_-]+/g, " ").trim().toLowerCase();
const upFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * What to try on an empty dashboard, from the columns of the source and nothing else: no model call, no value from the data.
 * Numeric columns come first; a row count is offered only for a table with none. A redacted column and an id never appear. At most `max` suggestions (default 4), each a short request in English.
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
    const [m, m2] = measures;
    const t = times[0];
    const c = categories[0];
    const rows = words(table.name);
    const name = (x: SchemaColumnInput) => upFirst(words(x.name));
    // the numbers first: a measure over time, another by a category, then the first by the category and the second over time
    if (m && t) add(`${name(m)} per month`);
    if (m && c) add(`${name(m2 ?? m)} by ${words(c.name)}`);
    if (m && c) add(`${name(m)} by ${words(c.name)}`);
    if (m2 && t) add(`${name(m2)} per month`);
    if (m) add(`Total ${words(m.name)}`);
    // a count of rows says little about a table that has numbers: only a table with none gets one
    if (!m && c) add(`Number of ${rows} by ${words(c.name)}`);
    if (!m && t) add(`Number of ${rows} per month`);
    add(t ? `The latest ${rows}` : `A table of ${rows}`);
  }
  return out.slice(0, Math.max(0, max));
}
