import { humanColumn, humanField, inSentence } from "@paneloom/catalog";
import type { SchemaColumnInput, SchemaInput } from "./types.js";

export type SuggestionType = "KpiCard" | "LineChart" | "BarChart" | "DataTable";
export interface Suggestion {
  text: string;
  type: SuggestionType;
}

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
 */
export function suggestPrompts(schema: SchemaInput, max = 4): Suggestion[] {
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
