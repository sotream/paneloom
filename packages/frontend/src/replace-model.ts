import type { ReplacePreview } from "./types.js";

/** Widget rows shown in the confirm dialog; the counts are always exact. */
export const REPLACE_LIST_CAP = 100;

/** "4,112": thousands grouped by a comma. */
const grouped = (n: number) => n.toLocaleString("en-US");
/** "1 row", "4,112 rows". */
export const count = (n: number, one: string, many = `${one}s`) => `${grouped(n)} ${n === 1 ? one : many}`;

/** The paragraph above the file field: the second and third sentence only when the source has a dashboard. */
export const introSentence = (dashboards: number) =>
  dashboards > 0 ? "Upload a newer version of this data. The dashboards, alerts and reports stay and read the new file. Keep the column names the same." : "Upload a newer version of this data.";

/** The paragraph of the confirm dialog when no widget breaks, by the number of dashboards on the source. */
export function keepSentence(n: number): string {
  if (n === 0) return "No dashboard uses this source yet.";
  return n === 1 ? "The dashboard on this source will keep working." : n === 2 ? "Both dashboards on this source will keep working." : `All ${grouped(n)} dashboards on this source will keep working.`;
}

/** "4,112 rows (now 3,808) · 14 columns (now 15)": "(now …)" only for a number that changes. */
export function fileLine({ rows, previousRows, columns: c }: ReplacePreview): string {
  const now = c.kept.length + c.retyped.length + c.added.length;
  const before = c.kept.length + c.retyped.length + c.removed.length;
  return `${count(rows, "row")}${rows === previousRows ? "" : ` (now ${grouped(previousRows)})`} · ${count(now, "column")}${now === before ? "" : ` (now ${grouped(before)})`}`;
}

export const stopTitle = (n: number) => `${count(n, "widget")} will stop working`;

/** A type of a column in a sentence about it: "a number", "text", "a yes/no value", "a date", "a timestamp". */
const WORDS: Record<string, string> = { number: "a number", text: "text", boolean: "a yes/no value", date: "a date", timestamp: "a timestamp" };
export const typeWords = (t: string | undefined) => (t !== undefined && Object.hasOwn(WORDS, t) ? WORDS[t]! : "another type");

/** Why a widget breaks: `No “amount” column`, `“amount” is text in the new file, it was a number`; several columns of one widget are joined by "; ". */
export function reasonOf(columns: { name: string; problem: string }[], retyped: ReplacePreview["columns"]["retyped"]): string {
  const by = new Map(retyped.map((c) => [c.name, c]));
  return columns
    .map((c) => {
      if (c.problem === "missing") return `No “${c.name}” column`;
      const r = by.get(c.name);
      return `“${c.name}” is ${typeWords(r?.to)} in the new file, it was ${typeWords(r?.from)}`;
    })
    .join("; ");
}

/** The affected widgets by dashboard, at most `REPLACE_LIST_CAP` widget rows; `more` is the exact number left out. Dashboards without an affected widget are not listed. */
export function affectedRows(preview: ReplacePreview): { groups: { id: string; title: string; rows: { id: string; type: string | undefined; title: string; reason: string }[] }[]; more: number } {
  let left = REPLACE_LIST_CAP;
  let shown = 0;
  const groups = preview.dashboards
    .filter((d) => d.widgets.length > 0)
    .flatMap((d) => {
      const widgets = d.widgets.slice(0, left);
      left -= widgets.length;
      shown += widgets.length;
      return widgets.length === 0 ? [] : [{ id: d.id, title: d.title, rows: widgets.map((w) => ({ id: w.id, type: w.type, title: w.title, reason: reasonOf(w.columns, preview.columns.retyped) })) }];
    });
  return { groups, more: preview.affected - shown };
}
