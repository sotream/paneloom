import type { buildPrompt } from "../src/index.js";

type Built = ReturnType<typeof buildPrompt>;

/** The three question lines of model-prompt "The prompt asks about mixed quantities and things the schema does not record", word for word. */
export const ASK_LINES: string[] = [
  "- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names none of those kinds. The question asks which kind; the options are kinds from that column's values. Never add or average different kinds together and never pick one yourself. A request that names a kind is answered, and counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit.",
  "- Also ask when the request is per or about a kind of thing that no table of the schema records and no column identifies. Never let the rows of another table, the rows with one status, or a name column stand in for that thing. The question says what the data does not hold; the options are what it can show instead. A thing the schema has under another name, or a column that plainly means it, is answered.",
  "- Example from another domain: in a weather table where \"figure\" holds temperature, rainfall or wind speed, told apart by \"kind\", \"average figure per station\" is a question \"Which figure?\" with the options \"Temperature\", \"Rainfall\" and \"Wind speed\", while \"average rainfall per station\" is answered. In a clinic with only an appointments table and no patient column, \"cost per patient\" is a question that says there is no patient in the data and offers cost per doctor or per month; finished appointments are not patients."
];

/** Back to the text, id and stats that the same input had before the three lines (the recorded hashes are of that text). */
export function withoutAsk(b: Built): Built {
  const old: Record<number, number> = { 11: 6, 12: 8, 13: 9, 14: 10 };
  const oldChat: Record<number, number> = { 9: 4, 10: 6, 11: 7, 12: 8 };
  const [kind, v] = b.id.split("@") as [string, string];
  const map = kind.startsWith("chat") ? oldChat : old;
  const id = `${kind}@${map[Number(v)] ?? v}` as Built["id"];
  const messages = b.messages.map((m, i) => (i === 0 ? { ...m, content: ASK_LINES.reduce((t, l) => t.replace(l + "\n", ""), m.content) } : m));
  const chars = messages.reduce((a, m) => a + m.content.length, 0);
  return { ...b, id, messages, stats: { ...b.stats, chars } };
}
