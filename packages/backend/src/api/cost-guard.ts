import { DataError, type DataSourceAdapter, type GuardEvent, type Limits, type PlanNode } from "@paneloom/data";
import type { JoinHints } from "./join-hints.js";
import type { ApiDeps } from "./context.js";
import { ApiError } from "./util.js";

/** A number for a person: below 1 000 as it is, else "850 thousand", "1.2 million", "12 million", "1.5 billion" (rounded down, at most one decimal). Equal to `words` of the frontend. */
export function words(n: number): string {
  const x = Math.max(0, Math.floor(n));
  if (x < 1000) return String(x);
  const unit = x < 1e6 ? 1e3 : x < 1e9 ? 1e6 : 1e9;
  const t = Math.floor(x / (unit / 10)); // tenths of the unit
  const v = t >= 100 ? String(Math.floor(t / 10)) : t % 10 === 0 ? String(t / 10) : `${Math.floor(t / 10)}.${t % 10}`;
  return `${v} ${unit === 1e3 ? "thousand" : unit === 1e6 ? "million" : "billion"}`;
}

/** The sentence of the refusal, with no plan, name or SQL in it. Equal to `tooExpensiveSentence` of the frontend. */
export function refusalSentence(reason: "rows" | "cost", estimated: number, limit: number): string {
  return reason === "rows"
    ? `This query is expected to sort or group about ${words(estimated)} rows. The limit is ${words(limit)}. Narrow the period or add a filter.`
    : `This query is expected to be very heavy for the data source (estimated cost about ${words(estimated)}; the limit is ${words(limit)}). Narrow the period or add a filter.`;
}

/** The refusal as the route answers it (`422`) and as the audit entry records it (counts only). */
export function refusal(deps: ApiDeps, err: DataError, hints?: JoinHints): { error: ApiError; text: string } {
  const d = err.details ?? {};
  const reason = d["reason"] === "rows" ? "rows" : "cost";
  const estimated = Number(d["estimated"]);
  const limit = Number(d["limit"]);
  const off = (n: number) => (n > 0 ? String(n) : "off");
  const g = deps.config.queryGuard;
  return {
    error: new ApiError(422, "query_too_expensive", refusalSentence(reason, estimated, limit), { reason, estimated, limit, ...(hints && { hints }) }),
    text: `Estimated cost ${Number(d["estimatedCost"])} (limit ${off(g.maxCost)}), ${Number(d["estimatedRows"])} rows held (limit ${off(g.maxEstimatedRows)})`,
  };
}

const lastWarned = new WeakMap<ApiDeps, Map<string, number>>();

/**
 * The `guard` and `onGuard` of a widget run on `sourceId`, from the configuration; none when both limits are off (no EXPLAIN is sent). With `onNodes` the guard also reads
 * the nodes of its one estimate (no second EXPLAIN) and hands them to `onNodes` when the query is not refused; a refusal carries them in `details.nodes`.
 */
export function guardLimits(deps: ApiDeps, sourceId: string, onNodes?: (nodes: PlanNode[]) => void): Pick<Limits, "guard" | "onGuard"> {
  const g = deps.config.queryGuard;
  if (g.maxCost === 0 && g.maxEstimatedRows === 0) return {};
  const onGuard = (e: GuardEvent): void => {
    deps.metrics.queryGuard(e.result);
    if (e.result === "passed" && e.nodes !== undefined) onNodes?.(e.nodes);
    if (e.result !== "unavailable") return;
    // at most one line a minute per source; the reason is a SQLSTATE or a fixed word, never SQL
    const seen = lastWarned.get(deps) ?? new Map<string, number>();
    lastWarned.set(deps, seen);
    const now = Date.now();
    if (now - (seen.get(sourceId) ?? 0) < 60_000) return;
    seen.set(sourceId, now);
    deps.log.warn({ sourceId, reason: e.reason }, "cost guard unavailable");
  };
  return { guard: { maxCost: g.maxCost, maxRows: g.maxEstimatedRows, explainTimeoutMs: g.explainTimeoutMs, ...(onNodes && { nodes: true }) }, onGuard };
}

/** The adapter the extras use: a refused extra is counted, then fails like any extra (`runExtras` leaves its fact out). */
export function countRefusedExtras<A extends DataSourceAdapter<never>>(deps: ApiDeps, adapter: A): A {
  return {
    ...adapter,
    execute: async (conn, compiled, limits) => {
      try {
        return await adapter.execute(conn, compiled, limits);
      } catch (err) {
        if (err instanceof DataError && err.code === "too_expensive") deps.metrics.queryGuard("refused_extra");
        throw err;
      }
    },
  };
}
