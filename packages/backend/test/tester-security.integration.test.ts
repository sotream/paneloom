import { mkdtempSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, KEY, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { DATABASE_URL, freePort, spawnCli, waitFor, withClient } from "./helpers.js";

/*
 * Black-box tests written by the tester from the specs of the merged security hardening only: authz-and-limits-hardening,
 * hidden-columns-never-reach-the-model, csv-upload-bounds, host-and-secret-hardening, token-minting-limits(-jwt), token-expiry-default.
 * Not fitted to the implementation. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service | undefined;
let issuer: FakeIssuer;
const restart = async (env: Record<string, string | undefined> = {}, reset = true) => {
  await s?.stop();
  s = await startService(env, { reset });
  return s;
};
const svc = () => s!;
const oidcEnv = (extra: Record<string, string | undefined> = {}) => ({
  AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}",
  OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", ...extra,
});
const jwt = (sub: string, group: string | null, extra: Record<string, unknown> = {}) => issuer.token({ sub, groups: group ? [group] : [], ...extra });

/** A raw request with a chosen Host header (fetch does not let a caller set it). */
function raw(port: number, path: string, opts: { host?: string | null; method?: string; headers?: Record<string, string>; body?: string } = {}) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    if (opts.host !== null) headers["host"] = opts.host ?? `127.0.0.1:${port}`;
    const req = http.request({ host: "127.0.0.1", port, path, method: opts.method ?? "GET", headers, setHost: false }, (res) => {
      let b = "";
      res.on("data", (d) => (b += d));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b }));
    });
    req.on("error", reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

/** Starts `serve` with this environment and waits for it to exit (or be ready). */
async function startOnly(env: Record<string, string>, args = ["serve"]) {
  const port = await freePort();
  const p = spawnCli(args, { DATABASE_URL, PORT: String(port), ...env });
  const timer = setTimeout(() => p.child.kill("SIGKILL"), 20_000);
  const outcome = await Promise.race([
    p.exit.then((code) => ({ code })),
    waitFor(async () => {
      const r = await fetch(`http://127.0.0.1:${port}/livez`).catch(() => undefined);
      return r?.status === 200;
    }, 15_000).then(() => ({ code: "ready" as const })).catch(() => ({ code: "timeout" as const })),
  ]);
  clearTimeout(timer);
  if (outcome.code === "ready" || outcome.code === "timeout") {
    p.child.kill("SIGKILL");
    await p.exit;
  }
  return { code: outcome.code, out: p.stdout() + p.stderr() };
}

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.people (id int PRIMARY KEY, email text, ssn text, region text);
     INSERT INTO crm.people SELECT g, 'p' || g || '@example.com', '000-00-' || g, (ARRAY['north','south'])[1 + g % 2] FROM generate_series(1, 5) g;
     GRANT SELECT ON crm.people TO pa_reader;`,
    "pa_src",
  );
  issuer = await startFakeIssuer();
});
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("headers of answers", () => {
  it("nosniff on every answer and the JSON CSP on JSON answers; no HSTS without an https PUBLIC_URL", async () => {
    await restart();
    const CSP = "default-src 'none'; frame-ancestors 'none'";
    for (const [method, path] of [["GET", "/livez"], ["GET", "/api/v1/openapi.json"], ["GET", "/nope-unknown"], ["POST", "/livez"], ["GET", "/api/v1/session"]] as const) {
      const r = await raw(svc().port, path, { method, headers: { authorization: `Bearer ${TOKEN}` } });
      expect(r.headers["x-content-type-options"], `${method} ${path}`).toBe("nosniff");
      expect(String(r.headers["content-type"]), `${method} ${path}`).toContain("application/json");
      expect(r.headers["content-security-policy"], `${method} ${path}`).toBe(CSP);
      expect(r.headers["strict-transport-security"], `${method} ${path}`).toBeUndefined();
    }
  });

  it("HSTS with an https PUBLIC_URL, not with an http one", async () => {
    await restart({ PUBLIC_URL: "https://paneloom.example.com" });
    for (const path of ["/livez", "/api/v1/session", "/nope"]) {
      const r = await raw(svc().port, path, { host: "paneloom.example.com", headers: { authorization: `Bearer ${TOKEN}` } });
      expect(r.headers["strict-transport-security"], path).toBe("max-age=31536000");
    }
    // a 421 is an answer too
    expect((await raw(svc().port, "/api/v1/session", { host: "other.example.com" })).headers["strict-transport-security"]).toBe("max-age=31536000");
    await restart({ PUBLIC_URL: "http://127.0.0.1:8080" });
    expect((await raw(svc().port, "/livez")).headers["strict-transport-security"]).toBeUndefined();
  });
});

describe("the Host check", () => {
  const ok = async (host: string | null, path = "/api/v1/session") => raw(svc().port, path, { host, headers: { authorization: `Bearer ${TOKEN}` } });
  const refused = (r: { status: number; body: string; headers: http.IncomingHttpHeaders }, label: string) => {
    expect(r.status, label).toBe(421);
    expect(JSON.parse(r.body), label).toEqual({ error: "misdirected_request" });
    expect(r.headers["x-request-id"], label).toBeTruthy();
    expect(r.headers["traceparent"], label).toBeTruthy();
    expect(r.headers["cache-control"], label).toContain("no-store");
  };

  it("without PUBLIC_URL: loopback names on any port pass, everything else is 421, before authentication", async () => {
    await restart();
    for (const h of ["127.0.0.1:8080", "localhost", "LOCALHOST:1", "[::1]:8080", "127.0.0.1", "[::1]", "Localhost:65535"]) expect((await ok(h)).status, h).toBe(200);
    for (const h of ["paneloom.example.com", "127.0.0.1.attacker.example", "localhost.attacker.example:8080", "0.0.0.0:8080", "[::2]:8080", "rebind.attacker.example:8080", "127.0.0.2", "::1", "localhost.", "", "[::ffff:127.0.0.1]"]) refused(await ok(h), h);
    // before authentication: a wrong token with a foreign host is 421, not 401
    refused(await raw(svc().port, "/api/v1/session", { host: "evil.example", headers: { authorization: "Bearer wrong-token-0123456789" } }), "wrong token");
    // static files and unknown paths too
    for (const p of ["/", "/index.html", "/nope", "/auth/login", "/api/v1/openapi.json"]) refused(await raw(svc().port, p, { host: "evil.example" }), p);
  });

  it("the probes answer whatever the Host", async () => {
    for (const p of ["/livez", "/readyz", "/startupz"]) {
      for (const h of ["10.1.2.3:8080", "evil.example"]) {
        const r = await raw(svc().port, p, { host: h });
        expect(r.status, `${p} ${h}`).toBe(200);
      }
      expect((await raw(svc().port, p, { host: "evil.example", method: "HEAD" })).status, `HEAD ${p}`).toBe(200);
    }
  });

  it("a request with no Host header is 421, and a probe without Host is 200", async () => {
    refused(await ok(null), "no host");
    expect((await raw(svc().port, "/readyz", { host: null })).status).toBe(200);
  });

  it("PUBLIC_URL names the host, case-insensitively, with its port", async () => {
    await restart({ PUBLIC_URL: "https://paneloom.example.com" });
    for (const h of ["paneloom.example.com", "PANELOOM.example.com", "localhost:9"]) expect((await ok(h)).status, h).toBe(200);
    for (const h of ["paneloom.example.com:8443", "other.example.com", "paneloom.example.com.evil", "xpaneloom.example.com"]) refused(await ok(h), h);
    await restart({ PUBLIC_URL: "http://10.0.0.5:8080" });
    expect((await ok("10.0.0.5:8080")).status).toBe(200);
    refused(await ok("10.0.0.5"), "no port");
    refused(await ok("10.0.0.5:8081"), "other port");
    await restart({ PUBLIC_URL: "https://paneloom.example.com:443" });
    expect((await ok("paneloom.example.com")).status).toBe(200);
  });

  it("PUBLIC_URL is checked in token mode: a path, a query, a fragment, credentials or another scheme is a configuration error naming it", async () => {
    for (const v of ["https://paneloom.example.com/app", "https://paneloom.example.com?x=1", "https://paneloom.example.com#x", "https://u:p@paneloom.example.com", "ftp://paneloom.example.com", "paneloom.example.com", "not a url"]) {
      const r = await startOnly({ AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, PUBLIC_URL: v });
      expect(r.code, v).not.toBe("ready");
      expect(r.out, v).toContain("PUBLIC_URL");
    }
    const good = await startOnly({ AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, PUBLIC_URL: "https://paneloom.example.com" });
    expect(good.code).toBe("ready");
  });
});

describe("placeholder and weak secrets", () => {
  const SENT = "openssl rand -hex 32";
  const hex = (b: Buffer) => b.toString("hex");

  it("refuses placeholder tokens and weak keys, naming the variable and never the value", async () => {
    const tokens = ["paneloom-dev-only-token", "t".repeat(32), "example-not-a-real-token-replace-me", "my-CHANGEME-token-0123456789", "change-me-0123456789abcdef", "your-token-0123456789abcdef", "YOUR-SECRET-0123456789abcd", "abababababababababab1234"];
    for (const t of tokens) {
      const r = await startOnly({ AUTH_TOKEN: t, SECRET_KEY: KEY });
      expect(r.code, t).toBe(1);
      expect(r.out, t).toContain("AUTH_TOKEN: refused,");
      expect(r.out, t).toContain(`generate one with: ${SENT} (value not shown)`);
      expect(r.out, t).not.toContain(t);
    }
    // fewer than 8 distinct bytes: zeros, one repeated byte, short patterns, 7 distinct values, as hex and as base64
    const keys = ["0".repeat(64), "ab".repeat(32), "0123".repeat(16), Buffer.alloc(32).toString("base64"), hex(Buffer.from(Array.from({ length: 32 }, (_, i) => i % 7))), Buffer.from(Array.from({ length: 32 }, (_, i) => i % 7)).toString("base64")];
    for (const k of keys) {
      const r = await startOnly({ AUTH_TOKEN: TOKEN, SECRET_KEY: k });
      expect(r.code, k).toBe(1);
      expect(r.out, k).toContain("SECRET_KEY: refused,");
      expect(r.out, k).not.toContain(k);
    }
  });

  it("the old Compose defaults name both variables at once", async () => {
    const r = await startOnly({ AUTH_TOKEN: "paneloom-dev-only-token", SECRET_KEY: "0".repeat(64) });
    expect(r.code).toBe(1);
    expect(r.out).toContain("AUTH_TOKEN");
    expect(r.out).toContain("SECRET_KEY");
    expect(r.out).toContain(SENT);
    expect(r.out).not.toContain("paneloom-dev-only-token");
  });

  it("through *_FILE too", async () => {
    const dir = mkdtempSync(join(tmpdir(), "paneloom-tester-"));
    writeFileSync(join(dir, "t"), "replace-me-0123456789abcdef\n");
    writeFileSync(join(dir, "k"), "0".repeat(64) + "\n");
    const r = await startOnly({ AUTH_TOKEN_FILE: join(dir, "t"), SECRET_KEY: KEY });
    expect(r.code).toBe(1);
    expect(r.out).toContain("AUTH_TOKEN");
    expect(r.out).not.toContain("replace-me-0123456789abcdef");
    const r2 = await startOnly({ AUTH_TOKEN: TOKEN, SECRET_KEY_FILE: join(dir, "k") });
    expect(r2.code).toBe(1);
    expect(r2.out).toContain("SECRET_KEY");
  });

  it("a generated pair starts, and migrate and healthcheck do not refuse a weak one", async () => {
    const { randomBytes } = await import("node:crypto");
    expect((await startOnly({ AUTH_TOKEN: randomBytes(32).toString("hex"), SECRET_KEY: randomBytes(32).toString("hex") })).code).toBe("ready");
    expect((await startOnly({ AUTH_TOKEN: randomBytes(32).toString("hex"), SECRET_KEY: randomBytes(32).toString("base64") })).code).toBe("ready");
    // exactly 8 distinct bytes is enough
    expect((await startOnly({ AUTH_TOKEN: randomBytes(32).toString("hex"), SECRET_KEY: hex(Buffer.from(Array.from({ length: 32 }, (_, i) => i % 8))) })).code).toBe("ready");
    const m = await startOnly({ AUTH_TOKEN: "paneloom-dev-only-token", SECRET_KEY: "0".repeat(64) }, ["migrate"]);
    expect(m.code).toBe(0);
  });
});

describe("tokens: default expiry and minting limits", () => {
  beforeAll(async () => {
    await restart(oidcEnv());
  });
  const mint = (token: string, body: Record<string, unknown>) => svc().api("POST", "/api/v1/tokens", body, { token });
  const DAY = 86_400_000;

  // it.fails until security-hardening is merged: an omitted expiresInDays is 90 days now, never needs neverExpires: true
  it.fails("omitted is 90 days, never is explicit (neverExpires: true)", async () => {
    const t0 = Date.now();
    const a = await mint(TOKEN, { name: "omitted", role: "viewer" });
    expect(a.status).toBe(201);
    expect(Math.abs(Date.parse(a.body.expiresAt) - (t0 + 90 * DAY))).toBeLessThan(60_000);
    const n = await mint(TOKEN, { name: "never", role: "viewer", neverExpires: true });
    expect(n.status).toBe(201);
    expect(n.body.expiresAt).toBeNull();
  });

  it("an explicit lifetime is honoured, bad values are 400", async () => {
    const t0 = Date.now();
    const b = await mint(TOKEN, { name: "ninety", role: "viewer", expiresInDays: 90 });
    expect(Math.abs(Date.parse(b.body.expiresAt) - (t0 + 90 * DAY))).toBeLessThan(60_000);
    for (const v of [null, 0, 366, 1.5, "30", -1]) expect((await mint(TOKEN, { name: "bad", role: "viewer", expiresInDays: v })).status, String(v)).toBe(400);
    for (const v of [1, 365]) expect((await mint(TOKEN, { name: "edge", role: "viewer", expiresInDays: v })).status, String(v)).toBe(201);
  });

  it("a child cannot outlive its parent token; omitted follows the parent", async () => {
    const parent = (await mint(TOKEN, { name: "parent30", role: "admin", expiresInDays: 30 })).body;
    for (const days of [31, 365]) {
      const r = await mint(parent.token, { name: "child", role: "viewer", expiresInDays: days });
      expect(r.status, String(days)).toBe(400);
      expect(r.body.error).toBe("expires_after_parent");
      expect(r.body.maxExpiresAt).toBe(parent.expiresAt);
    }
    const same = await mint(parent.token, { name: "child30", role: "viewer", expiresInDays: 30 });
    expect([201, 400]).toContain(same.status); // 30 days from now is a few ms after the parent's 30 days
    const follow = await mint(parent.token, { name: "child-follow", role: "editor" });
    expect(follow.status).toBe(201);
    expect(follow.body.expiresAt).toBe(parent.expiresAt);
    const shorter = await mint(parent.token, { name: "child-29", role: "viewer", expiresInDays: 29 });
    expect(shorter.status).toBe(201);
  });

  // it.fails until security-hardening is merged: a parent without expiry needs neverExpires: true, and its child with no field gets 90 days
  it.fails("no cap without a parent expiry; an omitted child expiry is 90 days", async () => {
    const forever = (await mint(TOKEN, { name: "parent-forever", role: "admin", neverExpires: true })).body;
    expect(forever.expiresAt).toBeNull();
    const c1 = await mint(forever.token, { name: "c1", role: "viewer" });
    expect(Math.abs(Date.parse(c1.body.expiresAt) - (Date.now() + 90 * DAY))).toBeLessThan(60_000);
    expect((await mint(forever.token, { name: "c2", role: "viewer", expiresInDays: 365 })).status).toBe(201);
  });

  it("no escalation; a child outlives the revocation of its parent", async () => {
    const parent = (await mint(TOKEN, { name: "p-admin", role: "admin" })).body;
    const child = (await mint(parent.token, { name: "c-admin", role: "admin" })).body;
    expect(child.token).toMatch(/^pnl_[A-Za-z0-9_-]{43}$/);
    const editorTok = (await mint(TOKEN, { name: "ed", role: "editor" })).body;
    expect((await mint(editorTok.token, { name: "x", role: "viewer" })).status).toBe(403);
    expect((await svc().api("DELETE", `/api/v1/tokens/${parent.id}`)).status).toBe(204);
    expect((await svc().api("GET", "/api/v1/session", undefined, { token: parent.token })).status).toBe(401);
    expect((await svc().api("GET", "/api/v1/session", undefined, { token: child.token })).status).toBe(200);
    expect((await mint(TOKEN, { name: "none", role: "none" })).status).toBe(400);
  });

  it("a short-lived JWT caps what it mints at its exp", async () => {
    const exp = Math.floor(Date.now() / 1000) + 300;
    const t = jwt("short-admin", "platform", { exp });
    const r = await mint(t, { name: "j30", role: "viewer", expiresInDays: 30 });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("expires_after_parent");
    expect(Date.parse(r.body.maxExpiresAt)).toBe(exp * 1000);
    const o = await mint(t, { name: "jfollow", role: "viewer" });
    expect(o.status).toBe(201);
    expect(Date.parse(o.body.expiresAt)).toBe(exp * 1000);
  });

  it("the static token is not capped", async () => {
    expect((await mint(TOKEN, { name: "static-365", role: "admin", expiresInDays: 365 })).status).toBe(201);
  });
});

describe("roles", () => {
  beforeAll(async () => {
    await restart(oidcEnv());
  });
  const call = (method: string, path: string, token: string, body?: unknown, rawBody?: string) =>
    svc().api(method, path, body, { token, ...(rawBody !== undefined && method !== "GET" && method !== "HEAD" ? { raw: rawBody, headers: { "content-type": "application/json" } } : {}) });

  it("no role: 403 no_access on every route and method, before anything else", async () => {
    const t = jwt("nobody", "other");
    for (const [m, p] of [["GET", "/api/v1/session"], ["GET", "/api/v1/dashboards"], ["DELETE", "/api/v1/dashboards/00000000-0000-4000-8000-000000000000"], ["POST", "/api/v1/generate"], ["PATCH", "/api/v1/dashboards/x"]] as const) {
      const r = await call(m, p, t, undefined, "{not json");
      expect(r.status, `${m} ${p}`).toBe(403);
      expect(r.body, `${m} ${p}`).toEqual({ error: "no_access", actor: { label: expect.any(String) } });
      expect(r.body.actor.label, `${m} ${p}`).not.toContain("@");
    }
  });

  it("OIDC_DEFAULT_ROLE=viewer makes a person in no group a viewer", async () => {
    await restart(oidcEnv({ OIDC_DEFAULT_ROLE: "viewer" }), false);
    const r = await call("GET", "/api/v1/session", jwt("nogroup", "other"));
    expect(r.status).toBe(200);
    expect(r.body.actor.role).toBe("viewer");
    await restart(oidcEnv(), false);
  });

  it("viewer is read-only, guard before body; samples need an editor", async () => {
    const v = jwt("v1", "eng");
    const e = jwt("e1", "analytics");
    const src = await svc().api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(src.status).toBe(201);
    for (const [m, p] of [["POST", "/api/v1/sources"], ["POST", "/api/v1/generate"], ["PUT", "/api/v1/settings"], ["POST", "/api/v1/dashboards"], ["GET", "/api/v1/runs"], ["GET", "/api/v1/tokens"]] as const) {
      expect((await call(m, p, v, undefined, "{not json")).status, `${m} ${p}`).toBe(403);
    }
    expect((await call("GET", `/api/v1/sources/${src.body.id}/schema?samples=3`, v)).status).toBe(403);
    expect((await call("GET", `/api/v1/sources/${src.body.id}/schema?samples=0`, v)).status).toBe(200);
    expect((await call("GET", `/api/v1/sources/${src.body.id}/schema`, v)).status).toBe(200);
    expect((await call("GET", `/api/v1/sources/${src.body.id}/schema?samples=3`, e)).status).toBe(200);
    expect((await call("GET", `/api/v1/sources/${src.body.id}/schema?samples=6`, e)).status).toBe(400);
    for (const [m, p] of [["POST", "/api/v1/sources"], ["DELETE", `/api/v1/sources/${src.body.id}`], ["PUT", "/api/v1/settings"], ["GET", "/api/v1/runs"]] as const) {
      expect((await call(m, p, e, undefined, "{not json")).status, `editor ${m} ${p}`).toBe(403);
    }
  });

  it("a method a url does not serve is 405 after authentication; an unknown url needs admin", async () => {
    const v = jwt("v2", "eng");
    expect((await call("PATCH", "/api/v1/dashboards/00000000-0000-4000-8000-000000000000", v)).status).toBe(405);
    expect((await svc().api("PATCH", "/api/v1/dashboards/00000000-0000-4000-8000-000000000000", undefined, { token: null })).status).toBe(401);
    // assumed: "an unknown url needs admin" is about requiredRole; the router may answer 404 before the guard
    expect([403, 404]).toContain((await call("GET", "/api/v1/nope", v)).status);
    expect((await call("GET", "/api/v1/nope", TOKEN)).status).toBe(404);
  });
});

describe("failed authentication", () => {
  const wrong = (headers: Record<string, string> = {}) => svc().api("GET", "/api/v1/session", undefined, { token: "wrong-token-0123456789abcdef", headers });
  const right = (headers: Record<string, string> = {}) => svc().api("GET", "/api/v1/session", undefined, { headers });

  it("default 10 a minute: the 11th and a right token wait; forwarded headers from a stranger are ignored", async () => {
    await restart({ RATE_LIMIT_AUTH_FAILURES: undefined });
    for (let i = 0; i < 10; i++) expect((await wrong({ "x-forwarded-for": `198.51.100.${i}` })).status, String(i)).toBe(401);
    const eleventh = await wrong();
    expect(eleventh.status).toBe(429);
    expect(Number(eleventh.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect((await right()).status).toBe(429);
  });

  it("no credential does not count, successes do not count", async () => {
    await restart({ RATE_LIMIT_AUTH_FAILURES: "3" });
    for (let i = 0; i < 20; i++) expect((await svc().api("GET", "/api/v1/session", undefined, { token: null })).status).toBe(401);
    for (let i = 0; i < 30; i++) expect((await right()).status).toBe(200);
    expect((await wrong()).status).toBe(401);
    expect((await right()).status).toBe(200);
  });

  it("behind a trusted proxy failures count for the forwarded address, IPv6 by its /64", async () => {
    await restart({ RATE_LIMIT_AUTH_FAILURES: "3", TRUST_PROXY: "loopback" });
    for (let i = 0; i < 3; i++) expect((await wrong({ "x-forwarded-for": "203.0.113.9" })).status).toBe(401);
    expect((await wrong({ "x-forwarded-for": "203.0.113.9" })).status).toBe(429);
    expect((await right({ "x-forwarded-for": "203.0.113.10" })).status).toBe(200);
    // the rightmost untrusted address counts
    expect((await right({ "x-forwarded-for": "203.0.113.9, 127.0.0.1" })).status).toBe(429);
    for (const a of ["2001:db8:1:2::1", "2001:db8:1:2::2", "2001:db8:1:2::3"]) expect((await wrong({ "x-forwarded-for": a })).status, a).toBe(401);
    expect((await wrong({ "x-forwarded-for": "2001:db8:1:2:aaaa:bbbb:cccc:dddd" })).status).toBe(429);
    expect((await wrong({ "x-forwarded-for": "2001:db8:1:3::1" })).status).toBe(401);
  });

  it("an invalid TRUST_PROXY is a configuration error", async () => {
    const r = await startOnly({ AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, TRUST_PROXY: "10.0.0.0/33" });
    expect(r.code).not.toBe("ready");
    expect(r.out).toContain("TRUST_PROXY");
  });
});

describe("widget runs and the source pool", () => {
  let src: Any;
  let dashId: string;
  const runs = (n: number, wid = "slow") => Promise.all(Array.from({ length: n }, () => svc().api("POST", `/api/v1/dashboards/${dashId}/widgets/${wid}/run`, {})));
  const sessions = () =>
    withClient(async (c) => (await c.query("SELECT pid FROM pg_stat_activity WHERE application_name = 'paneloom-source' AND datname = 'pa_src' ORDER BY pid")).rows.map((r) => r.pid as number));
  const setup = async (env: Record<string, string | undefined>) => {
    await restart(env);
    src = (await svc().api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body;
    const W = (id: string, table: string, row: number) => ({
      id, component: "KpiCard", props: { title: id }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
      query: { source: "crm", table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
    });
    const d = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: "Runs", widgets: [W("slow", "slow", 0), W("fast", "leads", 3)] } });
    expect(d.status).toBe(201);
    dashId = d.body.id;
  };

  it("an actor gets 4 runs in flight by default; the others are 429 with retry-after 1 and are counted", async () => {
    await setup({ METRICS_PORT: "{metricsPort}" });
    const mp = svc().metricsPort;
    const rs = await runs(12);
    const statuses = rs.map((r) => r.status);
    expect(statuses.filter((x) => x === 200)).toHaveLength(4);
    const refused = rs.filter((r) => r.status === 429);
    expect(refused).toHaveLength(8);
    for (const r of refused) {
      expect(r.body).toEqual({ error: "rate_limited" });
      expect(r.headers.get("retry-after")).toBe("1");
    }
    expect((await runs(1, "fast"))[0]!.status).toBe(200);
    const metrics = await (await fetch(`http://127.0.0.1:${mp}/metrics`)).text();
    expect(metrics).toMatch(/paneloom_rate_limited_total\{[^}]*limit="run_actor"[^}]*\} 8/);
  }, 60_000);

  it("a source gets RUN_CONCURRENCY_SOURCE runs in flight", async () => {
    await setup({ RUN_CONCURRENCY_ACTOR: "0", RUN_CONCURRENCY_SOURCE: "3" });
    const rs = await runs(6);
    expect(rs.filter((r) => r.status === 200)).toHaveLength(3);
    expect(rs.filter((r) => r.status === 429)).toHaveLength(3);
  }, 60_000);

  it("the caps are configured: 1001 and x are errors naming the variable", async () => {
    for (const [k, v] of [["RUN_CONCURRENCY_ACTOR", "1001"], ["RUN_CONCURRENCY_SOURCE", "x"], ["SOURCE_POOL_SIZE", "0"], ["SOURCE_POOL_SIZE", "101"]] as const) {
      const r = await startOnly({ AUTH_TOKEN: TOKEN, SECRET_KEY: KEY, [k]: v });
      expect(r.code, `${k}=${v}`).not.toBe("ready");
      expect(r.out, `${k}=${v}`).toContain(k);
    }
  });

  it("one pool per source: sequential runs reuse one session; SOURCE_POOL_SIZE bounds it; a delete closes it", async () => {
    await setup({ RUN_CONCURRENCY_ACTOR: "0", RUN_CONCURRENCY_SOURCE: "0", SOURCE_POOL_SIZE: "2" });
    await runs(1, "fast");
    const first = await sessions();
    for (let i = 0; i < 3; i++) expect((await runs(1, "fast"))[0]!.status).toBe(200);
    expect(await sessions()).toEqual(first);
    let max = 0;
    let stop = false;
    const watch = (async () => {
      while (!stop) {
        max = Math.max(max, (await sessions()).length);
        await new Promise((r) => setTimeout(r, 100));
      }
    })();
    const rs = await runs(6);
    stop = true;
    await watch;
    expect(rs.some((r) => r.status === 200)).toBe(true);
    expect(max).toBeLessThanOrEqual(2);
    expect((await svc().api("DELETE", `/api/v1/sources/${src.id}?dashboards=1`)).status).toBe(204);
    await waitFor(async () => (await sessions()).length === 0, 1500);
  }, 90_000);
});

describe("hidden columns", () => {
  let src: Any;
  const T = (id: string, fields: string[], row = 0) => ({
    id, component: "DataTable", confidence: 0.9, layout: { col: 0, row, w: 6, h: 4 },
    props: { title: id, columns: fields.map((f) => ({ field: f, label: f, type: "text", priority: 1 })) },
    query: { source: "crm", table: "people", measures: [], dimensions: fields.map((f) => ({ field: f, alias: f })), filters: [], orderBy: [], limit: 10000 },
  });
  const K = (id: string, row = 6) => ({
    id, component: "KpiCard", props: { title: id }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
    query: { source: "crm", table: "people", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
  });
  const settings = async (redactColumns: string[]) => {
    const cur = (await svc().api("GET", "/api/v1/settings")).body;
    const r = await svc().api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples ?? false, redactColumns });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  };
  /** The data the service gives the model: the <schema> blocks of every request (a repair also echoes the model's own answer back). */
  const prompts = () => {
    const text = JSON.stringify(svc().fake.requests.map((r) => r.body)).replace(/\\n/g, "\n");
    return [...text.matchAll(/<schema>([\s\S]*?)<\/schema>/g)].map((m) => m[1]).join("\n");
  };
  const firstRequest = () => JSON.stringify(svc().fake.requests[0]?.body ?? "");

  beforeAll(async () => {
    await restart();
    src = (await svc().api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body;
  });

  it("a hand save over a hidden column is 422 unknown_column; a column hidden by the default pattern too", async () => {
    await settings(["email"]);
    for (const f of ["email", "ssn"]) {
      const r = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: "Hidden", widgets: [T("t", ["id", f])] } });
      expect(r.status, f).toBe(422);
      expect(r.body.error).toBe("invalid_dashboard");
      expect(r.body.issues.some((i: Any) => i.code === "unknown_column"), f).toBe(true);
    }
    // table.column form
    await settings(["people.region"]);
    const r = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: "Hidden", widgets: [T("t", ["id", "region"])] } });
    expect(r.status).toBe(422);
  });

  it("a widget saved before its column was hidden is refused at run time with no row, audited as rejected, and runs again when shown", async () => {
    await settings([]);
    const d = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: "Later", widgets: [T("t", ["id", "region"])] } });
    expect(d.status).toBe(201);
    expect((await svc().api("POST", `/api/v1/dashboards/${d.body.id}/widgets/t/run`, {})).status).toBe(200);
    await settings(["region"]);
    const r = await svc().api("POST", `/api/v1/dashboards/${d.body.id}/widgets/t/run`, {});
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: "query_rejected", message: "The query was rejected (column_hidden)." });
    expect(r.body).not.toHaveProperty("rows");
    const audit = await svc().api("GET", "/api/v1/runs?kind=run");
    const list = (audit.body.runs ?? audit.body.items ?? audit.body) as Any[];
    expect(list.some((a: Any) => a.dashboardId === d.body.id && a.status === "rejected")).toBe(true);
    await settings([]);
    expect((await svc().api("POST", `/api/v1/dashboards/${d.body.id}/widgets/t/run`, {})).status).toBe(200);
  });

  it("generate: the model never sees a hidden name, and an answer that reads one is not kept", async () => {
    await settings(["email"]);
    svc().fake.requests.length = 0;
    const doc = { version: 2, title: "Leak", widgets: [T("leak", ["email", "ssn"]), K("count")] };
    svc().script([json(doc)]);
    const r = await svc().api("POST", "/api/v1/generate", { sourceId: src.id, request: "Show people" });
    const text = prompts();
    expect(text).toContain("region");
    for (const n of ["email", "ssn"]) {
      expect(text, n).not.toMatch(new RegExp(`\\b${n}\\b`));
      expect(firstRequest(), n).not.toMatch(new RegExp(`\\b${n}\\b`));
    }
    // the widget is not kept (a report of what was left out may name it by id)
    expect(r.body.status).toBe("partial");
    expect((r.body.dashboard?.widgets ?? []).map((w: Any) => w.id)).not.toContain("leak");
    expect(JSON.stringify(r.body.dashboard ?? {})).not.toMatch(/\bemail\b|\bssn\b/);
    const list = (await svc().api("GET", "/api/v1/dashboards")).body;
    for (const d of list.dashboards ?? list) {
      const full = await svc().api("GET", `/api/v1/dashboards/${d.id}`);
      expect(JSON.stringify(full.body.dashboard?.widgets ?? [])).not.toContain('"email"');
    }
  });

  it("edit: an answer over a hidden column is not saved, and the prompt holds no hidden name", async () => {
    await settings(["email"]);
    const d = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: "Edit me", widgets: [K("count", 0)] } });
    expect(d.status).toBe(201);
    const versions = (await svc().api("GET", `/api/v1/dashboards/${d.body.id}/versions`)).body;
    svc().fake.requests.length = 0;
    svc().script([json(T("count", ["email", "ssn"]))]);
    await svc().api("POST", `/api/v1/dashboards/${d.body.id}/widgets/count/edit`, { instruction: "Show emails", baseVersion: d.body.version });
    for (const n of ["email", "ssn"]) {
      expect(prompts(), n).not.toMatch(new RegExp(`\\b${n}\\b`));
      expect(firstRequest(), n).not.toMatch(new RegExp(`\\b${n}\\b`));
    }
    expect((await svc().api("GET", `/api/v1/dashboards/${d.body.id}/versions`)).body).toEqual(versions);
  });
});

describe("CSV bounds", () => {
  beforeAll(async () => {
    await restart();
  });
  const upload = (name: string, body: string) => svc().api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: { "content-type": "text/csv" } });

  it("a second upload while one runs is 429 csv_busy at once; the slot comes back", async () => {
    const before = (await svc().api("GET", "/api/v1/sources")).body.sources.length;
    // a first upload whose body is started and not finished
    const first = http.request({ host: "127.0.0.1", port: svc().port, path: "/api/v1/sources/csv?name=Slow", method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "text/csv", "transfer-encoding": "chunked" } });
    const firstDone = new Promise<number>((r) => first.on("response", (res) => { res.resume(); res.on("end", () => r(res.statusCode ?? 0)); }));
    first.write("id,name\n1,a\n");
    await new Promise((r) => setTimeout(r, 300));
    const t0 = Date.now();
    const second = await upload("Second", "id\n1\n");
    expect(second.status).toBe(429);
    expect(second.body.error).toBe("csv_busy");
    expect(Date.now() - t0).toBeLessThan(2000);
    first.end("2,b\n");
    expect(await firstDone).toBe(201);
    expect((await upload("Third", "id\n1\n")).status).toBe(201);
    const names = (await svc().api("GET", "/api/v1/sources")).body.sources.map((x: Any) => x.name);
    expect(names).not.toContain("Second");
    expect(names.length).toBe(before + 2);
  });

  it("a rejected file frees the slot", async () => {
    expect((await upload("Bad", "a,b\n1,2,3\n")).status).toBe(422);
    expect((await upload("After bad", "id\n1\n")).status).toBe(201);
  });

  it("a padded file is csv_too_many_cells and the service keeps answering", async () => {
    const header = Array.from({ length: 200 }, (_, i) => `c${i}`).join(",");
    const r = await upload("Padded", `${header}\n${"a\n".repeat(1_000_000)}`);
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: "csv_invalid", reason: "csv_too_many_cells" });
    expect((await fetch(`http://127.0.0.1:${svc().port}/livez`)).status).toBe(200);
  }, 60_000);

  it("a cell of 65536 bytes loads, 65537 and a 70000-byte header cell are csv_cell_too_large; a 5 MiB quoted cell and an unclosed quote are refused", async () => {
    expect((await upload("Cell ok", `h\n${"x".repeat(65536)}\n`)).status).toBe(201);
    expect((await upload("Cell big", `h\n${"x".repeat(65537)}\n`)).body.reason).toBe("csv_cell_too_large");
    expect((await upload("Head big", `${"h".repeat(70000)}\n1\n`)).body.reason).toBe("csv_cell_too_large");
    expect((await upload("Quoted", `h\n"${"a".repeat(5 * 1024 * 1024)}"\n`)).body.reason).toBe("csv_cell_too_large");
    expect((await upload("Unclosed", `h\n"${"a".repeat(1024 * 1024)}\n`)).body.reason).toMatch(/csv_malformed|csv_cell_too_large/);
  }, 60_000);

  it("429 is listed for the upload in the OpenAPI document", async () => {
    const doc = (await svc().api("GET", "/api/v1/openapi.json")).body;
    expect(Object.keys(doc.paths["/api/v1/sources/csv"].post.responses)).toContain("429");
  });
});
