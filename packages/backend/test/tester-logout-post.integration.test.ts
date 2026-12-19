import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";

/*
 * Black-box tests of the change logout-post, written by the tester from oidc-login "Sign-out is POST only", roles "No role
 * means no access" (the csrf of the no_access answer) and shell "Account menu". Part 1 is HTTP against the fake issuer
 * (tasks 5.1); part 2 is the browser (5.2 cross-site pages, 5.3 the app) and skips without a built frontend or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Jar = Map<string, string>;
const root = resolve(import.meta.dirname, "../../..");
const dist = resolve(root, "packages/frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(root, "packages/storybook/node_modules", p)).href;
const CLEARED = "paneloom_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax";
const OIDC_ENV = (issuer: FakeIssuer) => ({
  AUTH_MODE: "oidc",
  OIDC_ISSUER: issuer.url,
  OIDC_CLIENT_ID: issuer.clientId,
  OIDC_PROVIDER_NAME: "Acme",
  PUBLIC_URL: "http://127.0.0.1:{port}",
  OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform",
});

let issuer: FakeIssuer;
let s: Service;
let st: Service; // token mode
const base = () => `http://127.0.0.1:${s.port}`;
const remember = (jar: Jar, res: Response) => {
  for (const c of res.headers.getSetCookie()) {
    const pair = c.split(";")[0]!;
    const eq = pair.indexOf("=");
    if (pair.slice(eq + 1) === "" || /Max-Age=0/i.test(c)) jar.delete(pair.slice(0, eq));
    else jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
};
const cookie = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

/** The code flow by hand against the fake issuer; returns the cookie jar and what GET /session answered. */
async function signIn(user: Record<string, unknown>) {
  issuer.user = user as Any;
  const jar: Jar = new Map();
  const login = await fetch(`${base()}/auth/login`, { redirect: "manual" });
  remember(jar, login);
  const auth = await fetch(login.headers.get("location")!, { redirect: "manual" });
  const cb = await fetch(auth.headers.get("location")!, {
    redirect: "manual",
    headers: { cookie: cookie(jar) },
  });
  remember(jar, cb);
  const r = await session(jar);
  return { jar, csrf: r.body?.csrf as string | undefined, status: r.status, body: r.body };
}
const session = async (jar: Jar | string) => {
  const res = await fetch(`${base()}/api/v1/session`, {
    headers: { cookie: typeof jar === "string" ? jar : cookie(jar) },
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as Any };
};
const out = (method: string, headers: Record<string, string>, url = base()) =>
  fetch(`${url}/auth/logout`, { method, headers, redirect: "manual" });
const user = (n: string) => ({ sub: `lp-${n}`, name: `Lp ${n}`, groups: ["analytics"] });

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
}, 60_000);
afterAll(async () => {
  await issuer?.close();
});

describe("HTTP", () => {
  beforeAll(async () => {
    s = await startService(OIDC_ENV(issuer), { reset: false });
    st = await startService({}, { reset: false });
  }, 180_000);
  afterAll(async () => {
    await s?.stop();
    await st?.stop();
  });

  for (const origin of [undefined, "PUBLIC"]) {
    it(`a proper POST signs out: 302 to /, the exact cleared cookie, then 401 (${origin ? "Origin PUBLIC_URL" : "no Origin"})`, async () => {
      const a = await signIn(user(`ok-${origin ?? "none"}`));
      expect(a.status).toBe(200);
      expect(a.csrf, "a cookie session gets csrf").toBeTruthy();
      const res = await out("POST", {
        cookie: cookie(a.jar),
        "x-paneloom-csrf": a.csrf!,
        ...(origin ? { origin: base() } : {}),
      });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/");
      expect(res.headers.getSetCookie()).toEqual([CLEARED]);
      remember(a.jar, res);
      expect((await session(a.jar)).status).toBe(401);
    });
  }

  for (const method of ["GET", "HEAD"]) {
    it(`${method} does not sign out: 404, no Set-Cookie, the session still 200 (with and without the header)`, async () => {
      const a = await signIn(user(`m-${method}`));
      for (const h of [{}, { "x-paneloom-csrf": a.csrf! }] as Record<string, string>[]) {
        const res = await out(method, { cookie: cookie(a.jar), ...h });
        expect(res.status).toBe(404);
        expect(res.headers.getSetCookie()).toEqual([]);
        if (method === "GET") expect(await res.json()).toEqual({ error: "not_found" });
        expect((await session(a.jar)).status).toBe(200);
      }
    });
  }

  it("a POST with no header, an empty one, another session's value, one character changed, a foreign Origin: 403 csrf, no Set-Cookie, the session still 200", async () => {
    const a = await signIn(user("refuse-a"));
    const b = await signIn(user("refuse-b"));
    const changed = a.csrf!.slice(0, -1) + (a.csrf!.endsWith("A") ? "B" : "A");
    const cases: [string, Record<string, string>][] = [
      ["no header", {}],
      ["empty header", { "x-paneloom-csrf": "" }],
      ["another session's value", { "x-paneloom-csrf": b.csrf! }],
      ["one character changed", { "x-paneloom-csrf": changed }],
      ["foreign Origin", { "x-paneloom-csrf": a.csrf!, origin: "https://evil.example" }],
    ];
    for (const [what, h] of cases) {
      const res = await out("POST", { cookie: cookie(a.jar), ...h });
      expect(res.status, what).toBe(403);
      expect(await res.json(), what).toEqual({ error: "csrf" });
      expect(res.headers.getSetCookie(), what).toEqual([]);
    }
    expect((await session(a.jar)).status).toBe(200);
    expect((await session(b.jar)).status, "the other session is untouched").toBe(200);
  });

  // a browser form can only send urlencoded, multipart or text/plain bodies and cannot set x-paneloom-csrf. The server answers
  // 415 bad_request to urlencoded bodies on any POST (before the CSRF rule), so such a form cannot sign anyone out either way.
  it("a form-shaped POST (urlencoded, multipart, text/plain; no header, foreign Origin) signs no one out and sets no cookie", async () => {
    const a = await signIn(user("form-shape"));
    for (const ct of [
      "application/x-www-form-urlencoded",
      "multipart/form-data; boundary=x",
      "text/plain",
    ]) {
      for (const origin of [undefined, "https://evil.example"]) {
        const r = await fetch(`${base()}/auth/logout`, {
          method: "POST",
          redirect: "manual",
          headers: { cookie: cookie(a.jar), "content-type": ct, ...(origin ? { origin } : {}) },
          body: "x-paneloom-csrf=guess",
        });
        expect([403, 415], `${ct} ${origin}`).toContain(r.status);
        expect(r.headers.getSetCookie()).toEqual([]);
      }
    }
    expect((await session(a.jar)).status).toBe(200);
  });

  it("a POST with no cookie and with an altered cookie: 403 csrf, no Set-Cookie", async () => {
    const a = await signIn(user("nocookie"));
    const altered = [...a.jar]
      .map(([k, v]) => `${k}=${v.slice(0, -2)}${v.endsWith("xx") ? "yy" : "xx"}`)
      .join("; ");
    for (const c of [undefined, altered]) {
      const res = await out("POST", { ...(c ? { cookie: c } : {}), "x-paneloom-csrf": a.csrf! });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "csrf" });
      expect(res.headers.getSetCookie()).toEqual([]);
    }
    expect((await session(a.jar)).status).toBe(200);
  });

  it("a person with no role: the no_access answer carries csrf, and it signs out", async () => {
    const a = await signIn({ sub: "lp-none", name: "Lp none", groups: ["nobody"] });
    expect(a.status).toBe(403);
    expect(a.body.error).toBe("no_access");
    expect(typeof a.body.csrf, "csrf on the no_access answer of a cookie session").toBe("string");
    const res = await out("POST", {
      cookie: cookie(a.jar),
      "x-paneloom-csrf": a.body.csrf ?? "",
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.getSetCookie()).toEqual([CLEARED]);
    remember(a.jar, res);
    expect((await session(a.jar)).status).toBe(401);
  });

  it("a person with no role cannot sign out with no header (403 csrf)", async () => {
    const a = await signIn({ sub: "lp-none2", name: "Lp none2", groups: ["nobody"] });
    const res = await out("POST", { cookie: cookie(a.jar) });
    expect(res.status).toBe(403);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect((await session(a.jar)).status).toBe(403);
  });

  it("a bearer JWT with no role: no_access with no csrf", async () => {
    const r = await s.api("GET", "/api/v1/session", undefined, {
      token: issuer.token({ sub: "lp-bearer-none", groups: ["nobody"] }),
    });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe("no_access");
    expect(r.body).not.toHaveProperty("csrf");
  });

  // token-session-and-signout: GET stays 404 in token mode, POST now signs a token session out
  it("token mode: GET and HEAD /auth/logout answer 404 with no Set-Cookie", async () => {
    for (const method of ["GET", "HEAD"]) {
      const res = await fetch(`http://127.0.0.1:${st.port}/auth/logout`, {
        method,
        redirect: "manual",
        headers: { "x-paneloom-csrf": "x" },
      });
      expect(res.status, method).toBe(404);
      expect(res.headers.getSetCookie()).toEqual([]);
    }
  });

  // it.fails until token-session-and-signout is merged: POST /auth/logout exists in token mode (a POST with no session is 403 csrf)
  it.fails("token mode: POST /auth/logout with no session answers 403 csrf, no Set-Cookie", async () => {
    const res = await fetch(`http://127.0.0.1:${st.port}/auth/logout`, {
      method: "POST",
      redirect: "manual",
      headers: { "x-paneloom-csrf": "x" },
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "csrf" });
    expect(res.headers.getSetCookie()).toEqual([]);
  });
});

describe("browser", () => {
  let pw: Any;
  let browser: Any;
  let sb2: Service; // oidc, with the built app
  let sbt: Service; // token mode, with the built app
  let attacker: Server;
  let attackerPort = 0;
  let ready = false;

  beforeAll(async () => {
    if (!existsSync(resolve(dist, "index.html")))
      return console.warn(
        "tester-logout-post: browser part skipped, packages/frontend/dist is not built",
      );
    try {
      pw = await import(sb("playwright-core/index.mjs"));
      browser = await pw.chromium.launch(
        process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
      );
    } catch (e) {
      return console.warn(
        `tester-logout-post: browser part skipped, no browser (${String(e).split("\n")[0]})`,
      );
    }
    sb2 = await startService({ STATIC_DIR: dist, ...OIDC_ENV(issuer) }, { reset: false });
    sbt = await startService({ STATIC_DIR: dist }, { reset: false });
    attacker = createServer((req, res) => {
      const u = new URL(req.url!, "http://x");
      const target = u.searchParams.get("t")!;
      const html: Record<string, string> = {
        img: `<img src="${target}/auth/logout">`,
        nav: `<script>location.href="${target}/auth/logout"</script>`,
        formEmpty: `<form method="post" action="${target}/auth/logout"></form><script>document.forms[0].submit()</script>`,
        formField: `<form method="post" action="${target}/auth/logout"><input name="x-paneloom-csrf" value="guess"></form><script>document.forms[0].submit()</script>`,
        formText: `<form method="post" enctype="text/plain" action="${target}/auth/logout"><input name="x-paneloom-csrf" value="guess"></form><script>document.forms[0].submit()</script>`,
        fetchPlain: `<script>fetch("${target}/auth/logout",{method:"POST",credentials:"include"}).catch(()=>{})</script>`,
        fetchHeader: `<script>fetch("${target}/auth/logout",{method:"POST",credentials:"include",headers:{"x-paneloom-csrf":"guess"}}).catch(()=>{})</script>`,
      };
      res.setHeader("content-type", "text/html");
      res.end(`<!doctype html><title>attacker</title>${html[u.pathname.slice(1)] ?? ""}`);
    });
    await new Promise<void>((r) => attacker.listen(0, "127.0.0.1", r));
    attackerPort = (attacker.address() as Any).port;
    ready = true;
  }, 180_000);
  afterAll(async () => {
    await browser?.close();
    await sb2?.stop();
    await sbt?.stop();
    attacker?.close();
  });

  const signedIn = async (u: Record<string, unknown>) => {
    issuer.user = u as Any;
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const reqs: { url: string; method: string; csrf?: string }[] = [];
    page.on("request", (r: Any) =>
      reqs.push({ url: r.url(), method: r.method(), csrf: r.headers()["x-paneloom-csrf"] }),
    );
    await page.goto(`http://127.0.0.1:${sb2.port}/`);
    await page.getByText("Sign in with Acme").click();
    return { context, page, reqs };
  };
  const logoutReqs = <T extends { url: string }>(reqs: T[]) =>
    reqs.filter((r) => new URL(r.url).pathname === "/auth/logout");

  const ATTACKS = ["img", "nav", "formEmpty", "formField", "formText", "fetchPlain", "fetchHeader"];
  // the GET-based ones sign the person out on main; the POST ones are refused (or unrouted) there
  for (const host of ["127.0.0.1", "localhost"]) {
    for (const kind of ATTACKS) {
      const t = it;
      t(
        `cross-site ${kind} from ${host}:port does not sign the person out`,
        async () => {
          if (!ready) return;
          const { context, page } = await signedIn({
            sub: `lp-x-${host}-${kind}`,
            name: "Lp X",
            groups: ["analytics"],
          });
          await page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
          const seen: string[] = [];
          const answers: string[] = [];
          context.on("request", async (r: Any) => {
            if (new URL(r.url()).pathname !== "/auth/logout") return;
            const h = await r.allHeaders();
            seen.push(`${r.method()} cookie=${h["cookie"] ? "sent" : "none"}`);
          });
          context.on("response", async (r: Any) => {
            if (new URL(r.url()).pathname !== "/auth/logout") return;
            const h = await r.allHeaders();
            answers.push(`${r.status()}${h["set-cookie"] ? " set-cookie" : ""}`);
          });
          const evil = await context.newPage();
          await evil
            .goto(
              `http://${host}:${attackerPort}/${kind}?t=${encodeURIComponent(`http://127.0.0.1:${sb2.port}`)}`,
            )
            .catch(() => {});
          await evil.waitForTimeout(1200);
          expect(seen.length, "the attack request really reached /auth/logout").toBeGreaterThan(0);
          // the answer to the attack request is never a sign-out
          if (kind.startsWith("form") || kind.startsWith("fetch")) {
            expect(
              answers.filter((x) => x.includes("set-cookie")),
              "no Set-Cookie",
            ).toEqual([]);
            expect(
              answers.filter((x) => x.startsWith("302")),
              "never a sign-out redirect",
            ).toEqual([]);
          }
          const r = await context.request.get(`http://127.0.0.1:${sb2.port}/api/v1/session`);
          expect(r.status()).toBe(200);
          await page.reload();
          await page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
          await context.close();
        },
        60_000,
      );
    }
  }

  const menuSignOut = async (page: Any) => {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
  };

  it("the account menu's Sign out sends exactly one POST /auth/logout with x-paneloom-csrf, ends on the sign-in screen, and a reload stays signed out", async () => {
    if (!ready) return;
    const { context, page, reqs } = await signedIn({
      sub: "lp-menu",
      name: "Lp Menu",
      groups: ["analytics"],
    });
    await page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
    const n = logoutReqs(reqs).length;
    await menuSignOut(page);
    await page.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
    const l = logoutReqs(reqs).slice(n);
    expect(l.map((r) => r.method)).toEqual(["POST"]);
    expect(l[0]!.csrf, "x-paneloom-csrf set").toBeTruthy();
    await page.reload();
    await page.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
    expect(await page.getByRole("button", { name: "Account menu" }).count()).toBe(0);
    await context.close();
  }, 60_000);

  it("the No access 'Sign out' is a secondary button that sends exactly one POST /auth/logout with the csrf of the no_access answer, and a reload stays signed out", async () => {
    if (!ready) return;
    const { context, page, reqs } = await signedIn({
      sub: "lp-noaccess",
      name: "Lp None",
      groups: ["nobody"],
    });
    await page.getByRole("heading", { level: 1, name: "No access" }).waitFor({ timeout: 15_000 });
    const btn = page.getByRole("button", { name: "Sign out" });
    expect(await btn.count(), "role button").toBe(1);
    expect(await btn.getAttribute("class")).toMatch(/pl-button--secondary/);
    const n = logoutReqs(reqs).length;
    await btn.click();
    await page.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
    const l = logoutReqs(reqs).slice(n);
    expect(l.map((r) => r.method)).toEqual(["POST"]);
    expect(l[0]!.csrf).toBeTruthy();
    await page.reload();
    await page.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
    await context.close();
  }, 60_000);

  // it.fails until token-session-and-signout is merged: Sign out in token mode now sends one POST /auth/logout with the CSRF value
  it.fails("token mode: Sign out sends one POST /auth/logout with x-paneloom-csrf and shows the sign-in screen", async () => {
    if (!ready) return;
    const context = await browser.newContext();
    const page = await context.newPage();
    const reqs: { url: string; method: string; csrf?: string }[] = [];
    page.on("request", (r: Any) => reqs.push({ url: r.url(), method: r.method(), csrf: r.headers()["x-paneloom-csrf"] }));
    await page.goto(`http://127.0.0.1:${sbt.port}/`);
    await page.getByLabel("Access token").fill("integration-token-0123456789abcdef");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
    await menuSignOut(page);
    await page.getByText("Use the access token your admin gave you.").waitFor({ timeout: 15_000 });
    const l = logoutReqs(reqs);
    expect(l.map((r) => r.method)).toEqual(["POST"]);
    expect(l[0]!.csrf).toBeTruthy();
    await context.close();
  }, 60_000);
});
