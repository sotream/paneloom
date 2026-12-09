import { describe, expect, it } from "vitest";
import pg from "pg";
import { buildApp, createState } from "../src/app.js";
import { addressKey } from "../src/limits/address.js";
import { createLimits } from "../src/limits/index.js";
import { loadConfig } from "../src/config.js";
import { createLogger } from "../src/logger.js";
import { Metrics } from "../src/metrics.js";
import type { ApiDeps } from "../src/api/context.js";

const log = createLogger("silent");
const TOKEN = "t".repeat(32);

/** The API with the static token only (no store is touched by these requests). */
async function appWith(limits: { requests?: number; authFailures?: number } = {}, extra: { hsts?: boolean } = {}) {
  const pool = new pg.Pool({ connectionString: "postgres://127.0.0.1:1/none" });
  pool.on("error", () => undefined);
  const config = {
    authMode: "token" as const, authToken: TOKEN, secretKey: Buffer.alloc(32), sandbox: undefined, queryTimeoutMs: 1, queryMaxRows: 1, queryGuard: { maxCost: 0, maxEstimatedRows: 0, explainTimeoutMs: 1000 }, queryJoins: { maxJoins: 4, indexHintRows: 100000 }, sourcePoolSize: 8,
    model: { provider: "ollama" as const, allowRemote: false, ollama: { host: "http://127.0.0.1:1", model: "m", timeoutMs: 1000, numCtx: 4096 } },
    limits: { requests: limits.requests ?? 0, model: 0, authFailures: limits.authFailures ?? 3, sourceTest: 0, sourceTestGlobal: 0, export: 0, jobActions: 0, trust: undefined, runsPerActor: 4, runsPerSource: 8 },
    budgets: { sourceQueries: 0, modelTokens: 0 },
  };
  const deps = {
    pool, config, log, provider: {} as never, adapter: {} as never, version: "0", limits: createLimits(config, pool, log), metrics: new Metrics("0"),
    auth: { mode: "token", staticToken: TOKEN, oidc: undefined, pool },
  } as unknown as ApiDeps;
  const app = buildApp({ log, readiness: async () => ({ store: "ok", migrations: "ok" }), state: createState(), api: deps, ...extra });
  await app.ready();
  const get = (remoteAddress: string, token?: string) =>
    app.inject({ method: "GET", url: "/api/v1/session", remoteAddress, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) });
  const stop = async () => {
    await app.close();
    await pool.end();
    deps.metrics.stop();
  };
  return { app, get, stop };
}

describe("M4: the failed-authentication limit", () => {
  it("passes a valid credential from an address under the limit, however many wrong ones came before", async () => {
    const { get, stop } = await appWith();
    for (let i = 0; i < 2; i++) expect((await get("203.0.113.9", `wrong-${i}`)).statusCode).toBe(401);
    expect((await get("203.0.113.9", TOKEN)).statusCode).toBe(200);
    await stop();
  });

  it("refuses an address over the limit until the window passes, even with a valid credential, and leaves other addresses alone", async () => {
    const { get, stop } = await appWith();
    for (let i = 0; i < 3; i++) expect((await get("203.0.113.9", `wrong-${i}`)).statusCode).toBe(401);
    const locked = await get("203.0.113.9", TOKEN);
    expect(locked.statusCode).toBe(429);
    expect(Number(locked.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    expect((await get("203.0.113.10", TOKEN)).statusCode).toBe(200);
    await stop();
  });

  it("does not count a request that presents no credential", async () => {
    const { get, stop } = await appWith();
    for (let i = 0; i < 12; i++) expect((await get("203.0.113.9")).statusCode).toBe(401);
    // still not locked: a wrong credential is a plain 401 and the first of three, and the valid one passes
    expect((await get("203.0.113.9", "wrong")).statusCode).toBe(401);
    expect((await get("203.0.113.9", TOKEN)).statusCode).toBe(200);
    await stop();
  });

  it("counts an IPv6 address by its /64, so rotating the interface part does not help", async () => {
    const { get, stop } = await appWith();
    for (let i = 0; i < 3; i++) expect((await get(`2001:db8:1:2::${i + 1}`, "wrong")).statusCode).toBe(401);
    expect((await get("2001:db8:1:2:aaaa:bbbb:cccc:dddd", "wrong")).statusCode).toBe(429);
    // another /64 is another client
    expect((await get("2001:db8:1:3::1", "wrong")).statusCode).toBe(401);
    await stop();
  });

  it("keys addresses: IPv4 as is, IPv6 by its first 64 bits in any spelling", () => {
    expect(addressKey("203.0.113.9")).toBe("203.0.113.9");
    const k = addressKey("2001:db8:1:2::1");
    expect(addressKey("2001:0db8:0001:0002:ffff:ffff:ffff:ffff")).toBe(k);
    expect(addressKey("2001:DB8:1:2:0:0:0:9%eth0")).toBe(k);
    expect(addressKey("2001:db8:1:3::1")).not.toBe(k);
    expect(addressKey("::1")).toBe(addressKey("::2"));
    expect(addressKey("64:ff9b::1.2.3.4")).toBe(addressKey("64:ff9b::5.6.7.8"));
  });
});

describe("L16: headers of API and error responses", () => {
  it("sends nosniff and a restrictive CSP on JSON, errors included, and keeps the app page's own CSP", async () => {
    const { app, stop } = await appWith();
    for (const [method, url] of [["GET", "/livez"], ["GET", "/api/v1/session"], ["GET", "/api/v1/openapi.json"], ["GET", "/nope"], ["POST", "/livez"]] as const) {
      const res = await app.inject({ method, url, headers: { authorization: `Bearer ${TOKEN}` } });
      expect([url, res.headers["x-content-type-options"]]).toEqual([url, "nosniff"]);
      expect([url, res.headers["content-security-policy"]]).toEqual([url, "default-src 'none'; frame-ancestors 'none'"]);
    }
    await stop();
  });

  it("sends Strict-Transport-Security only when the public address is https", async () => {
    const plain = await appWith();
    expect((await plain.app.inject("/livez")).headers["strict-transport-security"]).toBeUndefined();
    await plain.stop();
    const secure = await appWith({}, { hsts: true });
    const res = await secure.app.inject("/api/v1/openapi.json");
    expect(res.headers["strict-transport-security"]).toBe("max-age=31536000");
    await secure.stop();
  });
});

describe("M3: configuration defaults", () => {
  const base = { DATABASE_URL: "postgres://u:p@db.example/paneloom", SECRET_KEY: "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e", OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m" };
  const oidc = { ...base, AUTH_MODE: "oidc", OIDC_ISSUER: "https://idp.example.com", OIDC_CLIENT_ID: "paneloom", PUBLIC_URL: "https://app.example.com" };

  it("OIDC_DEFAULT_ROLE is none unless set", () => {
    expect(loadConfig(oidc, "serve").oidc?.defaultRole).toBe("none");
    expect(loadConfig({ ...oidc, OIDC_DEFAULT_ROLE: "viewer" }, "serve").oidc?.defaultRole).toBe("viewer");
  });
});

describe("GET /api/v1/runs kind validation", () => {
  it("names access among the accepted kinds in the 400 message", async () => {
    const { app, stop } = await appWith();
    const res = await app.inject({ method: "GET", url: "/api/v1/runs?kind=nope", headers: { authorization: `Bearer ${TOKEN}` } });
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(res.json())).toContain("notify, job, access or settings.");
    await stop();
  });
});
