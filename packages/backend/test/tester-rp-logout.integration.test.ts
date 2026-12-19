import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, TOKEN, type Service } from "./api-harness.js";
import { startRpIssuer, type RpIssuer } from "./tester-rp-logout-issuer.js";

/*
 * Black-box tests of rp-logout-setting (#534), from its delta specs only: sources-api "The sign-out setting", oidc-login
 * "Sign-out at the provider" and "The ID token in the session". Tests that need the implementation are it.fails, so the
 * suite is green on main; remove the marker as the feature lands.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Jar = Map<string, string>;
let s: Service;
let issuer: RpIssuer;
const base = () => `http://127.0.0.1:${s.port}`;
const settingsPath = "/api/v1/settings";
const remember = (jar: Jar, res: Response) => {
  for (const c of res.headers.getSetCookie()) {
    const pair = c.split(";")[0]!;
    const eq = pair.indexOf("=");
    if (pair.slice(eq + 1) === "" || /Max-Age=0/i.test(c)) jar.delete(pair.slice(0, eq));
    else jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
};
const header = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

/** The code flow by hand (the issuer answers /authorize with a redirect at once). Role comes from the groups. */
async function signIn(groups: string[]) {
  issuer.user = { sub: `u-${groups.join("-")}-${Math.random()}`, name: "Ada", groups };
  const jar: Jar = new Map();
  const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
  remember(jar, login);
  const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
  const callback = await fetch(auth.headers.get("location")!, { redirect: "manual", headers: { cookie: header(jar) } });
  remember(jar, callback);
  const sess = await fetch(`${base()}/api/v1/session`, { headers: { cookie: header(jar) } });
  const body = (await sess.json()) as Any;
  return { jar, csrf: body.csrf as string, callback, idToken: issuer.issued.at(-1)! };
}
const logout = (u: { jar: Jar; csrf?: string }, extra: Record<string, string> = {}) =>
  fetch(`${base()}/auth/logout`, { method: "POST", redirect: "manual", headers: { cookie: header(u.jar), ...(u.csrf ? { "x-paneloom-csrf": u.csrf } : {}), ...extra } });
const setRp = (v: unknown) => s.api("PUT", settingsPath, { includeSamples: false, rpLogout: v }, { token: TOKEN });
const adminGet = async () => (await s.api("GET", settingsPath, undefined, { token: TOKEN })).body as Any;

async function startOidc(withEndpoint: boolean, env: Record<string, string> = {}) {
  await s?.stop();
  await issuer?.close();
  issuer = await startRpIssuer(withEndpoint);
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform", ...env });
}
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});
beforeAll(() => createFixtures(), 120_000);

describe("with a provider that has an end_session_endpoint", () => {
  beforeAll(() => startOidc(true), 120_000);

  describe("the setting", () => {
    it("is off by default for an admin, and rpLogoutAvailable is true", async () => {
      const b = await adminGet();
      expect(b.rpLogout).toBe(false);
      expect(b.rpLogoutAvailable).toBe(true);
    });
    it("an admin turns it on and off: the answer of PUT and GET carry it, the other keys stay", async () => {
      const before = await adminGet();
      const on = await setRp(true);
      expect(on.status).toBe(200);
      expect((on.body as Any).rpLogout).toBe(true);
      expect((on.body as Any).rpLogoutAvailable).toBe(true);
      expect((await adminGet()).rpLogout).toBe(true);
      expect((await adminGet()).categoryValues).toBe(before.categoryValues);
      // absent leaves it unchanged
      expect((await s.api("PUT", settingsPath, { includeSamples: false, categoryValues: before.categoryValues }, { token: TOKEN })).status).toBe(200);
      expect((await adminGet()).rpLogout).toBe(true);
      expect((await (await setRp(false)).body as Any).rpLogout).toBe(false);
      expect((await adminGet()).rpLogout).toBe(false);
    });
    it("a non-boolean is 400 invalid_request and nothing changes", async () => {
      await setRp(true);
      for (const v of ["yes", 1, null, {}]) {
        const r = await setRp(v);
        expect(r.status, JSON.stringify(v)).toBe(400);
        expect((r.body as Any).error).toBe("invalid_request");
      }
      expect((await adminGet()).rpLogout).toBe(true);
      await setRp(false);
    });
    it("it stays after a restart of the service (stored, not in memory)", async () => {
      await setRp(true);
      // a restart with reset would clear the database: start again on the same one
      await s.stop();
      s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" }, { reset: false });
      expect((await adminGet()).rpLogout).toBe(true);
      await setRp(false);
    }, 240_000);
    it("an editor and a viewer get neither key; a PUT with rpLogout is 403 and changes nothing", async () => {
      for (const group of ["analytics", "eng"]) {
        const u = await signIn([group]);
        const get = await fetch(`${base()}${settingsPath}`, { headers: { cookie: header(u.jar) } });
        expect(get.status).toBe(200);
        const b = (await get.json()) as Any;
        expect(b, group).not.toHaveProperty("rpLogout");
        expect(b, group).not.toHaveProperty("rpLogoutAvailable");
        const put = await fetch(`${base()}${settingsPath}`, { method: "PUT", headers: { cookie: header(u.jar), "x-paneloom-csrf": u.csrf, "content-type": "application/json" }, body: JSON.stringify({ includeSamples: false, rpLogout: true }) });
        expect(put.status, group).toBe(403);
      }
      expect((await adminGet()).rpLogout ?? false).toBe(false);
    });
  });

  describe("POST /auth/logout", () => {
    it("setting on: 200 with endSession holding id_token_hint, client_id and post_logout_redirect_uri=PUBLIC_URL/; the cookie is cleared", async () => {
      await setRp(true);
      const u = await signIn(["platform"]);
      const r = await logout(u);
      expect(r.status).toBe(200);
      const { endSession } = (await r.json()) as { endSession: string };
      const url = new URL(endSession);
      expect(url.origin + url.pathname).toBe(issuer.endSessionEndpoint);
      expect(url.searchParams.get("id_token_hint")).toBe(u.idToken);
      expect(url.searchParams.get("client_id")).toBe(issuer.clientId);
      expect(url.searchParams.get("post_logout_redirect_uri")).toBe(`http://127.0.0.1:${s.port}/`);
      expect(url.searchParams.has("state"), "no state").toBe(false);
      const cleared = r.headers.getSetCookie().filter((c) => /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c));
      expect(cleared.length).toBeGreaterThan(0);
      remember(u.jar, r);
      expect((await fetch(`${base()}/api/v1/session`, { headers: { cookie: header(u.jar) } })).status).toBe(401);
      await setRp(false);
    });
    it("setting off: 302 to / with the cookie cleared, as before", async () => {
      const u = await signIn(["platform"]);
      const r = await logout(u);
      expect(r.status).toBe(302);
      expect(r.headers.get("location")).toBe("/");
      expect(r.headers.getSetCookie().some((c) => /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c))).toBe(true);
    });
    it("the setting is read at sign-out: on after sign-in gives client_id alone; off after sign-in gives 302", async () => {
      const before = await signIn(["platform"]); // signed in with the setting off: no token kept
      await setRp(true);
      const r = await logout(before);
      expect(r.status).toBe(200);
      const url = new URL(((await r.json()) as Any).endSession);
      expect(url.searchParams.has("id_token_hint")).toBe(false);
      expect(url.searchParams.get("client_id")).toBe(issuer.clientId);
      const after = await signIn(["platform"]); // signed in with it on
      await setRp(false);
      const r2 = await logout(after);
      expect(r2.status).toBe(302);
      expect(r2.headers.get("location")).toBe("/");
    });
    it("a refused request is 403 csrf with no Set-Cookie and no endSession, setting on or off", async () => {
      for (const on of [false, true]) {
        await setRp(on);
        const u = await signIn(["platform"]);
        const cases: Response[] = [
          await logout({ jar: u.jar }), // no CSRF header
          await logout(u, { "x-paneloom-csrf": "wrong" }),
          await logout(u, { origin: "https://evil.example" }),
        ];
        for (const r of cases) {
          expect(r.status, `on=${on}`).toBe(403);
          expect(r.headers.getSetCookie(), `on=${on}`).toEqual([]);
          const txt = await r.text();
          expect(JSON.parse(txt)).toEqual({ error: "csrf" });
          expect(txt).not.toContain("endSession");
        }
        // the session is still valid
        expect((await fetch(`${base()}/api/v1/session`, { headers: { cookie: header(u.jar) } })).status).toBe(200);
      }
      await setRp(false);
    });
  });

  describe("the ID token", () => {
    it("is dropped when the sealed cookie would pass 3 500 bytes: sign-in still works, sign-out sends client_id only", async () => {
      await setRp(true);
      issuer.pad = 4000;
      const u = await signIn(["platform"]);
      issuer.pad = 0;
      expect(u.callback.status).toBe(302);
      const session = u.callback.headers.getSetCookie().find((c) => !/Max-Age=0/i.test(c) && c.split("=")[1]!.split(";")[0]!.length > 20)!;
      expect(session.split(";")[0]!.length, "the cookie value is under the cap").toBeLessThanOrEqual(3500);
      const r = await logout(u);
      expect(r.status).toBe(200);
      const url = new URL(((await r.json()) as Any).endSession);
      expect(url.searchParams.has("id_token_hint")).toBe(false);
      expect(url.searchParams.get("client_id")).toBe(issuer.clientId);
      await setRp(false);
    });
    it("is never in a response body, a header or the log, with the setting on", async () => {
      await setRp(true);
      const u = await signIn(["platform"]);
      const sessBody = await (await fetch(`${base()}/api/v1/session`, { headers: { cookie: header(u.jar) } })).text();
      const callbackHeaders = JSON.stringify([...u.callback.headers]);
      const jwtBody = u.idToken.split(".")[1]!;
      for (const t of [sessBody, callbackHeaders, s.proc.stdout(), s.proc.stderr(), header(u.jar)]) {
        expect(t).not.toContain(u.idToken);
        expect(t).not.toContain(jwtBody);
      }
      // it is kept: the sign-out sends it back to the provider
      expect(new URL(((await (await logout(u)).json()) as Any).endSession).searchParams.get("id_token_hint")).toBe(u.idToken);
      await setRp(false);
    });
    it("with the setting off, the session cookie holds no part of the token", async () => {
      const u = await signIn(["platform"]);
      const jwtBody = u.idToken.split(".")[1]!;
      expect(header(u.jar)).not.toContain(jwtBody);
      expect(JSON.stringify([...u.callback.headers])).not.toContain(jwtBody);
      expect(u.callback.headers.getSetCookie().find((c) => c.split("=")[1]!.split(";")[0]!.length > 20)!.length, "a small cookie").toBeLessThan(2500);
    });
  });
});

describe("with a provider that has no end_session_endpoint", () => {
  beforeAll(() => startOidc(false), 120_000);

  it("rpLogoutAvailable is false and rpLogout still defaults to false", async () => {
    const b = await adminGet();
    expect(b.rpLogoutAvailable).toBe(false);
    expect(b.rpLogout).toBe(false);
  });
  it("the setting can still be turned on, but sign-out stays the 302", async () => {
    const on = await setRp(true);
    expect(on.status).toBe(200);
    expect((on.body as Any).rpLogout).toBe(true);
    const u = await signIn(["platform"]);
    const r = await logout(u);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/");
    expect(r.headers.getSetCookie().some((c) => /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c))).toBe(true);
    await setRp(false);
  });
  it("setting never on: sign-out is the 302", async () => {
    const u = await signIn(["platform"]);
    expect((await logout(u)).status).toBe(302);
  });
});

describe("token mode", () => {
  beforeAll(async () => {
    await s?.stop();
    s = await startService();
  }, 120_000);

  it("GET /api/v1/settings has neither rpLogout nor rpLogoutAvailable", async () => {
    const b = await adminGet();
    expect(b).toHaveProperty("categoryValues");
    expect(b).not.toHaveProperty("rpLogout");
    expect(b).not.toHaveProperty("rpLogoutAvailable");
  });
  it("PUT answers hold neither key", async () => {
    const r = await s.api("PUT", settingsPath, { includeSamples: false, categoryValues: true }, { token: TOKEN });
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty("rpLogout");
    expect(r.body).not.toHaveProperty("rpLogoutAvailable");
  });
  // token-session-and-signout: GET stays 404; POST /auth/logout exists in token mode and, with no session, is 403 csrf
  it("GET /auth/logout is 404", async () => {
    expect((await fetch(`${base()}/auth/logout`)).status).toBe(404);
  });
  // it.fails until token-session-and-signout is merged
  it.fails("POST /auth/logout with no session is 403 csrf", async () => {
    const res = await fetch(`${base()}/auth/logout`, { method: "POST" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "csrf" });
  });
});
