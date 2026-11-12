import { describe, expect, it } from "vitest";
import { ModelError, createAnthropicProvider, createProviderFromConfig, describeEgress, loadModelConfig, modelNameOf } from "../src/index.js";

const KEY = "sk-canary-1234567890";
type Seen = { url: string; headers: Headers; body: Record<string, unknown> };

/** A fake `fetch` that answers with `reply` and records what it was asked. No network. */
function fake(reply: (n: number) => Response) {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> });
    return reply(seen.length);
  }) as typeof fetch;
  return { fetchImpl, seen };
}
const message = (over: Record<string, unknown> = {}) =>
  new Response(
    JSON.stringify({
      id: "msg_1", type: "message", role: "assistant", model: "claude-test",
      content: [{ type: "text", text: '{"a":1}' }], stop_reason: "end_turn", stop_sequence: null,
      usage: { input_tokens: 11, output_tokens: 7, cache_read_input_tokens: 5, cache_creation_input_tokens: 3 }, ...over,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
const error = (status: number, type = "api_error") =>
  new Response(JSON.stringify({ type: "error", error: { type, message: `secret-body ${KEY}` } }), { status, headers: { "content-type": "application/json" } });
const req = {
  messages: [{ role: "system" as const, content: "rules" }, { role: "user" as const, content: "hi" }],
  format: "json" as const, temperature: 0.1, maxOutputTokens: 3072, seed: 7,
};
const make = (fetchImpl: typeof fetch, more: Record<string, unknown> = {}) => createAnthropicProvider({ model: "claude-test", apiKey: KEY, fetch: fetchImpl, ...more });
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as ModelError;
  }
  throw new Error("did not reject");
};

describe("anthropic provider: the request", () => {
  it("posts the model, max_tokens, effort and the cached system text, and nothing the API refuses", async () => {
    const { fetchImpl, seen } = fake(() => message());
    const out = await make(fetchImpl).chat(req);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe("https://api.anthropic.com/v1/messages");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${KEY}`);
    const b = seen[0]!.body;
    expect(b["model"]).toBe("claude-test");
    expect(b["max_tokens"]).toBe(16000);
    expect(b["output_config"]).toEqual({ effort: "low" });
    expect(b["system"]).toEqual([{ type: "text", text: "rules", cache_control: { type: "ephemeral" } }]);
    expect(b["messages"]).toEqual([{ role: "user", content: "hi" }]);
    for (const k of ["temperature", "top_p", "thinking", "seed"]) expect(k in b).toBe(false);
    expect(out).toEqual({
      text: '{"a":1}', model: "claude-test", finishReason: "stop",
      usage: { inputTokens: 11, outputTokens: 7, cacheReadTokens: 5, cacheCreationTokens: 3 },
    });
  });

  it("uses the configured effort and max_tokens, and sends no system block when there is no system message", async () => {
    const { fetchImpl, seen } = fake(() => message());
    await make(fetchImpl, { effort: "high", maxTokens: 2048 }).chat({ messages: [{ role: "user", content: "hi" }], format: "text" });
    expect(seen[0]?.body["max_tokens"]).toBe(2048);
    expect(seen[0]?.body["output_config"]).toEqual({ effort: "high" });
    expect("system" in seen[0]!.body).toBe(false);
  });

  it("reads only text blocks and skips thinking blocks", async () => {
    const { fetchImpl } = fake(() => message({ content: [{ type: "thinking", thinking: "hmm", signature: "s" }, { type: "text", text: "ab" }, { type: "text", text: "cd" }] }));
    expect((await make(fetchImpl).chat(req)).text).toBe("abcd");
  });

  it("an answer with no text block is provider_bad_response", async () => {
    const { fetchImpl } = fake(() => message({ content: [{ type: "thinking", thinking: "hmm", signature: "s" }] }));
    expect((await codeOf(make(fetchImpl).chat(req))).code).toBe("provider_bad_response");
  });

  it("spaces calls by the minimum interval", async () => {
    const { fetchImpl } = fake(() => message());
    const p = make(fetchImpl, { minIntervalMs: 300 });
    const t = Date.now();
    await Promise.all([p.chat(req), p.chat(req)]);
    expect(Date.now() - t).toBeGreaterThanOrEqual(290);
  });
});

describe("anthropic provider: stop reasons and errors", () => {
  it("a refusal is a clear error", async () => {
    const { fetchImpl } = fake(() => message({ stop_reason: "refusal", content: [] }));
    const e = await codeOf(make(fetchImpl).chat(req));
    expect(e.code).toBe("provider_bad_response");
    expect(e.message).toBe("The model declined to answer this request.");
  });

  it("max_tokens names ANTHROPIC_MAX_TOKENS", async () => {
    const { fetchImpl } = fake(() => message({ stop_reason: "max_tokens" }));
    const e = await codeOf(make(fetchImpl).chat(req));
    expect(e.code).toBe("provider_bad_response");
    expect(e.message).toContain("ANTHROPIC_MAX_TOKENS");
  });

  it.each([[401], [403]])("%i is the refused-key sentence, without the key or the body", async (status) => {
    const { fetchImpl, seen } = fake(() => error(status, "authentication_error"));
    const e = await codeOf(make(fetchImpl).chat(req));
    expect(e.code).toBe("provider_http_error");
    expect(e.message).toBe("The model server refused the key.");
    expect(JSON.stringify(e.toJSON())).not.toContain(KEY);
    expect(JSON.stringify(e.toJSON())).not.toContain("secret-body");
    expect(seen).toHaveLength(1);
  });

  it("404 is model_not_found", async () => {
    const { fetchImpl } = fake(() => error(404, "not_found_error"));
    expect((await codeOf(make(fetchImpl).chat(req))).code).toBe("model_not_found");
  });

  it.each([[429], [500], [529]])("%i is provider_http_error with the status, and the SDK does not retry", async (status) => {
    const { fetchImpl, seen } = fake(() => error(status));
    const e = await codeOf(make(fetchImpl).chat(req));
    expect(e.code).toBe("provider_http_error");
    expect(e.details).toEqual({ status });
    expect(e.message).not.toContain("secret-body");
    expect(seen).toHaveLength(1);
  });

  it("a network failure is provider_unreachable", async () => {
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    expect((await codeOf(make(down).chat(req))).code).toBe("provider_unreachable");
  });

  it("a slow server is provider_timeout and a cancelled call provider_cancelled", async () => {
    const slow = ((_i: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_res, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))))) as typeof fetch;
    expect((await codeOf(make(slow).chat(req, { timeoutMs: 50 }))).code).toBe("provider_timeout");
    const c = new AbortController();
    const p = codeOf(make(slow).chat(req, { signal: c.signal }));
    setTimeout(() => c.abort(), 20);
    expect((await p).code).toBe("provider_cancelled");
    c.abort();
    expect((await codeOf(make(slow).chat(req, { signal: c.signal }))).code).toBe("provider_cancelled");
  });
});

describe("anthropic provider: configuration and egress", () => {
  it("is remote at api.anthropic.com and says so in describeEgress", () => {
    const p = createAnthropicProvider({ model: "claude-test", apiKey: KEY });
    expect(p.egress).toEqual({ location: "remote", target: "api.anthropic.com" });
    expect(describeEgress(p)).toMatchObject({ provider: "anthropic", location: "remote", target: "api.anthropic.com" });
  });

  it.each([
    [{ model: "has space" }], [{ apiKey: "" }], [{ effort: "max" }], [{ maxTokens: 10 }], [{ maxTokens: 200000 }], [{ timeoutMs: 5 }], [{ minIntervalMs: -1 }], [{ extra: 1 }],
  ])("refuses a bad setting %j", (more) => {
    expect(() => createAnthropicProvider({ model: "claude-test", apiKey: KEY, ...more } as never)).toThrow(ModelError);
  });

  const ENV = { MODEL_PROVIDER: "anthropic", MODEL_ALLOW_REMOTE: "true", ANTHROPIC_MODEL: "claude-haiku-5-5", ANTHROPIC_API_KEY: KEY };

  it("loads the settings with their defaults", () => {
    const r = loadModelConfig(ENV);
    expect(r.ok && r.config.anthropic).toEqual({ model: "claude-haiku-5-5", apiKey: KEY, effort: "low", maxTokens: 16000, timeoutMs: 120000, minIntervalMs: 0 });
    if (r.ok) {
      expect(modelNameOf(r.config)).toBe("claude-haiku-5-5");
      expect(createProviderFromConfig(r.config).id).toBe("anthropic");
    }
  });

  it("reads the key from a file, and never from both forms", () => {
    const env = { ...ENV, ANTHROPIC_API_KEY: undefined, ANTHROPIC_API_KEY_FILE: "/run/key" };
    const r = loadModelConfig(env, { readFile: () => `${KEY}\n` });
    expect(r.ok && r.config.anthropic?.apiKey).toBe(KEY);
    const both = loadModelConfig({ ...ENV, ANTHROPIC_API_KEY_FILE: "/run/key" }, { readFile: () => KEY });
    expect(both.ok).toBe(false);
    expect(JSON.stringify(both)).not.toContain(KEY);
  });

  it.each([
    [{ ANTHROPIC_MODEL: undefined }, "ANTHROPIC_MODEL"], [{ ANTHROPIC_API_KEY: undefined }, "ANTHROPIC_API_KEY"], [{ ANTHROPIC_EFFORT: "max" }, "ANTHROPIC_EFFORT"],
    [{ ANTHROPIC_MAX_TOKENS: "10" }, "ANTHROPIC_MAX_TOKENS"], [{ ANTHROPIC_TIMEOUT: "0" }, "ANTHROPIC_TIMEOUT"], [{ ANTHROPIC_MIN_INTERVAL_MS: "x" }, "ANTHROPIC_MIN_INTERVAL_MS"],
  ])("rejects %j naming %s and never a value", (over, name) => {
    const r = loadModelConfig({ ...ENV, ...over });
    expect(!r.ok && r.errors.map((e) => e.variable)).toContain(name);
    expect(JSON.stringify(r)).not.toContain(KEY);
  });

  it("other providers refuse the ANTHROPIC_* variables", () => {
    for (const provider of ["ollama", "openai-compatible"] as const) {
      const r = loadModelConfig({ MODEL_PROVIDER: provider, OPENAI_COMPAT_BASE_URL: "https://x.example/v1", OPENAI_COMPAT_MODEL: "m", OPENAI_COMPAT_API_KEY: "k", ANTHROPIC_MODEL: "claude-test", ANTHROPIC_EFFORT: "low" });
      expect(!r.ok && r.errors.filter((e) => e.variable.startsWith("ANTHROPIC_")).length).toBe(2);
    }
  });
});
