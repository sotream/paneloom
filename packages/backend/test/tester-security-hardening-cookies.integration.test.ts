import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";

/*
 * Black-box tests of the change security-hardening, delta spec oidc-login ("Cookie names under https"), written from the delta
 * specs only. it.fails until security-hardening is merged. The service listens on plain http on 127.0.0.1 in every test; the
 * PUBLIC_URL decides the mode, and the tests carry the cookies by hand (a client would not send a Secure cookie over http).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Jar = Map<string, string>;
const HTTPS = "https://paneloom.example.test";
let issuer: FakeIssuer;
let s: Service | undefined;
const base = () => `http://127.0.0.1:${s!.port}`;

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
}, 120_000);
afterEach(async () => {
  await s?.stop();
  s = undefined;
});

const start = async (publicUrl: string) => {
  s = await startService({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: publicUrl, OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
};
const pairs = (res: Response) => res.headers.getSetCookie().map((c) => ({ raw: c, name: c.split("=")[0]!, value: c.split(";")[0]!.slice(c.indexOf("=") + 1) }));
const cookieHeader = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const keep = (jar: Jar, res: Response) => {
  for (const c of pairs(res)) {
    if (c.value === "" || /Max-Age=0/i.test(c.raw)) jar.delete(c.name);
    else jar.set(c.name, c.value);
  }
};

async function signIn(sub = "pt-hard") {
  issuer.user = { sub, name: `Name ${sub}`, groups: ["analytics"] };
  const jar: Jar = new Map();
  const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
  keep(jar, login);
  const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
  // the redirect goes to PUBLIC_URL, which is not reachable here: the service is on 127.0.0.1
  const back = new URL(auth.headers.get("location")!);
  const cb = await fetch(`${base()}${back.pathname}${back.search}`, { redirect: "manual", headers: { cookie: cookieHeader(jar) } });
  const afterLogin = new Map(jar);
  keep(jar, cb);
  return { jar, login, cb, loginJar: afterLogin };
}
const session = async (cookie: string) => (await fetch(`${base()}/api/v1/session`, { headers: { cookie } })).status;
const attr = (raw: string, re: RegExp) => re.test(raw);

describe("under an https PUBLIC_URL", () => {
  it.fails("the login cookie is __Secure-paneloom_login with Path=/auth and Secure", async () => {
    await start(HTTPS);
    const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
    const c = pairs(login).find((x) => x.name.endsWith("paneloom_login"));
    expect(c, "a login cookie").toBeTruthy();
    expect(c!.name).toBe("__Secure-paneloom_login");
    expect(attr(c!.raw, /;\s*Secure/i)).toBe(true);
    expect(attr(c!.raw, /;\s*Path=\/auth(;|$)/i)).toBe(true);
  });

  it.fails("sign-in sets __Host-paneloom_session with Secure, Path=/ and no Domain, and it works when sent back", async () => {
    await start(HTTPS);
    const { cb, jar } = await signIn();
    expect(cb.status).toBe(302);
    const c = pairs(cb).find((x) => x.name.endsWith("paneloom_session"));
    expect(c, "a session cookie").toBeTruthy();
    expect(c!.raw.startsWith("__Host-paneloom_session=")).toBe(true);
    expect(attr(c!.raw, /;\s*Secure/i)).toBe(true);
    expect(attr(c!.raw, /;\s*Path=\/(;|$)/i)).toBe(true);
    expect(attr(c!.raw, /;\s*Domain=/i)).toBe(false);
    expect(await session(cookieHeader(jar))).toBe(200);
  });

  it.fails("the callback clears the login cookie under its https name", async () => {
    await start(HTTPS);
    const { cb } = await signIn();
    const cleared = pairs(cb).find((x) => x.name.endsWith("paneloom_login"));
    expect(cleared?.name).toBe("__Secure-paneloom_login");
    expect(/Max-Age=0/i.test(cleared!.raw) || cleared!.value === "").toBe(true);
  });

  it.fails("a valid session value planted as paneloom_session is 401", async () => {
    await start(HTTPS);
    const { jar } = await signIn();
    const value = [...jar].find(([k]) => k.endsWith("paneloom_session"))![1];
    expect(await session(`paneloom_session=${value}`)).toBe(401);
    expect(await session(`__Host-paneloom_session=${value}`)).toBe(200);
  });

  it.fails("upgrade: a browser holding paneloom_session is 401; a new sign-in sets __Host-paneloom_session and works", async () => {
    await start(HTTPS);
    const { jar } = await signIn("pt-hard-up");
    const value = [...jar].find(([k]) => k.endsWith("paneloom_session"))![1];
    expect(await session(`paneloom_session=${value}`)).toBe(401);
    const again = await signIn("pt-hard-up");
    expect([...again.jar.keys()].some((k) => k === "__Host-paneloom_session")).toBe(true);
    expect(await session(cookieHeader(again.jar))).toBe(200);
  });

  it.fails("sign-out clears __Host-paneloom_session and not paneloom_session; the session is then 401", async () => {
    await start(HTTPS);
    const { jar } = await signIn("pt-hard-out");
    const copy = new Map(jar);
    const csrf = (await (await fetch(`${base()}/api/v1/session`, { headers: { cookie: cookieHeader(jar) } })).json() as Any).csrf as string;
    const out = await fetch(`${base()}/auth/logout`, { method: "POST", redirect: "manual", headers: { cookie: cookieHeader(jar), "x-paneloom-csrf": csrf } });
    expect(out.status).toBe(302);
    const cleared = pairs(out).map((c) => c.name);
    expect(cleared).toContain("__Host-paneloom_session");
    expect(cleared).not.toContain("paneloom_session");
    const host = pairs(out).find((c) => c.name === "__Host-paneloom_session")!;
    expect(/Max-Age=0/i.test(host.raw) || host.value === "").toBe(true);
    expect(await session(cookieHeader(copy))).toBe(401);
  });

  it.fails("a failed sign-in: 302 to /?notice=oidc_failed, no session cookie, the login cookie cleared under the https name", async () => {
    await start(HTTPS);
    const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
    const jar: Jar = new Map();
    keep(jar, login);
    const cb = await fetch(`${base()}/auth/callback?code=bad&state=wrong`, { redirect: "manual", headers: { cookie: cookieHeader(jar) } });
    expect(cb.status).toBe(302);
    expect(cb.headers.get("location")).toBe("/?notice=oidc_failed");
    const set = pairs(cb);
    expect(set.some((c) => c.name.endsWith("paneloom_session") && c.value !== "")).toBe(false);
    const cleared = set.find((c) => c.name.endsWith("paneloom_login"));
    expect(cleared?.name).toBe("__Secure-paneloom_login");
  });
});

describe("under an http PUBLIC_URL", () => {
  it("sign-in sets paneloom_session without Secure and it works; the login cookie is paneloom_login", async () => {
    await start("http://127.0.0.1:{port}");
    const { login, cb, jar } = await signIn("pt-hard-http");
    const l = pairs(login).find((x) => x.name.endsWith("paneloom_login"))!;
    expect(l.name).toBe("paneloom_login");
    const c = pairs(cb).find((x) => x.name.endsWith("paneloom_session"))!;
    expect(c.name).toBe("paneloom_session");
    expect(attr(c.raw, /;\s*Secure/i)).toBe(false);
    expect(await session(cookieHeader(jar))).toBe(200);
  });

  it("a session value planted under the https name __Host-paneloom_session is 401", async () => {
    await start("http://127.0.0.1:{port}");
    const { jar } = await signIn("pt-hard-http2");
    const value = jar.get("paneloom_session")!;
    expect(await session(`__Host-paneloom_session=${value}`)).toBe(401);
  });

  it("sign-out clears paneloom_session", async () => {
    await start("http://127.0.0.1:{port}");
    const { jar } = await signIn("pt-hard-http3");
    const csrf = ((await (await fetch(`${base()}/api/v1/session`, { headers: { cookie: cookieHeader(jar) } })).json()) as Any).csrf as string;
    const out = await fetch(`${base()}/auth/logout`, { method: "POST", redirect: "manual", headers: { cookie: cookieHeader(jar), "x-paneloom-csrf": csrf } });
    expect(out.status).toBe(302);
    expect(pairs(out).map((c) => c.name)).toContain("paneloom_session");
  });

  it("a failed sign-in is 302 to /?notice=oidc_failed with no session cookie", async () => {
    await start("http://127.0.0.1:{port}");
    const cb = await fetch(`${base()}/auth/callback?code=bad&state=wrong`, { redirect: "manual" });
    expect(cb.status).toBe(302);
    expect(cb.headers.get("location")).toBe("/?notice=oidc_failed");
    expect(pairs(cb).some((c) => c.name.endsWith("paneloom_session") && c.value !== "")).toBe(false);
  });
});
