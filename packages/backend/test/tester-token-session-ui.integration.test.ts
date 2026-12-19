import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it, type TestContext } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { base, mint, type Any } from "./tester-token-session-support.js";

/*
 * Browser tests of the change token-session-and-signout, written by the tester from the delta specs token-session ("The browser keeps
 * no token"), app-shell ("Sign-in and session"), app-navigation ("Account menu") and sign-in-page ("The No access screen"); tasks 2.3 and 2.4.
 * Skip without a built frontend (packages/frontend/dist) or a browser (set A11Y_BROWSER).
 * it.fails until token-session-and-signout is merged: the token session in the browser and the Notice of a failed sign-out.
 * Plain it: what main already does (a bad token text, 401/403 on sign-out load /, success loads / with no Notice).
 */

const root = resolve(import.meta.dirname, "../../..");
const dist = resolve(root, "packages/frontend/dist");
const sbm = (p: string) => pathToFileURL(resolve(root, "packages/storybook/node_modules", p)).href;
const NOTICE = "Sign-out did not complete. Try again.";

let pw: Any;
let browser: Any;
let issuer: FakeIssuer;
let tok: Service; // token mode
let oidc: Service;
let ready = false;
const need = (ctx: TestContext) => {
  if (!ready) ctx.skip();
};

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-token-session-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sbm("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-token-session-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  issuer = await startFakeIssuer();
  tok = await startService({ STATIC_DIR: dist });
  oidc = await startService(
    { STATIC_DIR: dist, AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, OIDC_PROVIDER_NAME: "Acme", PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "editor=analytics" },
    { reset: false },
  );
  ready = true;
}, 240_000);
afterAll(async () => {
  await browser?.close();
  await tok?.stop();
  await oidc?.stop();
  await issuer?.close();
});

interface Seen {
  url: string;
  method: string;
  auth?: string;
  csrf?: string;
  body?: string | null;
}
async function open(s: Service, init?: (page: Any) => Promise<void>) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const seen: Seen[] = [];
  let loads = 0;
  page.on("request", (r: Any) => seen.push({ url: r.url(), method: r.method(), auth: r.headers()["authorization"], csrf: r.headers()["x-paneloom-csrf"], body: r.postData() }));
  page.on("load", () => loads++);
  await init?.(page);
  await page.goto(base(s) + "/");
  return { context, page, seen, loads: () => loads };
}
const tokenSignIn = async (page: Any, token: string) => {
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
};
// "no session is left to end": the server's row is gone, then it answers 401 or 403, as the spec's scenario says
const gone = (status: number) => async (r: Any) => {
  await withClient((c) => c.query("DELETE FROM sessions"));
  await r.fulfill({ status, contentType: "application/json", body: '{"error":"x"}' });
};
const logoutCalls = (seen: Seen[]) => seen.filter((r) => new URL(r.url).pathname === "/auth/logout");

describe("the browser keeps no token (task 2.3)", () => {
  it.fails("after a sign-in nothing holds the token, no later call carries Authorization, and a reload stays signed in", async (ctx) => {
    need(ctx);
    const t = await mint(tok, "editor");
    const { context, page, seen } = await open(tok);
    await page.getByRole("heading", { name: "Sign in" }).waitFor({ timeout: 15_000 });
    await tokenSignIn(page, t.token);
    await page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
    const stores = await page.evaluate(() => JSON.stringify({ s: { ...sessionStorage }, l: { ...localStorage }, c: document.cookie }));
    expect(stores).not.toContain(t.token);
    const loginIdx = seen.findIndex((r) => new URL(r.url).pathname === "/auth/token-login");
    expect(loginIdx, "the token goes in a POST /auth/token-login").toBeGreaterThanOrEqual(0);
    expect(seen[loginIdx]!.method).toBe("POST");
    expect(seen[loginIdx]!.body).toContain(t.token);
    for (const r of seen.slice(loginIdx + 1)) {
      expect(r.auth, `${r.method} ${r.url}`).toBeUndefined();
      expect(r.url).not.toContain(t.token);
      expect(r.body ?? "").not.toContain(t.token);
    }
    expect(await page.evaluate(() => location.href)).not.toContain(t.token);
    expect(await page.content()).not.toContain(t.token);
    await page.reload();
    await page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
    expect(await page.getByRole("heading", { name: "Sign in" }).count()).toBe(0);
    await context.close();
  }, 60_000);

  it.fails("a leftover paneloom.token is removed and not read: the sign-in screen shows, no request carries its value", async (ctx) => {
    need(ctx);
    const t = await mint(tok, "editor"); // a token that would sign in if it were read
    const { context, page, seen } = await open(tok);
    await page.getByRole("heading", { name: "Sign in" }).waitFor({ timeout: 15_000 });
    await page.evaluate((v: string) => sessionStorage.setItem("paneloom.token", v), t.token);
    seen.length = 0;
    await page.reload();
    await page.getByRole("heading", { name: "Sign in" }).waitFor({ timeout: 15_000 });
    expect(await page.getByRole("button", { name: "Account menu" }).count()).toBe(0);
    expect(await page.evaluate(() => sessionStorage.getItem("paneloom.token"))).toBeNull();
    for (const r of seen) {
      expect(r.auth ?? "").not.toContain(t.token);
      expect(r.url).not.toContain(t.token);
    }
    await context.close();
  }, 60_000);

  it("a wrong token: the field is in error with the alert 'That token was not accepted.'", async (ctx) => {
    need(ctx);
    const { context, page } = await open(tok);
    await tokenSignIn(page, "not-a-real-token-0123456789");
    await page.getByRole("alert").filter({ hasText: "That token was not accepted." }).waitFor({ timeout: 15_000 });
    expect(await page.getByLabel("Access token").getAttribute("aria-invalid")).toBe("true");
    await context.close();
  }, 60_000);

  it.fails("an unreachable server: the error Notice, the field not in error and still holding the token", async (ctx) => {
    need(ctx);
    const { context, page } = await open(tok, async (p) => {
      await p.route("**/auth/token-login", (r: Any) => r.abort("connectionrefused"));
    });
    await tokenSignIn(page, "typed-value-0123456789");
    await page.getByRole("alert").filter({ hasText: "The server could not be reached. Try again in a moment." }).waitFor({ timeout: 15_000 });
    expect(await page.getByLabel("Access token").inputValue()).toBe("typed-value-0123456789");
    expect(await page.getByLabel("Access token").getAttribute("aria-invalid")).not.toBe("true");
    await context.close();
  }, 60_000);

  it.fails("a 429 from the login: 'Something went wrong. Try again.' as the error Notice, the field not in error", async (ctx) => {
    need(ctx);
    const { context, page } = await open(tok, async (p) => {
      await p.route("**/auth/token-login", (r: Any) => r.fulfill({ status: 429, contentType: "application/json", headers: { "retry-after": "30" }, body: '{"error":"rate_limited"}' }));
    });
    await tokenSignIn(page, "typed-value-0123456789");
    await page.getByRole("alert").filter({ hasText: "Something went wrong. Try again." }).waitFor({ timeout: 15_000 });
    expect(await page.getByLabel("Access token").getAttribute("aria-invalid")).not.toBe("true");
    expect(await page.getByRole("alert").filter({ hasText: "That token was not accepted." }).count()).toBe(0);
    await context.close();
  }, 60_000);
});

/** Signed in with the person's menu in oidc mode (the sign-out rules are the same in both modes), or with a token in token mode. */
async function signedIn(mode: "oidc" | "token", init?: (page: Any) => Promise<void>) {
  if (mode === "token") {
    const t = await mint(tok, "editor");
    const o = await open(tok, init);
    await tokenSignIn(o.page, t.token);
    await o.page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
    return o;
  }
  issuer.user = { sub: `ts-${Math.random()}`, name: "Ts User", groups: ["analytics"] } as Any;
  const o = await open(oidc, init);
  await o.page.getByText("Sign in with Acme").click();
  await o.page.getByRole("button", { name: "Account menu" }).waitFor({ timeout: 15_000 });
  return o;
}
const menuSignOut = async (page: Any) => {
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
};
const noticeOf = (page: Any) => page.getByRole("alert").filter({ hasText: NOTICE });
const signInScreen = (mode: "oidc" | "token", page: Any) => (mode === "oidc" ? page.getByText("Sign in with Acme") : page.getByRole("heading", { name: "Sign in" }));

describe("sign-out failure in the app (task 2.4)", () => {
  for (const mode of ["oidc", "token"] as const) {
    for (const [what, fulfill] of [["500", { status: 500, body: "{}" }], ["503", { status: 503, body: "{}" }], ["429", { status: 429, body: "{}" }], ["404", { status: 404, body: "{}" }], ["a network error", undefined]] as const) {
      it.fails(`${mode}: POST /auth/logout answers ${what}: the app stays, the Notice has role=alert under the bar above the screen, Sign out stays in the menu`, async (ctx) => {
        need(ctx);
        const { context, page, seen, loads } = await signedIn(mode, async (p) => {
          await p.route("**/auth/logout", (r: Any) => (fulfill ? r.fulfill({ contentType: "application/json", ...fulfill }) : r.abort("connectionreset")));
        });
        const before = loads();
        await menuSignOut(page);
        await noticeOf(page).waitFor({ timeout: 15_000 });
        await page.waitForTimeout(500);
        expect(loads(), "the app did not load /").toBe(before);
        expect(logoutCalls(seen).map((r) => r.method)).toEqual(["POST"]);
        expect(logoutCalls(seen)[0]!.csrf, "x-paneloom-csrf is sent").toBeTruthy();
        expect(await page.getByRole("button", { name: "Account menu" }).count(), "the bar stays").toBe(1);
        // position: below the bar, above the screen's own content
        const bar = await page.getByRole("banner").first().boundingBox();
        const n = await noticeOf(page).boundingBox();
        const h1 = await page.getByRole("heading", { level: 1 }).first().boundingBox();
        expect(n!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height - 1);
        if (h1) expect(n!.y + n!.height).toBeLessThanOrEqual(h1.y + 1);
        await page.getByRole("button", { name: "Account menu" }).click();
        expect(await page.getByRole("menuitem", { name: "Sign out" }).count()).toBe(1);
        await context.close();
      }, 60_000);
    }

    it.fails(`${mode}: a retry that answers 302 sends the same x-paneloom-csrf, clears the Notice and loads /`, async (ctx) => {
      need(ctx);
      let calls = 0;
      const { context, page, seen } = await signedIn(mode, async (p) => {
        await p.route("**/auth/logout", (r: Any) => (calls++ === 0 ? r.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : r.continue()));
      });
      await menuSignOut(page);
      await noticeOf(page).waitFor({ timeout: 15_000 });
      await menuSignOut(page);
      await signInScreen(mode, page).waitFor({ timeout: 15_000 });
      expect(await noticeOf(page).count()).toBe(0);
      const l = logoutCalls(seen);
      expect(l.map((r) => r.method)).toEqual(["POST", "POST"]);
      expect(l[1]!.csrf).toBe(l[0]!.csrf);
      expect(l[0]!.csrf).toBeTruthy();
      await context.close();
    }, 60_000);

    it.fails(`${mode}: the Notice clears when the person opens another screen`, async (ctx) => {
      need(ctx);
      const { context, page } = await signedIn(mode, async (p) => {
        await p.route("**/auth/logout", (r: Any) => r.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
      });
      await menuSignOut(page);
      await noticeOf(page).waitFor({ timeout: 15_000 });
      await page.evaluate(() => (location.hash = "#/settings"));
      await page.waitForFunction(() => location.hash.startsWith("#/settings"));
      await page.waitForTimeout(500);
      expect(await noticeOf(page).count()).toBe(0);
      await context.close();
    }, 60_000);

    for (const status of [401, 403]) {
      it(`${mode}: POST /auth/logout answers ${status}: counts as signed out, / loads, the sign-in screen shows and no Notice`, async (ctx) => {
        need(ctx);
        const { context, page } = await signedIn(mode, async (p) => {
          await p.route("**/auth/logout", gone(status));
        });
        await menuSignOut(page);
        await signInScreen(mode, page).waitFor({ timeout: 15_000 });
        expect(await noticeOf(page).count()).toBe(0);
        await context.close();
      }, 60_000);
    }
  }

  it("success (a real sign-out) loads / and shows the sign-in screen with no Notice", async (ctx) => {
    need(ctx);
    const { context, page } = await signedIn("oidc");
    await menuSignOut(page);
    await signInScreen("oidc", page).waitFor({ timeout: 15_000 });
    expect(await noticeOf(page).count()).toBe(0);
    await context.close();
  }, 60_000);

  it.fails("token mode: a real sign-out sends one POST /auth/logout with the CSRF value, no GET, shows the sign-in screen, and a reload stays signed out", async (ctx) => {
    need(ctx);
    const { context, page, seen } = await signedIn("token");
    await menuSignOut(page);
    await signInScreen("token", page).waitFor({ timeout: 15_000 });
    expect(logoutCalls(seen).map((r) => r.method)).toEqual(["POST"]);
    expect(logoutCalls(seen)[0]!.csrf).toBeTruthy();
    expect(await noticeOf(page).count()).toBe(0);
    await page.reload();
    await signInScreen("token", page).waitFor({ timeout: 15_000 });
    expect(await page.getByRole("button", { name: "Account menu" }).count()).toBe(0);
    await context.close();
  }, 60_000);

  // the No access screen: an account with no role (oidc)
  const noAccess = async (init?: (page: Any) => Promise<void>) => {
    issuer.user = { sub: `na-${Math.random()}`, name: "Ts Nobody", groups: ["nobody"] } as Any;
    const o = await open(oidc, init);
    await o.page.getByText("Sign in with Acme").click();
    await o.page.getByRole("heading", { level: 1, name: "No access" }).waitFor({ timeout: 15_000 });
    return o;
  };
  for (const [what, fulfill] of [["503", { status: 503, body: "{}" }], ["a network error", undefined]] as const) {
    it.fails(`No access screen: POST /auth/logout answers ${what}: the screen stays, the Notice (role=alert) is in the card above the heading, Sign out can be pressed again`, async (ctx) => {
      need(ctx);
      const { context, page, loads } = await noAccess(async (p) => {
        await p.route("**/auth/logout", (r: Any) => (fulfill ? r.fulfill({ contentType: "application/json", ...fulfill }) : r.abort("connectionreset")));
      });
      const before = loads();
      await page.getByRole("button", { name: "Sign out" }).click();
      await noticeOf(page).waitFor({ timeout: 15_000 });
      await page.waitForTimeout(500);
      expect(loads()).toBe(before);
      const n = await noticeOf(page).boundingBox();
      const h = await page.getByRole("heading", { level: 1, name: "No access" }).boundingBox();
      expect(n!.y + n!.height).toBeLessThanOrEqual(h!.y + 1);
      expect(await page.getByRole("button", { name: "Sign out" }).isEnabled()).toBe(true);
      await context.close();
    }, 60_000);
  }

  it.fails("No access screen: a retry that answers 302 loads / and shows the sign-in screen with no Notice", async (ctx) => {
    need(ctx);
    let calls = 0;
    const { context, page } = await noAccess(async (p) => {
      await p.route("**/auth/logout", (r: Any) => (calls++ === 0 ? r.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : r.continue()));
    });
    await page.getByRole("button", { name: "Sign out" }).click();
    await noticeOf(page).waitFor({ timeout: 15_000 });
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
    expect(await noticeOf(page).count()).toBe(0);
    await context.close();
  }, 60_000);

  for (const status of [401, 403]) {
    it(`No access screen: POST /auth/logout answers ${status}: counts as signed out, the sign-in screen shows and no Notice`, async (ctx) => {
      need(ctx);
      const { context, page } = await noAccess(async (p) => {
        await p.route("**/auth/logout", gone(status));
      });
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
      expect(await noticeOf(page).count()).toBe(0);
      await context.close();
    }, 60_000);
  }

  it("No access screen: a real sign-out loads / with no Notice", async (ctx) => {
    need(ctx);
    const { context, page } = await noAccess();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByText("Sign in with Acme").waitFor({ timeout: 15_000 });
    expect(await noticeOf(page).count()).toBe(0);
    await context.close();
  }, 60_000);
});
