import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelError, createOpenAiCompatProvider, createProviderFromConfig, createProviderRegistry, loadModelConfig, modelNameOf } from "../src/index.js";

const KEY = "k-canary-1234567890";
type Seen = { method: string; url: string; headers: IncomingMessage["headers"]; body: Record<string, unknown>; at: number };
let server: Server | undefined;
afterEach(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  server = undefined;
});

async function start(handler: (req: Seen, res: ServerResponse) => void): Promise<{ url: string; seen: Seen[] }> {
  const seen: Seen[] = [];
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const s: Seen = { method: req.method ?? "", url: req.url ?? "", headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>, at: Date.now() };
      seen.push(s);
      handler(s, res);
    });
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1beta/openai/`, seen };
}
const ok = (res: ServerResponse, content = "{}", extra: Record<string, unknown> = {}) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ model: "m-served", choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }], usage: { prompt_tokens: 11, completion_tokens: 7 }, ...extra }));
};
const req = { messages: [{ role: "user" as const, content: "hi" }], format: "json" as const, temperature: 0.2, maxOutputTokens: 500 };
const make = (url: string, more: Record<string, unknown> = {}) => createOpenAiCompatProvider({ baseUrl: url, model: "gemini-test", apiKey: KEY, ...more });
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as ModelError;
  }
  throw new Error("did not reject");
};

describe("openai-compatible provider: the call", () => {
  it("posts to <base>/chat/completions with the bearer key, the model, the messages and the JSON format", async () => {
    const { url, seen } = await start((_r, res) => ok(res, '{"a":1}'));
    const out = await make(url).chat(req);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe("POST");
    expect(seen[0]?.url).toBe("/v1beta/openai/chat/completions");
    expect(seen[0]?.headers["authorization"]).toBe(`Bearer ${KEY}`);
    expect(seen[0]?.body).toMatchObject({ model: "gemini-test", messages: req.messages, temperature: 0.2, max_tokens: 500, response_format: { type: "json_object" }, stream: false });
    expect(out).toEqual({ text: '{"a":1}', model: "m-served", finishReason: "stop", usage: { inputTokens: 11, outputTokens: 7 } });
  });
  it("sends no response format for text, and maps finish reasons", async () => {
    const { url, seen } = await start((_r, res) => ok(res, "x", { choices: [{ message: { content: "x" }, finish_reason: "length" }] }));
    const out = await make(url).chat({ ...req, format: "text" });
    expect(seen[0]?.body["response_format"]).toBeUndefined();
    expect(out.finishReason).toBe("length");
  });
  it("sends no authorization header without a key (a local server)", async () => {
    const { url, seen } = await start((_r, res) => ok(res));
    await createOpenAiCompatProvider({ baseUrl: url, model: "m" }).chat(req);
    expect(seen[0]?.headers["authorization"]).toBeUndefined();
  });
  it("reports itself: no streaming, json mode, local egress for a loopback host", async () => {
    const p = make("http://127.0.0.1:9/v1/");
    expect(p.id).toBe("openai-compatible");
    expect(p.capabilities).toEqual({ streaming: false, jsonMode: true });
    expect(p.egress.location).toBe("local");
    expect(make("https://generativelanguage.googleapis.com/v1beta/openai/").egress).toEqual({ location: "remote", target: "generativelanguage.googleapis.com:443" });
  });
});

describe("openai-compatible provider: keys and errors", () => {
  it("401 and 403 say the key was refused, with neither the key nor the body in the message", async () => {
    for (const status of [401, 403]) {
      const { url } = await start((_r, res) => {
        res.writeHead(status);
        res.end(`bad key ${KEY}`);
      });
      const e = await codeOf(make(url).chat(req));
      expect(e.code).toBe("provider_http_error");
      expect(e.message).toBe("The model server refused the key.");
      expect(JSON.stringify(e)).not.toContain(KEY);
      await new Promise<void>((r) => server!.close(() => r()));
      server = undefined;
    }
  });
  it("404 naming the model is model_not_found; other statuses are provider_http_error", async () => {
    let status = 404;
    let body = '{"error":{"message":"models/x is not found for API version v1beta"}}';
    const { url } = await start((_r, res) => {
      res.writeHead(status);
      res.end(body);
    });
    expect((await codeOf(make(url).chat(req))).code).toBe("model_not_found");
    status = 500;
    body = "boom";
    const e = await codeOf(make(url).chat(req));
    expect(e.code).toBe("provider_http_error");
    expect(e.message).not.toContain("boom");
  });
  it("an answer that is not JSON or has no content is provider_bad_response", async () => {
    let body = "not json";
    const { url } = await start((_r, res) => {
      res.writeHead(200);
      res.end(body);
    });
    expect((await codeOf(make(url).chat(req))).code).toBe("provider_bad_response");
    body = JSON.stringify({ choices: [] });
    expect((await codeOf(make(url).chat(req))).code).toBe("provider_bad_response");
  });
  it("an answer over the size cap is response_too_large", async () => {
    const { url } = await start((_r, res) => {
      res.writeHead(200, { "content-length": String(9 * 1024 * 1024) });
      res.end("x");
    });
    expect((await codeOf(make(url).chat(req))).code).toBe("response_too_large");
  });
  it("a redirect is refused and the key is not forwarded", async () => {
    const other = await start((_r, res) => ok(res));
    const first = await start((_r, res) => {
      res.writeHead(302, { location: other.url });
      res.end();
    });
    // the second server is the one that is now `server`; keep the first alive by reusing its URL
    const e = await codeOf(make(first.url).chat(req));
    expect(e.code).toBe("provider_http_error");
    expect(other.seen).toHaveLength(0);
  });
  it("a closed port is provider_unreachable", async () => {
    expect((await codeOf(make("http://127.0.0.1:1/v1/").chat(req))).code).toBe("provider_unreachable");
  });
  it("a slow server is provider_timeout", async () => {
    const { url } = await start(() => undefined);
    expect((await codeOf(make(url).chat(req, { timeoutMs: 200 }))).code).toBe("provider_timeout");
  });
  it("a cancelled call is provider_cancelled", async () => {
    const { url } = await start(() => undefined);
    const c = new AbortController();
    const p = make(url).chat(req, { signal: c.signal });
    setTimeout(() => c.abort(), 50);
    expect((await codeOf(p)).code).toBe("provider_cancelled");
  });
});

describe("openai-compatible provider: spacing", () => {
  it("starts the second call at least the interval after the first", async () => {
    // Measure when each call leaves the provider (fetch invoked, monotonic clock), not when the
    // server sees it: arrival includes connection setup, which under load delays the first
    // request more than the second and shrinks the observed gap below the interval.
    const { url } = await start((_r, res) => ok(res));
    const sent: number[] = [];
    const real = globalThis.fetch;
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation((...a) => {
      // the first request leaves late, as on a busy machine: the interval still counts from when it leaves
      const until = performance.now() + (sent.length === 0 ? 30 : 0);
      while (performance.now() < until);
      sent.push(performance.now());
      return real(...a);
    });
    try {
      const p = make(url, { minIntervalMs: 400 });
      await Promise.all([p.chat(req), p.chat(req)]);
    } finally {
      spy.mockRestore();
    }
    expect(sent).toHaveLength(2);
    expect((sent[1] ?? 0) - (sent[0] ?? 0)).toBeGreaterThanOrEqual(400);
  });
  it("fails with provider_timeout and sends nothing when the wait alone exceeds the timeout", async () => {
    const { url, seen } = await start((_r, res) => ok(res));
    const p = make(url, { minIntervalMs: 5000 });
    await p.chat(req);
    const e = await codeOf(p.chat(req, { timeoutMs: 300 }));
    expect(e.code).toBe("provider_timeout");
    expect(seen).toHaveLength(1);
  });
});

describe("openai-compatible provider: configuration", () => {
  const cfg = (extra: Record<string, string> = {}) => ({ MODEL_PROVIDER: "openai-compatible", OPENAI_COMPAT_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai/", OPENAI_COMPAT_MODEL: "gemini-3.5-flash-lite", OPENAI_COMPAT_API_KEY: KEY, MODEL_ALLOW_REMOTE: "true", ...extra });
  const errs = (env: Record<string, string>, readFile?: (p: string) => string) => {
    const r = loadModelConfig(env, readFile ? { readFile } : {});
    return r.ok ? [] : r.errors;
  };

  it("loads the values and builds the provider", () => {
    const r = loadModelConfig(cfg({ OPENAI_COMPAT_MIN_INTERVAL_MS: "6000", OPENAI_COMPAT_TIMEOUT: "60" }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.config.provider).toBe("openai-compatible");
    expect(r.config.openaiCompat).toEqual({ baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-3.5-flash-lite", timeoutMs: 60000, minIntervalMs: 6000, apiKey: KEY });
    expect(modelNameOf(r.config)).toBe("gemini-3.5-flash-lite");
    expect(createProviderFromConfig(r.config).id).toBe("openai-compatible");
    expect(createProviderRegistry().ids()).toContain("openai-compatible");
  });
  it("needs a base URL and a model, https for a remote host, and a key for a remote host", () => {
    expect(errs(cfg({ OPENAI_COMPAT_BASE_URL: "" })).map((e) => e.variable)).toContain("OPENAI_COMPAT_BASE_URL");
    expect(errs(cfg({ OPENAI_COMPAT_MODEL: "" })).map((e) => e.variable)).toContain("OPENAI_COMPAT_MODEL");
    expect(errs(cfg({ OPENAI_COMPAT_BASE_URL: "http://api.example.com/v1" })).map((e) => e.variable)).toContain("OPENAI_COMPAT_BASE_URL");
    expect(errs(cfg({ OPENAI_COMPAT_API_KEY: "" })).map((e) => e.variable)).toContain("OPENAI_COMPAT_API_KEY");
    expect(errs({ ...cfg({ OPENAI_COMPAT_API_KEY: "" }), OPENAI_COMPAT_BASE_URL: "http://127.0.0.1:1234/v1" })).toEqual([]);
  });
  it("rejects both key forms, a bad interval and a bad timeout, and never prints a value", () => {
    const e1 = errs(cfg({ OPENAI_COMPAT_API_KEY_FILE: "/run/secrets/k" }));
    expect(e1.map((e) => e.variable)).toContain("OPENAI_COMPAT_API_KEY");
    expect(JSON.stringify(e1)).not.toContain(KEY);
    expect(errs(cfg({ OPENAI_COMPAT_MIN_INTERVAL_MS: "600001" })).map((e) => e.variable)).toContain("OPENAI_COMPAT_MIN_INTERVAL_MS");
    expect(errs(cfg({ OPENAI_COMPAT_TIMEOUT: "0" })).map((e) => e.variable)).toContain("OPENAI_COMPAT_TIMEOUT");
  });
  it("reads the key from a file", () => {
    const env = { ...cfg({}), OPENAI_COMPAT_API_KEY: "", OPENAI_COMPAT_API_KEY_FILE: "/run/secrets/k" };
    const r = loadModelConfig(env, { readFile: () => `${KEY}\n` });
    expect(r.ok && r.config.openaiCompat?.apiKey).toBe(KEY);
    expect(errs(env, () => "").map((e) => e.variable)).toContain("OPENAI_COMPAT_API_KEY");
  });
  it("refuses OPENAI_COMPAT_* settings when another provider is chosen", () => {
    expect(errs({ OPENAI_COMPAT_MODEL: "x" }).map((e) => e.variable)).toContain("OPENAI_COMPAT_MODEL");
    expect(errs({ MODEL_PROVIDER: "ollama", OPENAI_COMPAT_API_KEY: KEY }).map((e) => e.variable)).toContain("OPENAI_COMPAT_API_KEY");
  });
  it("refuses plain http to a remote host in the provider itself", () => {
    expect(() => createOpenAiCompatProvider({ baseUrl: "http://api.example.com/v1", model: "m" })).toThrow(ModelError);
    expect(() => createOpenAiCompatProvider({ baseUrl: "https://api.example.com/v1", model: "m", extra: 1 } as never)).toThrow(ModelError);
  });
});
