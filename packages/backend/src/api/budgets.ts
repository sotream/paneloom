import type { FastifyRequest } from "fastify";
import type { Trace } from "@paneloom/model";
import { formatTraceparent, newSpanId } from "../trace.js";
import { audit, type AuditEntry } from "./access.js";
import type { ApiDeps } from "./context.js";
import { ApiError } from "./util.js";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function refused(deps: ApiDeps, budget: "source_queries" | "model_tokens", retryAfter: number): ApiError {
  deps.metrics.budgetRejected(budget);
  deps.log.warn({ budget }, "budget exceeded");
  return new ApiError(429, "budget_exceeded", undefined, { budget }, { "retry-after": String(retryAfter) });
}

/** Counts a widget run or export (`entry.kind`) against its source's hourly budget, or writes a `rejected` entry and throws a 429. */
export async function takeSourceQuery(deps: ApiDeps, entry: Pick<AuditEntry, "kind" | "dashboardId" | "widgetId" | "traceId" | "actor"> & { sourceId: string }): Promise<void> {
  const v = await deps.limits.budgets.consume("source_queries", entry.sourceId, deps.limits.sourceQueryBudget, HOUR_MS);
  if (v.ok) return;
  await audit(deps, { ...entry, status: "rejected", durationMs: 0, reason: "budget_exceeded" });
  throw refused(deps, "source_queries", v.retryAfter);
}

/** Tokens held for a model call until it ends: roughly one generation (a schema, an answer and a repair). */
const MODEL_CALL_RESERVE = 8000;

/** What a model call holds in the token budget; `amount` is 0 when the budget is off. */
export type Reservation = { actorId: string; amount: number };

/**
 * Reserves tokens for a model call before it starts, or refuses it: `429` when the actor's daily budget is spent (the entry is
 * written first), `503` `budget_unavailable` when the count cannot be used (fail closed, nothing is written to the audit).
 */
export async function reserveModelTokens(deps: ApiDeps, entry: Pick<AuditEntry, "kind" | "dashboardId" | "widgetId" | "text" | "traceId" | "actor"> & { sourceId: string }): Promise<Reservation> {
  const actorId = entry.actor?.id ?? "static";
  const limit = deps.limits.modelTokenBudget;
  if (limit <= 0) return { actorId, amount: 0 };
  const amount = Math.min(MODEL_CALL_RESERVE, limit);
  const v = await deps.limits.budgets.reserve("model_tokens", actorId, limit, DAY_MS, amount);
  if (v.ok) return { actorId, amount };
  if (v.unavailable) {
    deps.metrics.budgetRejected("model_tokens");
    throw new ApiError(503, "budget_unavailable", "The usage count is not available. Try again in a moment.", undefined, { "retry-after": String(v.retryAfter) });
  }
  await audit(deps, { ...entry, status: "rejected", durationMs: 0, reason: "budget_exceeded" });
  throw refused(deps, "model_tokens", v.retryAfter);
}

const warned = new Set<string>();

/**
 * Ends a reservation: replaces it with the tokens the provider reported for the finished flow (`trace`), or gives it back
 * when the flow failed before it had one or the provider reports no usage. Also feeds the metrics.
 */
export async function settleTokens(deps: ApiDeps, reservation: Reservation, trace?: Trace): Promise<void> {
  let input = 0;
  let output = 0;
  let reported = false;
  for (const a of trace?.attempts ?? []) {
    if (a.usage) reported = true;
    input += a.usage?.inputTokens ?? 0;
    output += a.usage?.outputTokens ?? 0;
  }
  const sel = trace?.selection;
  if (sel) {
    if (sel.usage) reported = true;
    input += sel.usage?.inputTokens ?? 0;
    output += sel.usage?.outputTokens ?? 0;
    // counts only: no table name
    deps.log.info({ selection: { via: sel.via, sent: sel.sent, total: sel.total, durationMs: sel.durationMs } }, "table selection");
  }
  if (trace && !reported && trace.attempts.length > 0 && !warned.has(trace.model)) {
    warned.add(trace.model);
    deps.log.info({ model: trace.model }, "the model provider reports no token usage; tokens are not counted");
  }
  if (trace) deps.metrics.modelTokens(input, output);
  await deps.limits.budgets.record("model_tokens", reservation.actorId, input + output - reservation.amount);
}

/** A `traceparent` for calls to the model host: the request's trace id with a new span id. */
export const modelTraceparent = (req: FastifyRequest): string => formatTraceparent(req.traceId, newSpanId(), req.traceFlags);
