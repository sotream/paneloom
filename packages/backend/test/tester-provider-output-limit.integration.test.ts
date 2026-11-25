import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of the generate and chat routes for the change provider-output-limit (generation-api delta), from the spec only.
 * The model is a fake OpenAI-compatible server on 127.0.0.1 that answers a scripted status and body.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const SB = "secret-body-planted-b7";
const SG = "secret-gen-planted-c9";
const KEY = "test-key-limit-canary-123456";
let model: Server;
let reply: { status: number; body: unknown } = { status: 400, body: {} };
const maxTokens: unknown[] = [];
let s: Service;
let sourceId = "";
const REQUEST = "Show leads per stage";
const limitBody = {
  error: {
    message: SB,
    type: "invalid_request_error",
    code: "json_validate_failed",
    failed_generation: SG,
  },
};

beforeAll(async () => {
  model = createServer((q, res) => {
    const ch: Buffer[] = [];
    q.on("data", (c: Buffer) => ch.push(c));
    q.on("end", () => {
      try {
        maxTokens.push(JSON.parse(Buffer.concat(ch).toString("utf8")).max_tokens);
      } catch {
        /* ignore */
      }
      res.writeHead(reply.status, { "content-type": "application/json", "x-secret": SB });
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((r) => model.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(model.address() as AddressInfo).port}/v1`;
  await createFixtures();
  s = await startService({
    MODEL_PROVIDER: "openai-compatible",
    OPENAI_COMPAT_BASE_URL: url,
    OPENAI_COMPAT_MODEL: "m",
    OPENAI_COMPAT_API_KEY: KEY,
    OPENAI_COMPAT_MAX_TOKENS: "8192",
  });
  const src = await s.api("POST", "/api/v1/sources", {
    name: "CRM",
    key: "crm",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  expect(src.status).toBe(201);
  sourceId = src.body.id;
});
afterAll(async () => {
  await s?.stop();
  await new Promise<void>((r) => model?.close(() => r()));
});

describe("The API answer carries the provider code", () => {
  it("generate with a token limit: exact error, no planted text", async () => {
    reply = { status: 400, body: limitBody };
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("failed");
    expect(r.body.error).toEqual({
      code: "provider_http_error",
      message: expect.any(String),
      status: 400,
      providerCode: "json_validate_failed",
    });
    const all = JSON.stringify(r.body) + JSON.stringify([...r.headers.entries()]);
    for (const x of [SB, SG, KEY]) expect(all).not.toContain(x);
  });

  it("generate with a quota: status only when the body has no code", async () => {
    reply = { status: 429, body: { error: SB } };
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
    expect(r.body.error).toEqual({
      code: "provider_http_error",
      message: expect.any(String),
      status: 429,
    });
    expect(JSON.stringify(r.body)).not.toContain(SB);
  });

  it("generate with a 429 and a code carries both", async () => {
    reply = { status: 429, body: { error: { code: "rate_limit_exceeded", message: SB } } };
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
    expect(r.body.error).toMatchObject({ status: 429, providerCode: "rate_limit_exceeded" });
    expect(JSON.stringify(r.body)).not.toContain(SB);
  });

  it("chat with a token limit carries providerCode", async () => {
    const d = (
      await s.api("POST", "/api/v1/dashboards", {
        sourceId,
        dashboard: { ...D, title: "Limit board" },
      })
    ).body as { id: string; version: number };
    reply = { status: 400, body: limitBody };
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
      message: "Add a count",
      baseVersion: d.version,
    });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 300)).toBe("failed");
    expect(r.body.error).toMatchObject({
      code: "provider_http_error",
      status: 400,
      providerCode: "json_validate_failed",
    });
    for (const x of [SB, SG, KEY]) expect(JSON.stringify(r.body)).not.toContain(x);
  });

  it("chat with a refused key has status 401 and no providerCode (401 body unread)", async () => {
    const d = (
      await s.api("POST", "/api/v1/dashboards", {
        sourceId,
        dashboard: { ...D, title: "Refused board" },
      })
    ).body as { id: string; version: number };
    reply = { status: 401, body: { error: { code: "invalid_api_key", message: SB } } };
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
      message: "Add a count",
      baseVersion: d.version,
    });
    expect(r.body.error).toMatchObject({ code: "provider_http_error", status: 401 });
    expect("providerCode" in r.body.error).toBe(false);
  });

  it("a code that does not fit the shape is not in the answer", async () => {
    reply = { status: 400, body: { error: { code: "Bad Request", message: SB } } };
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
    expect(r.body.error).toEqual({
      code: "provider_http_error",
      message: expect.any(String),
      status: 400,
    });
    expect(JSON.stringify(r.body)).not.toContain("Bad Request");
  });

  it("every model call of the service carries the configured max_tokens", async () => {
    expect(maxTokens.length).toBeGreaterThan(0);
    expect(new Set(maxTokens)).toEqual(new Set([8192]));
  });

  it("another code: an unreachable provider has neither field", async () => {
    const u = await startService(
      {
        MODEL_PROVIDER: "openai-compatible",
        OPENAI_COMPAT_BASE_URL: "http://127.0.0.1:1/v1",
        OPENAI_COMPAT_MODEL: "m",
        OPENAI_COMPAT_API_KEY: KEY,
      },
      { reset: false },
    );
    try {
      const g = await u.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
      expect(g.body.error.code).toBe("provider_unreachable");
      expect("status" in g.body.error).toBe(false);
      expect("providerCode" in g.body.error).toBe(false);
    } finally {
      await u.stop();
    }
  });
});
