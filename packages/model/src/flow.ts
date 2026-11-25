import type { ValidationIssue } from "@paneloom/catalog";
import { ModelError } from "./errors.js";
import { PROVIDER_CODE } from "./openai-compat.js";
import { parseModelOutput } from "./parse.js";
import { promptLimits, type BuiltPrompt } from "./prompt.js";
import { buildSelectionPrompt, filterTables, matchesRequest, parseSelection, selectionLimits, selectionPromptVersions, stepTwoSchema } from "./select.js";
import { isValidProvider } from "./provider-check.js";
import type {
  Capabilities, ChatResponse, Clarification, FailureError, GenerationEvent, ModelProvider, SchemaInput, Selection, Trace, TraceAttempt, TraceSelection,
} from "./types.js";

export type FlowOptions = {
  allowRemote: boolean;
  includeSamples: boolean;
  priorClarifications: number;
  capabilities?: Capabilities;
  temperature: number;
  maxOutputTokens: number;
  seed?: number;
  callTimeoutMs?: number;
  totalTimeoutMs: number;
  signal?: AbortSignal;
  /** W3C trace context sent to the model host with each call. */
  traceparent?: string;
  now: () => number;
  onEvent?: (event: GenerationEvent) => void;
};

const invalid = (message: string) => new ModelError("invalid_input", message);
const intIn = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
/** A failed result; only a `provider_http_error` carries the HTTP status of the provider's answer (`err.details.status`), any other code has none. */
const failure = (code: string, message: string, err?: unknown): FailureError => {
  const status = err instanceof ModelError ? err.details?.["status"] : undefined;
  if (code !== "provider_http_error" || !intIn(status, 100, 599)) return { code, message };
  const pc = err instanceof ModelError ? err.details?.["providerCode"] : undefined;
  return typeof pc === "string" && PROVIDER_CODE.test(pc) ? { code, message, status: status as number, providerCode: pc } : { code, message, status: status as number };
};

export function checkProvider(provider: unknown): ModelProvider {
  if (!isValidProvider(provider)) throw invalid("provider is not a valid ModelProvider.");
  return provider;
}

export function normalizeOptions(raw: unknown): FlowOptions {
  if (raw !== undefined && (typeof raw !== "object" || raw === null)) throw invalid("options must be an object.");
  const o = (raw ?? {}) as Record<string, unknown>;
  const bool = (k: string, d: boolean) => {
    const v = o[k];
    if (v === undefined) return d;
    if (typeof v !== "boolean") throw invalid(`${k} must be a boolean.`);
    return v;
  };
  const temperature = o["temperature"] ?? 0.1;
  if (typeof temperature !== "number" || !(temperature >= 0 && temperature <= 2)) throw invalid("temperature must be a number from 0 to 2.");
  const maxOutputTokens = o["maxOutputTokens"] ?? 3072;
  if (!intIn(maxOutputTokens, 1, 32768)) throw invalid("maxOutputTokens must be an integer from 1 to 32768.");
  const totalTimeoutMs = o["totalTimeoutMs"] ?? 300_000;
  if (!intIn(totalTimeoutMs, 1, 3_600_000)) throw invalid("totalTimeoutMs must be an integer from 1 to 3600000.");
  const prior = o["priorClarifications"] ?? 0;
  if (!intIn(prior, 0, Number.MAX_SAFE_INTEGER)) throw invalid("priorClarifications must be a non-negative integer.");
  if (o["callTimeoutMs"] !== undefined && !intIn(o["callTimeoutMs"], 1, 3_600_000)) throw invalid("callTimeoutMs must be an integer from 1 to 3600000.");
  if (o["seed"] !== undefined && typeof o["seed"] !== "number") throw invalid("seed must be a number.");
  if (o["traceparent"] !== undefined && (typeof o["traceparent"] !== "string" || !/^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/.test(o["traceparent"]))) throw invalid("traceparent must be a W3C traceparent value.");
  if (o["onEvent"] !== undefined && typeof o["onEvent"] !== "function") throw invalid("onEvent must be a function.");
  if (o["now"] !== undefined && typeof o["now"] !== "function") throw invalid("now must be a function.");
  if (o["signal"] !== undefined && !(o["signal"] instanceof AbortSignal)) throw invalid("signal must be an AbortSignal.");
  const out: FlowOptions = {
    allowRemote: bool("allowRemote", false),
    includeSamples: bool("includeSamples", false),
    priorClarifications: prior as number,
    temperature,
    maxOutputTokens: maxOutputTokens as number,
    totalTimeoutMs: totalTimeoutMs as number,
    now: (o["now"] as (() => number) | undefined) ?? (() => performance.now()),
  };
  if (o["capabilities"] !== undefined) out.capabilities = o["capabilities"] as Capabilities;
  if (o["seed"] !== undefined) out.seed = o["seed"] as number;
  if (o["callTimeoutMs"] !== undefined) out.callTimeoutMs = o["callTimeoutMs"] as number;
  if (o["signal"] !== undefined) out.signal = o["signal"] as AbortSignal;
  if (o["traceparent"] !== undefined) out.traceparent = o["traceparent"] as string;
  if (o["onEvent"] !== undefined) out.onEvent = o["onEvent"] as (event: GenerationEvent) => void;
  return out;
}

export function makeEmit(opts: FlowOptions): (e: GenerationEvent) => void {
  return (e) => {
    try {
      opts.onEvent?.(e);
    } catch {
      // a failing observer must not change the result
    }
  };
}

export function emptyTrace(flow: "generate" | "edit" | "chat", provider: ModelProvider): Trace {
  return { flow, provider: provider.id, model: "unknown", promptIds: [], attempts: [], totalMs: 0, promptTruncated: false };
}

export type Evaluation<T> = { issues: ValidationIssue[]; success?: T };
export type Ended<T> =
  | { type: "success"; value: T }
  | { type: "exhausted"; value: Record<string, unknown>; issues: ValidationIssue[] }
  | { type: "clarification"; clarification: Clarification }
  | { type: "failed"; error: FailureError };

type EngineConfig<T> = {
  flow: "generate" | "edit" | "chat";
  provider: ModelProvider;
  opts: FlowOptions;
  first: BuiltPrompt;
  repair: (previousOutput: string, issues: unknown[]) => BuiltPrompt;
  evaluate: (value: Record<string, unknown>) => Evaluation<T>;
  emit: (e: GenerationEvent) => void;
};

/** The shared flow: one call, and at most one repair call. */
export async function runEngine<T>(cfg: EngineConfig<T>): Promise<{ ended: Ended<T>; trace: Trace }> {
  const { provider, opts, emit } = cfg;
  const trace = emptyTrace(cfg.flow, provider);
  const t0 = opts.now();
  const finish = (ended: Ended<T>) => ({ ended, trace: { ...trace, totalMs: Math.max(0, opts.now() - t0) } });
  if (opts.signal?.aborted) return finish({ type: "failed", error: { code: "cancelled", message: "The call was cancelled." } });

  const ctl = new AbortController();
  let cancelled = false;
  let totalExpired = false;
  const onAbort = () => {
    cancelled = true;
    ctl.abort();
  };
  opts.signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => {
    totalExpired = true;
    ctl.abort();
  }, opts.totalTimeoutMs);
  const aborted = new Promise<never>((_, reject) => {
    ctl.signal.addEventListener("abort", () => reject(new ModelError("provider_cancelled", "The call was cancelled.")), { once: true });
  });
  aborted.catch(() => undefined);

  try {
    let prompt = cfg.first;
    for (let n = 1; n <= 2; n++) {
      trace.promptIds.push(prompt.id);
      if (prompt.stats.truncated) trace.promptTruncated = true;
      emit({ type: "attempt_started", n, promptId: prompt.id });
      const start = opts.now();
      const attempt: TraceAttempt = { n, promptId: prompt.id, durationMs: 0, promptChars: prompt.stats.chars, outcome: "invalid" };
      const close = (outcome: TraceAttempt["outcome"]) => {
        attempt.outcome = outcome;
        attempt.durationMs = Math.max(0, opts.now() - start);
        trace.attempts.push(attempt);
        emit({ type: "attempt_finished", n, outcome });
      };

      let response: ChatResponse;
      try {
        const call: { signal: AbortSignal; timeoutMs?: number; traceparent?: string } = { signal: ctl.signal };
        if (opts.callTimeoutMs !== undefined) call.timeoutMs = opts.callTimeoutMs;
        if (opts.traceparent !== undefined) call.traceparent = opts.traceparent;
        const request: { messages: typeof prompt.messages; format: "json"; temperature: number; maxOutputTokens: number; seed?: number } = {
          messages: prompt.messages, format: "json", temperature: opts.temperature, maxOutputTokens: opts.maxOutputTokens,
        };
        if (opts.seed !== undefined) request.seed = opts.seed;
        response = await Promise.race([provider.chat(request, call), aborted]);
      } catch (err) {
        let code = err instanceof ModelError ? err.code : "provider_bad_response";
        let message = err instanceof ModelError ? err.message : "The provider failed.";
        if (totalExpired) {
          code = "provider_timeout";
          message = "The total time limit was reached.";
        } else if (cancelled || code === "provider_cancelled") {
          code = "cancelled";
          message = "The call was cancelled.";
        }
        attempt.errorCode = code;
        close("provider_error");
        return finish({ type: "failed", error: failure(code, message, err) });
      }
      trace.model = response.model;
      attempt.finishReason = response.finishReason;
      if (response.usage) attempt.usage = response.usage;

      const parsed = parseModelOutput(response.text, { truncated: response.finishReason === "length", wrapped: cfg.flow === "chat" });
      let issues: ValidationIssue[] = [];
      let value: Record<string, unknown> = {};
      if (!parsed.ok) {
        issues = [{ code: parsed.error.code as never, path: "", message: parsed.error.message }];
        attempt.errorCode = parsed.error.code;
        close("parse_error");
      } else if (parsed.kind === "clarification") {
        if (prompt.clarificationAllowed) {
          close("clarification");
          emit({ type: "clarification", clarification: parsed.clarification });
          return finish({ type: "clarification", clarification: parsed.clarification });
        }
        issues = [{ code: "clarification_not_allowed" as never, path: "", message: "A clarification is not allowed now; produce the answer." }];
        attempt.errorCode = "clarification_not_allowed";
        close("parse_error");
      } else {
        value = parsed.value;
        const ev = cfg.evaluate(value);
        if (ev.issues.length === 0 && ev.success !== undefined) {
          close("valid");
          return finish({ type: "success", value: ev.success });
        }
        issues = ev.issues;
        attempt.issueCount = issues.length;
        close("invalid");
      }

      if (n === 2) {
        if (!parsed.ok || parsed.kind === "clarification") {
          const first = issues[0]!;
          return finish({ type: "failed", error: { code: first.code, message: first.message } });
        }
        return finish({ type: "exhausted", value, issues });
      }
      try {
        prompt = cfg.repair(response.text, issues);
      } catch (err) {
        if (err instanceof ModelError) return finish({ type: "failed", error: { code: err.code, message: err.message } });
        throw err;
      }
    }
    return finish({ type: "failed", error: { code: "provider_bad_response", message: "No answer." } });
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onAbort);
  }
}

export type SelectionRun =
  /** `core`: how many tables at the start of `schema` are pinned or chosen (by the model or the filter); step 2 never leaves them out (`fitStepTwo`). */
  | { type: "schema"; schema: SchemaInput; core: number; selection: Selection; trace: TraceSelection; model: string; elapsedMs: number; spentMs: number }
  | { type: "clarification"; clarification: Clarification; selection: Selection; trace: TraceSelection; model: string; elapsedMs: number; spentMs: number }
  | { type: "failed"; error: FailureError; selection: Selection; trace: TraceSelection; model: string; elapsedMs: number; spentMs: number };

/**
 * Table selection, once per call: one selection call (own time limit, same abort and traceparent wiring as `runEngine`), the validated answer or
 * the filter, and the schema of step 2. `selection.tables` and `trace.sent` are those of the schema; the caller cuts them to what the step-2
 * prompt included. A provider error other than a timeout, a cancel and the total limit end the call as `failed`.
 */
export async function runSelection(
  provider: ModelProvider,
  opts: FlowOptions,
  input: { request: string; schema: SchemaInput; source: string; pinned: string[]; pinnedAfter?: boolean },
): Promise<SelectionRun> {
  const total = input.schema.tables.length;
  const prompt = buildSelectionPrompt({ request: input.request, schema: input.schema, source: input.source, priorClarifications: opts.priorClarifications, pinned: input.pinned });
  const t0 = opts.now();
  const r0 = performance.now();
  const trace: TraceSelection = {
    promptId: `select@${selectionPromptVersions.select}` as const, via: "model", outcome: "provider_error", durationMs: 0, promptChars: prompt.stats.chars,
    catalogTables: prompt.stats.tablesIncluded, catalogOmitted: prompt.stats.tablesOmitted, chosen: 0, sent: 0, total,
  };
  let model = "unknown";
  const end = (): number => (trace.durationMs = Math.max(0, opts.now() - t0));
  const fail = (code: string, message: string, err?: unknown): SelectionRun => {
    trace.errorCode = code;
    return { type: "failed", error: failure(code, message, err), selection: { via: "model", tables: [], total }, trace, model, elapsedMs: end(), spentMs: performance.now() - r0 };
  };
  if (opts.signal?.aborted) return fail("cancelled", "The call was cancelled.");

  const ownMs = Math.min(selectionLimits.timeoutMs, opts.callTimeoutMs ?? Infinity, opts.totalTimeoutMs);
  const ctl = new AbortController();
  let cancelled = false;
  let expired: "own" | "total" | undefined;
  const onAbort = () => {
    cancelled = true;
    ctl.abort();
  };
  opts.signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => {
    expired = ownMs >= opts.totalTimeoutMs ? "total" : "own";
    ctl.abort();
  }, ownMs);
  const aborted = new Promise<never>((_, reject) => {
    ctl.signal.addEventListener("abort", () => reject(new ModelError("provider_cancelled", "The call was cancelled.")), { once: true });
  });
  aborted.catch(() => undefined);

  let response: ChatResponse | undefined;
  let timedOut = false;
  try {
    const call: { signal: AbortSignal; timeoutMs: number; traceparent?: string } = { signal: ctl.signal, timeoutMs: ownMs };
    if (opts.traceparent !== undefined) call.traceparent = opts.traceparent;
    const request: { messages: typeof prompt.messages; format: "json"; temperature: number; maxOutputTokens: number; seed?: number } = {
      messages: prompt.messages, format: "json", temperature: opts.temperature, maxOutputTokens: selectionLimits.maxOutputTokens,
    };
    if (opts.seed !== undefined) request.seed = opts.seed;
    response = await Promise.race([provider.chat(request, call), aborted]);
  } catch (err) {
    const code = err instanceof ModelError ? err.code : "provider_bad_response";
    if (cancelled) return fail("cancelled", "The call was cancelled.");
    if (expired === "total") return fail("provider_timeout", "The total time limit was reached.");
    if (expired === "own" || code === "provider_timeout") {
      timedOut = true;
      trace.errorCode = "provider_timeout";
    } else if (code === "provider_cancelled") return fail("cancelled", "The call was cancelled.");
    else return fail(code, err instanceof ModelError ? err.message : "The provider failed.", err);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onAbort);
  }

  const names = input.schema.tables.map((t) => t.name);
  let chosen: string[] = [];
  if (response) {
    model = response.model;
    trace.finishReason = response.finishReason;
    if (response.usage) trace.usage = response.usage;
    const parsed = parseSelection(response.text, response.finishReason, names, prompt.clarificationAllowed);
    if (parsed.kind === "clarification") {
      trace.outcome = "clarification";
      return { type: "clarification", clarification: parsed.clarification, selection: { via: "model", tables: [], total }, trace, model, elapsedMs: end(), spentMs: performance.now() - r0 };
    }
    if (parsed.kind === "tables") {
      trace.outcome = "tables";
      chosen = parsed.chosen;
      trace.chosen = chosen.length;
    } else {
      trace.outcome = parsed.kind;
      if (parsed.errorCode !== undefined) trace.errorCode = parsed.errorCode;
    }
  } else if (timedOut) trace.outcome = "timeout";

  const pinned = input.pinned.filter((p) => names.includes(p));
  const pinnedAfter = input.pinnedAfter === true;
  let via: Selection["via"] = "model";
  let schema: SchemaInput;
  let core = 0;
  const coreOf = (picks: string[]): number => new Set([...pinned, ...picks.filter((p) => names.includes(p))]).size;
  if (trace.outcome === "tables") {
    schema = stepTwoSchema(input.schema, chosen, pinned, input.request, { pinnedAfter });
    core = coreOf(chosen);
  } else {
    const picks = filterTables(input.request, input.schema);
    if (picks.length > 0 || pinned.length > 0) {
      via = "filter";
      schema = stepTwoSchema(input.schema, picks, pinned, input.request, { pinnedAfter });
      core = coreOf(picks);
    } else {
      via = "order";
      schema = input.schema;
    }
  }
  trace.via = via;
  trace.sent = schema.tables.length;
  return { type: "schema", schema, core: Math.min(core, schema.tables.length), selection: { via, tables: schema.tables.map((t) => t.name), total }, trace, model, elapsedMs: end(), spentMs: performance.now() - r0 };
}

/** A key column by its name: `id`, or ending in `_id` or `Id`. */
const isKey = (name: string): boolean => name === "id" || /_id$/i.test(name) || /[a-z]Id$/.test(name);

/**
 * The step-2 prompt on the selection's schema, built so that no pinned or chosen table (the first `run.core`) is left out while another way exists.
 * When they do not all fit, the bridges and neighbours after them are left out first (the budget cuts from the end), and then the columns of the
 * pinned and chosen tables are cut: a column that matches the request and a key column always stay, of the others the fewest are dropped, from the end
 * of the request order. Only when even that does not fit is a chosen table left out. `build` may throw `prompt_too_large` as `buildPrompt` does.
 */
export function fitStepTwo(run: Extract<SelectionRun, { type: "schema" }>, request: string, build: (schema: SchemaInput) => BuiltPrompt): { schema: SchemaInput; prompt: BuiltPrompt } {
  const prompt = build(run.schema);
  if (prompt.stats.tablesIncluded >= run.core) return { schema: run.schema, prompt };
  /** The schema with at most `k` optional columns per pinned or chosen table; a hidden column is never in a prompt, so it takes no place in `k`. */
  const cut = (k: number): { schema: SchemaInput; prompt: BuiltPrompt } => {
    const tables = run.schema.tables.map((t, i) => {
      if (i >= run.core) return t;
      let extra = 0;
      return { ...t, columns: t.columns.filter((c) => c.redacted === true || matchesRequest(c.name, request) || isKey(c.name) || extra++ < k) };
    });
    const schema = { ...run.schema, tables };
    const p = build(schema);
    return { schema, prompt: { ...p, stats: { ...p.stats, truncated: true } } }; // columns were left out
  };
  // a table shows at most columnsPerTableMax visible columns, so k at that number is the uncut prompt; fewer columns never fit fewer tables,
  // so a binary search finds the largest k that fits every pinned and chosen table (at most 7 builds)
  let lo = 0;
  let hi = promptLimits.columnsPerTableMax - 1;
  let best = cut(0);
  if (best.prompt.stats.tablesIncluded < run.core) return best;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const c = cut(mid);
    if (c.prompt.stats.tablesIncluded >= run.core) {
      lo = mid;
      best = c;
    } else hi = mid - 1;
  }
  return best;
}

/** The result's `selection` and the trace's, cut to the tables that the step-2 prompt included. */
export function settleSelection(run: Extract<SelectionRun, { type: "schema" }>, tablesIncluded: number): { selection: Selection; trace: TraceSelection } {
  return { selection: { ...run.selection, tables: run.selection.tables.slice(0, tablesIncluded) }, trace: { ...run.trace, sent: Math.min(run.trace.sent, tablesIncluded) } };
}

/** A trace with the selection call put first (`select@3` leads `promptIds`; the call is not an attempt). */
export function withSelection(trace: Trace, run: { trace: TraceSelection; model: string; elapsedMs: number; spentMs: number }): Trace {
  return {
    ...trace,
    model: trace.model === "unknown" ? run.model : trace.model,
    promptIds: [`select@${selectionPromptVersions.select}` as const, ...trace.promptIds],
    totalMs: trace.totalMs + run.elapsedMs,
    selection: run.trace,
  };
}

/** What is left of the total time limit after the selection call. */
export const afterSelection = (opts: FlowOptions, run: { spentMs: number }): FlowOptions => ({ ...opts, totalTimeoutMs: Math.max(1, opts.totalTimeoutMs - Math.ceil(run.spentMs)) });
