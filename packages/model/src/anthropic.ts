import type Anthropic from "@anthropic-ai/sdk";
import { ModelError } from "./errors.js";
import type { CallOptions, ChatRequest, ChatResponse, FinishReason, ModelProvider, Usage } from "./types.js";
import { API_KEY, MODEL_NAME, intInRange, invalidConfig } from "./validate.js";

export type AnthropicEffort = "low" | "medium" | "high";
export type AnthropicProviderConfig = {
  model: string;
  apiKey: string;
  effort?: AnthropicEffort;
  maxTokens?: number;
  timeoutMs?: number;
  minIntervalMs?: number;
  /** A replacement for `fetch`, for tests: no test calls the network. */
  fetch?: typeof fetch;
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const KEYS = ["model", "apiKey", "effort", "maxTokens", "timeoutMs", "minIntervalMs", "fetch"];

export const ANTHROPIC_TARGET = "api.anthropic.com";

/**
 * A provider for the Anthropic Messages API. It sends the least the API accepts on every Claude model: the model, `max_tokens`, `output_config.effort`
 * and the system prompt with a cache marker. No `temperature`, `top_p`, `thinking`, `seed` or prefill (the flow's temperature is ignored). Only `text`
 * blocks are read. The SDK does not retry (`maxRetries: 0`): the flow decides. The key is the SDK's credential and goes nowhere else.
 * Calls from one process start at least `minIntervalMs` apart.
 */
export function createAnthropicProvider(config: AnthropicProviderConfig): ModelProvider {
  if (!isObject(config)) throw invalidConfig("The configuration must be an object.");
  for (const k of Object.keys(config)) if (!KEYS.includes(k)) throw invalidConfig(`Unknown configuration key ${k}.`);
  if (typeof config.model !== "string" || !MODEL_NAME.test(config.model)) throw invalidConfig("The model name is not valid.");
  if (typeof config.apiKey !== "string" || !API_KEY.test(config.apiKey)) throw invalidConfig("The API key is not valid.");
  const effort = config.effort ?? "low";
  if (effort !== "low" && effort !== "medium" && effort !== "high") throw invalidConfig("effort must be low, medium or high.");
  const maxTokens = config.maxTokens ?? 16_000;
  if (!intInRange(maxTokens, 1024, 128_000)) throw invalidConfig("maxTokens must be an integer from 1024 to 128000.");
  const timeoutMs = config.timeoutMs ?? 120_000;
  if (!intInRange(timeoutMs, 1000, 1_800_000)) throw invalidConfig("timeoutMs must be an integer from 1000 to 1800000.");
  const minIntervalMs = config.minIntervalMs ?? 0;
  if (!intInRange(minIntervalMs, 0, 600_000)) throw invalidConfig("minIntervalMs must be an integer from 0 to 600000.");
  const { model, apiKey } = config;
  const fetchImpl = config.fetch;
  let nextSlot = 0;
  let client: Promise<Anthropic> | undefined;

  // the SDK is loaded on the first call, so another provider pays nothing for it
  const getClient = (): Promise<Anthropic> =>
    (client ??= import("@anthropic-ai/sdk").then((m) => new m.default({ apiKey, maxRetries: 0, timeout: timeoutMs, ...(fetchImpl ? { fetch: fetchImpl } : {}) })));

  const finish = (reason: unknown): FinishReason => (reason === "end_turn" || reason === "stop_sequence" ? "stop" : reason === "max_tokens" ? "length" : "other");

  function usageOf(u: unknown): Usage | undefined {
    if (!isObject(u)) return undefined;
    const out: Usage = {};
    if (typeof u["input_tokens"] === "number") out.inputTokens = u["input_tokens"];
    if (typeof u["output_tokens"] === "number") out.outputTokens = u["output_tokens"];
    if (typeof u["cache_read_input_tokens"] === "number") out.cacheReadTokens = u["cache_read_input_tokens"];
    if (typeof u["cache_creation_input_tokens"] === "number") out.cacheCreationTokens = u["cache_creation_input_tokens"];
    return Object.keys(out).length > 0 ? out : undefined;
  }

  return {
    id: "anthropic",
    capabilities: { streaming: false, jsonMode: false },
    egress: { location: "remote", target: ANTHROPIC_TARGET },

    async chat(request: ChatRequest, call: CallOptions = {}): Promise<ChatResponse> {
      if (call.timeoutMs !== undefined && !intInRange(call.timeoutMs, 1, 1_800_000)) throw new ModelError("invalid_input", "timeoutMs must be an integer from 1 to 1800000.");
      if (call.signal?.aborted) throw new ModelError("provider_cancelled", "The call was cancelled.");
      const system = request.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      const messages = request.messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
      if (messages.length === 0) throw new ModelError("invalid_input", "The request needs at least one user message.");
      const limit = call.timeoutMs ?? timeoutMs;
      const startedAt = Date.now();
      // take a turn: calls start at least minIntervalMs apart; the wait counts against the timeout
      const now = Date.now();
      const slot = Math.max(now, nextSlot);
      if (slot - now >= limit) throw new ModelError("provider_timeout", "The model server did not answer in time.");
      nextSlot = slot + minIntervalMs;

      const controller = new AbortController();
      let timedOut = false;
      let cancelled = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, limit);
      const onAbort = () => {
        cancelled = true;
        controller.abort();
      };
      call.signal?.addEventListener("abort", onAbort, { once: true });
      const fail = (err: unknown): ModelError => {
        if (err instanceof ModelError) return err;
        if (timedOut) return new ModelError("provider_timeout", "The model server did not answer in time.");
        if (cancelled) return new ModelError("provider_cancelled", "The call was cancelled.");
        const status = isObject(err) && typeof err["status"] === "number" ? err["status"] : undefined;
        if (status === undefined) return new ModelError("provider_unreachable", "Could not reach the model server.");
        if (status === 401 || status === 403) return new ModelError("provider_http_error", "The model server refused the key.", { status });
        if (status === 404) return new ModelError("model_not_found", "The model is not available on the server.");
        return new ModelError("provider_http_error", "The model server answered with an error status.", { status });
      };
      try {
        const wait = slot - startedAt;
        if (wait > 0) {
          await new Promise<void>((resolve, reject) => {
            const t = setTimeout(resolve, wait);
            controller.signal.addEventListener(
              "abort",
              () => {
                clearTimeout(t);
                reject(new Error("aborted"));
              },
              { once: true },
            );
          }).catch((err: unknown) => {
            throw fail(err);
          });
        }
        let res;
        try {
          const sdk = await getClient();
          res = await sdk.messages.create(
            {
              model,
              max_tokens: maxTokens,
              output_config: { effort },
              ...(system !== "" ? { system: [{ type: "text" as const, text: system, cache_control: { type: "ephemeral" as const } }] } : {}),
              messages,
            },
            { signal: controller.signal },
          );
        } catch (err) {
          throw fail(err);
        }
        if (res.stop_reason === "refusal") throw new ModelError("provider_bad_response", "The model declined to answer this request.");
        if (res.stop_reason === "max_tokens") throw new ModelError("provider_bad_response", "The answer was cut off; raise ANTHROPIC_MAX_TOKENS.");
        const texts = res.content.flatMap((b) => (b.type === "text" ? [b.text] : []));
        if (texts.length === 0) throw new ModelError("provider_bad_response", "The model server sent an answer that cannot be used.");
        const out: ChatResponse = { text: texts.join(""), model: typeof res.model === "string" ? res.model : model, finishReason: finish(res.stop_reason) };
        const usage = usageOf(res.usage);
        if (usage) out.usage = usage;
        return out;
      } catch (err) {
        throw fail(err);
      } finally {
        clearTimeout(timer);
        call.signal?.removeEventListener("abort", onAbort);
      }
    },
  };
}
