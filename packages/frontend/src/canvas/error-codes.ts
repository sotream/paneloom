/** The short code and sentence a failed widget shows. Raw error text and unknown codes never reach the person. */
const KNOWN: Record<string, { code: string; sentence: string }> = {
  query_timeout: { code: "E_QUERY_TIMEOUT", sentence: "The query took too long." },
  source_unreachable: { code: "E_SOURCE_UNREACHABLE", sentence: "The data source could not be reached." },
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

/** The server's refusal sentence (same words), from `reason`, `estimated` and `limit`; a fixed one when any is missing or not a number. */
export function tooExpensiveSentence(d: TooExpensive = {}): string {
  const { reason, estimated, limit } = d;
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
  if ((reason !== "rows" && reason !== "cost") || !num(estimated) || !num(limit)) return "This query is too heavy to run. Narrow the period or add a filter.";
  return reason === "rows"
    ? `This query is expected to sort or group about ${words(estimated)} rows. The limit is ${words(limit)}. Narrow the period or add a filter.`
    : `This query is expected to be very heavy for the data source (estimated cost about ${words(estimated)}; the limit is ${words(limit)}). Narrow the period or add a filter.`;
}

export function widgetErrorCode(code: string | undefined, status?: number, details?: TooExpensive): { code: string; sentence: string } {
  if (status === 429) return { code: "E_RATE_LIMITED", sentence: "Too many requests. Wait a moment and try again." };
  if (code === "query_too_expensive") return { code: "E_QUERY_TOO_EXPENSIVE", sentence: tooExpensiveSentence(details) };
  const known = code !== undefined && Object.hasOwn(KNOWN, code) ? KNOWN[code] : undefined;
  return known ? { ...known } : { code: "E_UNKNOWN", sentence: "This widget could not load." };
}
