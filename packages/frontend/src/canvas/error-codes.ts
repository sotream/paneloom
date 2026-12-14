import { typeWords } from "../replace-model.js";

/** The short code and sentence a failed widget shows. Raw error text and unknown codes never reach the person. */
const KNOWN: Record<string, { code: string; sentence: string }> = {
  query_timeout: { code: "E_QUERY_TIMEOUT", sentence: "The query took too long." },
  source_unreachable: { code: "E_SOURCE_UNREACHABLE", sentence: "The data source could not be reached." },
  source_error: { code: "E_SOURCE_ERROR", sentence: "The data source returned an error. Ask an admin to check that its database user can read the tables." },
  query_rejected: { code: "E_QUERY_REJECTED", sentence: "This query can't be run on the source as it is. Try editing the widget." },
};

/** The three fields of a `query_too_expensive` answer that the sentence is built from; nothing else of the answer is kept. */
export type TooExpensive = { reason?: unknown; estimated?: unknown; limit?: unknown };

/** A number as the server's message writes it: below 1 000 as it is, else "850 thousand", "1.2 million", "12 million", "1.5 billion" (rounded down). */
export function words(n: number): string {
  const x = Math.max(0, Math.floor(n));
  if (x < 1000) return String(x);
  const unit = x < 1e6 ? 1e3 : x < 1e9 ? 1e6 : 1e9;
  const t = Math.floor(x / (unit / 10)); // tenths of the unit
  const v = t >= 100 ? String(Math.floor(t / 10)) : t % 10 === 0 ? String(t / 10) : `${Math.floor(t / 10)}.${t % 10}`;
  return `${v} ${unit === 1e3 ? "thousand" : unit === 1e6 ? "million" : "billion"}`;
}

const COST_SENTENCE = "This query is expected to be very heavy for the data source. Narrow the period or add a filter.";

/** The server's refusal sentence (`rows`: with its numbers; `cost`: no numbers), from `reason`, `estimated` and `limit`; a fixed one when any is missing or not a number. */
export function tooExpensiveSentence(d: TooExpensive = {}): string {
  const { reason, estimated, limit } = d;
  if (reason === "cost") return COST_SENTENCE;
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
  if (reason !== "rows" || !num(estimated) || !num(limit)) return "This query is too heavy to run. Narrow the period or add a filter.";
  return `This query is expected to sort or group about ${words(estimated)} rows. The limit is ${words(limit)}. Narrow the period or add a filter.`;
}

export function widgetErrorCode(code: string | undefined, status?: number, details?: TooExpensive): { code: string; sentence: string } {
  if (status === 429) return { code: "E_RATE_LIMITED", sentence: "Too many requests. Wait a moment and try again." };
  if (code === "query_too_expensive") return { code: "E_QUERY_TOO_EXPENSIVE", sentence: tooExpensiveSentence(details) };
  const known = code !== undefined && Object.hasOwn(KNOWN, code) ? KNOWN[code] : undefined;
  return known ? { ...known } : { code: "E_UNKNOWN", sentence: "This widget could not load." };
}

/** What a `422 query_rejected` says about a column: `column_missing`, or `column_type_changed` with the type it is now and the types the widget accepts. No cell, no value. */
export type ColumnProblem = { problem: "column_missing" | "column_type_changed"; column: string; received?: string; allowed?: string[] };

/** The column fields of an answer body, or undefined when it names none (the general state stays for every other rejection). */
export function columnProblemOf(body: Record<string, unknown> | undefined): ColumnProblem | undefined {
  const problem = body?.["problem"];
  const column = body?.["column"];
  if ((problem !== "column_missing" && problem !== "column_type_changed") || typeof column !== "string") return undefined;
  const received = body?.["received"];
  const allowed = body?.["allowed"];
  return {
    problem,
    column,
    ...(typeof received === "string" && { received }),
    ...(Array.isArray(allowed) && { allowed: allowed.filter((a): a is string => typeof a === "string") }),
  };
}

/** The title and text of a widget whose column is missing or changed (the same for every type of source). */
export function columnProblemText(p: ColumnProblem): { title: string; text: string } {
  if (p.problem === "column_missing") return { title: "This column is missing", text: `The source has no “${p.column}” column.` };
  return { title: "This column changed", text: `“${p.column}” is now ${typeWords(p.received)}, not ${typeWords(p.allowed?.[0])}.` };
}

/** The request "Ask AI to fix" puts in the chat field: by the error's type (a missing or changed column, a query too heavy). */
export function fixRequest(p: ColumnProblem | undefined): string {
  if (!p) return "This query is too heavy. Use a shorter period.";
  if (p.problem === "column_missing") return `The source has no “${p.column}” column. Use another column.`;
  return `The “${p.column}” column is now ${typeWords(p.received)}. Use another column.`;
}
