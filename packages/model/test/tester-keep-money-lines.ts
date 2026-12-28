// The wording of keep-money-and-mixed-bases (#1259), pinned word for word after it was checked against the delta specs of the change.
// `buildPrompt` here is the real one with that wording taken out again, so the pins of earlier changes still describe their own text;
// the ids it returns are the real ones. tester-keep-money-prompt.test.ts checks the wording and bounds on the real text.
import { buildPrompt as realBuildPrompt, type BuildPromptInput } from "../src/index.js";

export const SIGNAL_NUMBER = "- A number column may list \"hasNegative\" or \"hasZero\". To sum or average a \"hasNegative\" column that cannot be below 0 by its meaning (a duration, age, quantity, count), filter it gte 0 with an assumption that negative values are excluded as placeholders or errors; one that can (a balance, profit, change, temperature) is kept whole, with an assumption that negative values are included. Negative money (a return, a refund) stays in a sum or average, with an assumption that negative values are included, unless the person asks to leave them out. A column that does not list \"hasNegative\" gets no filter against negative values and no assumption about them. To average a \"hasZero\" column, an assumption says whether rows with 0 are included. Never leave rows out without an assumption.";
export const SIGNAL_EXAMPLE = "- Example from another domain: \"how many loans?\" with loan_ref \"duplicates\": 12 is count_distinct of loan_ref (\"A loan reference that appears twice is counted once.\"); \"average days late\" with days_late \"hasNegative\" filters days_late gte 0 (\"Negative days late are excluded as placeholders.\").";
export const ASK_KINDS = "- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names no kind: the options are those kinds. Never mix kinds or pick one yourself. A request that names a kind is answered, counting rows is not affected. A column that only gives the unit of one quantity that converts by a fixed factor (grams or kilograms, hours or minutes) is not such a column: do not ask, answer and group by it as well, so units never mix.";
export const ASK_BASES = "- Also ask when a column says that a sum or average would mix two bases (tax included or not, more than one currency) and the request names none: the options are the bases. A request that names a basis is answered.";
export const BASIS_MIX = "- A widget that still adds up or averages amounts of two bases (tax included or not, more than one currency), because no question is allowed or in a repair or an edit, has \"confidence\" below 0.6 and its first assumption names the mix, such as \"The fines are added with and without tax.\"";
export const NO_ALL = "- When a query filters rows, no title, assumption, question or \"text\" says it covers all of them (\"over all loans\"): it says which rows are counted.";
export const TABLE_PHRASE = ", when another table could answer too, which one was taken, by the full name of its table in words";
// The two additions of spelling-assumption-entry, taken out the same way.
export const SPELLINGS_STORED = " An assumption that says values are shown \"as stored\" or that spellings stay apart is such an assumption too and always has its entry: \"Fine types are shown as stored.\" at index 0 carries \"spellings\": [{ \"assumption\": 0, \"column\": \"fine_type\" }].";
export const NO_EXCLUSIONS = " (no sentence when nothing is)";
/** [new, old] */
export const REPLACED: [string, string][] = [
  [SIGNAL_NUMBER, "- A number column may list \"hasNegative\" or \"hasZero\". To sum or average a \"hasNegative\" column that cannot be below 0 by its meaning (a duration, age, quantity, price, amount paid, count), filter it gte 0 with an assumption that negative values are left out as placeholders or errors; one that can (a balance, profit, change, temperature) is kept whole, with an assumption that negative values are included. To average a \"hasZero\" column, an assumption says whether rows with 0 are included. Never leave rows out without an assumption."],
  [SIGNAL_EXAMPLE, "- Example from another domain: \"how many loans?\" with loan_ref \"duplicates\": 12 is count_distinct of loan_ref (\"A loan reference that appears twice is counted once.\"); \"average days late\" with days_late \"hasNegative\" filters days_late gte 0 (\"Negative days late are left out as placeholders.\")."],
  [ASK_KINDS, "- Also ask when a widget would add up, average or rank a number column that holds different kinds of quantity, told apart by another column whose values name what each row measures, and the request names no kind: the options are those kinds. Never mix kinds or pick one yourself. A request that names a kind is answered, counting rows is not affected. A column that only gives the unit of one quantity (grams or kilograms) is not such a column: answer, and show the unit."],
  [`${ASK_BASES}\n`, ""],
  [`${BASIS_MIX}\n${NO_ALL}\n`, ""],
  [TABLE_PHRASE, ""],
  [SPELLINGS_STORED, ""],
  [NO_EXCLUSIONS, ""],
];
export const undoKeepMoney = (t: string): string => REPLACED.reduce((s, [a, b]) => s.replace(a, () => b), t);

export const buildPrompt = (input: BuildPromptInput): ReturnType<typeof realBuildPrompt> => {
  const b = realBuildPrompt(input);
  const [system, ...rest] = b.messages;
  const content = undoKeepMoney(system!.content);
  return { ...b, messages: [{ ...system!, content }, ...rest], stats: { ...b.stats, chars: b.stats.chars - (system!.content.length - content.length) } };
};
