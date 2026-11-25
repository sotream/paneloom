// Black-box tests for the change provider-output-limit (model-provider and dashboard-generation deltas), from the specs only.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
  ModelError,
  createOpenAiCompatProvider,
  createProviderFromConfig,
  createScriptedProvider,
  generateDashboard,
  loadModelConfig,
} from "../src/index.js";
import { REQUEST, SCHEMA, SOURCE } from "./helpers.js";
import { bigSchema } from "./tester-select-helpers.js";

const KEY = "test-key-canary-987654";
const SB = "secret-body";
const SG = "secret-gen";
const req = (maxOutputTokens: number) => ({
  messages: [{ role: "user" as const, content: "hi" }],
  format: "json" as const,
  temperature: 0.2,
  maxOutputTokens,
});
const caught = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as ModelError;
  }
  throw new Error("did not reject");
};

let server: Server | undefined;
afterEach(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  server = undefined;
});
type Reply = { status: number; body: string; ct?: string };
const listen = async (reply: (n: number) => Reply, bodies: Record<string, unknown>[] = []) => {
  let n = 0;
  server = createServer((q, res) => {
    const chunks: Buffer[] = [];
    q.on("data", (c: Buffer) => chunks.push(c));
    q.on("end", () => {
      try {
        bodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        /* not json */
      }
      const r = reply(n++);
      res.writeHead(r.status, { "content-type": r.ct ?? "application/json" });
      res.end(r.body);
    });
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
};
const errBody = (code: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ error: { message: SB, type: "invalid_request_error", code, ...extra } });
const provider = (baseUrl: string, model = "m", extra: Record<string, unknown> = {}) =>
  createOpenAiCompatProvider({ baseUrl, model, apiKey: KEY, ...extra } as never);
const fail = async (status: number, body: string, model?: string, ct?: string) => {
  const url = await listen(() => ({ status, body, ct }));
  const e = await caught(provider(url, model).chat(req(500)));
  await new Promise<void>((r) => server!.close(() => r()));
  server = undefined;
  return e;
};

describe("model-provider: a provider code on an HTTP error", () => {
  it("token limit in JSON mode: details { status 400, providerCode }, no body text", async () => {
    const e = await fail(
      400,
      JSON.stringify({
        error: {
          message: `max completion tokens reached ${SB}`,
          type: "invalid_request_error",
          code: "json_validate_failed",
          failed_generation: `{"version":1 ${SG}`,
        },
      }),
    );
    expect(e.code).toBe("provider_http_error");
    expect(e.message).toBe("The model server answered with an error status.");
    expect(e.details).toEqual({ status: 400, providerCode: "json_validate_failed" });
    const s = JSON.stringify(e) + e.message;
    for (const x of [SB, SG, KEY]) expect(s).not.toContain(x);
  });

  it("429 with rate_limit_exceeded", async () => {
    const e = await fail(
      429,
      JSON.stringify({
        error: { message: "Rate limit reached", type: "tokens", code: "rate_limit_exceeded" },
      }),
    );
    expect(e.details).toEqual({ status: 429, providerCode: "rate_limit_exceeded" });
  });

  it.each([
    ["uppercase with space", "Bad Request"],
    ["65 characters", "a".repeat(65)],
    ["slash", "a/b"],
    ["a number", 73917],
    ["contains the key", `x-${KEY}-y`.toLowerCase()],
  ])("a code that does not fit the shape (%s) is dropped, not cut", async (_n, code) => {
    // the configured key is lowercase in this one so the shape alone would let it pass
    const url = await listen(() => ({ status: 400, body: errBody(code) }));
    const e = await caught(provider(url, "m", { apiKey: KEY.toLowerCase() }).chat(req(500)));
    expect(e.code).toBe("provider_http_error");
    expect(e.details).toEqual({ status: 400 });
    expect(JSON.stringify(e)).not.toContain(String(code));
  });

  it("a 64-character code is kept, a code with digits . - _ is kept", async () => {
    expect((await fail(400, errBody("a".repeat(64)))).details).toEqual({
      status: 400,
      providerCode: "a".repeat(64),
    });
    expect((await fail(400, errBody("e_1.x-2"))).details).toEqual({
      status: 400,
      providerCode: "e_1.x-2",
    });
  });

  it("an HTML 500, an over-cap 400 body and {error:'bad'} give status only, never response_too_large", async () => {
    const html = await fail(500, "<html><body>oops</body></html>", undefined, "text/html");
    expect(html.code).toBe("provider_http_error");
    expect(html.details).toEqual({ status: 500 });
    const big = await fail(400, errBody("json_validate_failed", { pad: "x".repeat(70 * 1024) }));
    expect(big.code).toBe("provider_http_error");
    expect(big.details).toEqual({ status: 400 });
    const bad = await fail(400, JSON.stringify({ error: "bad" }));
    expect(bad.code).toBe("provider_http_error");
    expect(bad.details).toEqual({ status: 400 });
  });

  it("401 and 403 stay { status } even with a code in the body", async () => {
    for (const status of [401, 403]) {
      const e = await fail(status, errBody("invalid_api_key"));
      expect(e.code).toBe("provider_http_error");
      expect(e.details).toEqual({ status });
    }
  });

  it("401/403 bodies are not read: a body that never ends does not hold the error", async () => {
    server = createServer((q, res) => {
      q.resume();
      res.writeHead(401, { "content-type": "application/json" });
      res.write('{"error":{"code":"invalid_api_key"');
      // never ends
    });
    await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
    const t = Date.now();
    const e = await caught(provider(url).chat(req(500)));
    expect(e.details).toEqual({ status: 401 });
    expect(Date.now() - t).toBeLessThan(5000);
    server.closeAllConnections();
  });

  it("404 without the model name keeps the code; 404 naming the model is model_not_found", async () => {
    const a = await fail(
      404,
      JSON.stringify({ error: { code: "unknown_url", message: "no route" } }),
      "gpt-x",
    );
    expect(a.code).toBe("provider_http_error");
    expect(a.details).toEqual({ status: 404, providerCode: "unknown_url" });
    const b = await fail(
      404,
      JSON.stringify({
        error: { code: "model_not_found", message: "The model `gpt-x` does not exist" },
      }),
      "gpt-x",
    );
    expect(b.code).toBe("model_not_found");
  });
});

describe("model-provider: the output limit", () => {
  const cfg = (extra: Record<string, string> = {}) => ({
    MODEL_PROVIDER: "openai-compatible",
    OPENAI_COMPAT_BASE_URL: "http://127.0.0.1:1/v1",
    OPENAI_COMPAT_MODEL: "m",
    OPENAI_COMPAT_API_KEY: KEY,
    ...extra,
  });
  const run = async (extra: Record<string, string>) => {
    const bodies: Record<string, unknown>[] = [];
    const url = await listen(
      () => ({
        status: 200,
        body: JSON.stringify({
          model: "m",
          choices: [{ message: { role: "assistant", content: "{}" }, finish_reason: "stop" }],
        }),
      }),
      bodies,
    );
    const r = loadModelConfig(cfg({ OPENAI_COMPAT_BASE_URL: url, ...extra }));
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("config");
    const p = createProviderFromConfig(r.config);
    await p.chat(req(3072));
    await p.chat(req(256));
    return bodies.map((b) => b["max_tokens"]);
  };

  it("unset: max_tokens follows the request (3072, 256)", async () => {
    expect(await run({})).toEqual([3072, 256]);
  });
  it("8192: both calls carry 8192, the 256 call included", async () => {
    expect(await run({ OPENAI_COMPAT_MAX_TOKENS: "8192" })).toEqual([8192, 8192]);
  });
  it("the boundaries 256 and 131072 are valid", () => {
    for (const v of ["256", "131072"])
      expect(loadModelConfig(cfg({ OPENAI_COMPAT_MAX_TOKENS: v })).ok).toBe(true);
  });
  it.each(["255", "131073", "8k", "100", "200000", "abc", "", "1.5", "-1"].filter((v) => v !== ""))(
    "invalid %j names the variable, never the value",
    (v) => {
      const r = loadModelConfig(cfg({ OPENAI_COMPAT_MAX_TOKENS: v }));
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.errors.map((e) => e.variable)).toEqual(["OPENAI_COMPAT_MAX_TOKENS"]);
      expect(JSON.stringify(r.errors)).not.toContain(v);
    },
  );
  it("another provider refuses the variable", () => {
    const r = loadModelConfig({ MODEL_PROVIDER: "ollama", OPENAI_COMPAT_MAX_TOKENS: "8192" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.variable)).toContain("OPENAI_COMPAT_MAX_TOKENS");
  });
  it("the PANELOOM_ prefixed form is not rejected as unknown", () => {
    const r = loadModelConfig(
      cfg({ PANELOOM_OPENAI_COMPAT_MAX_TOKENS: "8192" }) as Record<string, string>,
    );
    // either accepted or ignored, but it must not break a valid configuration
    expect(r.ok).toBe(true);
  });
});

const prov = (...r: unknown[]) => createScriptedProvider({ responses: r as never });
const gen = (provider: unknown, schema = SCHEMA) =>
  generateDashboard({ request: REQUEST, schema, source: SOURCE, provider } as never) as Promise<{
    status: string;
    error: Record<string, unknown>;
  }>;

describe("dashboard-generation: a failed result carries the provider code", () => {
  it("a provider code: one call, no repair, exact keys", async () => {
    const p = prov(
      new ModelError("provider_http_error", "x", {
        status: 400,
        providerCode: "json_validate_failed",
      }),
      "{}",
      "{}",
    );
    const r = await gen(p);
    expect(r.status).toBe("failed");
    expect(r.error).toEqual({
      code: "provider_http_error",
      message: "x",
      status: 400,
      providerCode: "json_validate_failed",
    });
    expect(Object.keys(JSON.parse(JSON.stringify(r.error))).sort()).toEqual([
      "code",
      "message",
      "providerCode",
      "status",
    ]);
    expect((p as unknown as { calls?: unknown[] }).calls?.length ?? 1).toBe(1);
  });
  it("without a provider code: exactly code, message, status", async () => {
    const r = await gen(prov(new ModelError("provider_http_error", "x", { status: 429 })));
    expect(Object.keys(r.error).sort()).toEqual(["code", "message", "status"]);
  });
  it("the selection call: status 401 and no providerCode key", async () => {
    const r = await gen(
      prov(new ModelError("provider_http_error", "x", { status: 401 })),
      bigSchema(120),
    );
    expect(r.error).toMatchObject({ code: "provider_http_error", status: 401 });
    expect("providerCode" in r.error).toBe(false);
  });
  it("the selection call with a provider code carries it", async () => {
    const r = await gen(
      prov(
        new ModelError("provider_http_error", "x", {
          status: 400,
          providerCode: "json_validate_failed",
        }),
      ),
      bigSchema(120),
    );
    expect(r.error).toMatchObject({ status: 400, providerCode: "json_validate_failed" });
  });
  it("other codes carry neither field", async () => {
    for (const err of [
      new ModelError("provider_unreachable", "down", {
        status: 400,
        providerCode: "json_validate_failed",
      } as never),
      new ModelError("invalid_json" as never, "bad", { providerCode: "x" } as never),
    ]) {
      const r = await gen(prov(err));
      expect("status" in r.error).toBe(false);
      expect("providerCode" in r.error).toBe(false);
    }
  });
  it("a malformed providerCode in details is not passed on", async () => {
    const r = await gen(
      prov(
        new ModelError("provider_http_error", "x", {
          status: 400,
          providerCode: "Bad Request",
        } as never),
      ),
    );
    expect("providerCode" in r.error).toBe(false);
  });
});
