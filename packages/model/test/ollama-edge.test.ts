import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { Socket } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createOllamaProvider, type ChatRequest } from "../src/index.js";
import { startFakeOllama, type FakeOllama, type FakeOllamaOptions } from "../src/testing/index.js";

const req: ChatRequest = { messages: [{ role: "user", content: "hi" }], format: "json" };
const MiB = 1024 * 1024;
const fakes: FakeOllama[] = [];
const servers: Server[] = [];
const sockets = new Set<Socket>();
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(fakes.splice(0).map((s) => s.close()));
  for (const s of sockets) s.destroy();
  sockets.clear();
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});
const fake = async (o?: FakeOllamaOptions) => {
  const f = await startFakeOllama(o);
  fakes.push(f);
  return f;
};
/** A plain HTTP server for replies the fake cannot produce. */
async function serve(handler: (req: IncomingMessage, res: ServerResponse) => void) {
  const server = createServer(handler);
  server.on("connection", (s) => sockets.add(s));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}
const rejection = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string; details?: { status: number } };
  }
  throw new Error("expected a rejection");
};
const drain = async (it: AsyncIterable<unknown>) => {
  const events: unknown[] = [];
  let error: { code: string; details?: { status: number } } | undefined;
  try {
    for await (const e of it) events.push(e);
  } catch (e) {
    error = e as typeof error;
  }
  return { events, error };
};

describe("response mapping", () => {
  it("without counts and done_reason: finishReason other, no usage; a missing model is the configured one", async () => {
    const f = await fake({
      reply: [
        { raw: JSON.stringify({ model: "m2", message: { role: "assistant", content: "x" }, done: true }) },
        { raw: JSON.stringify({ message: { role: "assistant", content: "y" }, done: true, done_reason: "weird" }) },
        { raw: JSON.stringify({ model: "m3", message: { role: "assistant", content: "z" }, done: true, done_reason: "stop", eval_count: 2 }) },
      ],
    });
    const p = createOllamaProvider({ host: f.url, model: "cfg" });
    const a = await p.chat(req);
    expect(a).toEqual({ text: "x", model: "m2", finishReason: "other" });
    expect(a).not.toHaveProperty("usage");
    expect(await p.chat(req)).toEqual({ text: "y", model: "cfg", finishReason: "other" });
    expect(await p.chat(req)).toEqual({ text: "z", model: "m3", finishReason: "stop", usage: { outputTokens: 2 } });
  });
});

describe("timeouts, unreachable hosts and redirects", () => {
  it("the configured timeoutMs applies when no per-call timeout is given", async () => {
    const f = await fake({ reply: { hang: true } });
    const t0 = Date.now();
    const e = await rejection(createOllamaProvider({ host: f.url, model: "m", timeoutMs: 1000 }).chat(req));
    expect(e.code).toBe("provider_timeout");
    expect(Date.now() - t0).toBeGreaterThanOrEqual(900);
    expect(Date.now() - t0).toBeLessThanOrEqual(3000);
  });
  it("a host name that cannot be resolved is provider_unreachable and is not echoed", async () => {
    const p = createOllamaProvider({ host: "http://paneloom-no-such-host.invalid:11434", model: "m" });
    const e = await rejection(p.chat(req, { timeoutMs: 20000 }));
    expect(e.code).toBe("provider_unreachable");
    expect(e.message + JSON.stringify(e)).not.toContain("paneloom-no-such-host");
  }, 30_000);
  it.each([301, 307])("a %i redirect is not followed", async (status) => {
    const target = await fake();
    const f = await fake({ reply: { status, headers: { location: target.url + "/api/chat" } } });
    expect(await rejection(createOllamaProvider({ host: f.url, model: "m" }).chat(req))).toMatchObject({ code: "provider_http_error", details: { status } });
    expect(target.requests).toHaveLength(0);
  });
});

describe("response size", () => {
  it("a 64 MiB body is not read to the end", async () => {
    let sent = 0;
    let closed = false;
    const url = await serve((_req, res) => {
      res.on("close", () => (closed = true));
      res.writeHead(200, { "content-type": "application/json" });
      const chunk = Buffer.alloc(64 * 1024, 0x20);
      const pump = () => {
        while (sent < 64 * MiB) {
          sent += chunk.length;
          if (!res.write(chunk)) return void res.once("drain", pump);
        }
        res.end();
      };
      pump();
    });
    const e = await rejection(createOllamaProvider({ host: url, model: "m" }).chat(req, { timeoutMs: 60000 }));
    expect(e.code).toBe("response_too_large");
    await new Promise((r) => setTimeout(r, 500));
    expect(sent).toBeLessThan(64 * MiB);
    expect(closed).toBe(true);
  });
  it("a 9 MiB body announced by content-length is response_too_large", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "content-length": String(9 * MiB) });
      res.end(Buffer.alloc(9 * MiB, 0x20));
    });
    expect((await rejection(createOllamaProvider({ host: url, model: "m" }).chat(req, { timeoutMs: 60000 }))).code).toBe("response_too_large");
  });
});

describe("chatStream", () => {
  it("an empty content yields no event; the fake's own stream format is read", async () => {
    const f = await fake({
      reply: { chunks: ['{"message":{"content":""},"done":false}\n', '{"message":{"content":"a"},"done":false}\n', '{"model":"m9","done":true,"done_reason":"length"}\n'] },
    });
    expect((await drain(createOllamaProvider({ host: f.url, model: "m" }).chatStream!(req))).events).toEqual([
      { type: "delta", text: "a" },
      { type: "done", model: "m9", finishReason: "length" },
    ]);
    const g = await fake({ reply: { content: "0123456789abc", promptEvalCount: 1, evalCount: 2 } });
    const { events } = await drain(createOllamaProvider({ host: g.url, model: "m" }).chatStream!(req));
    expect(events.filter((e) => (e as { type: string }).type === "delta").map((e) => (e as { text: string }).text).join("")).toBe("0123456789abc");
    expect(events.at(-1)).toEqual({ type: "done", model: "m", finishReason: "stop", usage: { inputTokens: 1, outputTokens: 2 } });
  });
  it("an HTTP 500 is provider_http_error with the status", async () => {
    const f = await fake({ reply: { status: 500, body: { error: "x" } } });
    const { error } = await drain(createOllamaProvider({ host: f.url, model: "m" }).chatStream!(req));
    expect(error).toMatchObject({ code: "provider_http_error", details: { status: 500 } });
  });
  it("a refused connection is provider_unreachable", async () => {
    const f = await fake();
    const url = f.url;
    await f.close();
    const { error } = await drain(createOllamaProvider({ host: url, model: "m" }).chatStream!(req));
    expect(error?.code).toBe("provider_unreachable");
  });
});

describe("checkHealth", () => {
  const tags = (body: string) => serve((_req, res) => void res.writeHead(200, { "content-type": "application/json" }).end(body));
  it.each(["not json", '{"models":5}', "[]"])("a reply of the wrong shape (%s) is reachable with no models", async (body) => {
    expect(await createOllamaProvider({ host: await tags(body), model: "m" }).checkHealth()).toEqual({ reachable: true, modelAvailable: false, models: [] });
  });
  it("reports at most 100 names", async () => {
    const names = Array.from({ length: 150 }, (_, i) => `m${i}:1`);
    const f = await fake({ tags: names });
    const r = await createOllamaProvider({ host: f.url, model: "zzz" }).checkHealth();
    expect(r.reachable).toBe(true);
    expect(r.models).toHaveLength(100);
    expect(r.models.every((m) => names.includes(m))).toBe(true);
  });
  it("a hanging server counts as unreachable and never rejects", async () => {
    const p = createOllamaProvider({ host: await serve(() => undefined), model: "m" });
    const t0 = Date.now();
    expect(await p.checkHealth({ timeoutMs: 300 })).toEqual({ reachable: false, modelAvailable: false, models: [] });
    expect(Date.now() - t0).toBeLessThanOrEqual(2500);
  });
  it("a cancel counts as unreachable and never rejects", async () => {
    const p = createOllamaProvider({ host: await serve(() => undefined), model: "m" });
    const controller = new AbortController();
    const result = p.checkHealth({ signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    expect(await result).toEqual({ reachable: false, modelAvailable: false, models: [] });
  });
  it("an already aborted signal makes no request", async () => {
    const f = await fake({ tags: ["m"] });
    const controller = new AbortController();
    controller.abort();
    expect(await createOllamaProvider({ host: f.url, model: "m" }).checkHealth({ signal: controller.signal })).toEqual({ reachable: false, modelAvailable: false, models: [] });
    expect(f.requests).toHaveLength(0);
  });
});

describe("no other traffic", () => {
  it("connects only to the configured host and ignores OLLAMA_* variables", async () => {
    const f = await fake();
    const seen: unknown[] = [];
    const connect = Socket.prototype.connect;
    vi.spyOn(Socket.prototype, "connect").mockImplementation(function (this: Socket, ...args: unknown[]) {
      seen.push(args[0]);
      return (connect as (...a: unknown[]) => Socket).apply(this, args);
    } as never);
    vi.stubEnv("OLLAMA_HOST", "http://203.0.113.9:11434");
    vi.stubEnv("MODEL_ALLOW_REMOTE", "true");
    const p = createOllamaProvider({ host: f.url, model: "m" });
    await p.chat(req);
    await drain(p.chatStream!(req));
    await p.checkHealth();
    vi.unstubAllEnvs();
    expect(seen.length).toBeGreaterThan(0);
    // Node passes the connect options either directly or as a normalized [options, callback] array
    const options = seen.map((a) => (Array.isArray(a) ? a[0] : a)).filter((o) => typeof o === "object" && o !== null && "port" in o);
    const hosts = options.map((o) => (o as { host: string }).host);
    expect(hosts.length).toBeGreaterThan(0);
    for (const h of hosts) expect(h).toMatch(/^(127\.0\.0\.1|localhost)$/);
    expect(f.connections).toBeGreaterThan(0);
  });
});
