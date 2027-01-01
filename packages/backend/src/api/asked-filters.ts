/** Which filters of a widget the person asked for in their own words (`asked-filters`): decided by code from the messages and the query, no model call. */
import { isDeepStrictEqual } from "node:util";
import { MONTH_SHORT, type Widget } from "@paneloom/catalog";

type Condition = Widget["query"]["filters"][number];

/** Lower-case words, with no punctuation; the commas of a grouped number are dropped ("10,000" is "10000"). */
const words = (s: string): string[] => s.replace(/(?<=\d),(?=\d{3}(?!\d))/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** The same with a last "s" left out ("refunds" is "refund"). */
const stems = (s: string): string[] => words(s).map((w) => (w.length > 1 && w.endsWith("s") ? w.slice(0, -1) : w));

// ponytail: an English list; add a language when the app has one
const TIME_WORDS = new Set([
  // "may" is a word of its own: only with a capital (see `namesTime`)
  ...MONTH_SHORT.map((m) => m.toLowerCase()).filter((m) => m !== "may"),
  "january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december",
  "today", "yesterday", "last", "past", "previous", "this", "current", "since", "until", "before", "after", "between", "recent", "ytd",
]);
const UNIT = /^(?:day|week|month|quarter|year)s?$/;

/** Whether the text names a time: "by month" does not. */
function namesTime(text: string): boolean {
  const w = words(text);
  return /(?<![\p{L}\p{N}])M(?:ay|AY)(?![\p{L}\p{N}])/u.test(text) || w.some((x, i) => TIME_WORDS.has(x) || /^(?:19|20)\d{2}$/.test(x) || (UNIT.test(x) && /^\d+$/.test(w[i - 1] ?? "")));
}

/** Whether the words of `value` stand next to each other in `text`. */
function holds(text: readonly string[], value: readonly string[]): boolean {
  return value.length > 0 && text.some((_, i) => value.every((v, k) => text[i + k] === v));
}

const DATE = /^\d{4}-\d{2}-\d{2}/;
const SMALL_WORDS = new Set(["is", "has", "id"]);

function isAsked(f: Condition, texts: readonly string[]): boolean {
  const said = texts.map(stems);
  // a yes/no value or an empty check: every word of the column's name, in any order
  const byColumn = () => {
    const name = words(f.field.replace(/(?<=[\p{Ll}\d])(?=\p{Lu})/gu, " ")).filter((w) => !SMALL_WORDS.has(w)).flatMap(stems);
    return name.length > 0 && name.every((w) => said.some((t) => t.includes(w)));
  };
  if (!("value" in f)) return byColumn();
  return [f.value].flat().every((v) => {
    if (typeof v === "boolean") return byColumn();
    // the values of a date or timestamp column are ISO dates
    if (typeof v === "string" && DATE.test(v)) return texts.some(namesTime);
    return said.some((t) => holds(t, stems(String(v))));
  });
}

/**
 * The indexes of the filters of `widget` that the person's words do not hold. A filter that `previous` (the same widget before the turn) already had keeps
 * its state, unless the words now ask for it. When code cannot tell, the filter counts as unasked: a note too many is true, a missing one is silent.
 */
export function unaskedFilters(widget: Widget, previous: Widget | undefined, texts: readonly string[]): number[] {
  if (widget.component === "Filter") return [];
  const plain = (w: Widget, f: Condition) => ({ ...f, table: f.table ?? w.query.table });
  return widget.query.filters.flatMap((f, i) => {
    if (isAsked(f, texts)) return [];
    const was = previous?.query.filters.findIndex((p) => isDeepStrictEqual(plain(previous, p), plain(widget, f))) ?? -1;
    return was >= 0 && !(previous?.unasked ?? []).includes(was) ? [] : [i];
  });
}

/** The widget with `unasked` set from the words, or with no such key when there is nothing to mark. */
export function markUnasked<W extends Widget>(widget: W, previous: Widget | undefined, texts: readonly string[]): W {
  const { unasked, ...rest } = widget;
  void unasked;
  const marks = unaskedFilters(widget, previous, texts);
  return { ...rest, ...(marks.length > 0 && { unasked: marks }) } as W;
}

/**
 * The person's own words of a chat turn: the present message and those since the last turn that did not end in a question. A message equal to an option of
 * the question it answers is a pick, not their words. `rows` are the earlier messages, oldest first.
 */
export function typedMessages(rows: readonly { role: string; text: string; outcome: string | null; detail: unknown }[], message: string): string[] {
  const texts: string[] = [];
  let text = message;
  for (let i = rows.length - 1; ; i -= 2) {
    const q = rows[i];
    const asked = q?.role === "assistant" && q.outcome === "clarify";
    const options = asked ? (q.detail as { options?: unknown } | null)?.options : undefined;
    if (!(Array.isArray(options) && options.some((o) => typeof o === "string" && o.trim() === text.trim()))) texts.unshift(text);
    const before = rows[i - 1];
    if (!asked || before?.role !== "user") return texts;
    text = before.text;
  }
}
