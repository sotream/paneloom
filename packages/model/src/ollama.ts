import { ModelError } from "./errors.js";
import type { CallOptions, ChatRequest, ChatResponse, FinishReason, ModelProvider, StreamEvent, Usage } from "./types.js";
import { API_KEY, MODEL_NAME, intInRange, invalidConfig, normalizeHost } from "./validate.js";

export type OllamaProviderConfig = { host: string; model: string; timeoutMs?: number; numCtx?: number; apiKey?: string };
export type OllamaHealth = { reachable: boolean; modelAvailable: boolean; models: string[] };
export type OllamaProvider = ModelProvider & { checkHealth(options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<OllamaHealth> };

const MAX_BODY = 8 * 1024 * 1024;
const MAX_ERROR_BODY = 64 * 1024;
const USER_AGENT = "paneloom-model/1";

export function classify(host: string): { location: "local" | "remote"; target: string } {
  const u = new URL(host);
  const port = u.port === "" ? (u.protocol === "https:" ? "443" : "80") : u.port;
  const name = u.hostname.startsWith("[") ? u.hostname.slice(1, -1) : u.hostname;
  const loopback4 = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(name);
  const local = name === "localhost" || loopback4 || name === "::1" || !name.includes(".") && !name.includes(":");
  return { location: local ? "local" : "remote", target: `${u.hostname}:${port}` };
}

/** True when `baseUrl` would send a key in clear text to a host that is not local. */
export function isPlainHttpToRemote(baseUrl: string): boolean {
  const host = normalizeHost(baseUrl);
  return host !== undefined && new URL(host).protocol === "http:" && classify(host).location === "remote";
}

const finish = (v: unknown): FinishReason => (v === "stop" ? "stop" : v === "length" ? "length" : "other");
function usageOf(o: Record<string, unknown>): Usage | undefined {
  const u: Usage = {};
  if (typeof o["prompt_eval_count"] === "number") u.inputTokens = o["prompt_eval_count"];
  if (typeof o["eval_count"] === "number") u.outputTokens = o["eval_count"];
  return Object.keys(u).length > 0 ? u : undefined;
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function createOllamaProvider(config: OllamaProviderConfig): OllamaProvider {
  if (!isObject(config)) throw invalidConfig("The configuration must be an object.");
  for (const k of Object.keys(config)) if (!["host", "model", "timeoutMs", "numCtx", "apiKey"].includes(k)) throw invalidConfig(`Unknown configuration key ${k}.`);
  const host = normalizeHost(config.host);
  if (host === undefined) throw invalidConfig("The host must be an http or https URL without credentials, query or fragment.");
  if (typeof config.model !== "string" || !MODEL_NAME.test(config.model)) throw invalidConfig("The model name is not valid.");
  const timeoutMs = config.timeoutMs ?? 120_000;
  if (!intInRange(timeoutMs, 1000, 1_800_000)) throw invalidConfig("timeoutMs must be an integer from 1000 to 1800000.");
  const numCtx = config.numCtx ?? 16384;
  if (!intInRange(numCtx, 1024, 131_072)) throw invalidConfig("numCtx must be an integer from 1024 to 131072.");
  if (config.apiKey !== undefined && (typeof config.apiKey !== "string" || !API_KEY.test(config.apiKey))) throw invalidConfig("The API key is not valid.");
  if (config.apiKey !== undefined && isPlainHttpToRemote(host)) throw invalidConfig("The host must use https when an API key is set, unless the host is local.");
  const model = config.model;
  const apiKey = config.apiKey;

  const headers = (json: boolean, traceparent?: string): Record<string, string> => {
    const h: Record<string, string> = { accept: "application/json", "user-agent": USER_AGENT };
    if (traceparent !== undefined) h["traceparent"] = traceparent;
    if (json) h["content-type"] = "application/json";
    if (apiKey !== undefined) h["authorization"] = `Bearer ${apiKey}`;
    return h;
  };

  const requestBody = (request: ChatRequest, stream: boolean): string => {
    const options: Record<string, unknown> = { num_ctx: numCtx };
    if (request.temperature !== undefined) options["temperature"] = request.temperature;
    if (request.maxOutputTokens !== undefined) options["num_predict"] = request.maxOutputTokens;
    if (request.seed !== undefined) options["seed"] = request.seed;
    const body: Record<string, unknown> = { model, messages: request.messages, stream };
    if (request.format === "json") body["format"] = "json";
    body["options"] = options;
    return JSON.stringify(body);
  };

  /** One HTTP exchange with a time limit and an abort signal; maps every failure to a ModelError. */
  async function exchange<T>(
    path: string,
    init: { method: string; body?: string },
    call: CallOptions,
    defaultTimeout: number,
    handle: (res: Response, abort: () => void) => Promise<T>,
  ): Promise<T> {
    if (call.timeoutMs !== undefined && !intInRange(call.timeoutMs, 1, 1_800_000)) throw new ModelError("invalid_input", "timeoutMs must be an integer from 1 to 1800000.");
    if (call.signal?.aborted) throw new ModelError("provider_cancelled", "The call was cancelled.");
    const controller = new AbortController();
    let timedOut = false;
    let cancelled = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, call.timeoutMs ?? defaultTimeout);
    const onAbort = () => {
      cancelled = true;
      controller.abort();
    };
    call.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      let res: Response;
      try {
        const fetchInit: RequestInit = { method: init.method, headers: headers(init.body !== undefined, call.traceparent), redirect: "manual", signal: controller.signal };
        if (init.body !== undefined) fetchInit.body = init.body;
        res = await fetch(host + path, fetchInit);
      } catch (err) {
        throw mapFailure(err, timedOut, cancelled);
      }
      try {
        return await handle(res, () => controller.abort());
      } catch (err) {
        throw mapFailure(err, timedOut, cancelled);
      }
    } finally {
      clearTimeout(timer);
      call.signal?.removeEventListener("abort", onAbort);
    }
  }

  function mapFailure(err: unknown, timedOut: boolean, cancelled: boolean): ModelError {
    if (err instanceof ModelError) return err;
    if (timedOut) return new ModelError("provider_timeout", "The model server did not answer in time.");
    if (cancelled) return new ModelError("provider_cancelled", "The call was cancelled.");
    return new ModelError("provider_unreachable", "Could not reach the model server.");
  }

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
    if (res.status === 404) {
      let text: string;
      try {
        text = await readCapped(res, MAX_ERROR_BODY);
      } catch {
        text = "";
      }
      try {
        const body = JSON.parse(text) as unknown;
        if (isObject(body) && typeof body["error"] === "string" && body["error"].includes("not found")) throw new ModelError("model_not_found", "The model is not available on the server.");
      } catch (err) {
        if (err instanceof ModelError) throw err;
      }
    } else await res.body?.cancel().catch(() => undefined);
    throw new ModelError("provider_http_error", "The model server answered with an error status.", { status: res.status });
  }

  const ok = (res: Response) => res.status >= 200 && res.status < 300;
  const bad = () => new ModelError("provider_bad_response", "The model server sent an answer that cannot be used.");

  return {
    id: "ollama",
    capabilities: { streaming: true, jsonMode: true },
    egress: classify(host),

    chat(request, call = {}): Promise<ChatResponse> {
      return exchange("/api/chat", { method: "POST", body: requestBody(request, false) }, call, timeoutMs, async (res) => {
        if (!ok(res)) return failForStatus(res);
        const text = await readCapped(res, MAX_BODY);
        let body: unknown;
        try {
          body = JSON.parse(text);
        } catch {
          throw bad();
        }
        const message = isObject(body) ? body["message"] : undefined;
        if (!isObject(body) || !isObject(message) || typeof message["content"] !== "string") throw bad();
        const out: ChatResponse = {
          text: message["content"],
          model: typeof body["model"] === "string" ? body["model"] : model,
          finishReason: finish(body["done_reason"]),
        };
        const usage = usageOf(body);
        if (usage) out.usage = usage;
        return out;
      });
    },

    async *chatStream(request, call = {}): AsyncGenerator<StreamEvent> {
      if (call.timeoutMs !== undefined && !intInRange(call.timeoutMs, 1, 1_800_000)) throw new ModelError("invalid_input", "timeoutMs must be an integer from 1 to 1800000.");
      if (call.signal?.aborted) throw new ModelError("provider_cancelled", "The call was cancelled.");
      const controller = new AbortController();
      let timedOut = false;
      let cancelled = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, call.timeoutMs ?? timeoutMs);
      const onAbort = () => {
        cancelled = true;
        controller.abort();
      };
      call.signal?.addEventListener("abort", onAbort, { once: true });
      try {
        let res: Response;
        try {
          res = await fetch(host + "/api/chat", { method: "POST", headers: headers(true, call.traceparent), body: requestBody(request, true), redirect: "manual", signal: controller.signal });
        } catch (err) {
          throw mapFailure(err, timedOut, cancelled);
        }
        if (!ok(res)) {
          try {
            await failForStatus(res);
          } catch (err) {
            throw mapFailure(err, timedOut, cancelled);
          }
        }
        if (!res.body) throw bad();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let total = 0;
        let finished = false;
        while (!finished) {
          let chunk: ReadableStreamReadResult<Uint8Array>;
          try {
            chunk = await reader.read();
          } catch (err) {
            throw mapFailure(err, timedOut, cancelled);
          }
          if (chunk.done) {
            buffer += decoder.decode();
          } else {
            total += chunk.value.length;
            if (total > MAX_BODY) throw new ModelError("response_too_large", "The answer is larger than the limit.");
            buffer += decoder.decode(chunk.value, { stream: true });
          }
          const lines = buffer.split("\n");
          buffer = chunk.done ? "" : (lines.pop() ?? "");
          for (const line of lines) {
            if (line.trim() === "") continue;
            let obj: unknown;
            try {
              obj = JSON.parse(line);
            } catch {
              throw bad();
            }
            if (!isObject(obj) || typeof obj["error"] === "string") throw bad();
            if (obj["done"] === true) {
              const ev: StreamEvent = { type: "done", model: typeof obj["model"] === "string" ? obj["model"] : model, finishReason: finish(obj["done_reason"]) };
              const usage = usageOf(obj);
              if (usage) (ev as { usage?: Usage }).usage = usage;
              yield ev;
              finished = true;
              break;
            }
            const message = obj["message"];
            if (isObject(message) && typeof message["content"] === "string" && message["content"] !== "") yield { type: "delta", text: message["content"] };
          }
          if (chunk.done && !finished) {
            // an abort that ends the body cleanly must still be reported as the timeout or the cancel it was
            if (timedOut || cancelled) throw mapFailure(new Error("aborted"), timedOut, cancelled);
            throw bad();
          }
        }
      } finally {
        controller.abort();
        clearTimeout(timer);
        call.signal?.removeEventListener("abort", onAbort);
      }
    },

    async checkHealth(options = {}): Promise<OllamaHealth> {
      try {
        return await exchange("/api/tags", { method: "GET" }, options.signal ? { signal: options.signal } : {}, options.timeoutMs ?? 10_000, async (res) => {
          if (!ok(res)) {
            await res.body?.cancel().catch(() => undefined);
            return { reachable: true, modelAvailable: false, models: [] };
          }
          let body: unknown;
          try {
            body = JSON.parse(await readCapped(res, MAX_BODY));
          } catch {
            return { reachable: true, modelAvailable: false, models: [] };
          }
          const list = isObject(body) && Array.isArray(body["models"]) ? body["models"] : [];
          const names = list.flatMap((m) => (isObject(m) && typeof m["name"] === "string" ? [m["name"]] : [])).slice(0, 100);
          const available = names.includes(model) || (!model.includes(":") && names.includes(`${model}:latest`));
          return { reachable: true, modelAvailable: available, models: names };
        });
      } catch {
        return { reachable: false, modelAvailable: false, models: [] };
      }
    },
  };
}

