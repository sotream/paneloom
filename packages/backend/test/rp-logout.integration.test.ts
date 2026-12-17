import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, KEY, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { deriveKey, unseal } from "../src/auth/seal.js";

/** The change rp-logout-setting, implementer tests: the setting, the session token and the sign-out answer, against a fake issuer. */
let issuer: FakeIssuer;
let svc: Service;
let plain: Service; // an issuer with no end_session_endpoint
let token: Service;

const env = (extra: Record<string, string | undefined> = {}) => ({
  AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}",
  OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", OIDC_PROVIDER_NAME: "Acme", ...extra,
});
type Session = { cookie: string; csrf: string };

async function signIn(s: Service, groups: string[]): Promise<Session> {
  issuer.user = { sub: `user-${groups[0]}`, name: "Ada", groups };
  const base = `http://127.0.0.1:${s.port}`;
  const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
  const loginCookie = login.headers.getSetCookie().find((c) => c.startsWith("paneloom_login="))!.split(";")[0]!;
  const authorize = await fetch(login.headers.get("location")!, { redirect: "manual" });
  const res = await fetch(authorize.headers.get("location")!, { redirect: "manual", headers: { cookie: loginCookie } });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith("paneloom_session=") && !c.includes("Max-Age=0"))!.split(";")[0]!;
  const me = await fetch(`${base}/api/v1/session`, { headers: { cookie } });
  return { cookie, csrf: ((await me.json()) as { csrf: string }).csrf };
}
const as = (s: Service, u: Session, method: string, path: string, body?: unknown) =>
  fetch(`http://127.0.0.1:${s.port}${path}`, {
    method,
    headers: { cookie: u.cookie, ...(method === "GET" ? {} : { "x-paneloom-csrf": u.csrf }), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
const logout = (s: Service, u: Session, csrf = u.csrf) =>
  fetch(`http://127.0.0.1:${s.port}/auth/logout`, { method: "POST", redirect: "manual", headers: { cookie: u.cookie, "x-paneloom-csrf": csrf } });
const setRp = async (s: Service, u: Session, on: boolean) => (await as(s, u, "PUT", "/api/v1/settings", { includeSamples: false, rpLogout: on })).status;
const sealed = (u: Session) => unseal<{ idt?: string }>(deriveKey(Buffer.from(KEY, "hex"), "session"), "session", u.cookie.split("=")[1]!);

beforeAll(async () => {
  issuer = await startFakeIssuer();
  await createFixtures();
  svc = await startService(env());
  issuer.endSession = false;
  plain = await startService(env(), { reset: false });
  issuer.endSession = true;
  token = await startService({ AUTH_MODE: "token" }, { reset: false });
});
afterAll(async () => {
  await token?.stop();
  await plain?.stop();
  await svc?.stop();
  await issuer?.close();
});

describe("the setting", () => {
  it("is false by default, admin only, and a wrong type is 400", async () => {
    const admin = await signIn(svc, ["platform"]);
    const editor = await signIn(svc, ["analytics"]);
    expect(await (await as(svc, admin, "GET", "/api/v1/settings")).json()).toMatchObject({ rpLogout: false, rpLogoutAvailable: true });
    const seen = (await (await as(svc, editor, "GET", "/api/v1/settings")).json()) as Record<string, unknown>;
    expect("rpLogout" in seen || "rpLogoutAvailable" in seen).toBe(false);
    expect((await as(svc, editor, "PUT", "/api/v1/settings", { includeSamples: false, rpLogout: true })).status).toBe(403);
    expect((await as(svc, admin, "PUT", "/api/v1/settings", { includeSamples: false, rpLogout: "yes" })).status).toBe(400);
    expect(await setRp(svc, admin, true)).toBe(200);
    expect(await (await as(svc, admin, "GET", "/api/v1/settings")).json()).toMatchObject({ rpLogout: true });
    // absent leaves it
    await as(svc, admin, "PUT", "/api/v1/settings", { includeSamples: false });
    expect(await (await as(svc, admin, "GET", "/api/v1/settings")).json()).toMatchObject({ rpLogout: true });
    expect(await setRp(svc, admin, false)).toBe(200);
  });

  it("says when the provider has no endpoint, and token mode has neither key", async () => {
    const admin = await signIn(plain, ["platform"]);
    expect(await (await as(plain, admin, "GET", "/api/v1/settings")).json()).toMatchObject({ rpLogout: false, rpLogoutAvailable: false });
    const t = (await (await fetch(`http://127.0.0.1:${token.port}/api/v1/settings`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as Record<string, unknown>;
    expect("rpLogout" in t || "rpLogoutAvailable" in t).toBe(false);
  });
});

describe("sign-out", () => {
  it("off: no token in the session and a 302", async () => {
    const admin = await signIn(svc, ["platform"]);
    expect(await setRp(svc, admin, false)).toBe(200);
    const u = await signIn(svc, ["eng"]);
    expect(sealed(u)?.idt).toBeUndefined();
    const res = await logout(svc, u);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.getSetCookie().join(";")).toContain("Max-Age=0");
  });

  it("on with an endpoint: the token is sealed, the answer is 200 with the address, the cookie is cleared", async () => {
    const admin = await signIn(svc, ["platform"]);
    expect(await setRp(svc, admin, true)).toBe(200);
    const u = await signIn(svc, ["eng"]);
    expect(typeof sealed(u)?.idt).toBe("string");
    expect(u.cookie).not.toContain(sealed(u)!.idt!);
    const res = await logout(svc, u);
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().join(";")).toContain("Max-Age=0");
    const body = (await res.json()) as { endSession: string };
    const url = new URL(body.endSession);
    expect(url.origin + url.pathname).toBe(`${issuer.url}/logout`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ id_token_hint: sealed(u)!.idt, client_id: issuer.clientId, post_logout_redirect_uri: `http://127.0.0.1:${svc.port}/` });
  });

  it("a session made before the setting was on has no hint; turning it off applies at once", async () => {
    const admin = await signIn(svc, ["platform"]);
    expect(await setRp(svc, admin, false)).toBe(200);
    const early = await signIn(svc, ["eng"]);
    expect(await setRp(svc, admin, true)).toBe(200);
    const url = new URL(((await (await logout(svc, early)).json()) as { endSession: string }).endSession);
    expect(url.searchParams.has("id_token_hint")).toBe(false);
    expect(url.searchParams.get("client_id")).toBe(issuer.clientId);
    const late = await signIn(svc, ["eng"]);
    expect(await setRp(svc, admin, false)).toBe(200);
    expect((await logout(svc, late)).status).toBe(302);
  });

  it("on without an endpoint: plain sign-out, no token kept", async () => {
    const admin = await signIn(plain, ["platform"]);
    expect(await setRp(plain, admin, true)).toBe(200);
    const u = await signIn(plain, ["eng"]);
    expect(sealed(u)?.idt).toBeUndefined();
    expect((await logout(plain, u)).status).toBe(302);
  });

  it("a refused request is 403 csrf with no address and no cookie", async () => {
    const admin = await signIn(svc, ["platform"]);
    expect(await setRp(svc, admin, true)).toBe(200);
    const u = await signIn(svc, ["eng"]);
    const res = await logout(svc, u, "wrong");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "csrf" });
    expect(res.headers.getSetCookie()).toEqual([]);
  });
});
