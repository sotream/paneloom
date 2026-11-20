import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";

/*
 * Black-box tests of sign-in-page, oidc-login "Login and callback" (MODIFIED): every refusal of GET /auth/callback is a
 * 302 to /?notice=oidc_failed, no session cookie, the login cookie cleared, an empty body that is not text/html, and no
 * part of the input in the Location, the body or the log. Success sets the session cookie and clears the login cookie.
 * "Expired login cookie" cannot be aged from outside (a sealed cookie, a 10-minute life), so a garbled cookie stands in.
 */

let s: Service;
let issuer: FakeIssuer;
const base = () => `http://127.0.0.1:${s.port}`;
const CANARY = "zq9canaryXk7";
const nameOf = (c: string) => c.split(";")[0]!.split("=")[0]!;
const valueOf = (c: string) => c.split(";")[0]!.slice(nameOf(c).length + 1);
const expires = (c: string) => valueOf(c) === "" || /Max-Age=0|Max-Age=-/i.test(c) || /Expires=Thu, 01 Jan 1970/i.test(c);

/** /auth/login then /authorize: the login cookie pair and the callback address the issuer built. */
async function begin() {
  const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
  expect(login.status).toBe(302);
  const setCookies = login.headers.getSetCookie();
  expect(setCookies.length, "login sets its cookie").toBeGreaterThan(0);
  const cookie = setCookies.map((c) => c.split(";")[0]!).join("; ");
  const loginName = nameOf(setCookies[0]!);
  const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
  const cb = new URL(auth.headers.get("location")!);
  return { cookie, loginName, cb };
}

async function refusal(url: URL | string, cookie: string | undefined, loginName: string, canaries: string[] = []) {
  const mark = s.proc.stdout().length + s.proc.stderr().length;
  const res = await fetch(url, { redirect: "manual", headers: cookie === undefined ? {} : { cookie } });
  const text = await res.text();
  const set = res.headers.getSetCookie();
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("/?notice=oidc_failed");
  expect(text, "empty body").toBe("");
  expect(res.headers.get("content-type") ?? "", "not html").not.toMatch(/text\/html/i);
  const live = set.filter((c) => !expires(c));
  expect(live, "no cookie is set to a live value").toEqual([]);
  expect(set.some((c) => nameOf(c) === loginName && expires(c)), "the login cookie is cleared").toBe(true);
  const log = (s.proc.stdout() + s.proc.stderr()).slice(mark);
  for (const k of canaries) {
    expect(res.headers.get("location")).not.toContain(k);
    expect(text).not.toContain(k);
    expect(log, `log holds ${k}`).not.toContain(k);
  }
}

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("every refusal of /auth/callback goes to the sign-in screen", () => {
  const withParams = (cb: URL, f: (p: URLSearchParams) => void) => {
    const u = new URL(cb);
    f(u.searchParams);
    return u;
  };

  it("a missing state", async () => {
    const { cookie, loginName, cb } = await begin();
    const code = cb.searchParams.get("code")!;
    await refusal(withParams(cb, (p) => p.delete("state")), cookie, loginName, [code]);
  });
  it("a wrong state", async () => {
    const { cookie, loginName, cb } = await begin();
    await refusal(withParams(cb, (p) => p.set("state", CANARY)), cookie, loginName, [CANARY, cb.searchParams.get("code")!]);
  });
  it("no login cookie", async () => {
    const { loginName, cb } = await begin();
    // no cookie at all: there is nothing to clear to a value, but the answer must still clear it
    await refusal(cb, undefined, loginName, [cb.searchParams.get("code")!, cb.searchParams.get("state")!]);
  });
  it("a garbled login cookie (stands in for an expired one)", async () => {
    const { loginName, cb } = await begin();
    await refusal(cb, `${loginName}=${CANARY}`, loginName, [CANARY, cb.searchParams.get("code")!]);
  });
  it("a missing code", async () => {
    const { cookie, loginName, cb } = await begin();
    await refusal(withParams(cb, (p) => p.delete("code")), cookie, loginName, [cb.searchParams.get("state")!]);
  });
  it("error=access_denied with an error_description canary (with and without a valid state)", async () => {
    const { cookie, loginName, cb } = await begin();
    const u = withParams(cb, (p) => { p.delete("code"); p.set("error", "access_denied"); p.set("error_description", CANARY); });
    await refusal(u, cookie, loginName, [CANARY, "access_denied", cb.searchParams.get("state")!]);
    const bare = `${base()}/auth/callback?error=access_denied&error_description=${CANARY}`;
    await refusal(bare, cookie, loginName, [CANARY, "access_denied"]);
    await refusal(bare, undefined, loginName, [CANARY, "access_denied"]);
  });
  it("error together with a valid code", async () => {
    const { cookie, loginName, cb } = await begin();
    await refusal(withParams(cb, (p) => p.set("error", CANARY)), cookie, loginName, [CANARY, cb.searchParams.get("code")!]);
  });
  it("error given twice and as an array", async () => {
    const { cookie, loginName, cb } = await begin();
    await refusal(`${base()}/auth/callback?error=${CANARY}a&error=${CANARY}b&state=${cb.searchParams.get("state")}`, cookie, loginName, [CANARY]);
    await refusal(`${base()}/auth/callback?error[]=${CANARY}a&error[]=${CANARY}b&error_description[]=${CANARY}c`, cookie, loginName, [CANARY]);
  });
  it("code and state given twice", async () => {
    const { cookie, loginName, cb } = await begin();
    await refusal(`${base()}/auth/callback?code=${CANARY}&code=${CANARY}2&state=${CANARY}&state=${CANARY}2`, cookie, loginName, [CANARY]);
    void cb;
  });
  it("a code the issuer rejects", async () => {
    const { cookie, loginName, cb } = await begin();
    await refusal(withParams(cb, (p) => p.set("code", CANARY)), cookie, loginName, [CANARY]);
  });
  it("a token endpoint that refuses every code", async () => {
    const { cookie, loginName, cb } = await begin();
    issuer.refuse = true;
    try {
      await refusal(cb, cookie, loginName, [cb.searchParams.get("code")!, "invalid_grant"]);
    } finally {
      issuer.refuse = false;
    }
  });
  it("a replayed code", async () => {
    const { cookie, loginName, cb } = await begin();
    const ok = await fetch(cb, { redirect: "manual", headers: { cookie } });
    expect(ok.headers.get("location")).toBe("/");
    await refusal(cb, cookie, loginName, [cb.searchParams.get("code")!]);
  });

  const TAMPER: [string, (c: Record<string, unknown>) => Record<string, unknown>][] = [
    ["a wrong nonce", (c) => ({ ...c, nonce: CANARY })],
    ["a missing nonce", (c) => ({ ...c, nonce: undefined })],
    ["a wrong audience", (c) => ({ ...c, aud: CANARY })],
    ["a wrong issuer", (c) => ({ ...c, iss: `http://127.0.0.1:1/${CANARY}` })],
    ["an expired token", (c) => ({ ...c, iat: 1000, exp: 2000 })],
  ];
  for (const [what, f] of TAMPER)
    it(`an ID token with ${what}`, async () => {
      const { cookie, loginName, cb } = await begin();
      issuer.tamper = f;
      try {
        await refusal(cb, cookie, loginName, [CANARY, cb.searchParams.get("code")!, cb.searchParams.get("state")!]);
      } finally {
        issuer.tamper = undefined;
      }
    });

  it("a refusal leaves no session: /api/v1/session with the cookies of the refusal is 401", async () => {
    const { cookie, loginName, cb } = await begin();
    await refusal(withParams(cb, (p) => p.set("state", "x")), cookie, loginName);
    const r = await fetch(`${base()}/api/v1/session`);
    expect(r.status).toBe(401);
  });
});

describe("the success path", () => {
  it("302 to /, a session cookie set and the login cookie cleared in the same answer", async () => {
    issuer.user = { sub: "pt-notice-ok", name: "Ok", groups: ["analytics"] };
    const { cookie, loginName, cb } = await begin();
    const res = await fetch(cb, { redirect: "manual", headers: { cookie } });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    const set = res.headers.getSetCookie();
    const live = set.filter((c) => !expires(c));
    expect(live.length, "a session cookie is set").toBe(1);
    expect(nameOf(live[0]!)).not.toBe(loginName);
    expect(set.some((c) => nameOf(c) === loginName && expires(c)), "the login cookie is cleared").toBe(true);
    const me = await fetch(`${base()}/api/v1/session`, { headers: { cookie: `${nameOf(live[0]!)}=${valueOf(live[0]!)}` } });
    expect(me.status).toBe(200);
  });
});
