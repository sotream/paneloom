import { createServer, type Socket } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createOllamaProvider, type ChatRequest } from "../src/index.js";
import { startFakeOllama, type FakeOllama, type FakeReply } from "../src/testing/index.js";

const req: ChatRequest = { messages: [{ role: "user", content: "hi" }], format: "json" };
const line = '{"message":{"content":"a"},"done":false}\n';
const servers: FakeOllama[] = [];
const raw: { close(): void }[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()));
  raw.splice(0).forEach((r) => r.close());
});

async function drain(host: string, call: { timeoutMs?: number; signal?: AbortSignal }, abortAfter?: number) {
  const p = createOllamaProvider({ host, model: "m" });
  const ac = new AbortController();
  if (abortAfter !== undefined) setTimeout(() => ac.abort(), abortAfter);
  const t0 = Date.now();
  const events: unknown[] = [];
  let error: { code?: string } | undefined;
  try {
    for await (const e of p.chatStream!(req, abortAfter !== undefined ? { ...call, signal: ac.signal } : call)) events.push(e);
  } catch (e) {
    error = e as { code?: string };
  }
  return { ms: Date.now() - t0, events, code: error?.code };
}
const fake = async (reply: FakeReply) => {
  const f = await startFakeOllama({ reply });
  servers.push(f);
  return f;
};

describe("chatStream limits", () => {
  it("a server that never answers ends with provider_timeout", async () => {
    const f = await fake({ hang: true });
    const r = await drain(f.url, { timeoutMs: 300 });
    expect(r.code).toBe("provider_timeout");
    expect(r.ms).toBeGreaterThanOrEqual(250);
    expect(r.ms).toBeLessThan(2500);
    expect(r.events).toEqual([]);
  });
  it("a bare TCP server that accepts and never answers ends with provider_timeout", async () => {
    const sockets: Socket[] = [];
    const server = createServer((s) => void sockets.push(s));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    raw.push({ close: () => { sockets.forEach((s) => s.destroy()); server.close(); } });
    const r = await drain(`http://127.0.0.1:${(server.address() as { port: number }).port}`, { timeoutMs: 300 });
    expect(r.code).toBe("provider_timeout");
    expect(r.ms).toBeLessThan(2500);
  });
  it("a pre-aborted signal gives provider_cancelled and sends no request", async () => {
    const f = await fake({ content: "x" });
    const r = await drain(f.url, { signal: AbortSignal.abort() });
    expect(r.code).toBe("provider_cancelled");
    expect(f.requests).toHaveLength(0);
    expect(f.connections).toBe(0);
  });
  it("an abort in the middle of a stream gives provider_cancelled quickly", async () => {
    const f = await fake({ chunks: [line, line], delayMs: 5000 });
    const r = await drain(f.url, {}, 200);
    expect(r.code).toBe("provider_cancelled");
    expect(r.events).toHaveLength(1);
    expect(r.ms).toBeLessThan(1200);
  });
  it("a server that sends one line and stalls ends with provider_timeout", async () => {
    const f = await fake({ chunks: [line, line], delayMs: 5000 });
    const r = await drain(f.url, { timeoutMs: 300 });
    expect(r.code).toBe("provider_timeout");
    expect(r.events).toHaveLength(1);
    expect(r.ms).toBeGreaterThanOrEqual(250);
    expect(r.ms).toBeLessThan(2500);
  });
  it("headers without a body ends with provider_timeout", async () => {
    const f = await fake({ chunks: [" ", line], delayMs: 5000 });
    const r = await drain(f.url, { timeoutMs: 300 });
    expect(r.code).toBe("provider_timeout");
    expect(r.ms).toBeLessThan(2500);
  });
  it("the 8 MiB cap applies to the whole stream", async () => {
    const f = await fake({ bytes: 9 * 1024 * 1024 });
    const r = await drain(f.url, {});
    expect(r.code).toBe("response_too_large");
  });
  it("the cap counts all chunks, not one", async () => {
    const piece = '{"message":{"content":"' + "x".repeat(1024 * 1024 - 64) + '"},"done":false}\n';
    const f = await fake({ chunks: Array.from({ length: 9 }, () => piece) });
    const r = await drain(f.url, {});
    expect(r.code).toBe("response_too_large");
    expect(r.events.length).toBeLessThan(9);
  });
  it("the next() interface ends with the same error", async () => {
    const f = await fake({ hang: true });
    const it = createOllamaProvider({ host: f.url, model: "m" }).chatStream!(req, { timeoutMs: 300 })[Symbol.asyncIterator]();
    await expect(it.next()).rejects.toMatchObject({ code: "provider_timeout" });
  });
});
