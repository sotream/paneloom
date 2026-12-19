import { describe, expect, it } from "vitest";
import pg from "pg";
import { buildApp, createState } from "../src/app.js";
import type { ApiDeps } from "../src/api/context.js";
import { newApiToken } from "../src/auth/tokens.js";
import { TokenSessions } from "../src/auth/token-session.js";
import type { SessionRow, SessionStore } from "../src/auth/sessions.js";
import { createLimits } from "../src/limits/index.js";
import { createLogger } from "../src/logger.js";
import { Metrics } from "../src/metrics.js";
import { sha256hex } from "../src/auth/seal.js";

const STATIC = "static-test-token-0123456789abcdef";
const KEY = Buffer.alloc(32, 7);
const NOW = Date.parse("2026-12-19T10:00:00Z");

type Tok = { id: string; name: string; role: string; expires_at: Date | null; revoked_at: Date | null; last_used_at: Date | null; hash: string };

/** A fake pool that answers the two `api_tokens` reads; the SQL of the real one is covered by the integration tests. */
function setup(over: { publicUrl?: string; failures?: number; ttl?: number } = {}) {
  const tokens: Tok[] = [];
  const rows = new Map<string, SessionRow & { ttl: number }>();
  let failDelete = false;
  const pool = {
    query: async (sql: string, params: unknown[]) => ({ rows: sql.startsWith("SELECT") ? tokens.filter((t) => (sql.includes("token_hash") ? t.hash === params[0] : t.id === params[0])) : [] }),
  } as unknown as pg.Pool;
  const store: SessionStore = {
    insert: async (sid, personId, ttl, actorKind = "user") => void rows.set(sid, { personId, actorKind, ttl }),
    exists: async (sid) => rows.has(sid),
    get: async (sid) => rows.get(sid),
    delete: async (sid) => {
      if (failDelete) throw new Error("down");
      rows.delete(sid);
    },
  };
  const log = createLogger("silent");
  const limits = { requests: 0, model: 0, authFailures: over.failures ?? 3, sourceTest: 0, sourceTestGlobal: 0, export: 0, jobActions: 0, trust: undefined, runsPerActor: 4, runsPerSource: 8 };
  const config = { authMode: "token" as const, authToken: STATIC, secretKey: KEY, limits, budgets: { sourceQueries: 0, modelTokens: 0 } };
  const tokenSessions = new TokenSessions({ publicUrl: over.publicUrl, sessionTtl: over.ttl ?? 28800, staticToken: STATIC }, KEY, store, pool, () => NOW);
  const deps = {
    pool, config, log, provider: {} as never, adapter: {} as never, version: "0", limits: createLimits(config as never, pool, log), metrics: new Metrics("0"),
    auth: { mode: "token", staticToken: STATIC, oidc: undefined, tokens: tokenSessions, publicUrl: over.publicUrl, pool },
  } as unknown as ApiDeps;
  const app = buildApp({ log, readiness: async () => ({ store: "ok", migrations: "ok" }), state: createState(), api: deps, ...(over.publicUrl ? { publicHost: new URL(over.publicUrl).host } : {}) });
  const addToken = (role: string, expires: Date | null = null): { token: string; row: Tok } => {
    const { token, hash } = newApiToken();
    const row: Tok = { id: `t${tokens.length}`, name: "ci", role, expires_at: expires, revoked_at: null, last_used_at: new Date(NOW), hash };
    tokens.push(row);
    return { token, row };
  };
  const login = (body: unknown, headers: Record<string, string> = {}, remoteAddress = "198.51.100.1") =>
    app.inject({ method: "POST", url: "/auth/token-login", remoteAddress, headers: { host: "localhost:3000", "content-type": "application/json", ...headers }, payload: typeof body === "string" ? body : JSON.stringify(body) });
  const withCookie = (cookie: string, method: "GET" | "POST" | "DELETE", url: string, headers: Record<string, string> = {}) =>
    app.inject({ method, url, headers: { host: "localhost:3000", cookie, ...headers } });
  return { app, rows, tokens, addToken, login, withCookie, failDelete: (v: boolean) => (failDelete = v), stop: async () => { await app.close(); deps.metrics.stop(); } };
}
const cookieOf = (set: unknown): string => String(set).split(";")[0]!;

describe("POST /auth/token-login", () => {
  it("starts a session for AUTH_TOKEN: 204, a cookie without the token, an actor and a CSRF value", async () => {
    const s = setup();
    const r = await s.login({ token: STATIC });
    expect(r.statusCode).toBe(204);
    const set = String(r.headers["set-cookie"]);
    expect(set).toMatch(/^paneloom_session=s1\./);
    expect(set).toContain("HttpOnly");
    expect(set).toContain("SameSite=Lax");
    expect(set).toContain("Max-Age=28800");
    expect(set).not.toContain("Secure");
    expect(set).not.toContain(STATIC);
    expect([...s.rows.values()]).toMatchObject([{ personId: "static", actorKind: "static" }]);
    const me = await s.withCookie(cookieOf(set), "GET", "/api/v1/session");
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ actor: { kind: "static", role: "admin" }, csrf: expect.any(String) });
    await s.stop();
  });

  it("is Secure and __Host- under an https PUBLIC_URL", async () => {
    const s = setup({ publicUrl: "https://paneloom.example.com" });
    const r = await s.login({ token: STATIC }, { origin: "https://paneloom.example.com", host: "paneloom.example.com" });
    expect(String(r.headers["set-cookie"])).toMatch(/^__Host-paneloom_session=.*; Secure/);
    await s.stop();
  });

  it("answers one 401 body with no cookie for a wrong, revoked or expired token", async () => {
    const s = setup();
    const revoked = s.addToken("editor");
    revoked.row.revoked_at = new Date(NOW - 1000);
    const expired = s.addToken("editor", new Date(NOW - 1000));
    for (const token of ["nope-nope-nope", revoked.token, expired.token, "pnl_unknown"]) {
      const r = await s.login({ token }, {}, `198.51.100.${Math.floor(Math.random() * 200) + 2}`);
      expect(r.statusCode).toBe(401);
      expect(r.json()).toEqual({ error: "unauthorized" });
      expect(r.headers["set-cookie"]).toBeUndefined();
    }
    expect((await s.login({ nope: 1 }, {}, "198.51.100.250")).statusCode).toBe(401);
    expect((await s.login({ token: 5 }, {}, "198.51.100.251")).statusCode).toBe(401);
    await s.stop();
  });

  it("refuses a form body (415), a foreign Origin (403) and a body over 1 KB", async () => {
    const s = setup();
    const form = await s.app.inject({ method: "POST", url: "/auth/token-login", headers: { host: "localhost:3000", "content-type": "application/x-www-form-urlencoded" }, payload: `token=${STATIC}` });
    expect(form.statusCode).toBe(415);
    expect(form.json()).toEqual({ error: "bad_request" });
    const cross = await s.login({ token: STATIC }, { origin: "https://evil.example" });
    expect(cross.statusCode).toBe(403);
    expect(cross.json()).toEqual({ error: "csrf" });
    expect(cross.headers["set-cookie"]).toBeUndefined();
    expect((await s.login({ token: "x".repeat(2000) })).statusCode).toBe(413);
    await s.stop();
  });

  it("takes the Host header as the origin without PUBLIC_URL, for the login and for a cookie write", async () => {
    const s = setup();
    const r = await s.login({ token: STATIC }, { origin: "http://localhost:3000" });
    expect(r.statusCode).toBe(204);
    const c = cookieOf(r.headers["set-cookie"]);
    const csrf = (await s.withCookie(c, "GET", "/api/v1/session")).json().csrf as string;
    const ok = await s.withCookie(c, "DELETE", "/api/v1/dashboards/none", { "x-paneloom-csrf": csrf, origin: "http://localhost:3000" });
    expect(ok.statusCode).not.toBe(403);
    const other = await s.withCookie(c, "DELETE", "/api/v1/dashboards/none", { "x-paneloom-csrf": csrf, origin: "http://localhost:4000" });
    expect(other.statusCode).toBe(403);
    expect((await s.withCookie(c, "DELETE", "/api/v1/dashboards/none")).json()).toEqual({ error: "csrf" });
    await s.stop();
  });

  it("stops guessing at the failure limit and compares nothing after it", async () => {
    const s = setup({ failures: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await s.login({ token: `wrong-${i}` })).statusCode);
    const locked = await s.login({ token: STATIC });
    expect(codes).toEqual([401, 401, 401, 429]);
    expect(locked.statusCode).toBe(429);
    expect(locked.headers["retry-after"]).toBeDefined();
    await s.stop();
  });

  it("shares the failure budget with bad bearers on /api/v1, and a success adds none", async () => {
    const s = setup({ failures: 3 });
    for (let i = 0; i < 2; i++) await s.login({ token: STATIC });
    for (let i = 0; i < 3; i++) await s.app.inject({ method: "GET", url: "/api/v1/session", remoteAddress: "198.51.100.1", headers: { host: "localhost:3000", authorization: `Bearer bad-${i}` } });
    expect((await s.login({ token: STATIC })).statusCode).toBe(429);
    await s.stop();
  });
});

describe("a token session follows its token", () => {
  it("acts as the API token, caps its life at the token's expiry and reads the live role", async () => {
    const s = setup();
    const t = s.addToken("editor", new Date(NOW + 600_000));
    const r = await s.login({ token: t.token });
    expect(r.statusCode).toBe(204);
    expect(String(r.headers["set-cookie"])).toContain("Max-Age=600");
    expect([...s.rows.values()][0]).toMatchObject({ personId: t.row.id, actorKind: "token", ttl: 600 });
    const c = cookieOf(r.headers["set-cookie"]);
    expect((await s.withCookie(c, "GET", "/api/v1/session")).json()).toMatchObject({ actor: { kind: "token", role: "editor", label: "ci" } });
    t.row.role = "viewer";
    const csrf = (await s.withCookie(c, "GET", "/api/v1/session")).json().csrf as string;
    const write = await s.withCookie(c, "DELETE", "/api/v1/dashboards/x", { "x-paneloom-csrf": csrf });
    expect(write.statusCode).toBe(403);
    expect(write.json()).toEqual({ error: "forbidden" });
    await s.stop();
  });

  it("ends at the next request when the token is revoked: 401 and the row is gone", async () => {
    const s = setup();
    const t = s.addToken("admin");
    const c = cookieOf((await s.login({ token: t.token })).headers["set-cookie"]);
    t.row.revoked_at = new Date(NOW);
    expect((await s.withCookie(c, "GET", "/api/v1/session")).statusCode).toBe(401);
    expect(s.rows.size).toBe(0);
    await s.stop();
  });

  it("ends a static session when AUTH_TOKEN changes, and refuses a row of another kind", async () => {
    const s = setup();
    const c = cookieOf((await s.login({ token: STATIC })).headers["set-cookie"]);
    const rotated = new TokenSessions({ publicUrl: undefined, sessionTtl: 28800, staticToken: "another-token-0123456789abcdef" }, KEY, { exists: async () => true, get: async (sid) => s.rows.get(sid), delete: async (sid) => void s.rows.delete(sid), insert: async () => undefined }, {} as pg.Pool, () => NOW);
    expect(await rotated.actorOfSession(c.split("=")[1]!)).toBeUndefined();
    expect(s.rows.size).toBe(0);
    const again = cookieOf((await s.login({ token: STATIC })).headers["set-cookie"]);
    [...s.rows.values()][0]!.actorKind = "user";
    expect((await s.withCookie(again, "GET", "/api/v1/session")).statusCode).toBe(401);
    await s.stop();
  });

  it("does not take a session cookie sealed for another purpose or by hand", async () => {
    const s = setup();
    for (const v of ["x", "s1.a.b", "s1.AAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"]) expect((await s.withCookie(`paneloom_session=${v}`, "GET", "/api/v1/session")).statusCode).toBe(401);
    await s.stop();
  });

  it("keeps bearers as before: no CSRF value, and a bad cookie does not fall through to the bearer", async () => {
    const s = setup();
    const t = s.addToken("admin");
    const bearer = await s.app.inject({ method: "DELETE", url: "/api/v1/dashboards/none", headers: { host: "localhost:3000", authorization: `Bearer ${STATIC}` } });
    expect(bearer.statusCode).not.toBe(403);
    expect(bearer.statusCode).not.toBe(401);
    const mixed = await s.withCookie("paneloom_session=junk", "GET", "/api/v1/session", { authorization: `Bearer ${t.token}` });
    expect(mixed.statusCode).toBe(401);
    await s.stop();
  });
});

describe("POST /auth/logout in token mode", () => {
  it("deletes the row, clears the cookie and answers 302 to /; GET is 404", async () => {
    const s = setup();
    const c = cookieOf((await s.login({ token: STATIC })).headers["set-cookie"]);
    const csrf = (await s.withCookie(c, "GET", "/api/v1/session")).json().csrf as string;
    expect((await s.withCookie(c, "POST", "/auth/logout")).statusCode).toBe(403);
    expect(s.rows.size).toBe(1);
    const out = await s.withCookie(c, "POST", "/auth/logout", { "x-paneloom-csrf": csrf });
    expect(out.statusCode).toBe(302);
    expect(out.headers.location).toBe("/");
    expect(String(out.headers["set-cookie"])).toMatch(/^paneloom_session=; Max-Age=0/);
    expect(s.rows.size).toBe(0);
    expect((await s.withCookie(c, "GET", "/auth/logout")).statusCode).toBe(404);
    await s.stop();
  });

  it("answers 5xx with no Set-Cookie when the delete fails, and the session still works", async () => {
    const s = setup();
    const c = cookieOf((await s.login({ token: STATIC })).headers["set-cookie"]);
    const csrf = (await s.withCookie(c, "GET", "/api/v1/session")).json().csrf as string;
    s.failDelete(true);
    const out = await s.withCookie(c, "POST", "/auth/logout", { "x-paneloom-csrf": csrf });
    expect(out.statusCode).toBe(500);
    expect(out.headers["set-cookie"]).toBeUndefined();
    s.failDelete(false);
    expect((await s.withCookie(c, "GET", "/api/v1/session")).statusCode).toBe(200);
    await s.stop();
  });
});

describe("the check for a hash is by the stored hash", () => {
  it("sha256 of the token is what is looked up", () => {
    const { token, hash } = newApiToken();
    expect(sha256hex(token)).toBe(hash);
  });
});

describe("a dead session cookie is cleared with the 401", () => {
  it("AUTH_TOKEN rotated: the first request clears the cookie and counts; the next one without it is a plain 401 that counts nothing", async () => {
    const s = setup({ failures: 2 });
    const c = cookieOf((await s.login({ token: STATIC })).headers["set-cookie"]);
    // a row of another kind makes the cookie dead, as a rotated AUTH_TOKEN does
    [...s.rows.values()][0]!.actorKind = "user";
    const first = await s.withCookie(c, "GET", "/api/v1/session");
    expect(first.statusCode).toBe(401);
    expect(String(first.headers["set-cookie"])).toMatch(/^paneloom_session=; Max-Age=0; Path=\//);
    for (let i = 0; i < 5; i++) {
      const next = await s.app.inject({ method: "GET", url: "/api/v1/session", remoteAddress: "198.51.100.1", headers: { host: "localhost:3000" } });
      expect(next.statusCode).toBe(401);
      expect(next.headers["set-cookie"]).toBeUndefined();
    }
    // one count only: a second dead cookie is still under the limit of 2
    expect((await s.withCookie(c, "GET", "/api/v1/session")).statusCode).toBe(401);
    expect((await s.withCookie("paneloom_session=junk", "GET", "/api/v1/session")).statusCode).toBe(429);
    await s.stop();
  });

  it("a 403 csrf keeps the cookie", async () => {
    const s = setup();
    const c = cookieOf((await s.login({ token: STATIC })).headers["set-cookie"]);
    const r = await s.withCookie(c, "DELETE", "/api/v1/dashboards/x");
    expect(r.statusCode).toBe(403);
    expect(r.headers["set-cookie"]).toBeUndefined();
    await s.stop();
  });
});
