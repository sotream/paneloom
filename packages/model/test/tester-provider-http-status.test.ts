// Black-box tests for the change provider-http-status (model-provider and dashboard-generation deltas), from the specs only.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
  ModelError,
  chatTurn,
  createAnthropicProvider,
  createOllamaProvider,
  createOpenAiCompatProvider,
  createScriptedProvider,
  editWidget,
  generateDashboard,
} from "../src/index.js";
import { startFakeOllama, type FakeOllama } from "../src/testing/index.js";
import { REQUEST, SCHEMA, SOURCE, EXAMPLE_DASHBOARD as D } from "./helpers.js";
import { bigSchema } from "./tester-select-helpers.js";

const KEY = "test-key-canary-123456";
const BODY = "secret-body-marker";
const req = {
  messages: [{ role: "user" as const, content: "hi" }],
  format: "json" as const,
  temperature: 0.2,
  maxOutputTokens: 500,
};
const caught = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as ModelError;
  }
  throw new Error("did not reject");
};
const noLeak = (e: unknown) => {
  const s = JSON.stringify(e) + String((e as Error).message);
  expect(s).not.toContain(BODY);
  expect(s).not.toContain(KEY);
};

let server: Server | undefined;
let fake: FakeOllama | undefined;
afterEach(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  server = undefined;
  await fake?.close();
  fake = undefined;
});
const listen = async (status: () => number) => {
  server = createServer((_q, res) => {
    res.writeHead(status(), { "content-type": "application/json", "x-secret": BODY });
    res.end(JSON.stringify({ error: { message: `${BODY} ${KEY}` } }));
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

describe("model-provider: an HTTP error carries its status", () => {
  it("openai-compatible: 401, 403, 429, 500, 503 give details exactly { status }, and no body or key", async () => {
    for (const status of [401, 403, 429, 500, 503]) {
      const url = await listen(() => status);
      const e = await caught(
        createOpenAiCompatProvider({
          baseUrl: `${url}/v1beta/openai/`,
          model: "m",
          apiKey: KEY,
        }).chat(req),
      );
      expect(e.code, String(status)).toBe("provider_http_error");
      expect(e.details, String(status)).toEqual({ status });
      noLeak(e);
      await new Promise<void>((r) => server!.close(() => r()));
      server = undefined;
    }
  });

  it("ollama: 401, 403, 429, 500, 503 give details exactly { status }", async () => {
    for (const status of [401, 403, 429, 500, 503]) {
      fake = await startFakeOllama({
        reply: () => ({ status, body: { error: `${BODY} ${KEY}` }, headers: { "x-secret": BODY } }),
      });
      const e = await caught(
        createOllamaProvider({ host: fake.url, model: "m" } as never).chat(req),
      );
      expect(e.code, String(status)).toBe("provider_http_error");
      expect(e.details, String(status)).toEqual({ status });
      noLeak(e);
      await fake.close();
      fake = undefined;
    }
  });

  it("anthropic: 401, 429 and 529 through the SDK give details exactly { status }", async () => {
    for (const status of [401, 429, 529]) {
      const fetchImpl = (async () =>
        new Response(
          JSON.stringify({
            type: "error",
            error: { type: "api_error", message: `${BODY} ${KEY}` },
          }),
          { status, headers: { "content-type": "application/json", "x-secret": BODY } },
        )) as typeof fetch;
      const e = await caught(
        createAnthropicProvider({ model: "claude-test", apiKey: KEY, fetch: fetchImpl }).chat({
          ...req,
          messages: [
            { role: "system", content: "r" },
            { role: "user", content: "hi" },
          ],
        }),
      );
      expect(e.code, String(status)).toBe("provider_http_error");
      expect(e.details, String(status)).toEqual({ status });
      noLeak(e);
    }
  });
});

const http = (status: number) => new ModelError("provider_http_error", "x", { status });
const gen = (provider: unknown, schema = SCHEMA) =>
  generateDashboard({ request: REQUEST, schema, source: SOURCE, provider } as never) as Promise<{
    status: string;
    error: Record<string, unknown>;
  }>;
const prov = (...r: unknown[]) => createScriptedProvider({ responses: r as never });

describe("dashboard-generation: a failed result carries the HTTP status", () => {
  it("a 429 in generate: error is exactly { code, message, status }", async () => {
    const r = await gen(prov(http(429)));
    expect(r.status).toBe("failed");
    expect(r.error).toEqual({ code: "provider_http_error", message: "x", status: 429 });
    expect(Object.keys(r.error).sort()).toEqual(["code", "message", "status"]);
  });

  it("chat and edit carry the status", async () => {
    const c = (await chatTurn({
      message: "Do it",
      dashboard: D,
      schema: SCHEMA,
      source: SOURCE,
      provider: prov(http(429)),
    } as never)) as never as { status: string; error: Record<string, unknown> };
    expect(c.status).toBe("failed");
    expect(c.error).toEqual({ code: "provider_http_error", message: "x", status: 429 });
    const w = D.widgets[0]!;
    const e = (await editWidget({
      dashboard: D,
      widgetId: w.id,
      instruction: "Change it",
      schema: SCHEMA,
      source: SOURCE,
      provider: prov(http(429)),
    } as never)) as never as { status: string; error: Record<string, unknown> };
    expect(e.status).toBe("failed");
    expect(e.error).toEqual({ code: "provider_http_error", message: "x", status: 429 });
  });

  it("the selection call: 401 is error.status 401 (generate, chat and edit-free flows alike)", async () => {
    const r = await gen(prov(http(401)), bigSchema(120));
    expect(r.status).toBe("failed");
    expect(r.error).toMatchObject({ code: "provider_http_error", status: 401 });
    const c = (await chatTurn({
      message: "Do it",
      dashboard: D,
      schema: bigSchema(120),
      source: SOURCE,
      provider: prov(http(401)),
    } as never)) as never as { status: string; error: Record<string, unknown> };
    expect(c.error).toMatchObject({ code: "provider_http_error", status: 401 });
  });

  it("other codes have no status key", async () => {
    for (const err of [
      new ModelError("provider_unreachable", "down"),
      new ModelError("provider_timeout", "slow"),
    ]) {
      const r = await gen(prov(err));
      expect(r.status).toBe("failed");
      expect("status" in r.error).toBe(false);
    }
    const p = await gen(prov("nope nope", "nope nope", "nope nope"));
    expect(p.status).toBe("failed");
    expect("status" in p.error).toBe(false);
  });

  it("a non-http code with a stray status in details does not get the field", async () => {
    const r = await gen(
      prov(new ModelError("provider_unreachable", "down", { status: 429 } as never)),
    );
    expect("status" in r.error).toBe(false);
  });

  it("serialized failure holds nothing else", async () => {
    const r = await gen(prov(new ModelError("provider_http_error", "x", { status: 503 })));
    expect(Object.keys(JSON.parse(JSON.stringify(r.error))).sort()).toEqual([
      "code",
      "message",
      "status",
    ]);
  });
});
