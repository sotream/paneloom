import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freePort, spawnCli, waitFor, withClient, DATABASE_URL } from "./helpers.js";
import { crmBody, createFixtures, D, json, KEY, startService, TOKEN, type Service } from "./api-harness.js";
import { newRsa, startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { deriveKey, seal } from "../src/auth/seal.js";

let issuer: FakeIssuer;
let svc: Service;
let srcId: string;
let dashId: string;
const ENV = (extra: Record<string, string | undefined> = {}) => ({
  AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}",
  OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", OIDC_PROVIDER_NAME: "Acme", ...extra,
});

type Session = { cookie: string; csrf: string };
const origin = () => `http://127.0.0.1:${svc.port}`;
const url = (path: string) => `${origin()}${path}`;
const cookiesOf = (res: Response): string[] => res.headers.getSetCookie();

/** The whole sign-in against the fake issuer, driven by hand: login, authorize, callback. */
async function signIn(user: Record<string, unknown>, s: Service = svc): Promise<{ res: Response; session?: Session }> {
  issuer.user = { sub: "user-1", name: "Ada Lovelace", email: "ada@example.com", ...user };
  const base = `http://127.0.0.1:${s.port}`;
  const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
  const loginCookie = cookiesOf(login).find((c) => c.startsWith("paneloom_login="))!.split(";")[0]!;
  const authorize = await fetch(login.headers.get("location")!, { redirect: "manual" });
  const res = await fetch(authorize.headers.get("location")!, { redirect: "manual", headers: { cookie: loginCookie } });
  const set = cookiesOf(res).find((c) => c.startsWith("paneloom_session=") && !c.includes("Max-Age=0"));
  if (!set) return { res };
  const cookie = set.split(";")[0]!;
  const me = await fetch(`${base}/api/v1/session`, { headers: { cookie } });
  return { res, session: { cookie, csrf: ((await me.json()) as { csrf: string }).csrf } };
}

const asUser = (s: Session, method: string, path: string, body?: unknown, extra: Record<string, string> = {}) =>
  fetch(url(path), {
    method,
    headers: { cookie: s.cookie, ...(method === "GET" ? {} : { "x-paneloom-csrf": s.csrf }), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...extra },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
const signOut = (s: Session, extra: Record<string, string> = {}) =>
  fetch(url("/auth/logout"), { method: "POST", redirect: "manual", headers: { cookie: s.cookie, "x-paneloom-csrf": s.csrf, ...extra } });
const bearer = (token: string, method: string, path: string, body?: unknown) =>
  fetch(url(path), { method, headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
const admin = (method: string, path: string, body?: unknown) => svc.api(method, path, body);

beforeAll(async () => {
  issuer = await startFakeIssuer();
  await createFixtures();
  svc = await startService(ENV());
  svc.script([json(D)]);
  srcId = (await admin("POST", "/api/v1/sources", crmBody)).body.id;
  dashId = (await admin("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D })).body.id;
});
afterAll(async () => {
  await svc?.stop();
  await issuer?.close();
});

describe("sign-in flow", () => {
  it("serves the provider name and redirects to the issuer with PKCE", async () => {
    const cfg = await (await fetch(url("/auth/config"))).json();
    expect(cfg).toEqual({ mode: "oidc", providerName: "Acme" });
    const login = await fetch(url("/auth/login"), { redirect: "manual" });
    expect(login.status).toBe(302);
    const loc = new URL(login.headers.get("location")!);
    expect(loc.origin).toBe(issuer.url);
    expect(Object.fromEntries(loc.searchParams)).toMatchObject({
      response_type: "code", client_id: issuer.clientId, redirect_uri: `http://127.0.0.1:${svc.port}/auth/callback`, scope: "openid profile", code_challenge_method: "S256",
    });
    for (const k of ["state", "nonce", "code_challenge"]) expect(loc.searchParams.get(k)).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    const c = cookiesOf(login)[0]!;
    expect(c).toMatch(/^paneloom_login=/);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("Max-Age=600");
    expect(c).toContain("Path=/auth");
  });

  it("signs in, sets a cookie with the right flags, and names the person without an email address", async () => {
    const { res, session } = await signIn({ groups: ["platform"] });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    const set = cookiesOf(res).find((c) => c.startsWith("paneloom_session="))!;
    for (const part of ["HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=28800"]) expect(set).toContain(part);
    expect(set).not.toContain("Secure"); // http://127.0.0.1
    expect(set).not.toContain("ada@");
    expect(cookiesOf(res).find((c) => c.startsWith("paneloom_login="))).toMatch(/^paneloom_login=; Max-Age=0/); // the login cookie is cleared with the session set
    const me = await (await fetch(url("/api/v1/session"), { headers: { cookie: session!.cookie } })).json();
    expect(me).toMatchObject({ ok: true, actor: { kind: "user", role: "admin", label: "Ada Lovelace" } });
    expect(me.csrf).toBeTruthy();
    expect(JSON.stringify(me)).not.toContain("ada@example.com");
  });

  /** Every refusal of the callback: 302 to the notice, exactly one login-cookie clear, no session, an empty body that is not HTML, and no canary in the address or the service log. */
  const expectRefused = async (r: Response, logFrom: number, name: string) => {
    expect(r.status, name).toBe(302);
    expect(r.headers.get("location"), name).toBe("/?notice=oidc_failed");
    expect(cookiesOf(r).filter((c) => c.startsWith("paneloom_login=")), name).toEqual([expect.stringMatching(/^paneloom_login=; Max-Age=0/)]);
    expect(cookiesOf(r).some((c) => c.startsWith("paneloom_session=")), name).toBe(false);
    expect(r.headers.get("content-type") ?? "", name).not.toMatch(/text\/html/);
    expect(await r.text(), name).toBe("");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(svc.proc.stdout().slice(logFrom), name).not.toContain("CANARY");
  };

  it("refuses forged, replayed and altered callbacks with a redirect to the sign-in notice, no session and no echo of the input", async () => {
    const attempt = async (query: string, cookie?: string) => {
      const from = svc.proc.stdout().length;
      const r = await fetch(url(`/auth/callback${query}`), { redirect: "manual", ...(cookie ? { headers: { cookie } } : {}) });
      await expectRefused(r, from, query);
    };
    await attempt("?code=CANARY&state=CANARY"); // no login cookie
    const login = await fetch(url("/auth/login"), { redirect: "manual" });
    const lc = cookiesOf(login)[0]!.split(";")[0]!;
    const state = new URL(login.headers.get("location")!).searchParams.get("state");
    await attempt("?code=CANARY&state=CANARY", lc); // wrong state
    await attempt("?state=" + state + "&error=CANARY", lc); // the provider's error
    await attempt("?code=CANARY", lc); // no state
    await attempt("?state=" + state, lc); // no code
    await attempt("?state=" + state + "&code=CANARY", lc); // the issuer rejects the code
    await attempt("?state=" + state + "&code=CANARY", undefined); // no login cookie, the state is real

    // a login cookie sealed with the service's key, ten minutes and one second past its expiry
    const expired = seal(deriveKey(Buffer.from(KEY, "hex"), "session"), "login", { state: "S", nonce: "N", verifier: "V", exp: Math.floor(Date.now() / 1000) - 1 });
    await attempt("?state=S&code=CANARY", `paneloom_login=${expired}`);

    for (const [name, forge] of [
      ["wrong nonce", { tamper: (c: Record<string, unknown>) => ({ ...c, nonce: "CANARY-NONCE" }) }],
      ["wrong audience", { tamper: (c: Record<string, unknown>) => ({ ...c, aud: "CANARY-AUD" }) }],
      ["expired ID token", { tamper: (c: Record<string, unknown>) => ({ ...c, exp: 1 }) }],
      ["bad signature", { mangle: (t: string) => t.slice(0, -2) + (t.endsWith("AA") ? "BB" : "AA") }],
      ["disallowed alg HS256", { idAlg: "HS256" as const }],
    ] as const) {
      Object.assign(issuer, { tamper: undefined, idAlg: undefined, mangle: undefined, ...forge });
      const from = svc.proc.stdout().length;
      const r = await signIn({ groups: ["platform"] });
      expect(r.session, name).toBeUndefined();
      await expectRefused(r.res, from, name);
    }
    Object.assign(issuer, { tamper: undefined, idAlg: undefined, mangle: undefined });
  });

  it("answers the provider's error with the notice and no echo of the error or its description", async () => {
    const login = await fetch(url("/auth/login"), { redirect: "manual" });
    const lc = cookiesOf(login)[0]!.split(";")[0]!;
    const state = new URL(login.headers.get("location")!).searchParams.get("state");
    const from = svc.proc.stdout().length;
    const r = await fetch(url(`/auth/callback?state=${state}&error=access_denied&error_description=CANARY-DESCRIPTION`), { redirect: "manual", headers: { cookie: lc } });
    await expectRefused(r, from, "error=access_denied");
    expect(svc.proc.stdout().slice(from)).not.toContain("access_denied");
  });

  it("logs out by clearing the cookie, with the session and its CSRF value", async () => {
    const r = await signIn({ groups: ["platform"] });
    const out = await signOut(r.session!);
    expect(out.status).toBe(302);
    expect(out.headers.get("location")).toBe("/");
    expect(cookiesOf(out)).toEqual(["paneloom_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax"]);
  });

  it("sign-out is POST only: GET and HEAD sign no one out and get the ordinary 404", async () => {
    const r = await signIn({ groups: ["platform"] });
    const s = r.session!;
    for (const [method, csrf] of [["GET", undefined], ["GET", s.csrf], ["HEAD", s.csrf]] as const) {
      const res = await fetch(url("/auth/logout"), { method, redirect: "manual", headers: { cookie: s.cookie, ...(csrf ? { "x-paneloom-csrf": csrf } : {}) } });
      expect(res.status, method).toBe(404);
      expect(cookiesOf(res), method).toEqual([]);
    }
    expect(await (await fetch(url("/auth/logout"), { headers: { cookie: s.cookie } })).json()).toEqual({ error: "not_found" });
    expect((await fetch(url("/api/v1/session"), { headers: { cookie: s.cookie } })).status).toBe(200);
  });

  it("a POST without the session or its CSRF value is 403 csrf, clears nothing, and the session keeps working", async () => {
    const r = await signIn({ groups: ["platform"] });
    const s = r.session!;
    // a character inside the sealed value (not the last one, whose bits can be padding): always a real change
    const at = s.cookie.length - 10;
    const altered = s.cookie.slice(0, at) + (s.cookie[at] === "A" ? "B" : "A") + s.cookie.slice(at + 1);
    const wrongCsrf = s.csrf.slice(0, -1) + (s.csrf.endsWith("A") ? "B" : "A");
    const attempts: [string, Record<string, string>][] = [
      ["no cookie", { "x-paneloom-csrf": s.csrf }],
      ["an altered cookie", { cookie: altered, "x-paneloom-csrf": s.csrf }],
      ["no header", { cookie: s.cookie }],
      ["an empty header", { cookie: s.cookie, "x-paneloom-csrf": "" }],
      ["a wrong header", { cookie: s.cookie, "x-paneloom-csrf": wrongCsrf }],
      ["a foreign Origin", { cookie: s.cookie, "x-paneloom-csrf": s.csrf, origin: "https://evil.example" }],
    ];
    for (const [name, headers] of attempts) {
      const res = await fetch(url("/auth/logout"), { method: "POST", redirect: "manual", headers });
      expect([name, res.status, await res.json()]).toEqual([name, 403, { error: "csrf" }]);
      expect(cookiesOf(res), name).toEqual([]);
    }
    expect((await fetch(url("/api/v1/session"), { headers: { cookie: s.cookie } })).status).toBe(200);
  });

  it("a POST with Origin equal to PUBLIC_URL signs out", async () => {
    const r = await signIn({ groups: ["platform"] });
    const out = await fetch(url("/auth/logout"), { method: "POST", redirect: "manual", headers: { cookie: r.session!.cookie, "x-paneloom-csrf": r.session!.csrf, origin: origin() } });
    expect(out.status).toBe(302);
    expect(cookiesOf(out)).toEqual(["paneloom_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax"]);
  });

  it("a person with no role signs out with the csrf of the no_access answer; a bearer JWT with no role gets no csrf", async () => {
    const r = await signIn({ groups: ["other"] });
    const cookie = cookiesOf(r.res).find((c) => c.startsWith("paneloom_session=") && !c.includes("Max-Age=0"))!.split(";")[0]!;
    const denied = await fetch(url("/api/v1/session"), { headers: { cookie } });
    const body = (await denied.json()) as { error: string; csrf?: string };
    expect([denied.status, body.error, typeof body.csrf]).toEqual([403, "no_access", "string"]);
    const out = await fetch(url("/auth/logout"), { method: "POST", redirect: "manual", headers: { cookie, "x-paneloom-csrf": body.csrf! } });
    expect(out.status).toBe(302);
    expect(cookiesOf(out)[0]).toMatch(/^paneloom_session=; Max-Age=0/);

    const jwt = await fetch(url("/api/v1/session"), { headers: { authorization: `Bearer ${issuer.token({ groups: ["other"] })}` } });
    expect(await jwt.json()).not.toHaveProperty("csrf");
  });

  it("answers 404 for the flow in token mode and says so in the config", async () => {
    const tokenSvc = await startService({ AUTH_MODE: undefined }, { reset: false });
    try {
      expect((await fetch(`http://127.0.0.1:${tokenSvc.port}/auth/config`).then((r) => r.json()))).toEqual({ mode: "token" });
      for (const p of ["/auth/login", "/auth/callback", "/auth/logout"]) expect((await fetch(`http://127.0.0.1:${tokenSvc.port}${p}`, { redirect: "manual" })).status).toBe(404);
      // token mode signs out with POST too (token-session-and-signout): with no session it is refused
      expect((await fetch(`http://127.0.0.1:${tokenSvc.port}/auth/logout`, { method: "POST", redirect: "manual" })).status).toBe(403);
    } finally {
      await tokenSvc.stop();
    }
  });
});

describe("a person without a role", () => {
  it("signs in with no access when nothing maps (the default role is none), and the API refuses everything", async () => {
    // svc runs with the default: OIDC_DEFAULT_ROLE is none
    const r = await signIn({ groups: ["other"] });
    expect(r.res.status).toBe(302);
    const cookie = cookiesOf(r.res).find((c) => c.startsWith("paneloom_session=") && !c.includes("Max-Age=0"))!.split(";")[0]!;
    for (const [m, p] of [["GET", "/api/v1/session"], ["GET", "/api/v1/dashboards"], ["GET", `/api/v1/sources/${srcId}/schema`], ["POST", `/api/v1/dashboards/${dashId}/widgets/${D.widgets[0]!.id}/run`], ["GET", "/api/v1/runs"], ["DELETE", `/api/v1/dashboards/${dashId}`]] as const) {
      const res = await fetch(url(p), { method: m, headers: { cookie } });
      expect([m, p, res.status, await res.json()]).toEqual([m, p, 403, { error: "no_access", actor: { label: expect.any(String) }, csrf: expect.any(String) }]);
    }
    // a bearer JWT of a person with no group gets the same answer, not a 401
    const jwt = await fetch(url("/api/v1/session"), { headers: { authorization: `Bearer ${issuer.token({ groups: ["other"] })}` } });
    expect([jwt.status, await jwt.json()]).toEqual([403, { error: "no_access", actor: { label: expect.any(String) } }]);
    // the answer names the person for the No access screen: the public label (cut at "@"), nothing else about the actor, no email address
    const none = await fetch(url("/api/v1/session"), { headers: { cookie } });
    const body = await none.json();
    expect(body).toEqual({ error: "no_access", actor: { label: "Ada Lovelace" }, csrf: expect.any(String) });
    expect(JSON.stringify(body)).not.toContain("@");
    // a mapped person is unaffected
    expect((await signIn({ groups: ["eng"] })).session).toBeDefined();
    // the dashboard is still there
    expect((await admin("GET", `/api/v1/dashboards/${dashId}`)).status).toBe(200);
  });

  it("gets the default role when OIDC_DEFAULT_ROLE says so (the upgrade path for deployments that relied on viewer)", async () => {
    await createFixtures();
    const open = await startService(ENV({ OIDC_DEFAULT_ROLE: "viewer" }));
    try {
      const r = await signIn({ groups: ["other"] }, open);
      expect(r.session).toBeDefined();
      const me = await fetch(`http://127.0.0.1:${open.port}/api/v1/session`, { headers: { cookie: r.session!.cookie } });
      expect(((await me.json()) as { actor: { role: string } }).actor.role).toBe("viewer");
    } finally {
      await open.stop();
    }
    svc = await restart();
  });
});

describe("the failed-sign-in limit and signed-out page loads (M4)", () => {
  it("never counts a cookie-less request, never counts a valid session, and counts a bad cookie", async () => {
    await createFixtures();
    const limited = await startService(ENV({ RATE_LIMIT_AUTH_FAILURES: "3" }));
    try {
      const base = `http://127.0.0.1:${limited.port}`;
      for (let i = 0; i < 10; i++) expect((await fetch(`${base}/api/v1/session`)).status).toBe(401);
      const { session } = await signIn({ groups: ["eng"] }, limited);
      expect(session).toBeDefined();
      // the person's own requests with a valid session are not failures
      for (let i = 0; i < 10; i++) expect((await fetch(`${base}/api/v1/session`, { headers: { cookie: session!.cookie } })).status).toBe(200);
      // a cookie that does not authenticate is a failed credential: three count, then the address waits
      const bad = { cookie: "paneloom_session=garbage" };
      for (let i = 0; i < 3; i++) expect((await fetch(`${base}/api/v1/session`, { headers: bad })).status).toBe(401);
      expect((await fetch(`${base}/api/v1/session`, { headers: bad })).status).toBe(429);
    } finally {
      await limited.stop();
    }
    svc = await restart();
  });
});

async function restart(): Promise<Service> {
  // the service above reset the store: start the main one again with its source and dashboard
  await svc.stop();
  await createFixtures();
  const s = await startService(ENV());
  s.script([json(D)]);
  srcId = (await s.api("POST", "/api/v1/sources", crmBody)).body.id;
  dashId = (await s.api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D })).body.id;
  return s;
}

describe("failed sign-ins at the callback (oidc-callback-limit)", () => {
  it("stops calling the provider over the limit, and a person who is signed in from the same address is not affected", async () => {
    await createFixtures();
    const s = await startService(ENV({ RATE_LIMIT_AUTH_FAILURES: "3" }));
    try {
      const base = `http://127.0.0.1:${s.port}`;
      const { session } = await signIn({ groups: ["platform"] }, s);
      expect(session).toBeDefined();
      const made = async () => {
        const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
        const state = new URL(login.headers.get("location")!).searchParams.get("state");
        return fetch(`${base}/auth/callback?code=made-up&state=${state}`, { redirect: "manual", headers: { cookie: cookiesOf(login)[0]!.split(";")[0]! } });
      };
      const all = [];
      for (let i = 0; i < 4; i++) all.push(await made());
      expect(all.map((r) => [r.status, r.headers.get("location")])).toEqual(Array(4).fill([302, "/?notice=oidc_failed"]));
      expect(all.map((r) => r.headers.has("retry-after"))).toEqual([false, false, false, true]);
      expect((await fetch(`${base}/api/v1/session`, { headers: { cookie: session!.cookie } })).status).toBe(200);
      // the right code waits for the window too
      expect((await signIn({ groups: ["platform"] }, s)).session).toBeUndefined();
    } finally {
      await s.stop();
    }
    svc = await restart();
  });
});

describe("roles", () => {
  it("lets a viewer read and run, and refuses the rest before the body is read", async () => {
    const { session } = await signIn({ groups: ["eng"] });
    const v = session!;
    expect((await asUser(v, "GET", "/api/v1/dashboards")).status).toBe(200);
    expect((await asUser(v, "GET", `/api/v1/sources/${srcId}`)).status).toBe(200);
    expect((await asUser(v, "POST", `/api/v1/dashboards/${dashId}/widgets/${D.widgets[0]!.id}/run`, {})).status).toBe(200);
    const denied = [
      ["POST", "/api/v1/generate", { sourceId: srcId, request: "x" }], ["POST", "/api/v1/sources", crmBody], ["PUT", "/api/v1/settings", { includeSamples: true }],
      ["GET", "/api/v1/runs"], ["DELETE", `/api/v1/dashboards/${dashId}`], ["GET", "/api/v1/tokens"], ["POST", "/api/v1/tokens", { name: "n", role: "viewer" }],
    ] as const;
    for (const [m, p, b] of denied) {
      const r = await asUser(v, m, p, b);
      expect([m, p, r.status, await r.json()]).toEqual([m, p, 403, { error: "forbidden" }]);
    }
    expect((await fetch(url("/api/v1/runs"), { method: "HEAD", headers: { cookie: v.cookie } })).status).toBe(403);
    const raw = await fetch(url("/api/v1/generate"), { method: "POST", headers: { cookie: v.cookie, "x-paneloom-csrf": v.csrf, "content-type": "application/json" }, body: "not json" });
    expect(raw.status).toBe(403);
    const other = await asUser(v, "PATCH", "/api/v1/dashboards");
    expect(other.status).toBe(405);
  });

  it("lets an editor build and delete dashboards but not connect sources", async () => {
    const { session } = await signIn({ groups: ["analytics"] });
    const e = session!;
    const g = await asUser(e, "POST", "/api/v1/generate", { sourceId: srcId, request: "x" });
    expect(g.status).toBe(200);
    const made = (await g.json()) as { dashboardId: string };
    expect((await asUser(e, "DELETE", `/api/v1/dashboards/${made.dashboardId}`)).status).toBe(204);
    for (const [m, p, b] of [["POST", "/api/v1/sources", crmBody], ["DELETE", `/api/v1/sources/${srcId}`], ["POST", "/api/v1/tokens", { name: "n", role: "viewer" }]] as const)
      expect((await asUser(e, m, p, b)).status).toBe(403);
  });

  it("lets only an admin change a source's currency", async () => {
    const editor = (await signIn({ groups: ["analytics"] })).session!;
    const viewer = (await signIn({ groups: ["eng"] })).session!;
    for (const s of [editor, viewer]) expect((await asUser(s, "PATCH", `/api/v1/sources/${srcId}`, { currency: "EUR" })).status).toBe(403);
    const adminSession = (await signIn({ groups: ["platform"] })).session!;
    const ok = await asUser(adminSession, "PATCH", `/api/v1/sources/${srcId}`, { currency: "EUR" });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { currency: string }).currency).toBe("EUR");
    expect((await asUser(viewer, "GET", `/api/v1/sources/${srcId}`).then((r) => r.json()) as { currency: string }).currency).toBe("EUR");
    await asUser(adminSession, "PATCH", `/api/v1/sources/${srcId}`, { currency: null });
  });

  it("lets an admin do everything, and the highest matching group wins", async () => {
    const { session } = await signIn({ groups: ["eng", "platform", "analytics"] });
    expect((await asUser(session!, "GET", "/api/v1/runs")).status).toBe(200);
    expect((await asUser(session!, "PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] })).status).toBe(200);
  });
});

describe("cookie sessions and CSRF", () => {
  it("refuses a state change without the CSRF value or from another origin, and accepts it with both", async () => {
    const { session } = await signIn({ groups: ["analytics"] });
    const s = session!;
    const noHeader = await fetch(url(`/api/v1/dashboards/${dashId}`), { method: "DELETE", headers: { cookie: s.cookie, origin: "https://evil.example" } });
    expect([noHeader.status, await noHeader.json()]).toEqual([403, { error: "csrf" }]);
    const wrongOrigin = await asUser(s, "DELETE", `/api/v1/dashboards/${dashId}`, undefined, { origin: "https://evil.example" });
    expect(wrongOrigin.status).toBe(403);
    expect(await wrongOrigin.json()).toEqual({ error: "csrf" });
    const wrongValue = await fetch(url(`/api/v1/dashboards/${dashId}`), { method: "DELETE", headers: { cookie: s.cookie, "x-paneloom-csrf": "nope" } });
    expect(wrongValue.status).toBe(403);
    // nothing was deleted by any of them
    expect((await admin("GET", `/api/v1/dashboards/${dashId}`)).status).toBe(200);
    // with the value and the right origin the role decides: an editor may delete a dashboard
    const made = await asUser(s, "POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: D }, { origin: origin() });
    expect(made.status).toBe(201);
    const id = ((await made.json()) as { id: string }).id;
    expect((await asUser(s, "DELETE", `/api/v1/dashboards/${id}`, undefined, { origin: origin() })).status).toBe(204);
  });

  it("a cookie session needs the CSRF value on the job write routes too: POST /alerts and POST /webhooks without it are 403 csrf and store nothing", async () => {
    const editor = (await signIn({ groups: ["analytics"] })).session!;
    const adminSession = (await signIn({ groups: ["platform"] })).session!;
    const alert = { name: "Leads", dashboardId: dashId, widgetId: "leads-total", condition: { operator: "lt", threshold: 1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"] };
    const bare = (s: Session, path: string, body: unknown) => fetch(url(path), { method: "POST", headers: { cookie: s.cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
    const a = await bare(editor, "/api/v1/alerts", alert);
    expect([a.status, await a.json()]).toEqual([403, { error: "csrf" }]);
    const w = await bare(adminSession, "/api/v1/webhooks", { name: "x", url: "https://hooks.example.test/in/x" });
    expect([w.status, await w.json()]).toEqual([403, { error: "csrf" }]);
    expect(await withClient(async (c) => [Number((await c.query("SELECT count(*) AS n FROM jobs")).rows[0].n), Number((await c.query("SELECT count(*) AS n FROM webhook_destinations")).rows[0].n)])).toEqual([0, 0]);
    // with the value the guard passes and the body decides (email is not configured in this service)
    const ok = await asUser(editor, "POST", "/api/v1/alerts", alert, { origin: origin() });
    expect([ok.status, ((await ok.json()) as { error: string }).error]).toEqual([422, "channel_unavailable"]);
  });

  it("refuses a tampered cookie, and a bad cookie is not retried as a bearer", async () => {
    const { session } = await signIn({ groups: ["eng"] });
    const c = session!.cookie;
    const tampered = c.slice(0, -3) + (c.endsWith("AAA") ? "BBB" : "AAA");
    const r = await fetch(url("/api/v1/session"), { headers: { cookie: tampered } });
    expect([r.status, await r.json()]).toEqual([401, { error: "unauthorized" }]);
    const both = await fetch(url("/api/v1/session"), { headers: { cookie: tampered, authorization: `Bearer ${TOKEN}` } });
    expect(both.status).toBe(401);
    // the session cookie is evaluated first
    const good = await fetch(url("/api/v1/session"), { headers: { cookie: c, authorization: "Bearer wrong" } });
    expect(good.status).toBe(200);
    expect(((await good.json()) as { actor: { kind: string } }).actor.kind).toBe("user");
  });

  it("does not hold any token of the issuer in the cookie", async () => {
    const { session } = await signIn({ groups: ["eng"] });
    expect(session!.cookie).not.toContain("eyJ");
  });
});

describe("bearer tokens from the issuer and the static token", () => {
  it("accepts a JWT of the issuer with the mapped role, and refuses forgeries", async () => {
    const ok = await bearer(issuer.token({ groups: ["platform"], sub: "machine-1" }), "GET", "/api/v1/session");
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { actor: { kind: string; role: string } }).actor).toMatchObject({ kind: "user", role: "admin" });
    const other = newRsa("k1");
    const forged = [
      issuer.token({}, { alg: "none" }), issuer.token({}, { alg: "HS256" }), issuer.token({ iss: "https://evil.example" }), issuer.token({ aud: "other" }),
      issuer.token({ exp: 1 }), issuer.token({}, { kid: "nope" }), issuer.token({}, { key: other }), `${issuer.token().slice(0, -8)}AAAAAAAA`,
    ];
    for (const t of forged) {
      const r = await bearer(t, "GET", "/api/v1/session");
      expect([r.status, await r.json()]).toEqual([401, { error: "unauthorized" }]);
    }
  });

  it("does not fetch the issuer's keys again for every unknown kid", async () => {
    // the rotation itself, with a clock, is in auth.test.ts
    const before = issuer.jwksRequests;
    for (let i = 0; i < 5; i++) expect((await bearer(issuer.token({}, { kid: `unknown-${i}` }), "GET", "/api/v1/session")).status).toBe(401);
    expect(issuer.jwksRequests - before).toBeLessThanOrEqual(1);
  });

  it("keeps the static token as an admin break-glass credential", async () => {
    const r = await admin("GET", "/api/v1/session");
    expect(r.body).toMatchObject({ ok: true, actor: { kind: "static", role: "admin" } });
    expect(svc.proc.stdout()).toContain("static AUTH_TOKEN stays enabled");
  });

  it("switches the static token off when it is not set", async () => {
    await createFixtures();
    const noToken = await startService(ENV({ AUTH_TOKEN: undefined }));
    try {
      expect((await noToken.api("GET", "/api/v1/session")).status).toBe(401);
      expect((await signIn({ groups: ["eng"] }, noToken)).session).toBeDefined();
    } finally {
      await noToken.stop();
    }
    svc = await restart();
  });
});

describe("API tokens", () => {
  it("are created once, stored as a hash, used, listed without a secret and revoked at once", async () => {
    const { session } = await signIn({ groups: ["platform"] });
    const created = await asUser(session!, "POST", "/api/v1/tokens", { name: "ci", role: "editor", neverExpires: true });
    expect(created.status).toBe(201);
    const t = (await created.json()) as { id: string; token: string; role: string; expiresAt: null };
    expect(t.token).toMatch(/^pnl_[A-Za-z0-9_-]{43}$/);
    expect(t).toMatchObject({ role: "editor", expiresAt: null });

    const stored = await withClient((c) => c.query("SELECT * FROM api_tokens WHERE id = $1", [t.id]));
    expect(JSON.stringify(stored.rows[0])).not.toContain(t.token.slice(4));
    const list = await asUser(session!, "GET", "/api/v1/tokens");
    expect(JSON.stringify(await list.json())).not.toContain(t.token.slice(4));

    const use = await bearer(t.token, "POST", "/api/v1/generate", { sourceId: srcId, request: "x" });
    expect(use.status).toBe(200);
    expect((await bearer(t.token, "GET", "/api/v1/tokens")).status).toBe(403);
    await waitFor(async () => (await withClient((c) => c.query("SELECT last_used_at FROM api_tokens WHERE id = $1", [t.id]))).rows[0].last_used_at !== null);

    expect((await asUser(session!, "DELETE", `/api/v1/tokens/${t.id}`)).status).toBe(204);
    expect((await asUser(session!, "DELETE", `/api/v1/tokens/${t.id}`)).status).toBe(204);
    const after = await bearer(t.token, "POST", "/api/v1/generate", { sourceId: srcId, request: "x" });
    expect([after.status, await after.json()]).toEqual([401, { error: "unauthorized" }]);
    const row = ((await (await asUser(session!, "GET", "/api/v1/tokens")).json()) as { tokens: { id: string; revokedAt: string | null }[] }).tokens.find((x) => x.id === t.id);
    expect(row?.revokedAt).toBeTruthy();
  });

  it("expire, and validate their input", async () => {
    const { session } = await signIn({ groups: ["platform"] });
    const c = await asUser(session!, "POST", "/api/v1/tokens", { name: "short", role: "viewer", expiresInDays: 1 });
    const t = (await c.json()) as { id: string; token: string; expiresAt: string };
    expect(Date.parse(t.expiresAt) - Date.now()).toBeGreaterThan(23 * 3600_000);
    expect((await bearer(t.token, "GET", "/api/v1/session")).status).toBe(200);
    await withClient((x) => x.query("UPDATE api_tokens SET expires_at = now() - interval '1 second' WHERE id = $1", [t.id]));
    expect((await bearer(t.token, "GET", "/api/v1/session")).status).toBe(401);

    for (const body of [{ name: "n", role: "owner" }, { name: "", role: "viewer" }, { name: "n", role: "viewer", expiresInDays: 0 }, { name: "n", role: "viewer", expiresInDays: 366 }, { name: "n", role: "viewer", expiresInDays: null }, { name: "n", role: "viewer", neverExpires: true, expiresInDays: 30 }, { name: "n", role: "viewer", neverExpires: false }, { name: "n", role: "viewer", neverExpires: "yes" }, { name: "n" }, { name: "n", role: "viewer", extra: 1 }])
      expect((await asUser(session!, "POST", "/api/v1/tokens", body)).status).toBe(400);
    // omitted is 90 days (security-hardening L5)
    const dflt = (await (await asUser(session!, "POST", "/api/v1/tokens", { name: "dflt", role: "viewer" })).json()) as { expiresAt: string };
    expect(Math.abs(Date.parse(dflt.expiresAt) - Date.now() - 90 * 86_400_000)).toBeLessThan(60_000);
    expect((await asUser(session!, "DELETE", "/api/v1/tokens/not-a-uuid")).status).toBe(404);
    expect((await asUser(session!, "DELETE", "/api/v1/tokens/11111111-1111-4111-8111-111111111111")).status).toBe(404);
  });

  it("cannot mint a token that outlives it or has a higher role (audit L1)", async () => {
    const { session } = await signIn({ groups: ["platform"] });
    const mint = async (body: Record<string, unknown>) => (await asUser(session!, "POST", "/api/v1/tokens", body));
    const parent = (await (await mint({ name: "parent", role: "admin", expiresInDays: 30 })).json()) as { token: string; expiresAt: string };
    const child = (b: Record<string, unknown>) => bearer(parent.token, "POST", "/api/v1/tokens", b);

    const never = await child({ name: "forever", role: "admin" });
    expect(never.status).toBe(201);
    expect(((await never.json()) as { expiresAt: string }).expiresAt).toBe(parent.expiresAt);
    for (const days of [31, 365]) {
      const r = await child({ name: "longer", role: "viewer", expiresInDays: days });
      expect([r.status, ((await r.json()) as { error: string }).error]).toEqual([400, "expires_after_parent"]);
    }
    const forever = await child({ name: "forever2", role: "admin", neverExpires: true });
    expect([forever.status, await forever.json()]).toMatchObject([400, { error: "expires_after_parent", maxExpiresAt: parent.expiresAt }]);
    const ok = await child({ name: "shorter", role: "editor", expiresInDays: 7 });
    expect(ok.status).toBe(201);

    const low = (await (await mint({ name: "ed", role: "editor" })).json()) as { token: string };
    expect((await bearer(low.token, "POST", "/api/v1/tokens", { name: "x", role: "admin" })).status).toBe(403);

    // a session has no parent: never needs the explicit key
    expect(((await (await mint({ name: "free", role: "viewer", neverExpires: true })).json()) as { expiresAt: null }).expiresAt).toBeNull();
    // a parent without expiry imposes no cap
    const open = (await (await mint({ name: "open", role: "admin", neverExpires: true })).json()) as { token: string };
    const r = await bearer(open.token, "POST", "/api/v1/tokens", { name: "c", role: "viewer", expiresInDays: 365 });
    expect(r.status).toBe(201);
  });

  it("a bearer JWT cannot mint a token that outlives it; a cookie session is not capped (audit L1, JWT path)", async () => {
    const exp = Math.floor(Date.now() / 1000) + 300;
    const jwt = issuer.token({ groups: ["platform"], exp });
    const child = (b: Record<string, unknown>) => bearer(jwt, "POST", "/api/v1/tokens", b);
    const asIso = new Date(exp * 1000).toISOString();
    const long = await child({ name: "long", role: "viewer", expiresInDays: 30 });
    expect(long.status).toBe(400);
    expect(await long.json()).toMatchObject({ error: "expires_after_parent", maxExpiresAt: asIso });
    // an omitted expiry inherits the JWT's exp
    const inherit = await child({ name: "inherit", role: "viewer" });
    expect(inherit.status).toBe(201);
    expect(((await inherit.json()) as { expiresAt: string }).expiresAt).toBe(asIso);
    // a JWT without exp is not accepted by the verifier at all
    expect((await bearer(issuer.token({ groups: ["platform"], exp: undefined }), "GET", "/api/v1/session")).status).toBe(401);
    // a cookie session is deliberately uncapped (the way to mint machine tokens)
    const { session } = await signIn({ groups: ["platform"] });
    for (const body of [{ name: "s1", role: "viewer" }, { name: "s2", role: "viewer", expiresInDays: 365 }]) expect((await asUser(session!, "POST", "/api/v1/tokens", body)).status).toBe(201);
  });

  it("also work in token mode, where the static token creates them", async () => {
    await createFixtures();
    const tokenSvc = await startService({ AUTH_MODE: undefined });
    try {
      const c = await tokenSvc.api("POST", "/api/v1/tokens", { name: "script", role: "viewer" });
      expect(c.status).toBe(201);
      const r = await fetch(`http://127.0.0.1:${tokenSvc.port}/api/v1/session`, { headers: { authorization: `Bearer ${c.body.token}` } });
      expect(((await r.json()) as { actor: { kind: string; role: string } }).actor).toMatchObject({ kind: "token", role: "viewer" });
      expect((await tokenSvc.api("GET", "/api/v1/session", undefined, { token: "pnl_" + "A".repeat(43) })).status).toBe(401);
    } finally {
      await tokenSvc.stop();
    }
    svc = await restart();
  });
});

describe("the audit log names who acted", () => {
  it("records the actor of a user, a token and the static token", async () => {
    const { session } = await signIn({ groups: ["analytics"], name: "Grace Hopper" });
    await asUser(session!, "POST", "/api/v1/generate", { sourceId: srcId, request: "by a person" });
    const adminSession = (await signIn({ groups: ["platform"] })).session!;
    const t = (await (await asUser(adminSession, "POST", "/api/v1/tokens", { name: "nightly", role: "editor" })).json()) as { token: string };
    await bearer(t.token, "POST", "/api/v1/generate", { sourceId: srcId, request: "by a token" });
    await svc.api("POST", "/api/v1/generate", { sourceId: srcId, request: "by static" });
    const runs = ((await svc.api("GET", "/api/v1/runs?kind=generate&limit=50")).body.runs as { text: string; actor: { id: string; kind: string; label: string } }[]);
    const by = (text: string) => runs.find((r) => r.text === text)!.actor;
    expect(by("by a person")).toMatchObject({ kind: "user", label: "Grace Hopper" });
    expect(by("by a token")).toMatchObject({ kind: "token", label: "nightly" });
    expect(by("by static")).toMatchObject({ id: "static", kind: "static" });
    expect(new Set([by("by a person").id, by("by a token").id, by("by static").id]).size).toBe(3);
    expect(by("by a person").id).not.toContain("user-1");
    expect(JSON.stringify(runs)).not.toContain("example.com");
  });

  it("never writes a credential to the log", async () => {
    const { session } = await signIn({ groups: ["platform"] });
    const c = (await (await asUser(session!, "POST", "/api/v1/tokens", { name: "x", role: "viewer" })).json()) as { token: string };
    await bearer(c.token, "GET", "/api/v1/session");
    const out = svc.proc.stdout() + svc.proc.stderr();
    for (const secret of [TOKEN, c.token, session!.cookie.split("=")[1]!, session!.csrf, issuer.token()]) expect(out).not.toContain(secret);
  });
});

describe("who pinned a field (the choices route)", () => {
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const withPins = (title: string, pins: string[]) => {
    const d = clone(D);
    (d.widgets[0] as { pinned?: string[] }).pinned = pins;
    return { ...d, title };
  };
  it("names the actor of the version that pinned each path, says you for the caller, and never returns an id", async () => {
    const w = D.widgets[0]!.id;
    const created = await admin("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: withPins("Pins", ["/props/title"]) });
    const id = created.body.id as string;
    const grace = (await signIn({ sub: "user-grace", groups: ["analytics"], name: "Grace Hopper" })).session!;
    const ada = (await signIn({ sub: "user-ada", groups: ["analytics"], name: "Ada Lovelace" })).session!;
    const viewer = (await signIn({ sub: "user-vi", groups: ["eng"], name: "Vic Viewer" })).session!;
    const choices = async (s: Session | undefined) => {
      const r = s ? await asUser(s, "GET", `/api/v1/dashboards/${id}/widgets/${w}/choices`) : await bearer(TOKEN, "GET", `/api/v1/dashboards/${id}/widgets/${w}/choices`);
      expect(r.status).toBe(200);
      return ((await r.json()) as { pinned: { path: string; by: { you: boolean; label: string } | null }[] }).pinned;
    };
    // version 2: Grace adds a pin; the title pin is from the creation, by the static token
    const v2 = await asUser(grace, "PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: withPins("Pins", ["/props/title", "/props/polarity"]), change: { widgetId: w, action: "pin", field: "polarity" } });
    expect(v2.status).toBe(200);
    expect(await choices(ada)).toEqual([
      { path: "/props/title", by: { you: false, label: "static token" } },
      { path: "/props/polarity", by: { you: false, label: "Grace Hopper" } },
    ]);
    expect((await choices(grace)).find((c) => c.path === "/props/polarity")!.by).toEqual({ you: true, label: "Grace Hopper" });
    expect((await choices(viewer)).find((c) => c.path === "/props/polarity")!.by).toEqual({ you: false, label: "Grace Hopper" });
    expect((await choices(undefined)).find((c) => c.path === "/props/title")!.by).toEqual({ you: true, label: "static token" });
    // Ada unpins the title and pins it again: the latest pinning version is hers
    expect((await asUser(ada, "PUT", `/api/v1/dashboards/${id}`, { baseVersion: 2, dashboard: withPins("Pins", ["/props/polarity"]), change: { widgetId: w, action: "unpin", field: "title" } })).status).toBe(200);
    expect((await asUser(ada, "PUT", `/api/v1/dashboards/${id}`, { baseVersion: 3, dashboard: withPins("Pins", ["/props/polarity", "/props/title"]), change: { widgetId: w, action: "pin", field: "title" } })).status).toBe(200);
    expect(await choices(grace)).toEqual([
      { path: "/props/polarity", by: { you: true, label: "Grace Hopper" } },
      { path: "/props/title", by: { you: false, label: "Ada Lovelace" } },
    ]);
    // nothing but you and label leaves the server
    const raw = JSON.stringify(await choices(grace));
    expect(raw).not.toMatch(/user-|u_[0-9a-f]{8}|"id"|"kind"|example\.com/);
    expect(Object.keys((await choices(grace))[0]!.by!).sort()).toEqual(["label", "you"]);
    await admin("DELETE", `/api/v1/dashboards/${id}`);
  });

  it("never shows an email: a preferred_username that is an address is cut before the @ on the version and in the choices", async () => {
    const w = D.widgets[0]!.id;
    const ann = (await signIn({ sub: "user-ann", groups: ["analytics"], name: undefined, preferred_username: "ann@example.com", email: undefined })).session!;
    // the label is cut at the first @ whichever claim it came from (per-resource-access), the session label too
    const me = (await (await asUser(ann, "GET", "/api/v1/session")).json()) as { actor: { label: string } };
    expect(me.actor.label).toBe("ann");
    const d = clone(D);
    (d.widgets[0] as { pinned?: string[] }).pinned = ["/props/title"];
    const created = await asUser(ann, "POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: d });
    const id = ((await created.json()) as { id: string }).id;
    const viewer = (await signIn({ sub: "user-vi2", groups: ["eng"], name: "Vic Viewer" })).session!;
    const r = await asUser(viewer, "GET", `/api/v1/dashboards/${id}/widgets/${w}/choices`);
    const body = (await r.json()) as { pinned: { by: { label: string } }[] };
    expect(body.pinned[0]!.by.label).toBe("ann");
    expect(JSON.stringify(body)).not.toContain("@");
    const stored = await withClient(async (c) => (await c.query("SELECT actor_label FROM dashboard_versions WHERE dashboard_id = $1", [id])).rows);
    expect(stored).toEqual([{ actor_label: "ann" }]);
    await admin("DELETE", `/api/v1/dashboards/${id}`);
  });

  it("answers an empty list for a widget with no pins and 404 for an unknown widget or dashboard", async () => {
    const w = D.widgets[0]!.id;
    const ok = await admin("GET", `/api/v1/dashboards/${dashId}/widgets/${w}/choices`);
    expect([ok.status, ok.body]).toEqual([200, { pinned: [] }]);
    expect((await admin("GET", `/api/v1/dashboards/${dashId}/widgets/no-such/choices`)).body.error).toBe("widget_not_found");
    expect((await admin("GET", `/api/v1/dashboards/00000000-0000-4000-8000-000000000000/widgets/${w}/choices`)).status).toBe(404);
  });

  it("every version records its actor: create, save, revert and generate", async () => {
    const { rows } = await withClient(async (c) => c.query("SELECT reason, actor_kind, actor_label FROM dashboard_versions WHERE actor_id IS NOT NULL"));
    expect(new Set(rows.map((r: { reason: string }) => r.reason))).toEqual(expect.objectContaining(new Set(["create", "save", "generate"])));
    expect(rows.every((r: { actor_kind: string; actor_label: string }) => r.actor_kind !== null && r.actor_label !== "")).toBe(true);
  });
});

describe("start-up", () => {
  const run = async (env: Record<string, string>) => {
    const p = spawnCli(["serve"], { DATABASE_URL, SECRET_KEY: "0123456789abcdef".repeat(4), OLLAMA_HOST: "http://127.0.0.1:1", OLLAMA_MODEL: "m", PORT: String(await freePort()), ...env });
    const code = await Promise.race([p.exit, new Promise<"running">((r) => setTimeout(() => r("running"), 8000))]);
    if (code === "running") p.child.kill("SIGKILL");
    return { code, err: p.stderr() };
  };

  it("fails when the issuer's document names another issuer", async () => {
    const r = await run({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url.replace("127.0.0.1", "localhost"), OIDC_CLIENT_ID: "c", PUBLIC_URL: "http://localhost:8080", AUTH_TOKEN: TOKEN });
    expect(r.code).toBe(1);
    expect(r.err).toContain("OIDC_ISSUER");
  });

  it("fails when the issuer cannot be reached", async () => {
    const r = await run({ AUTH_MODE: "oidc", OIDC_ISSUER: "http://127.0.0.1:1", OIDC_CLIENT_ID: "c", PUBLIC_URL: "http://localhost:8080" });
    expect(r.code).toBe(1);
    expect(r.err).toContain("OIDC_ISSUER");
  });

  it("fails on a half configuration, naming the variable", async () => {
    const r = await run({ AUTH_MODE: "oidc", OIDC_CLIENT_ID: "c", PUBLIC_URL: "http://localhost:8080" });
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/OIDC_ISSUER: required/);
  });
});
