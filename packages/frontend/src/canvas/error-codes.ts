/** The short code and sentence a failed widget shows. Raw error text and unknown codes never reach the person. */
const KNOWN: Record<string, { code: string; sentence: string }> = {
  query_timeout: { code: "E_QUERY_TIMEOUT", sentence: "The query took too long." },
  source_unreachable: { code: "E_SOURCE_UNREACHABLE", sentence: "The data source could not be reached." },
  query_rejected: { code: "E_QUERY_REJECTED", sentence: "This query can't be run on the source as it is. Try editing the widget." },
};

export function widgetErrorCode(code: string | undefined, status?: number): { code: string; sentence: string } {
  if (status === 429) return { code: "E_RATE_LIMITED", sentence: "Too many requests. Wait a moment and try again." };
  const known = code !== undefined && Object.hasOwn(KNOWN, code) ? KNOWN[code] : undefined;
  return known ? { ...known } : { code: "E_UNKNOWN", sentence: "This widget could not load." };
}
