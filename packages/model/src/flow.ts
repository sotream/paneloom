import type { ValidationIssue } from "@paneloom/catalog";
import { ModelError } from "./errors.js";
import { parseModelOutput } from "./parse.js";
import type { BuiltPrompt } from "./prompt.js";
import { isValidProvider } from "./provider-check.js";
import type {
  Capabilities, ChatResponse, Clarification, FailureError, GenerationEvent, ModelProvider, Trace, TraceAttempt,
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
        return finish({ type: "failed", error: { code, message } });
      }
      trace.model = response.model;
      attempt.finishReason = response.finishReason;
      if (response.usage) attempt.usage = response.usage;

      const parsed = parseModelOutput(response.text, { truncated: response.finishReason === "length" });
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
