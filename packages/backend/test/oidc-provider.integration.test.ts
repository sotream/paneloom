import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crmBody, createFixtures, D, json, startService, type Service } from "./api-harness.js";

/**
 * Sign-in against a real identity provider: Keycloak, started by the CI job `oidc-provider` (or by hand, see
 * test/fixtures/keycloak/README.md) with the realm file next to this test. The other OIDC tests use an in-process
 * issuer; this one shows that the code also works against a provider that other people run.
 */
const ISSUER = process.env["OIDC_TEST_ISSUER"];
const CLIENT_ID = "paneloom-test";
const USERS = {
  viewer: { username: "viewer-test", password: "test-only-viewer", label: "Vera Viewer" },
  editor: { username: "editor-test", password: "test-only-editor", label: "Eddie Editor" },
  admin: { username: "admin-test", password: "test-only-admin", label: "Ada Admin" },
  nogroup: { username: "nogroup-test", password: "test-only-nogroup", label: "Nora Nogroup" },
} as const;
const ROLE_MAP = "viewer=eng,editor=analytics,admin=platform";

type Jar = Map<string, string>;
const remember = (jar: Jar, res: Response) => {
  for (const c of res.headers.getSetCookie()) {
    const [pair, ...attrs] = c.split(";") as [string, ...string[]];
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    if (value === "" || attrs.some((a) => /^\s*Max-Age=0/i.test(a))) jar.delete(name);
    else jar.set(name, value);
  }
};
const header = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const decode = (s: string) => s.replaceAll("&amp;", "&").replaceAll("&#x3d;", "=").replaceAll("&#x2f;", "/").replaceAll("&quot;", '"');

interface SignIn {
  /** The answer of the service's callback. */
  callback: Response;
  /** The service's cookies after the callback. */
  app: Jar;
  /** The provider's challenge, as the service sent it. */
  authorizeUrl: URL;
}

/** The whole sign-in by hand: the service's login redirect, the provider's login form, the callback. No browser. */
async function signIn(base: string, who: { username: string; password: string }): Promise<SignIn> {
  const app: Jar = new Map();
  const provider: Jar = new Map();
  const login = await fetch(`${base}/auth/login`, { redirect: "manual" });
  expect(login.status).toBe(302);
  remember(app, login);
  const authorizeUrl = new URL(login.headers.get("location")!);

  const form = await fetch(authorizeUrl, { redirect: "manual" });
  expect(form.status).toBe(200);
  remember(provider, form);
  const html = await form.text();
  const action = /<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/.exec(html)?.[1] ?? /<form[^>]*action="([^"]+)"[^>]*id="kc-form-login"/.exec(html)?.[1];
  expect(action, "the Keycloak login form was not found").toBeDefined();

  const submit = await fetch(decode(action!), {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: header(provider) },
    body: new URLSearchParams({ username: who.username, password: who.password, credentialId: "" }),
  });
  expect(submit.status, "the provider did not redirect back").toBe(302);
  const back = new URL(submit.headers.get("location")!);
  expect(back.origin).toBe(new URL(base).origin);

  const callback = await fetch(back, { redirect: "manual", headers: { cookie: header(app) } });
  remember(app, callback);
  return { callback, app, authorizeUrl };
}

const sessionOf = async (base: string, app: Jar) => fetch(`${base}/api/v1/session`, { headers: { cookie: header(app) } });

describe.skipIf(!ISSUER)("OIDC against Keycloak", () => {
  let svc: Service;
  let strict: Service;
  const base = (s: Service) => `http://127.0.0.1:${s.port}`;
  const env = (extra: Record<string, string | undefined> = {}) => ({
    AUTH_MODE: "oidc", OIDC_ISSUER: ISSUER, OIDC_CLIENT_ID: CLIENT_ID, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: ROLE_MAP,
    OIDC_PROVIDER_NAME: "Keycloak", ...extra,
  });

  beforeAll(async () => {
    await createFixtures();
    svc = await startService(env({ OIDC_DEFAULT_ROLE: "viewer" }));
    svc.script([json(D)]);
    await svc.api("POST", "/api/v1/sources", crmBody);
    // the default is none: no OIDC_DEFAULT_ROLE
    strict = await startService(env(), { reset: false });
  });
  afterAll(async () => {
    await strict?.stop();
    await svc?.stop();
  });

  it("asks for a code with a PKCE challenge, as the provider's discovery document allows", async () => {
    const r = await signIn(base(svc), USERS.admin);
    const q = r.authorizeUrl.searchParams;
    expect(r.authorizeUrl.origin + r.authorizeUrl.pathname).toBe(`${ISSUER}/protocol/openid-connect/auth`);
    expect(Object.fromEntries(q)).toMatchObject({ response_type: "code", client_id: CLIENT_ID, code_challenge_method: "S256", scope: "openid profile" });
    expect(q.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  for (const [role, who] of [["viewer", USERS.viewer], ["editor", USERS.editor], ["admin", USERS.admin]] as const) {
    it(`signs in a person of the ${role} group and gives the ${role} role`, async () => {
      const r = await signIn(base(svc), who);
      expect(r.callback.status).toBe(302);
      expect(r.callback.headers.get("location")).toBe("/");
      expect(r.app.has("paneloom_session")).toBe(true);
      const me = await (await sessionOf(base(svc), r.app)).json();
      expect(me).toMatchObject({ ok: true, actor: { kind: "user", role, label: who.label } });
      expect(JSON.stringify(me)).not.toContain("@example.test");
    });
  }

  it("gives a person in no mapped group the default role (viewer, set on purpose)", async () => {
    const r = await signIn(base(svc), USERS.nogroup);
    expect(r.callback.status).toBe(302);
    const me = await (await sessionOf(base(svc), r.app)).json();
    expect(me).toMatchObject({ ok: true, actor: { role: "viewer" } });
  });

  it("gives a person in no mapped group no access when the default role is none (the default)", async () => {
    const r = await signIn(base(strict), USERS.nogroup);
    expect(r.callback.status).toBe(302);
    expect(r.app.has("paneloom_session")).toBe(true);
    const me = await sessionOf(base(strict), r.app);
    const body = (await me.json()) as { error: string; actor: { label: string }; csrf: string };
    expect(me.status).toBe(403);
    // the answer names the person for the No access screen: the public label only (no email address), and nothing else about the actor;
    // a cookie session also gets its CSRF value, so that the person can sign out (roles: "csrf" on the no_access answer)
    expect(Object.keys(body).sort()).toEqual(["actor", "csrf", "error"]);
    expect(body.error).toBe("no_access");
    expect(typeof body.csrf).toBe("string");
    expect(body.csrf).not.toBe("");
    expect(Object.keys(body.actor)).toEqual(["label"]);
    expect(typeof body.actor.label).toBe("string");
    expect(body.actor.label).not.toBe("");
    expect(JSON.stringify(body)).not.toContain("@");
    expect((await signIn(base(strict), USERS.editor)).app.has("paneloom_session")).toBe(true);
  });

  it("refuses a wrong password at the provider, so the service never gets a code", async () => {
    const app: Jar = new Map();
    const provider: Jar = new Map();
    const login = await fetch(`${base(svc)}/auth/login`, { redirect: "manual" });
    remember(app, login);
    const form = await fetch(login.headers.get("location")!, { redirect: "manual" });
    remember(provider, form);
    const action = decode(/<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/.exec(await form.text())![1]!);
    const submit = await fetch(action, {
      method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", cookie: header(provider) },
      body: new URLSearchParams({ username: USERS.admin.username, password: "wrong", credentialId: "" }),
    });
    expect(submit.status).toBe(200); // the form again, with an error
    expect(submit.headers.get("location")).toBeNull();
    expect((await sessionOf(base(svc), app)).status).toBe(401);
  });

  it("logs out by clearing the session cookie", async () => {
    const r = await signIn(base(svc), USERS.admin);
    expect((await sessionOf(base(svc), r.app)).status).toBe(200);
    const csrf = ((await (await sessionOf(base(svc), r.app)).json()) as { csrf: string }).csrf;
    const out = await fetch(`${base(svc)}/auth/logout`, { method: "POST", redirect: "manual", headers: { cookie: header(r.app), "x-paneloom-csrf": csrf } });
    expect(out.status).toBe(302);
    remember(r.app, out);
    expect(r.app.has("paneloom_session")).toBe(false);
    expect((await sessionOf(base(svc), r.app)).status).toBe(401);
  });
});
