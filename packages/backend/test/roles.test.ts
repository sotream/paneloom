import { describe, expect, it } from "vitest";
import pg from "pg";
import { buildApp, createState } from "../src/app.js";
import { JOB_PERMISSIONS, PERMISSIONS, rank, requiredRole } from "../src/auth/roles.js";
import { createLimits } from "../src/limits/index.js";
import { createLogger } from "../src/logger.js";
import { Metrics } from "../src/metrics.js";
import type { ApiDeps } from "../src/api/context.js";

const log = createLogger("silent");

async function registeredRoutes(): Promise<string[]> {
  const pool = new pg.Pool({ connectionString: "postgres://127.0.0.1:1/none" });
  pool.on("error", () => undefined);
  const config = {
    authMode: "token" as const, authToken: "t".repeat(32), secretKey: Buffer.alloc(32), sandbox: undefined, queryTimeoutMs: 1, queryMaxRows: 1, queryGuard: { maxCost: 0, maxEstimatedRows: 0, explainTimeoutMs: 1000 }, queryJoins: { maxJoins: 4, indexHintRows: 100000 },
    model: { provider: "ollama" as const, allowRemote: false, ollama: { host: "http://127.0.0.1:1", model: "m", timeoutMs: 1000, numCtx: 4096 } },
    limits: { requests: 0, model: 0, authFailures: 0, sourceTest: 0, sourceTestGlobal: 0, export: 0, jobActions: 0, trust: undefined, runsPerActor: 4, runsPerSource: 8 }, sourcePoolSize: 8, budgets: { sourceQueries: 0, modelTokens: 0 },
  };
  const deps = {
    pool, config, log, provider: {} as never, adapter: {} as never, version: "0", limits: createLimits(config, pool, log), metrics: new Metrics("0"),
    auth: { mode: "token", staticToken: config.authToken, oidc: undefined, pool },
  } as unknown as ApiDeps;
  const app = buildApp({ log, readiness: async () => ({ store: "ok", migrations: "ok" }), state: createState(), api: deps });
  await app.ready();
  const routes = app.apiRoutes;
  await app.close();
  await pool.end();
  deps.metrics.stop();
  return routes;
}

describe("permission table", () => {
  it("has a row for the url of every registered route, and no row for a route that is gone", async () => {
    const routes = await registeredRoutes();
    expect(routes.length).toBeGreaterThan(20);
    const registeredUrls = new Set(routes.map((r) => r.split(" ")[1]));
    const tableUrls = new Set(Object.keys(PERMISSIONS).map((k) => k.split(" ")[1]));
    expect([...registeredUrls].filter((u) => !tableUrls.has(u))).toEqual([]);
    expect([...tableUrls].filter((u) => !registeredUrls.has(u))).toEqual([]);
    // every method the table grants is really registered
    for (const key of Object.keys(PERMISSIONS)) expect(routes).toContain(key);
  });

  it("matches the roles of the specification", () => {
    const by = (role: string) => Object.entries(PERMISSIONS).filter(([, r]) => r === role).map(([k]) => k).sort();
    const jobs = (role: string) => Object.entries(JOB_PERMISSIONS).filter(([, r]) => r === role).map(([k]) => k);
    expect(by("admin")).toEqual([
      ...jobs("admin"),
      "DELETE /api/v1/sources/:id", "GET /api/v1/sources/:id/job-counts", "DELETE /api/v1/tokens/:id", "GET /api/v1/runs", "GET /api/v1/tokens", "PATCH /api/v1/sources/:id", "POST /api/v1/sources", "POST /api/v1/sources/:id/csv/preview",
      "POST /api/v1/sources/csv", "POST /api/v1/sources/test", "POST /api/v1/tokens", "PUT /api/v1/settings", "PUT /api/v1/sources/:id/csv",
      "DELETE /api/v1/sources/:id/grants/:grantId", "GET /api/v1/sources/:id/grants", "POST /api/v1/sources/:id/grants", "PATCH /api/v1/sources/:id/access",
    ].sort());
    expect(by("editor")).toEqual([
      ...jobs("editor"),
      "DELETE /api/v1/dashboards/:id", "GET /api/v1/dashboards/:id/job-counts", "GET /api/v1/dashboards/:id/chat/rows/:messageId", "POST /api/v1/dashboards", "POST /api/v1/dashboards/:id/chat", "POST /api/v1/dashboards/:id/chat/finding", "POST /api/v1/dashboards/:id/chat/rows", "POST /api/v1/dashboards/:id/revert", "POST /api/v1/dashboards/:id/source", "POST /api/v1/dashboards/:id/widgets/:widgetId/edit",
      "POST /api/v1/generate", "PUT /api/v1/dashboards/:id", "PUT /api/v1/dashboards/:id/layout",
      "DELETE /api/v1/dashboards/:id/grants/:grantId", "GET /api/v1/dashboards/:id/grants", "POST /api/v1/dashboards/:id/grants", "PATCH /api/v1/dashboards/:id/access", "GET /api/v1/people",
      "DELETE /api/v1/sources/:id/row-rules/:ruleId", "DELETE /api/v1/sources/:id/value-rules/:ruleId", "PATCH /api/v1/sources/:id/value-rules/:ruleId",
      "GET /api/v1/sources/:id/value-rules/:ruleId/merge-options", "POST /api/v1/sources/:id/value-rules/:ruleId/merge", "POST /api/v1/sources/:id/value-rules/:ruleId/unmerge",
    ].sort());
    // the table of jobs is merged: five admin rows (the destinations) and eighteen editor rows, none for a viewer
    expect([jobs("admin").length, jobs("editor").length, jobs("viewer").length]).toEqual([5, 18, 0]);
    expect(by("viewer")).toContain("POST /api/v1/dashboards/:id/widgets/:widgetId/run");
    expect(by("viewer")).toContain("POST /api/v1/dashboards/:id/widgets/:widgetId/copy");
    expect(by("viewer")).toContain("GET /api/v1/dashboards/:id/widgets/:widgetId/choices");
    expect(by("viewer")).toEqual(expect.arrayContaining(["GET /api/v1/dashboards/:id/chat", "GET /api/v1/sources/:id/suggestions"]));
    expect(by("admin")).toContain("PATCH /api/v1/sources/:id");
    expect(rank("viewer")).toBeLessThan(rank("editor"));
    expect(rank("editor")).toBeLessThan(rank("admin"));
  });

  it("fails closed: a route or method with no row needs admin", () => {
    expect(requiredRole("GET", "/api/v1/brand-new")).toBe("admin");
    // L14: a method that has no row of a url that has others was open to everyone
    expect(requiredRole("PATCH", "/api/v1/dashboards")).toBe("admin");
    expect(requiredRole("PATCH", "/api/v1/dashboards/:id")).toBe("admin");
    expect(requiredRole("PUT", "/api/v1/sources/:id")).toBe("admin");
    expect(requiredRole("GET", "/api/v1/runs")).toBe("admin");
    expect(requiredRole("HEAD", "/api/v1/runs")).toBe("admin");
    expect(requiredRole("HEAD", "/api/v1/dashboards")).toBe("viewer");
  });

  it("has an explicit row for every route that is registered with a handler, method by method", async () => {
    const routes = await registeredRoutes();
    // the 405 answers for the other methods are not routes of the API and need no row; HEAD runs the GET handler
    const real = routes.filter((r) => !r.startsWith("HEAD "));
    expect(real.length).toBeGreaterThan(20);
    expect(real.filter((r) => PERMISSIONS[r] === undefined)).toEqual([]);
    expect(Object.keys(PERMISSIONS).filter((k) => !real.includes(k))).toEqual([]);
  });
});
