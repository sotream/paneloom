import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { asCookie, base, expireIn, fresh, login, mint, sessionOf, sessionRows, type Any } from "./tester-token-session-support.js";

/*
 * Black-box tests of the change token-session-and-signout, written by the tester from the delta spec token-session (tasks 2.1).
 * it.fails until token-session-and-signout is merged: the cases that need the new route POST /auth/token-login.
 * Plain it: what main already does (oidc mode 404, bearer unchanged).
 * The cookie name is read from Set-Cookie, never assumed (security-hardening may rename it under https; these setups are http).
 */

let s: Service;
let srcId: string;
const csrfOf = async (cookie: string) => (await sessionOf(s, cookie)).body?.csrf as string;

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  srcId = (await s.api("POST", "/api/v1/sources", crmBody)).body.id;
}, 180_000);
afterAll(async () => {
  await s?.stop();
});

/** Runs fn against a throw-away service with extra env on the same database, and stops it. */
async function with2<T>(env: Record<string, string | undefined>, fn: (x: Service) => Promise<T>): Promise<T> {
  const x = await startService(env, { reset: false }).catch((e: unknown) => {
    expect.fail(`serve did not start with ${JSON.stringify(env)} in token mode: ${String(e).split("\n")[0]}`);
  });
  try {
    return await fn(x);
  } finally {
    await x.stop();
  }
}

describe("token sign-in starts a server session", () => {
  it.fails("a good AUTH_TOKEN: 204, a session cookie with the flags, and GET /session with it answers 200 with csrf", async () => {
    const l = await login(s, TOKEN);
    expect(l.status).toBe(204);
    expect(l.cookie, "a session cookie").toBeTruthy();
    expect(l.setCookie).toHaveLength(1);
    const set = l.setCookie[0]!;
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/SameSite=Lax/i);
    expect(set).toMatch(/Path=\/(;|$)/i);
    expect(set).toMatch(/Max-Age=\d+/i);
    expect(set, "plain http: no Secure").not.toMatch(/Secure/i);
    expect(l.cookie!.split("=")[1]).not.toContain(TOKEN);
    const me = await sessionOf(s, l.cookie);
    expect(me.status).toBe(200);
    expect(typeof me.body.csrf).toBe("string");
    expect(me.body.csrf.length).toBeGreaterThan(0);
  });

  it.fails("a good API token signs in too, with the same role it has as a bearer", async () => {
    const t = await mint(s, "viewer");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    const me = await sessionOf(s, l.cookie);
    expect(me.status).toBe(200);
    expect(me.body.actor).toMatchObject({ kind: "token", role: "viewer" });
  });

  it.fails("a wrong, a revoked and an expired token: 401 {error:unauthorized}, no Set-Cookie, one body for every cause", async () => {
    const revoked = await mint(s, "editor");
    expect((await s.api("DELETE", `/api/v1/tokens/${revoked.id}`)).status).toBe(204);
    const expired = await mint(s, "editor");
    await withClient((c) => c.query("UPDATE api_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1", [expired.id]));
    const bodies: string[] = [];
    for (const t of [fresh("wrong"), revoked.token, expired.token, ""]) {
      const l = await login(s, t);
      expect(l.status, t.slice(0, 8)).toBe(401);
      expect(l.body).toEqual({ error: "unauthorized" });
      expect(l.setCookie).toEqual([]);
      bodies.push(JSON.stringify(l.body));
    }
    expect(new Set(bodies).size).toBe(1);
  });

  it("oidc mode: POST /auth/token-login answers 404", async () => {
    const issuer: FakeIssuer = await startFakeIssuer();
    try {
      await with2({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}" }, async (o) => {
        const l = await login(o, TOKEN);
        expect(l.status).toBe(404);
        expect(l.setCookie).toEqual([]);
      });
    } finally {
      await issuer.close();
    }
  }, 120_000);
});

describe("the login call is not cross-site", () => {
  it.fails("a form body, a multipart body and text/plain: 415 bad_request, no cookie, even with the right token", async () => {
    for (const ct of ["application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "text/plain"]) {
      const l = await login(s, TOKEN, { headers: { "content-type": ct }, raw: `token=${TOKEN}` });
      expect(l.status, ct).toBe(415);
      expect(l.body).toEqual({ error: "bad_request" });
      expect(l.setCookie).toEqual([]);
    }
  });

  it.fails("a foreign Origin: 403 csrf, no cookie, and the right token is not even compared", async () => {
    const l = await login(s, TOKEN, { headers: { origin: "https://evil.example" } });
    expect(l.status).toBe(403);
    expect(l.body).toEqual({ error: "csrf" });
    expect(l.setCookie).toEqual([]);
    const l2 = await login(s, fresh("wrong"), { headers: { origin: "https://evil.example" } });
    expect(l2.status, "a wrong token with a foreign Origin is also csrf, not unauthorized").toBe(403);
  });

  it.fails("PUBLIC_URL unset, Host = Origin host: the login and a later cookie write with the CSRF value are accepted", async () => {
    const t = await mint(s, "editor");
    const origin = base(s);
    const l = await login(s, t.token, { headers: { origin } });
    expect(l.status).toBe(204);
    const csrf = await csrfOf(l.cookie!);
    const w = await asCookie(s, l.cookie!, csrf, "POST", "/api/v1/generate", { sourceId: srcId, request: fresh("o") }, { origin });
    expect(w.status, JSON.stringify(w.body)).not.toBe(403);
    expect(w.status).toBeLessThan(300);
  });

  it.fails("PUBLIC_URL set: Origin equal to it is accepted, another origin is 403 csrf", async () => {
    await with2({ PUBLIC_URL: "http://127.0.0.1:{port}" }, async (p) => {
      const ok = await login(p, TOKEN, { headers: { origin: base(p) } });
      expect(ok.status).toBe(204);
      const bad = await login(p, TOKEN, { headers: { origin: "http://127.0.0.1:1" } });
      expect(bad.status).toBe(403);
      expect(bad.body).toEqual({ error: "csrf" });
    });
  }, 120_000);
});

describe("failed logins share the failure window", () => {
  it.fails("RATE_LIMIT_AUTH_FAILURES=3: three wrong tokens are 401, the fourth and then the right one are 429 with retry-after", async () => {
    await with2({ RATE_LIMIT_AUTH_FAILURES: "3" }, async (l3) => {
      const seen: number[] = [];
      for (let i = 0; i < 4; i++) seen.push((await login(l3, fresh("wrong"))).status);
      const right = await login(l3, TOKEN);
      seen.push(right.status);
      expect(seen).toEqual([401, 401, 401, 429, 429]);
      expect(right.body).toEqual({ error: "rate_limited" });
      expect(Number(right.res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
      expect(right.setCookie).toEqual([]);
    });
  }, 120_000);

  it.fails("a success adds no count: many good logins, then the limit still allows its three wrong tokens", async () => {
    await with2({ RATE_LIMIT_AUTH_FAILURES: "3" }, async (l3) => {
      for (let i = 0; i < 6; i++) expect((await login(l3, TOKEN)).status).toBe(204);
      for (let i = 0; i < 3; i++) expect((await login(l3, fresh("wrong"))).status).toBe(401);
      expect((await login(l3, fresh("wrong"))).status).toBe(429);
    });
  }, 120_000);

  it.fails("one budget: three wrong bearer tokens on /api/v1, then the login from the same address is 429", async () => {
    await with2({ RATE_LIMIT_AUTH_FAILURES: "3" }, async (l3) => {
      for (let i = 0; i < 3; i++) expect((await l3.api("GET", "/api/v1/session", undefined, { token: fresh("wrong") })).status).toBe(401);
      const l = await login(l3, TOKEN);
      expect(l.status).toBe(429);
      expect(l.body).toEqual({ error: "rate_limited" });
    });
  }, 120_000);

  it.fails("a bad session cookie is 401 and counts in the window (token mode)", async () => {
    await with2({ RATE_LIMIT_AUTH_FAILURES: "3" }, async (l3) => {
      const good = await login(l3, TOKEN);
      expect(good.status).toBe(204);
      const bad = `${good.name}=${fresh("garbage")}`;
      for (let i = 0; i < 3; i++) expect((await sessionOf(l3, bad)).status).toBe(401);
      expect((await sessionOf(l3, bad)).status).toBe(429);
    });
  }, 120_000);
});

describe("a token session is a row that follows its token", () => {
  it.fails("the row: person_id the actor id, actor_kind static or token, no token in the cookie; one expiry of at most SESSION_TTL", async () => {
    const st = await login(s, TOKEN);
    expect(st.status).toBe(204);
    const staticRows = await sessionRows("static");
    expect(staticRows.length).toBeGreaterThan(0);
    expect(staticRows.every((r) => r.actor_kind === "static")).toBe(true);
    const t = await mint(s, "viewer");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    const rows = await sessionRows(t.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.actor_kind).toBe("token");
    expect(l.cookie).not.toContain(t.token);
  });

  it.fails("an API token that expires in 600 s with SESSION_TTL=28800: the row expires in 600 s at most and Max-Age is not above 600", async () => {
    await with2({ SESSION_TTL: "28800" }, async (x) => {
      const t = await mint(x, "viewer");
      await expireIn(t.id, 600);
      const l = await login(x, t.token);
      expect(l.status).toBe(204);
      const age = Number(/Max-Age=(\d+)/i.exec(l.setCookie[0]!)?.[1]);
      expect(age).toBeGreaterThan(0);
      expect(age).toBeLessThanOrEqual(600);
      const rows = await sessionRows(t.id);
      expect(rows).toHaveLength(1);
      expect(new Date(rows[0]!.expires_at).getTime() - Date.now()).toBeLessThanOrEqual(601_000);
    });
  }, 120_000);

  it.fails("cookie requests act as the same actor as the bearer: the runs record the same actor id, kind and label", async () => {
    const t = await mint(s, "editor");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    const csrf = await csrfOf(l.cookie!);
    const viaBearer = fresh("by-bearer");
    const viaCookie = fresh("by-cookie");
    expect((await s.api("POST", "/api/v1/generate", { sourceId: srcId, request: viaBearer }, { token: t.token })).status).toBeLessThan(300);
    expect((await asCookie(s, l.cookie!, csrf, "POST", "/api/v1/generate", { sourceId: srcId, request: viaCookie })).status).toBeLessThan(300);
    const runs = (await s.api("GET", "/api/v1/runs?kind=generate&limit=100")).body.runs as { text: string; actor: Any }[];
    const a = runs.find((r) => r.text === viaBearer)!.actor;
    const b = runs.find((r) => r.text === viaCookie)!.actor;
    expect(b).toEqual(a);
    expect(a.kind).toBe("token");
  });
});

describe("a token session ends with its token", () => {
  it.fails("revoke: the next cookie request is 401 and the row is gone", async () => {
    const t = await mint(s, "viewer");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    expect((await sessionOf(s, l.cookie)).status).toBe(200);
    expect((await s.api("DELETE", `/api/v1/tokens/${t.id}`)).status).toBe(204);
    expect((await sessionOf(s, l.cookie)).status).toBe(401);
    expect(await sessionRows(t.id)).toEqual([]);
  });

  it.fails("expiry of the token ends the session at the next cookie request", async () => {
    const t = await mint(s, "viewer");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    await withClient((c) => c.query("UPDATE api_tokens SET expires_at = now() - interval '1 second' WHERE id = $1", [t.id]));
    expect((await sessionOf(s, l.cookie)).status).toBe(401);
    expect(await sessionRows(t.id)).toEqual([]);
  });

  it.fails("a deleted token row ends the session", async () => {
    const t = await mint(s, "viewer");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    await withClient((c) => c.query("DELETE FROM api_tokens WHERE id = $1", [t.id]));
    expect((await sessionOf(s, l.cookie)).status).toBe(401);
  });

  it.fails("the role is live: lowering the token's role to viewer makes a write with the cookie 403 forbidden", async () => {
    const t = await mint(s, "editor");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    const csrf = await csrfOf(l.cookie!);
    const before = await asCookie(s, l.cookie!, csrf, "POST", "/api/v1/generate", { sourceId: srcId, request: fresh("r") });
    expect(before.status).toBeLessThan(300);
    await withClient((c) => c.query("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [t.id]));
    const after = await asCookie(s, l.cookie!, csrf, "POST", "/api/v1/generate", { sourceId: srcId, request: fresh("r") });
    expect(after.status).toBe(403);
    expect(after.body).toEqual({ error: "forbidden" });
  });

  it.fails("AUTH_TOKEN rotated: the old static cookie is 401 on a service started with another AUTH_TOKEN", async () => {
    const l = await login(s, TOKEN);
    expect(l.status).toBe(204);
    expect((await sessionOf(s, l.cookie)).status).toBe(200);
    await with2({ AUTH_TOKEN: fresh("rotated-token-0123456789") }, async (r) => {
      expect((await sessionOf(r, l.cookie)).status).toBe(401);
    });
  }, 120_000);
});

describe("session settings in token mode", () => {
  it.fails("SESSION_TTL=600 starts in token mode and a sign-in has Max-Age=600", async () => {
    await with2({ SESSION_TTL: "600" }, async (x) => {
      const l = await login(x, TOKEN);
      expect(l.status).toBe(204);
      expect(l.setCookie[0]).toMatch(/Max-Age=600(;|$)/i);
    });
  }, 120_000);

  it("a bearer API token with no cookie and no CSRF header: the role check decides, as before", async () => {
    const viewer = await mint(s, "viewer");
    const editor = await mint(s, "editor");
    expect((await s.api("DELETE", `/api/v1/tokens/${viewer.id}`, undefined, { token: viewer.token })).status).toBe(403);
    expect((await s.api("POST", "/api/v1/generate", { sourceId: srcId, request: fresh("b") }, { token: viewer.token })).status).toBe(403);
    expect((await s.api("POST", "/api/v1/generate", { sourceId: srcId, request: fresh("b") }, { token: editor.token })).status).toBeLessThan(300);
    expect((await s.api("GET", "/api/v1/session", undefined, { token: editor.token })).status).toBe(200);
  });

  it.fails("a cookie write with no x-paneloom-csrf: 403 csrf; with the right value it passes", async () => {
    const t = await mint(s, "editor");
    const l = await login(s, t.token);
    expect(l.status).toBe(204);
    const csrf = await csrfOf(l.cookie!);
    const refused = await asCookie(s, l.cookie!, undefined, "POST", "/api/v1/generate", { sourceId: srcId, request: fresh("c") });
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ error: "csrf" });
    const wrong = await asCookie(s, l.cookie!, `${csrf}x`, "POST", "/api/v1/generate", { sourceId: srcId, request: fresh("c") });
    expect(wrong.status).toBe(403);
    const ok = await asCookie(s, l.cookie!, csrf, "POST", "/api/v1/generate", { sourceId: srcId, request: fresh("c") });
    expect(ok.status).toBeLessThan(300);
  });

  it("the static token as a bearer still works with no cookie and no CSRF value", async () => {
    expect((await s.api("GET", "/api/v1/session")).status).toBe(200);
    expect((await s.api("POST", "/api/v1/generate", { sourceId: srcId, request: fresh("s") })).status).toBeLessThan(300);
  });
});
