import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { ModelError, chatTurn, createOpenAiCompatProvider, createScriptedProvider, generateDashboard, loadModelConfig } from "../src/index.js";
import type { SchemaInput } from "../src/index.js";
import { EXAMPLE_DASHBOARD as D, REQUEST, SCHEMA, SOURCE } from "./helpers.js";

const KEY = "k-canary-1234567890";
let server: Server | undefined;
afterEach(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  server = undefined;
});
async function start(handler: (body: Record<string, unknown>, res: ServerResponse) => void): Promise<{ url: string; bodies: Record<string, unknown>[] }> {
  const bodies: Record<string, unknown>[] = [];
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const b = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
      bodies.push(b);
      handler(b, res);
    });
  });
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/`, bodies };
}
const answer = (status: number, body: string) => (_b: unknown, res: ServerResponse) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body);
};
const req = { messages: [{ role: "user" as const, content: "hi" }], format: "json" as const, maxOutputTokens: 500 };
const errOf = async (url: string, body: string, status = 400): Promise<ModelError> => {
  void status;
  try {
    await createOpenAiCompatProvider({ baseUrl: url, model: "m", apiKey: KEY }).chat(req);
  } catch (e) {
    return e as ModelError;
  }
  void body;
  throw new Error("did not reject");
};
const run = async (status: number, body: string) => {
  const { url } = await start(answer(status, body));
  return errOf(url, body, status);
};
const groq = JSON.stringify({ error: { message: "secret-body", type: "invalid_request_error", code: "json_validate_failed", failed_generation: "secret-gen" } });

describe("providerCode from the error body", () => {
  it("keeps only the code of a 400 and nothing else of the body", async () => {
    const e = await run(400, groq);
    expect(e.code).toBe("provider_http_error");
    expect(e.details).toEqual({ status: 400, providerCode: "json_validate_failed" });
    const s = JSON.stringify(e);
    for (const t of ["secret-body", "secret-gen", KEY]) expect(s).not.toContain(t);
  });
  it("429, 500 and a 404 without a model name get the code", async () => {
    expect((await run(429, '{"error":{"code":"rate_limit_exceeded"}}')).details).toEqual({ status: 429, providerCode: "rate_limit_exceeded" });
    expect((await run(500, '{"error":{"code":"server_error"}}')).details).toEqual({ status: 500, providerCode: "server_error" });
    expect((await run(404, '{"error":{"code":"unknown_url"}}')).details).toEqual({ status: 404, providerCode: "unknown_url" });
  });
  it("a 404 naming the model is model_not_found", async () => {
    expect((await run(404, '{"error":{"code":"model_not_found","message":"The model x does not exist"}}')).code).toBe("model_not_found");
  });
  it("bad shapes, bodies that are not JSON and an over-cap body give no code", async () => {
    const bad = [
      '{"error":{"code":"Bad Request"}}',
      `{"error":{"code":"${"a".repeat(65)}"}}`,
      '{"error":{"code":"a/b"}}',
      '{"error":{"code":400}}',
      `{"error":{"code":"${KEY.toLowerCase()}"}}`,
      '{"error":"bad"}',
      "<html>oops</html>",
      JSON.stringify({ error: { code: "json_validate_failed" }, pad: "x".repeat(70 * 1024) }),
    ];
    for (const b of bad) {
      const e = await run(b.startsWith("<") ? 500 : 400, b);
      expect(e.code).toBe("provider_http_error");
      expect(e.details).toEqual({ status: b.startsWith("<") ? 500 : 400 });
    }
  });
  it("a code containing the configured key is dropped", async () => {
    const { url } = await start(answer(400, '{"error":{"code":"abc"}}'));
    const e = await errOf(url, "").catch((x) => x);
    expect(e.details).toEqual({ status: 400, providerCode: "abc" });
    const p = createOpenAiCompatProvider({ baseUrl: url, model: "m", apiKey: "abc" });
    await expect(p.chat(req)).rejects.toMatchObject({ details: { status: 400 } });
  });
  it("401 and 403 stay without a code", async () => {
    expect((await run(401, groq)).details).toEqual({ status: 401 });
    expect((await run(403, groq)).details).toEqual({ status: 403 });
  });
});

describe("providerCode in the failed result", () => {
  const fails = (d: Record<string, string | number>, code: "provider_http_error" | "provider_timeout" = "provider_http_error") => createScriptedProvider({ responses: [new ModelError(code, "x", d)] as never });
  it("generate and chat carry it for provider_http_error", async () => {
    const r = await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: fails({ status: 400, providerCode: "json_validate_failed" }) } as never);
    if (r.status !== "failed") throw new Error("expected failed");
    expect(r.error).toEqual({ code: "provider_http_error", message: "x", status: 400, providerCode: "json_validate_failed" });
    const c = await chatTurn({ message: "Show it", dashboard: D, schema: SCHEMA, source: SOURCE, provider: fails({ status: 400, providerCode: "json_validate_failed" }) });
    if (c.status !== "failed") throw new Error("expected failed");
    expect(c.error.providerCode).toBe("json_validate_failed");
  });
  it("a malformed code and other error codes carry none", async () => {
    const a = await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: fails({ status: 400, providerCode: "Bad Code" }) } as never);
    if (a.status !== "failed") throw new Error("expected failed");
    expect(Object.keys(a.error).sort()).toEqual(["code", "message", "status"]);
    const b = await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: fails({ status: 400, providerCode: "ok_code" }, "provider_timeout") } as never);
    if (b.status !== "failed") throw new Error("expected failed");
    expect("providerCode" in b.error).toBe(false);
  });
});

describe("OPENAI_COMPAT_MAX_TOKENS", () => {
  const ok = (_b: unknown, res: ServerResponse) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: "{}" }, finish_reason: "stop" }] }));
  };
  it("replaces max_tokens on every call when set, else the request's value", async () => {
    const { url, bodies } = await start(ok);
    await createOpenAiCompatProvider({ baseUrl: url, model: "m" }).chat(req);
    await createOpenAiCompatProvider({ baseUrl: url, model: "m", maxTokens: 8192 }).chat(req);
    await createOpenAiCompatProvider({ baseUrl: url, model: "m", maxTokens: 8192 }).chat({ ...req, maxOutputTokens: 256 });
    expect(bodies.map((b) => b["max_tokens"])).toEqual([500, 8192, 8192]);
  });
  it("the provider refuses a value out of range", () => {
    for (const maxTokens of [255, 131073, 1.5]) expect(() => createOpenAiCompatProvider({ baseUrl: "http://127.0.0.1:1/v1", model: "m", maxTokens })).toThrow();
  });
  const env = (extra: Record<string, string>) => ({ MODEL_PROVIDER: "openai-compatible", OPENAI_COMPAT_BASE_URL: "http://127.0.0.1:1234/v1", OPENAI_COMPAT_MODEL: "m", ...extra });
  it("config: unset has no maxTokens, set is passed, bad values name the variable only", () => {
    const a = loadModelConfig(env({}));
    expect(a.ok && a.config.openaiCompat && "maxTokens" in a.config.openaiCompat).toBe(false);
    const b = loadModelConfig(env({ OPENAI_COMPAT_MAX_TOKENS: "8192" }));
    expect(b.ok && b.config.openaiCompat?.maxTokens).toBe(8192);
    const c = loadModelConfig(env({ PANELOOM_OPENAI_COMPAT_MAX_TOKENS: "8192" }));
    expect(c.ok).toBe(true);
    for (const v of ["255", "131073", "8k"]) {
      const r = loadModelConfig(env({ OPENAI_COMPAT_MAX_TOKENS: v }));
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).toContain("OPENAI_COMPAT_MAX_TOKENS");
      expect(JSON.stringify(r)).not.toContain(`"${v}"`);
    }
    expect(loadModelConfig({ MODEL_PROVIDER: "ollama", OPENAI_COMPAT_MAX_TOKENS: "8192" }).ok).toBe(false);
  });
});

const BIG: SchemaInput = {
  tables: [
    ...Array.from({ length: 120 }, (_, i) => ({ name: `t_${String(i).padStart(3, "0")}`, kind: "table", columns: Array.from({ length: 15 }, (_, c) => ({ name: `col_${c}`, type: "text" as const })) })),
    ...SCHEMA.tables,
  ],
};
describe("providerCode from the selection call", () => {
  const sel = () => createScriptedProvider({ responses: [new ModelError("provider_http_error", "x", { status: 400, providerCode: "json_validate_failed" })] as never });
  const want = { code: "provider_http_error", message: "x", status: 400, providerCode: "json_validate_failed" };
  it("generate and chat keep status and providerCode", async () => {
    const g = await generateDashboard({ request: REQUEST, schema: BIG, source: SOURCE, provider: sel() } as never);
    if (g.status !== "failed") throw new Error("expected failed");
    expect(g.error).toEqual(want);
    const c = await chatTurn({ message: "Show it", dashboard: D, schema: BIG, source: SOURCE, provider: sel() });
    if (c.status !== "failed") throw new Error("expected failed");
    expect(c.error).toEqual(want);
  });
});
