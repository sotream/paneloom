import { afterEach, describe, expect, it } from "vitest";
import { createOllamaProvider, type ChatRequest } from "../src/index.js";
import { startFakeOllama, type FakeOllama, type FakeOllamaOptions } from "../src/testing/index.js";

const req: ChatRequest = { messages: [{ role: "user", content: "hi" }], format: "json" };
let servers: FakeOllama[] = [];
const fake = async (o?: FakeOllamaOptions) => {
  const s = await startFakeOllama(o);
  servers.push(s);
  return s;
};
afterEach(async () => {
  await Promise.all(servers.map((s) => s.close()));
  servers = [];
});
const provider = (url: string, extra: Record<string, unknown> = {}) => createOllamaProvider({ host: url, model: "m", ...extra } as never);
const rejection = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string; details?: { status: number } };
  }
  throw new Error("expected a rejection");
};

describe("the chat request", () => {
  it("shape", async () => {
    const f = await fake({ reply: { content: "{}" } });
    await provider(f.url, { numCtx: 4096, apiKey: "k-secret" }).chat({ ...req, temperature: 0.2, maxOutputTokens: 100, seed: 7 });
    expect(f.requests).toHaveLength(1);
    const r = f.requests[0]!;
    expect(r.method).toBe("POST");
    expect(r.path).toBe("/api/chat");
    expect(r.headers).toMatchObject({ "content-type": "application/json", accept: "application/json", "user-agent": "paneloom-model/1", authorization: "Bearer k-secret" });
    expect(r.headers["cookie"]).toBeUndefined();
    expect(r.body).toEqual({ model: "m", messages: [{ role: "user", content: "hi" }], stream: false, format: "json", options: { num_ctx: 4096, temperature: 0.2, num_predict: 100, seed: 7 } });
  });
  it("minimal", async () => {
    const f = await fake();
    await provider(f.url).chat({ messages: req.messages, format: "text" });
    expect(f.requests[0]!.body).toEqual({ model: "m", messages: req.messages, stream: false, options: { num_ctx: 16384 } });
    expect(f.requests[0]!.headers["authorization"]).toBeUndefined();
  });
  it("sends a traceparent only when given", async () => {
    const f = await fake({ reply: { content: "{}" } });
    const tp = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    await provider(f.url).chat(req);
    await provider(f.url).chat(req, { traceparent: tp });
    expect(f.requests[0]!.headers["traceparent"]).toBeUndefined();
    expect(f.requests[1]!.headers["traceparent"]).toBe(tp);
  });

  it("path prefix", async () => {
    const f = await fake();
    await provider(f.url + "/base").chat(req);
    expect(f.requests[0]!.path).toBe("/base/api/chat");
  });
  it("response mapping", async () => {
    const f = await fake({ reply: [{ model: "m:latest", content: "hello", doneReason: "length", promptEvalCount: 11, evalCount: 5 }, { content: "x", doneReason: "weird" }] });
    const p = provider(f.url);
    expect(await p.chat(req)).toEqual({ text: "hello", model: "m:latest", finishReason: "length", usage: { inputTokens: 11, outputTokens: 5 } });
    const second = await p.chat(req);
    expect(second).toEqual({ text: "x", model: "m", finishReason: "other" });
  });
  it("one request, no extras", async () => {
    const f = await fake();
    await provider(f.url).chat(req);
    expect(f.requests.map((r) => r.path)).toEqual(["/api/chat"]);
  });
  it("per-call timeout", async () => {
    const f = await fake({ reply: { hang: true } });
    const t0 = Date.now();
    const e = await rejection(provider(f.url).chat(req, { timeoutMs: 300 }));
    expect(e.code).toBe("provider_timeout");
    expect(Date.now() - t0).toBeGreaterThanOrEqual(250);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
  it("invalid per-call timeout", async () => {
    const f = await fake();
    for (const t of [0, 1.5]) expect((await rejection(provider(f.url).chat(req, { timeoutMs: t }))).code).toBe("invalid_input");
    expect(f.requests).toHaveLength(0);
  });
  it("no traffic on creation", async () => {
    const f = await fake();
    provider(f.url);
    expect(f.requests).toHaveLength(0);
    expect(f.connections).toBe(0);
  });
});

describe("errors", () => {
  it("refused", async () => {
    const f = await fake();
    const url = f.url;
    await f.close();
    const e = await rejection(provider(url).chat(req));
    expect(e.code).toBe("provider_unreachable");
    expect(e.message).not.toContain("127.0.0.1");
    expect(e.message).not.toContain(url.split(":")[2]!);
  });
  it("statuses", async () => {
    for (const status of [500, 401, 403, 429, 404]) {
      const f = await fake({ reply: { status, body: { error: "something else" } } });
      const e = await rejection(provider(f.url).chat(req));
      expect(e.code).toBe("provider_http_error");
      expect(e.details).toEqual({ status });
    }
  });
  it("model not found", async () => {
    const f = await fake({ reply: { status: 404, body: { error: "model 'x' not found" } } });
    expect((await rejection(provider(f.url).chat(req))).code).toBe("model_not_found");
  });
  it("redirect is not followed", async () => {
    const second = await fake();
    const f = await fake({ reply: { status: 302, headers: { location: second.url + "/api/chat" } } });
    const e = await rejection(provider(f.url).chat(req));
    expect(e).toMatchObject({ code: "provider_http_error", details: { status: 302 } });
    expect(second.requests).toHaveLength(0);
  });
  it("bad answers", async () => {
    for (const raw of ["not json", "[]", "{}", '{"message":{"content":5}}', ""]) {
      const f = await fake({ reply: { raw } });
      expect((await rejection(provider(f.url).chat(req))).code, raw).toBe("provider_bad_response");
    }
  });
  it("too large", async () => {
    const f = await fake({ reply: { bytes: 9 * 1024 * 1024 } });
    expect((await rejection(provider(f.url).chat(req))).code).toBe("response_too_large");
  });
  it("cancel", async () => {
    const f = await fake({ reply: { hang: true } });
    const ac = new AbortController();
    const pending = rejection(provider(f.url).chat(req, { signal: ac.signal }));
    setTimeout(() => ac.abort(), 200);
    const t0 = Date.now();
    expect((await pending).code).toBe("provider_cancelled");
    expect(Date.now() - t0).toBeLessThan(1200);
    const before = f.requests.length;
    expect((await rejection(provider(f.url).chat(req, { signal: AbortSignal.abort() }))).code).toBe("provider_cancelled");
    expect(f.requests.length).toBe(before);
  });
  it("no secrets in errors", async () => {
    const cases = [{ status: 500, body: { error: "k-canary-4 leaked?" } }, { raw: "not json" }, { status: 404, body: { error: "model 'x' not found" } }];
    for (const reply of cases) {
      const f = await fake({ reply });
      const e = await rejection(provider(f.url, { apiKey: "k-canary-4" }).chat({ ...req, messages: [{ role: "user", content: "PROMPT-CANARY" }] }));
      const text = e.message + JSON.stringify(e);
      for (const s of ["k-canary-4", "127.0.0.1", f.url.split(":")[2]!, "PROMPT-CANARY", "leaked"]) expect(text).not.toContain(s);
    }
  });
});

describe("streaming", () => {
  it("deltas and done", async () => {
    const f = await fake({ reply: { content: "Hello world!", promptEvalCount: 3, evalCount: 2 } });
    const events = [];
    for await (const e of provider(f.url).chatStream!(req)) events.push(e);
    expect(events).toEqual([{ type: "delta", text: "Hello wo" }, { type: "delta", text: "rld!" }, { type: "done", model: "m", finishReason: "stop", usage: { inputTokens: 3, outputTokens: 2 } }]);
    expect((f.requests[0]!.body as { stream: boolean }).stream).toBe(true);
  });
  it("lines split across chunks", async () => {
    const lines = ['{"message":{"content":"Hel"},"done":false}\n', '{"message":{"content":"lo"},"done":false}\n', '{"done":true,"done_reason":"stop"}\n'].join("");
    const f = await fake({ reply: { chunks: [lines.slice(0, 20), lines.slice(20, 60), lines.slice(60)], delayMs: 20 } });
    const events = [];
    for await (const e of provider(f.url).chatStream!(req)) events.push(e);
    expect(events.map((e) => e.type)).toEqual(["delta", "delta", "done"]);
  });
  it("broken streams", async () => {
    const good = '{"message":{"content":"a"},"done":false}\n';
    for (const body of [good + "oops\n", good + '{"error":"boom"}\n', good]) {
      const f = await fake({ reply: { raw: body } });
      const events = [];
      let code = "";
      try {
        for await (const e of provider(f.url).chatStream!(req)) events.push(e);
      } catch (e) {
        code = (e as { code: string }).code;
      }
      expect(code).toBe("provider_bad_response");
      expect(events).toEqual([{ type: "delta", text: "a" }]);
    }
  });
  it("early exit closes the connection", async () => {
    const f = await fake({ reply: { content: "x".repeat(200) } });
    for await (const e of provider(f.url).chatStream!(req)) {
      void e;
      break;
    }
    expect(f.requests).toHaveLength(1);
  });
});

describe("health", () => {
  it("available, latest tag, missing", async () => {
    const f = await fake({ tags: ["llama3.1:8b", "qwen2.5:7b", "mistral:latest"] });
    expect(await createOllamaProvider({ host: f.url, model: "qwen2.5:7b" }).checkHealth()).toEqual({ reachable: true, modelAvailable: true, models: ["llama3.1:8b", "qwen2.5:7b", "mistral:latest"] });
    expect((await createOllamaProvider({ host: f.url, model: "mistral" }).checkHealth()).modelAvailable).toBe(true);
    expect(await createOllamaProvider({ host: f.url, model: "other" }).checkHealth()).toMatchObject({ reachable: true, modelAvailable: false });
  });
  it("server problems", async () => {
    const f = await fake();
    const url = f.url;
    await f.close();
    expect(await createOllamaProvider({ host: url, model: "m" }).checkHealth()).toEqual({ reachable: false, modelAvailable: false, models: [] });
  });
  it("nothing else is requested", async () => {
    const f = await fake();
    const p = provider(f.url);
    await p.chat(req);
    for await (const e of p.chatStream!(req)) void e;
    await (p as unknown as { checkHealth(): Promise<unknown> }).checkHealth();
    expect(f.requests.map((r) => `${r.method} ${r.path}`)).toEqual(["POST /api/chat", "POST /api/chat", "GET /api/tags"]);
  });
});

describe("the fake server", () => {
  it("replies in order, functions, tags, 404", async () => {
    const f = await fake({ reply: [{ content: "a" }, { content: "b" }], tags: ["a:1", "b:2"] });
    const post = () => fetch(f.url + "/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: "x", messages: [] }) }).then((r) => r.json() as Promise<{ message: { content: string }; done: boolean; done_reason: string }>);
    const got = [await post(), await post(), await post()];
    expect(got.map((g) => g.message.content)).toEqual(["a", "b", "b"]);
    expect(got[0]).toMatchObject({ done: true, done_reason: "stop" });
    expect(await (await fetch(f.url + "/api/tags")).json()).toEqual({ models: [{ name: "a:1" }, { name: "b:2" }] });
    expect((await fetch(f.url + "/other")).status).toBe(404);
    const g = await fake({ reply: (r, i) => ({ content: String(i) + (r.body as { model: string }).model }) });
    const body = (m: string) => fetch(g.url + "/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: m, messages: [] }) }).then((r) => r.json() as Promise<{ message: { content: string } }>);
    expect([(await body("x")).message.content, (await body("x")).message.content]).toEqual(["0x", "1x"]);
  });
  it("hang and close, local only", async () => {
    const f = await fake({ reply: { hang: true } });
    expect(f.url.startsWith("http://127.0.0.1:")).toBe(true);
    const pending = fetch(f.url + "/api/chat", { method: "POST", body: "{}" }).then(() => "ok", () => "failed");
    await new Promise((r) => setTimeout(r, 100));
    const t0 = Date.now();
    await f.close();
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(await pending).toBe("failed");
  });
});
