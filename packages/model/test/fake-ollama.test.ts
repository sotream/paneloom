import { afterEach, describe, expect, it } from "vitest";
import { startFakeOllama, type FakeOllama, type FakeOllamaOptions } from "../src/testing/index.js";

// The fake server is a test tool; these tests pin down what other tests rely on.
const fakes: FakeOllama[] = [];
afterEach(async () => {
  await Promise.all(fakes.splice(0).map((f) => f.close()));
});
const start = async (o?: FakeOllamaOptions) => {
  const f = await startFakeOllama(o);
  fakes.push(f);
  return f;
};
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url + "/api/chat", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

describe("startFakeOllama", () => {
  it("listens on 127.0.0.1 and records requests with lower-case headers and a parsed body", async () => {
    const f = await start();
    expect(f.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const body = { model: "m", messages: [{ role: "user", content: "x" }], stream: false };
    const r = await post(f.url, body, { Authorization: "Bearer k" });
    expect(r.status).toBe(200);
    await r.text();
    expect(f.requests).toHaveLength(1);
    expect(f.requests[0]).toMatchObject({ method: "POST", path: "/api/chat", body });
    expect(f.requests[0]!.headers["authorization"]).toBe("Bearer k");
    expect(f.connections).toBeGreaterThanOrEqual(1);
  });
  it("records a text body as text", async () => {
    const f = await start();
    await (await fetch(f.url + "/api/chat", { method: "POST", headers: { "content-type": "text/plain" }, body: "hello" })).text();
    expect(f.requests[0]!.body).toBe("hello");
  });
  it("the default reply is { content: '{}' }, and the model option names the model", async () => {
    const f = await start({ model: "mx" });
    const g = await (await post(f.url, { model: "mx", messages: [] })).json();
    expect([g.message.content, g.model]).toEqual(["{}", "mx"]);
  });
  it("reply fields: model, doneReason and counts", async () => {
    const f = await start({ reply: { content: "c", model: "own", doneReason: "length", promptEvalCount: 3, evalCount: 4 } });
    const g = await (await post(f.url, { model: "m", messages: [] })).json();
    expect(g).toMatchObject({ model: "own", done_reason: "length", prompt_eval_count: 3, eval_count: 4 });
  });
  it("streams content in pieces of at most 8 characters, then a done line", async () => {
    const f = await start({ reply: { content: "0123456789" } });
    const text = await (await post(f.url, { model: "m", messages: [], stream: true })).text();
    const lines = text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
    expect(lines.map((l) => [l.message?.content, l.done])).toEqual([["01234567", false], ["89", false], [undefined, true]]);
    expect(lines[2].done_reason).toBe("stop");
  });
  it("status, raw and redirect replies are sent as given", async () => {
    const f = await start({ reply: [{ status: 500, body: { error: "x" } }, { raw: "not json" }, { status: 302, headers: { location: "http://127.0.0.1:1/" } }] });
    const a = await post(f.url, {});
    expect([a.status, await a.json()]).toEqual([500, { error: "x" }]);
    const b = await post(f.url, {});
    expect([b.status, await b.text()]).toEqual([200, "not json"]);
    const c = await fetch(f.url + "/api/chat", { method: "POST", redirect: "manual", body: "{}" });
    expect([c.status, c.headers.get("location")]).toEqual([302, "http://127.0.0.1:1/"]);
  });
  it("chunks arrive as given and bytes replies have that many bytes", async () => {
    const f = await start({ reply: [{ chunks: ['{"a":', "1}\n"], delayMs: 20 }, { bytes: 100000 }] });
    expect(await (await post(f.url, {})).text()).toBe('{"a":1}\n');
    expect((await (await post(f.url, {})).arrayBuffer()).byteLength).toBe(100000);
  });
  it("delayMs delays a content reply", async () => {
    const f = await start({ reply: { content: "x", delayMs: 300 } });
    const t0 = Date.now();
    await (await post(f.url, {})).json();
    expect(Date.now() - t0).toBeGreaterThanOrEqual(250);
  });
});
