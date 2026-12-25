import { humanColumn, humanField, inSentence } from "@paneloom/catalog";
import type { SchemaColumnInput, SchemaInput } from "./types.js";

export type SuggestionType = "KpiCard" | "LineChart" | "BarChart" | "DataTable";
export interface Suggestion {
  text: string;
  type: SuggestionType;
}

/** A safety cap on the `all` list (a source with many wide tables): generation stops here, the order is kept. */
export const ALL_CAP = 500;
const idLike = (name: string): boolean => /^id$|_id$|^uuid$|_uuid$/i.test(name);
const NOT_ROWS = new Set(["data", "dataset", "table", "sheet", "export", "file", "csv", "raw", "temp", "tmp", "view"]);
// inside a sentence a readable name starts in lower case; at the start of an idea it keeps its capital
const inside = (c: SchemaColumnInput): string => inSentence(humanColumn(c.name));

/** The last word of the table's readable name when it is a plain word, else "rows". */
function rowsWord(table: string): string {
  const last = humanField(table).split(" ").pop()!.toLowerCase();
  return /^\p{L}{3,}$/u.test(last) && !NOT_ROWS.has(last) ? last : "rows";
}

/**
 * What to try on an empty dashboard, from the columns of the source and nothing else: no model call, no value from the data.
 * The ideas come from one main table, one idea per type (KPI, line, bar, table), each with its `type`. A redacted column and an id never appear. At most `max` ideas (default 4), each a short request in English.
 * With `{ all: true }` (the ideas menu of the message field) the cap and the single main table go: every table in schema order, the main one first, gives every measure a
 * KPI, every measure with the first time column a line, every category × measure a bar and one table idea; a text of several tables carries each table's name.
 */
export function suggestPrompts(schema: SchemaInput, opts: number | { all?: boolean; max?: number } = 4): Suggestion[] {
  const all = typeof opts === "object" && opts.all === true;
  const max = typeof opts === "number" ? opts : (opts.max ?? 4);
  const info = schema.tables.map((table) => {
    const usable = table.columns.filter((c: SchemaColumnInput) => c.redacted !== true && !idLike(c.name));
    return {
      table,
      measures: usable.filter((c) => c.type === "number"),
      times: usable.filter((c) => c.type === "date" || c.type === "timestamp"),
      // a text column with few values (or of unknown size) is a category; one with many is a name or free text
      categories: usable.filter((c) => c.type === "text" && (c.distinct === undefined || c.distinct <= 20)),
    };
  });
  const main =
    info.find((i) => i.measures.length > 0 && (i.times.length > 0 || i.categories.length > 0)) ??
    info.find((i) => i.measures.length > 0) ??
    info.find((i) => i.times.length > 0 || i.categories.length > 0) ??
    info[0];
  if (!main) return [];
  if (all) {
    const out: (Suggestion & { from: string })[] = [];
    const seen = new Set<string>();
    let from = "";
    const add = (text: string, type: SuggestionType) => {
      const key = `${text}\n${from}`.toLowerCase();
      if (out.length < ALL_CAP && !seen.has(key)) {
        seen.add(key);
        out.push({ text, type, from });
      }
    };
    for (const i of [main, ...info.filter((x) => x !== main)]) {
      if (out.length >= ALL_CAP) break;
      if (i !== main && i.measures.length + i.times.length + i.categories.length === 0) continue;
      from = inSentence(humanField(i.table.name));
      const rows = rowsWord(i.table.name);
      const t = i.times[0];
      const ms = i.measures.length ? i.measures : [undefined];
      for (const m of ms) add(m ? `Total ${inside(m)}` : `Number of ${rows}`, "KpiCard");
      if (t) for (const m of ms) add(m ? `${humanColumn(m.name)} per month` : `Number of ${rows} per month`, "LineChart");
      // the card's bar uses the second measure, so it comes first and the card's text is the first bar idea
      const bars = i.measures.length > 1 ? [i.measures[1], ...i.measures.filter((_, k) => k !== 1)] : ms;
      for (const c of i.categories) for (const m of bars) add(m ? `${humanColumn(m.name)} by ${inside(c)}` : `Number of ${rows} by ${inside(c)}`, "BarChart");
      if (t) add(`Latest ${rows}`, "DataTable");
      else if (i.measures[0]) add(`Top 10 ${rows} by ${inside(i.measures[0])}`, "DataTable");
    }
    // a text that more than one table gives carries the table's name, on each of its rows
    const times = new Map<string, number>();
    for (const s of out) times.set(s.text.toLowerCase(), (times.get(s.text.toLowerCase()) ?? 0) + 1);
    return out.map(({ text, type, from }) => ({ text: times.get(text.toLowerCase())! > 1 ? `${text}, ${from}` : text, type }));
  }
  const rows = rowsWord(main.table.name);
  const [m, m2] = main.measures;
  const t = main.times[0];
  const c = main.categories[0];
  const out: Suggestion[] = [];
  const add = (text: string, type: SuggestionType) => {
    if (!out.some((s) => s.text.toLowerCase() === text.toLowerCase())) out.push({ text, type });
  };
  add(m ? `Total ${inside(m)}` : `Number of ${rows}`, "KpiCard");
  if (t) add(m ? `${humanColumn(m.name)} per month` : `Number of ${rows} per month`, "LineChart");
  if (c) add(m ? `${humanColumn((m2 ?? m).name)} by ${inside(c)}` : `Number of ${rows} by ${inside(c)}`, "BarChart");
  // without a date column "latest" would only mean insertion order
  if (t) add(`Latest ${rows}`, "DataTable");
  else if (m) add(`Top 10 ${rows} by ${inside(m)}`, "DataTable");
  return out.slice(0, Math.max(0, max));
}
