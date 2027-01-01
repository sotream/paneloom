import type { Clarification, ClarificationRows } from "./types.js";

export type ParseErrorCode =
  | "empty_output"
  | "not_json"
  | "invalid_json"
  | "prose_around_json"
  | "multiple_json"
  | "json_too_large"
  | "json_too_deep"
  | "invalid_clarification"
  | "answer_cut_off";
export type ParseResult =
  | { ok: true; kind: "json"; value: Record<string, unknown>; extractedFrom: "plain" | "fence" }
  | { ok: true; kind: "clarification"; clarification: Clarification }
  | { ok: false; error: { code: ParseErrorCode; message: string } };

const MAX_CHARS = 1_048_576;
const BOM = new RegExp("^\\uFEFF");
const MAX_DEPTH = 32;
// eslint-disable-next-line no-control-regex
const BAD_TEXT = new RegExp("[\\u0000-\\u001F\\u007F\\u200B-\\u200D\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]");
const MESSAGES: Record<ParseErrorCode, string> = {
  empty_output: "The answer is empty.",
  not_json: "The answer is not a JSON object.",
  invalid_json: "The answer contains JSON that cannot be parsed.",
  prose_around_json: "The answer has text around the JSON; reply with the JSON only.",
  multiple_json: "The answer has more than one JSON value; reply with exactly one.",
  json_too_large: "The answer is larger than the limit.",
  json_too_deep: "The answer is nested too deeply.",
  invalid_clarification: "The clarification does not have the required shape.",
  answer_cut_off: "The answer was cut off by the output token limit, so it was not mended; raise the limit or ask for less.",
};
/** `detail` (a place in the JSON or a hint about brackets, never a piece of the text) is added to the message of the code. */
const fail = (code: ParseErrorCode, detail?: string): ParseResult => ({ ok: false, error: { code, message: detail === undefined ? MESSAGES[code] : `${MESSAGES[code].replace(/\.$/, "")} (${detail}).` } });
const near = (p: Parsed): string | undefined => (!p.ok && p.at !== undefined ? `near character ${p.at} of the JSON` : undefined);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Deepest nesting of braces and brackets outside strings; stops as soon as the limit is passed. */
function exceedsDepth(text: string): boolean {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{" || c === "[") {
      if (++depth > MAX_DEPTH) return true;
    } else if ((c === "}" || c === "]") && depth > 0) depth--;
  }
  return false;
}

/**
 * Brackets that do not balance, which is how a long answer most often ends: the model miscounts the closers after the last array.
 * A closer that does not match the top of the stack (or comes with an empty stack) is dropped, and the closers that are missing at
 * the end are added in the right order. Strings and their escapes are skipped; text outside strings that is not a bracket is left
 * as it is. An answer that ends inside a string is not mended.
 */
function mendBrackets(s: string): string {
  const stack: string[] = [];
  let out = "";
  let inString = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (inString) {
      if (c === "\\") {
        out += c + (s[i + 1] ?? "");
        i++;
        continue;
      }
      if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") stack.push("}");
    else if (c === "[") stack.push("]");
    else if (c === "}" || c === "]") {
      if (stack[stack.length - 1] !== c) continue;
      stack.pop();
    }
    out += c;
  }
  return inString ? s : out + stack.reverse().join("");
}

/**
 * The slips that a model makes most in a long answer, mended where the strict parse has failed: a comma before a closing bracket,
 * a double quote inside a string that is not escaped (a closing quote is one that a comma, a colon or a closing bracket follows),
 * a line break inside a string, a stray quote after the last value (`"text":"Done.","}`: the quote and its comma are dropped) and closing
 * brackets that are too many, too few or in the wrong order. Text outside strings that is not a bracket is left as it is, so prose and
 * a second value still fail.
 */
export function mendJson(s: string): string {
  let out = "";
  let inString = false;
  // the end of the last value: only closing brackets and spaces follow it
  let tail = s.length;
  while (tail > 0 && /[\s}\]]/.test(s[tail - 1]!)) tail--;
  const nextSignificant = (from: number): string | undefined => {
    let j = from;
    while (j < s.length && /\s/.test(s[j]!)) j++;
    return s[j];
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (!inString) {
      if (c === "," && (nextSignificant(i + 1) === "}" || nextSignificant(i + 1) === "]")) continue;
      if (c === '"' && i === tail - 1) {
        out = out.replace(/,\s*$/, "");
        continue;
      }
      if (c === '"') inString = true;
      out += c;
    } else if (c === "\\") {
      out += c + (s[i + 1] ?? "");
      i++;
    } else if (c === '"') {
      const next = nextSignificant(i + 1);
      if (next === undefined || next === "," || next === ":" || next === "}" || next === "]") {
        inString = false;
        out += c;
      } else out += '\\"';
    } else out += c === "\n" ? "\\n" : c === "\r" ? "\\r" : c === "\t" ? "\\t" : c;
  }
  return mendBrackets(out);
}

/** `at` is the character of the first slip, where the engine of JSON.parse says (the message is never kept: it can quote the text). */
type Parsed = { ok: true; value: unknown } | { ok: false; at?: number };
function tryParse(s: string, mend = true): Parsed {
  try {
    return { ok: true, value: JSON.parse(s) };
  } catch (err) {
    try {
      if (!mend) throw err;
      return { ok: true, value: JSON.parse(mendJson(s)) };
    } catch {
      const at = err instanceof Error ? /position (\d+)/.exec(err.message)?.[1] : undefined;
      return at === undefined ? { ok: false } : { ok: false, at: Number(at) };
    }
  }
}

/** The end index (exclusive) of the balanced object that starts at `start`, or -1. */
function balancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
  }
  return -1;
}

/** The balanced objects of the text that parse (a `{` inside a string is not counted), and why the first one that did not failed. */
function objectsIn(text: string, mend: boolean): { objects: unknown[]; sawBrace: boolean; detail?: string } {
  const objects: unknown[] = [];
  let sawBrace = false;
  let detail: string | undefined;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "{") continue;
    sawBrace = true;
    const end = balancedEnd(text, i);
    if (end < 0) {
      detail ??= "a bracket or a quote is not closed";
      break;
    }
    const one = tryParse(text.slice(i, end), mend);
    if (one.ok) objects.push(one.value);
    else detail ??= near(one);
    i = end - 1;
  }
  return { objects, sawBrace, detail };
}

/** The `rows` of a chat question with `n` options; any other shape is dropped, never repaired. The columns are checked by the code that counts. */
function rowsOf(r: unknown, n: number): ClarificationRows | undefined {
  if (!isObject(r) || Object.keys(r).length !== 2 || typeof r["table"] !== "string" || !Array.isArray(r["filters"])) return undefined;
  const filters: unknown[] = r["filters"];
  const ok = filters.length === n && filters.every((l) => Array.isArray(l) && l.every((f) => isObject(f) && typeof f["field"] === "string" && typeof f["op"] === "string"));
  return ok ? { table: r["table"], filters: filters as ClarificationRows["filters"] } : undefined;
}

/** An invalid clarification names its cause (a count or a place, never a piece of the text), so the repair can fix it. */
function clarificationOf(obj: Record<string, unknown>, wrapped = false): ParseResult | undefined {
  // models often close "clarification" before `rows`: a chat turn reads `rows` beside it as if it were inside
  const keys = Object.keys(obj).filter((k) => !(wrapped && k === "rows"));
  // a chat turn also reads { "outcome": "clarification", "clarification": ... } (exactly these two keys, `rows` aside) as the plain form
  const wraps = wrapped && keys.length === 2 && obj["outcome"] === "clarification" && keys.includes("clarification");
  if (!wraps && (keys.length !== 1 || keys[0] !== "clarification")) return undefined;
  const c = obj["clarification"];
  const bad = (why: string) => fail("invalid_clarification", why);
  if (!isObject(c)) return bad("clarification is not an object");
  // `wrapped` is set for a chat turn only, and only there a question may carry `rows`
  const ck = Object.keys(c).filter((k) => !(wrapped && k === "rows"));
  if (ck.length !== 2 || !ck.includes("question") || !ck.includes("options")) return bad("it needs exactly the keys question and options");
  const q = c["question"];
  const o = c["options"];
  if (typeof q !== "string") return bad("the question is not a string");
  if (!Array.isArray(o)) return bad("options is not a list");
  const question = q.trim();
  if (question.length < 1) return bad("the question is empty");
  if (question.length > 200) return bad(`the question has ${question.length} characters; at most 200`);
  if (BAD_TEXT.test(question)) return bad("the question has a control or invisible character");
  if (o.length < 2 || o.length > 4) return bad(`it has ${o.length} option${o.length === 1 ? "" : "s"}; give 2 to 4`);
  const options: string[] = [];
  for (const [k, x] of o.entries()) {
    const n = k + 1;
    if (typeof x !== "string") return bad(`option ${n} is not a string`);
    const t = x.trim();
    if (t.length < 1) return bad(`option ${n} is empty`);
    if (t.length > 80) return bad(`option ${n} has ${t.length} characters; at most 80`);
    if (BAD_TEXT.test(t)) return bad(`option ${n} has a control or invisible character`);
    if (options.includes(t)) return bad(`option ${n} repeats an earlier option`);
    options.push(t);
  }
  const rows = wrapped ? rowsOf(c["rows"], options.length) ?? rowsOf(obj["rows"], options.length) : undefined;
  return { ok: true, kind: "clarification", clarification: { question, options, ...(rows && { rows }) } };
}

function classify(value: unknown, from: "plain" | "fence", wrapped = false): ParseResult {
  if (!isObject(value)) return fail("not_json");
  return clarificationOf(value, wrapped) ?? { ok: true, kind: "json", value, extractedFrom: from };
}

/**
 * Takes the answer of a model and returns one JSON object (or a clarification). Never throws. `truncated` is true when the provider
 * said the token limit cut the answer: nothing is mended then (a shorter list closed by brackets would pass as a smaller dashboard),
 * the strict parse still reads an answer that is complete, and any other failure is `answer_cut_off`. `proseAround` (the selection
 * call only) takes the one JSON object of an answer that would fail with `prose_around_json`.
 */
export function parseModelOutput(input: unknown, opts: { truncated?: boolean; proseAround?: boolean; wrapped?: boolean } = {}): ParseResult {
  const r = parseText(input, opts.truncated !== true, opts.proseAround === true, opts.wrapped === true);
  const cut = new Set<string>(["invalid_json", "not_json", "prose_around_json"]);
  return opts.truncated && !r.ok && cut.has(r.error.code) ? fail("answer_cut_off") : r;
}

function parseText(input: unknown, mend: boolean, proseAround: boolean, wrapped: boolean): ParseResult {
  try {
    if (typeof input !== "string") return fail("empty_output");
    const text = input.replace(BOM, "").trim();
    if (text === "") return fail("empty_output");
    if (text.length > MAX_CHARS) return fail("json_too_large");
    if (exceedsDepth(text)) return fail("json_too_deep");

    const whole = tryParse(text, mend);
    if (whole.ok) return classify(whole.value, "plain", wrapped);

    const fences = [...text.matchAll(/```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n?```/g)];
    if (fences.length >= 2) return fail("multiple_json");
    if (fences.length === 1) {
      const f = fences[0]!;
      const inner = tryParse(f[1] ?? "", mend);
      if (f[0].length === text.length) return inner.ok ? classify(inner.value, "fence", wrapped) : fail("invalid_json", near(inner));
      if (!inner.ok) return fail("invalid_json", near(inner));
      if (!proseAround) return fail("prose_around_json");
      // a fence and one more object outside it are two values
      return objectsIn(text.replace(f[0], " "), mend).objects.length > 0 ? fail("multiple_json") : classify(inner.value, "fence", wrapped);
    }

    const { objects, sawBrace, detail } = objectsIn(text, mend);
    if (objects.length === 0) return sawBrace ? fail("invalid_json", detail) : fail("not_json");
    if (objects.length >= 2) return fail("multiple_json");
    return proseAround ? classify(objects[0], "plain", wrapped) : fail("prose_around_json");
  } catch {
    return fail("invalid_json");
  }
}
