import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of the generate and chat routes for the change provider-http-status (generation-api delta), from the spec only.
 * The model is the harness's fake server; it answers scripted HTTP statuses with a planted secret in body and headers.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const SECRET = "secret-body-marker-7c1e";
let s: Service;
let sourceId = "";
const reply = (status: number) =>
  ({ status, body: { error: SECRET }, headers: { "x-secret": SECRET } }) as Any;
const REQUEST = "Show leads per stage";

beforeAll(async () => {
  await createFixtures();
  s = await startService();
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
});

describe("The API answer carries the HTTP status", () => {
  it.each([429, 401, 500])(
    "generate with a %i: error is exactly { code, message, status }, no body, header or key",
    async (status) => {
      s.script([reply(status)]);
      const r = await s.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
      expect(r.status).toBe(200);
      expect(r.body.status).toBe("failed");
      expect(r.body.error).toEqual({
        code: "provider_http_error",
        message: expect.any(String),
        status,
      });
      expect(typeof r.body.error.status).toBe("number");
      expect(JSON.stringify(r.body)).not.toContain(SECRET);
      expect(JSON.stringify([...r.headers.entries()])).not.toContain(SECRET);
    },
  );

  it.each([401, 429])("chat with a %i has error.status", async (status) => {
    const d = (
      await s.api("POST", "/api/v1/dashboards", {
        sourceId,
        dashboard: { ...D, title: "Status board" },
      })
    ).body as { id: string; version: number };
    s.script([reply(status)]);
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
      message: "Add a count",
      baseVersion: d.version,
    });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 300)).toBe("failed");
    expect(r.body.error).toMatchObject({ code: "provider_http_error", status });
    expect(typeof r.body.error.status).toBe("number");
    expect(JSON.stringify(r.body)).not.toContain(SECRET);
  });

  it("another code: an unreachable provider has no status key (generate and chat)", async () => {
    const u = await startService({ OLLAMA_HOST: "http://127.0.0.1:1" }, { reset: false });
    try {
      const g = await u.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
      expect(g.body.error.code).toBe("provider_unreachable");
      expect("status" in g.body.error).toBe(false);
      const d = (
        await u.api("POST", "/api/v1/dashboards", {
          sourceId,
          dashboard: { ...D, title: "Down board" },
        })
      ).body as { id: string; version: number };
      const c = await u.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
        message: "Add a count",
        baseVersion: d.version,
      });
      expect(c.body.error.code).toBe("provider_unreachable");
      expect("status" in c.body.error).toBe(false);
    } finally {
      await u.stop();
    }
  });

  it("a parse failure has no status key", async () => {
    s.script([{ content: "nope nope" }, { content: "nope nope" }, { content: "nope nope" }]);
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: REQUEST });
    expect(r.body.status).toBe("failed");
    expect("status" in r.body.error).toBe(false);
    void json;
  });
});
