import type { buildPrompt } from "../src/index.js";

type Built = ReturnType<typeof buildPrompt>;

/** The lines of prompt-rules-mixed-value-and-entities, word for word from model-prompt. */
export const ASK_LINES: string[] = [
  "- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names none of those kinds. The question asks which kind; the options are kinds from that column's values. Never add or average different kinds together and never pick one yourself. A request that names a kind is answered, and counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit.",
  "- Also ask when the request is per or about a kind of thing that no table of the schema records and no column identifies. Never let the rows of another table, the rows with one status, or a name column stand in for that thing. The question says what the data does not hold; the options are what it can show instead. A thing the schema has under another name, or a column that plainly means it, is answered.",
  '- Example from another domain: in a weather table where "figure" holds temperature, rainfall or wind speed, told apart by "kind", "average figure per station" is a question "Which figure?" with the options "Temperature", "Rainfall" and "Wind speed", while "average rainfall per station" is answered. In a clinic with only an appointments table and no patient column, "cost per patient" is a question that says there is no patient in the data and offers cost per doctor or per month; finished appointments are not patients.',
];
export const SIZE_LINE = "- A question is at most 200 characters and each option at most 80: an option names one choice in a few words and does not explain it.";
export const VIEW_LINE = '- A table whose "kind" is "view" is a view: a stored query prepared in the database. When a view holds every column and row the request needs, build the query on the view rather than on its base tables.';
export const TABLE_LINES: string[] = [
  '- A delta column shows the change of its field against "previous", not the value. Each alias is one column, so the delta\'s alias gets no second, plain column. The measure named in "previous" needs no column of its own.',
  '- A list of records (a DataTable with no measure) shows a date or time column as it is stored: its dimension has no "bucket". A bucket groups rows by period, for counts and totals over time; it is not for showing when one record happened.',
  '- Example from another domain: in a library, "the ten latest loans with title and date" is a DataTable whose dimensions are title and loaned_at with no bucket, ordered by loaned_at desc with limit 10; "late days against the average late days, per branch" has one delta column with the field late_days and "previous" avg_late_days, and no second column with the alias late_days.',
];
export const CHANGE_LINES: string[] = [SIZE_LINE, ...ASK_LINES, VIEW_LINE, ...TABLE_LINES];

/** The id the same input had before this change: 15 to 22 (chat 13 to 20) back to 6, 8, 9 and 10 (chat 4, 6, 7 and 8). */
const OLD: Record<number, number> = { 15: 6, 16: 8, 17: 9, 18: 10, 19: 6, 20: 8, 21: 9, 22: 10 };
const OLD_CHAT: Record<number, number> = { 13: 4, 14: 6, 15: 7, 16: 8, 17: 4, 18: 6, 19: 7, 20: 8 };
export const oldId = (id: string): string => {
  const [kind, v] = id.split("@") as [string, string];
  const old = (kind.startsWith("chat") ? OLD_CHAT : kind === "select" ? {} : OLD)[Number(v)];
  return old === undefined ? id : `${kind}@${old}`;
};
/** A generate, edit or chat system text without the three question lines: the system text of its repair prompt. */
export const withoutAsk = (text: string): string => ASK_LINES.reduce((t, l) => t.split(l + "\n").join(""), text);
const strip = (text: string): string => CHANGE_LINES.reduce((t, l) => t.split(l + "\n").join(""), text);

/** Back to the text, id and stats that the same input had before this change (the recorded hashes are of that text). */
export function withoutChange(b: Built): Built {
  const messages = b.messages.map((m) => ({ ...m, content: strip(m.content) }));
  return { ...b, id: oldId(b.id) as Built["id"], messages, stats: { ...b.stats, chars: messages.reduce((a, m) => a + m.content.length, 0) } };
}

/** The same on any value that holds prompts and prompt ids (a provider's calls, a trace): the lines removed and the ids mapped back. */
export function undoChange<T>(value: T): T {
  const enc = (s: string) => JSON.stringify(s).slice(1, -1);
  let json = JSON.stringify(value);
  for (const l of CHANGE_LINES) json = json.split(enc(l + "\n")).join("");
  json = json.replace(/"((?:generate|repair|edit|edit-repair|chat|chat-repair)@\d+)"/g, (_, id: string) => `"${oldId(id)}"`);
  return JSON.parse(json) as T;
}
