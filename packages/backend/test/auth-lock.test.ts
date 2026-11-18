import { describe, expect, it, vi } from "vitest";
import pg from "pg";
import { buildApp, createState } from "../src/app.js";
import { createLimits } from "../src/limits/index.js";
import { createLogger } from "../src/logger.js";
import { Metrics } from "../src/metrics.js";
import type { ApiDeps } from "../src/api/context.js";

// a counter on the one function that compares credentials: the assertion is "called or not", never a time
const compared = vi.hoisted(() => ({ n: 0 }));
vi.mock("../src/auth/index.js", async (original) => {
  const real = await original<typeof import("../src/auth/index.js")>();
  return { ...real, authenticate: (...a: Parameters<typeof real.authenticate>) => (compared.n++, real.authenticate(...a)) };
});

const TOKEN = "t".repeat(32);

async function appWith() {
  const pool = new pg.Pool({ connectionString: "postgres://127.0.0.1:1/none" });
  pool.on("error", () => undefined);
  const log = createLogger("silent");
  const config = {
    authMode: "token" as const, authToken: TOKEN, secretKey: Buffer.alloc(32), sandbox: undefined, queryTimeoutMs: 1, queryMaxRows: 1, queryGuard: { maxCost: 0, maxEstimatedRows: 0, explainTimeoutMs: 1000 }, queryJoins: { maxJoins: 4, indexHintRows: 100000 }, sourcePoolSize: 8,
    model: { provider: "ollama" as const, allowRemote: false, ollama: { host: "http://127.0.0.1:1", model: "m", timeoutMs: 1000, numCtx: 4096 } },
    limits: { requests: 0, model: 0, authFailures: 3, sourceTest: 0, sourceTestGlobal: 0, export: 0, jobActions: 0, trust: undefined, runsPerActor: 4, runsPerSource: 8 }, budgets: { sourceQueries: 0, modelTokens: 0 },
  };
  const deps = {
    pool, config, log, provider: {} as never, adapter: {} as never, version: "0", limits: createLimits(config, pool, log), metrics: new Metrics("0"),
    auth: { mode: "token", staticToken: TOKEN, oidc: undefined, pool },
  } as unknown as ApiDeps;
  const app = buildApp({ log, readiness: async () => ({ store: "ok", migrations: "ok" }), state: createState(), api: deps });
  await app.ready();
  const get = (remoteAddress: string, token?: string) =>
    app.inject({ method: "GET", url: "/api/v1/session", remoteAddress, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) });
  return { get, stop: async () => { await app.close(); await pool.end(); deps.metrics.stop(); } };
}

describe("M4: a locked address is refused before any credential is compared", () => {
  it("compares the credentials up to the limit and none after it, and a request with no credential never locks", async () => {
    const { get, stop } = await appWith();
    for (let i = 0; i < 20; i++) expect((await get("198.51.100.1")).statusCode).toBe(401);
    expect(compared.n).toBe(20); // no credential: compared (nothing to compare), never counted
    compared.n = 0;
    for (let i = 0; i < 3; i++) expect((await get("198.51.100.1", `wrong-${i}`)).statusCode).toBe(401);
    expect(compared.n).toBe(3);
    // locked: wrong and right credentials alike get 429 and nothing is compared
    compared.n = 0;
    for (const t of ["wrong-3", "wrong-4", TOKEN]) expect((await get("198.51.100.1", t)).statusCode).toBe(429);
    expect(compared.n).toBe(0);
    // a request with no credential from the locked address is a plain 401 and the window is not extended by it
    expect((await get("198.51.100.1")).statusCode).toBe(401);
    // another address is unaffected
    expect((await get("198.51.100.2", TOKEN)).statusCode).toBe(200);
    await stop();
  });
});
