// The two lines of value-rules-in-prompt (model-prompt "The prompt tells the model about merged values"), word for word from the spec.
export const DATA_LINE =
  '- A text column may list "merged": a person decided that several spellings of its values are one value, and every query already counts them as one under the listed name (when "merged" is true, under a name that is not shown). Use that name in a filter value, a title, a label and a sentence; never filter or label by another spelling of it, never ask which spelling, and write no assumption about the spellings of that column at all, not even one saying they are merged: the reader is shown the merge on its own, so an assumption such as "all spellings of Fern are one value" is wrong. "mergedMore": true means more names exist. Example from another domain: a plant column listing "merged": ["Fern"] shows one "Fern" for fern, FERN and "Fern ".';
import { SPELLINGS_STORED } from "../../model/test/tester-keep-money-lines.js";
export const KEY_LINE =
  '- "spellings": [{ "assumption": <index of an assumption>, "column": <column key> }], a key of the widget that carries the assumption, one entry for every assumption that is about how the spellings of a column are counted or merged; leave it out when there is none.' + SPELLINGS_STORED; // the sentence of spelling-assumption-entry
/** Both lines with their two separators: 1 010 characters and the sentence of spelling-assumption-entry. */
export const BOTH = `${DATA_LINE}\n${KEY_LINE}\n`;
/** Puts a system message back to its text before value-rules-in-prompt. */
export const undoValueRules = (t: string): string => t.replace(BOTH, "");
