import type { FastifyRequest } from "fastify";
import type { Trace } from "@paneloom/model";
import { formatTraceparent, newSpanId } from "../trace.js";
import { audit, type AuditEntry } from "./access.js";
import type { ApiDeps } from "./context.js";
import { ApiError } from "./util.js";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Who is charged for model tokens. One actor until access control lands. */
export const ACTOR = "static";

function refused(deps: ApiDeps, budget: "source_queries" | "model_tokens", retryAfter: number): ApiError {
  deps.metrics.budgetRejected(budget);
  deps.log.warn({ budget }, "budget exceeded");
  return new ApiError(429, "budget_exceeded", undefined, { budget }, { "retry-after": String(retryAfter) });
}

/** Counts a widget run against its source's hourly budget, or writes a `rejected` entry and throws a 429. */
export async function takeSourceQuery(deps: ApiDeps, entry: Pick<AuditEntry, "sourceId" | "dashboardId" | "widgetId" | "traceId">): Promise<void> {
  const v = await deps.limits.budgets.consume("source_queries", entry.sourceId, deps.limits.sourceQueryBudget, HOUR_MS);
  if (v.ok) return;
  await audit(deps, { ...entry, kind: "run", status: "rejected", durationMs: 0 });
  throw refused(deps, "source_queries", v.retryAfter);
}

/** Refuses a model call when the actor's daily token budget is spent (the entry is written first). */
export async function checkModelBudget(deps: ApiDeps, entry: Pick<AuditEntry, "kind" | "sourceId" | "dashboardId" | "widgetId" | "text" | "traceId">): Promise<void> {
  const v = await deps.limits.budgets.exhausted("model_tokens", ACTOR, deps.limits.modelTokenBudget, DAY_MS);
  if (v.ok) return;
  await audit(deps, { ...entry, status: "rejected", durationMs: 0 });
  throw refused(deps, "model_tokens", v.retryAfter);
}

const warned = new Set<string>();

/** Adds the tokens the provider reported for a finished model flow to the budget and to the metrics. */
export async function recordTokens(deps: ApiDeps, trace: Trace): Promise<void> {
  let input = 0;
  let output = 0;
  let reported = false;
  for (const a of trace.attempts) {
    if (a.usage) reported = true;
    input += a.usage?.inputTokens ?? 0;
    output += a.usage?.outputTokens ?? 0;
  }
  if (!reported && trace.attempts.length > 0 && !warned.has(trace.model)) {
    warned.add(trace.model);
    deps.log.info({ model: trace.model }, "the model provider reports no token usage; tokens are not counted");
  }
  deps.metrics.modelTokens(input, output);
  await deps.limits.budgets.record("model_tokens", ACTOR, input + output);
}

/** A `traceparent` for calls to the model host: the request's trace id with a new span id. */
export const modelTraceparent = (req: FastifyRequest): string => formatTraceparent(req.traceId, newSpanId(), req.traceFlags);
