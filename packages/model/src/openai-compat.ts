import { createSpacer } from "./spacing.js";
import { ModelError } from "./errors.js";
import { classify, isPlainHttpToRemote } from "./ollama.js";

export { isPlainHttpToRemote };
import type { CallOptions, ChatRequest, ChatResponse, FinishReason, ModelProvider, Usage } from "./types.js";
import { API_KEY, MODEL_NAME, intInRange, invalidConfig, normalizeHost } from "./validate.js";

export type OpenAiCompatProviderConfig = { baseUrl: string; model: string; apiKey?: string; timeoutMs?: number; minIntervalMs?: number; maxTokens?: number };

const MAX_BODY = 8 * 1024 * 1024;
const MAX_ERROR_BODY = 64 * 1024;
export const PROVIDER_CODE = /^[a-z0-9_.-]{1,64}$/;
const USER_AGENT = "paneloom-model/1";

const finish = (v: unknown): FinishReason => (v === "stop" ? "stop" : v === "length" ? "length" : "other");
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A provider for any server that speaks `POST /chat/completions` (OpenAI's protocol), for example Google's
 * OpenAI-compatible Gemini endpoint. The key is sent only as the bearer credential to the configured URL.
 * Calls from one process start at least `minIntervalMs` apart.
 */
export function createOpenAiCompatProvider(config: OpenAiCompatProviderConfig): ModelProvider {
  if (!isObject(config)) throw invalidConfig("The configuration must be an object.");
  for (const k of Object.keys(config)) if (!["baseUrl", "model", "apiKey", "timeoutMs", "minIntervalMs", "maxTokens"].includes(k)) throw invalidConfig(`Unknown configuration key ${k}.`);
  const base = normalizeHost(config.baseUrl);
  if (base === undefined) throw invalidConfig("The base URL must be an http or https URL without credentials, query or fragment.");
  if (isPlainHttpToRemote(base)) throw invalidConfig("The base URL must use https unless the host is local.");
  if (typeof config.model !== "string" || !MODEL_NAME.test(config.model)) throw invalidConfig("The model name is not valid.");
  const timeoutMs = config.timeoutMs ?? 120_000;
  if (!intInRange(timeoutMs, 1000, 1_800_000)) throw invalidConfig("timeoutMs must be an integer from 1000 to 1800000.");
  const minIntervalMs = config.minIntervalMs ?? 0;
  if (!intInRange(minIntervalMs, 0, 600_000)) throw invalidConfig("minIntervalMs must be an integer from 0 to 600000.");
  if (config.maxTokens !== undefined && !intInRange(config.maxTokens, 256, 131_072)) throw invalidConfig("maxTokens must be an integer from 256 to 131072.");
  if (config.apiKey !== undefined && (typeof config.apiKey !== "string" || !API_KEY.test(config.apiKey))) throw invalidConfig("The API key is not valid.");
  const model = config.model;
  const apiKey = config.apiKey;
  const maxTokens = config.maxTokens;
  const url = `${base}/chat/completions`;
  const spacer = createSpacer(minIntervalMs);

  const requestBody = (request: ChatRequest): string => {
    const body: Record<string, unknown> = { model, messages: request.messages, stream: false };
    if (request.temperature !== undefined) body["temperature"] = request.temperature;
    const limit = maxTokens ?? request.maxOutputTokens;
    if (limit !== undefined) body["max_tokens"] = limit;
    if (request.format === "json") body["response_format"] = { type: "json_object" };
    return JSON.stringify(body);
  };

  async function readCapped(res: Response, cap: number): Promise<string> {
    const length = Number(res.headers.get("content-length") ?? "");
    if (Number.isFinite(length) && length > cap) {
      await res.body?.cancel().catch(() => undefined);
      throw new ModelError("response_too_large", "The answer is larger than the limit.");
    }
    if (!res.body) return "";
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > cap) {
        await reader.cancel().catch(() => undefined);
        throw new ModelError("response_too_large", "The answer is larger than the limit.");
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  }

  async function failForStatus(res: Response): Promise<never> {
    if (res.status === 401 || res.status === 403) {
      await res.body?.cancel().catch(() => undefined);
      throw new ModelError("provider_http_error", "The model server refused the key.", { status: res.status });
    }
    let text: string;
    try {
      text = await readCapped(res, MAX_ERROR_BODY);
    } catch {
      text = "";
    }
    if (res.status === 404) {
      const lower = text.toLowerCase();
      if (lower.includes("model") && (lower.includes("not found") || lower.includes("not_found") || lower.includes("does not exist"))) {
        throw new ModelError("model_not_found", "The model is not available on the server.");
      }
    }
    // only the provider's short error code is kept: never the message, failed_generation, a header or the URL
    let code: unknown;
    try {
      const parsed: unknown = JSON.parse(text);
      const err = isObject(parsed) ? parsed["error"] : undefined;
      code = isObject(err) ? err["code"] : undefined;
    } catch {
      code = undefined;
    }
    const details: Record<string, string | number> = { status: res.status };
    if (typeof code === "string" && PROVIDER_CODE.test(code) && (apiKey === undefined || !code.includes(apiKey))) details["providerCode"] = code;
    throw new ModelError("provider_http_error", "The model server answered with an error status.", details);
  }

  function usageOf(body: Record<string, unknown>): Usage | undefined {
    const u = body["usage"];
    if (!isObject(u)) return undefined;
    const out: Usage = {};
    if (typeof u["prompt_tokens"] === "number") out.inputTokens = u["prompt_tokens"];
    if (typeof u["completion_tokens"] === "number") out.outputTokens = u["completion_tokens"];
    return Object.keys(out).length > 0 ? out : undefined;
  }

  return {
    id: "openai-compatible",
    capabilities: { streaming: false, jsonMode: true },
    egress: classify(base),

    async chat(request: ChatRequest, call: CallOptions = {}): Promise<ChatResponse> {
      if (call.timeoutMs !== undefined && !intInRange(call.timeoutMs, 1, 1_800_000)) throw new ModelError("invalid_input", "timeoutMs must be an integer from 1 to 1800000.");
      if (call.signal?.aborted) throw new ModelError("provider_cancelled", "The call was cancelled.");
      const limit = call.timeoutMs ?? timeoutMs;
      // take a turn: calls start at least minIntervalMs apart; the wait counts against the timeout
      const slot = spacer.reserve(limit);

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
        return new ModelError("provider_unreachable", "Could not reach the model server.");
      };
      try {
        await spacer.wait(slot, controller.signal).catch((err: unknown) => {
          throw fail(err);
        });
        const headers: Record<string, string> = { accept: "application/json", "content-type": "application/json", "user-agent": USER_AGENT };
        if (call.traceparent !== undefined) headers["traceparent"] = call.traceparent;
        if (apiKey !== undefined) headers["authorization"] = `Bearer ${apiKey}`;
        let res: Response;
        try {
          const sent = fetch(url, { method: "POST", headers, body: requestBody(request), redirect: "manual", signal: controller.signal });
          spacer.started();
          res = await sent;
        } catch (err) {
          throw fail(err);
        }
        try {
          if (res.status < 200 || res.status >= 300) return await failForStatus(res);
          const text = await readCapped(res, MAX_BODY);
          let body: unknown;
          try {
            body = JSON.parse(text);
          } catch {
            throw new ModelError("provider_bad_response", "The model server sent an answer that cannot be used.");
          }
          const choices = isObject(body) ? body["choices"] : undefined;
          const first = Array.isArray(choices) ? choices[0] : undefined;
          const message = isObject(first) ? first["message"] : undefined;
          if (!isObject(body) || !isObject(first) || !isObject(message) || typeof message["content"] !== "string") {
            throw new ModelError("provider_bad_response", "The model server sent an answer that cannot be used.");
          }
          const out: ChatResponse = { text: message["content"], model: typeof body["model"] === "string" ? body["model"] : model, finishReason: finish(first["finish_reason"]) };
          const usage = usageOf(body);
          if (usage) out.usage = usage;
          return out;
        } catch (err) {
          throw fail(err);
        }
      } finally {
        clearTimeout(timer);
        call.signal?.removeEventListener("abort", onAbort);
      }
    },
  };
}
