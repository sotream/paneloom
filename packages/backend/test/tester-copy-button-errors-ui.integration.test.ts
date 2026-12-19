import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of copy-button-errors (#902), written by the tester from openspec/changes/copy-button-errors (dialog-notice, widget-inspector, copy-for-ai). The real backend (OIDC mode, fake issuer) serves the built app;
 * people sign in through /auth/login with the claims of issuer.user. Grants are seeded through the public API (and `people` rows by
 * SQL for roles the sign-in cannot make). Chromium comes from `A11Y_BROWSER`; without a build or a browser the suite is skipped and says so.
 * Unbuilt behaviour fails on main: nothing is skipped to hide it.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let issuer: FakeIssuer;
let ready = false;
const contexts: Any[] = [];
afterEach(async () => {
  await Promise.all(contexts.splice(0).map((c) => Promise.race([c.close().catch(() => undefined), new Promise((r) => setTimeout(r, 5000))])));
});

/** navigator.clipboard replaced: window.__deny makes every write reject like a denied permission; otherwise the text lands in window.__clip. */
const CLIP = () => {
  const w = window as Any;
  w.__deny = false;
  w.__clip = null;
  const fail = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  const cb = {
    writeText: (t: string) => (w.__deny ? fail() : ((w.__clip = String(t)), Promise.resolve())),
    write: async (items: Any[]) => {
      if (w.__deny) throw new DOMException("denied", "NotAllowedError");
      const it = items[0];
      const blob = await it.getType("text/plain");
      w.__clip = await blob.text();
    },
    readText: () => Promise.resolve(w.__clip ?? ""),
  };
  Object.defineProperty(navigator, "clipboard", { value: cb, configurable: true });
};
const deny = (page: Any, on: boolean) => page.evaluate((v: boolean) => ((window as Any).__deny = v), on);
let sourceId = "";
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const WHO = {
  nina: { sub: "su-nina", name: "Nina", groups: ["analytics"] },
  finn: { sub: "su-finn", name: "Finn Larsen", groups: ["analytics"] },
  fiona: { sub: "su-fiona", name: "Fiona Chen", groups: ["analytics", "finance"] },
  vera: { sub: "su-vera", name: "Vera Viewer", groups: ["eng"] },
  ada: { sub: "su-ada", name: "Ada Admin", groups: ["platform"] },
  dana: { sub: "su-dana", name: "Dana Demoted", groups: ["analytics"] },
  finnV: { sub: "su-finn-v", name: "Finn Larsen", groups: ["eng"] },
} as const;
type Who = keyof typeof WHO;
const bearer = (w: Who) => ({ token: issuer.token({ ...WHO[w] }) });
const uid: Record<string, string> = {};
let n = 0;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-copy-button-errors: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-copy-button-errors: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  issuer = await startFakeIssuer();
  s = await startService({ STATIC_DIR: dist, AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
  sourceId = (await src("Su CRM")).id;
  // every person signs in once (the people row) and owns one dashboard (their user id)
  for (const w of Object.keys(WHO) as Who[]) {
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc(`uid ${w}`, sourceId) }, bearer(w));
    if (r.status === 201) uid[w] = (await q("SELECT owner_id FROM dashboards WHERE id = $1", [r.body.id]))[0].owner_id;
    else {
      await s.api("GET", "/api/v1/dashboards", undefined, bearer(w)); // a viewer cannot create: it still signs in
      uid[w] = (await q("SELECT id FROM people WHERE label = $1 AND id <> ALL($2::text[]) LIMIT 1", [WHO[w].name, Object.values(uid)]))[0]?.id ?? "";
    }
  }
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await issuer?.close();
});

async function src(name: string) {
  const r = await s.api("POST", "/api/v1/sources", { name, key: `su_${++n}`, type: "postgres", url: SRC_URL, schema: "crm" });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  keys[r.body.id] = r.body.key;
  return r.body as Any;
}
const keys: Record<string, string> = {};
const doc = (title: string, sid: string) => ({ ...D, title, widgets: D.widgets.map((w: Any) => ({ ...w, query: { ...w.query, source: keys[sid] } })) });
type Grant = [kind: "user" | "group" | "token", id: string, level: string];
/** A dashboard owned by `owner`, with the grants, restricted or open. */
async function dash(title: string, o: { owner?: Who; restricted?: boolean; grants?: Grant[]; source?: string } = {}) {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: o.source ?? sourceId, dashboard: doc(title, o.source ?? sourceId) }, bearer(o.owner ?? "nina"));
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  const id = r.body.id as string;
  if (o.restricted) expect((await s.api("PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" })).status).toBe(200);
  for (const [kind, gid, level] of o.grants ?? []) {
    const g = await s.api("POST", `/api/v1/dashboards/${id}/grants`, { principal: { kind, id: gid }, level });
    expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
  }
  return id;
}

type Req = { method: string; url: string; body: string | null };
async function openAs(who: Who | "admin-token", hash: string, opts: { width?: number; dark?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1280, height: 900 }, colorScheme: opts.dark ? "dark" : "light" });
  await context.addInitScript(CLIP);
  contexts.push(context);
  context.setDefaultTimeout(12000);
  const page = await context.newPage();
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/")) requests.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  const base = `http://127.0.0.1:${s.port}`;
  if (who === "admin-token") await signInWithToken(page, base, TOKEN);
  else {
    issuer.user = { ...WHO[who] };
    await page.goto(`${base}/auth/login`);
    await page.waitForURL(`${base}/**`);
  }
  await page.goto(`${base}/${hash}`);
  await page.locator("main h1").first().waitFor();
  const writes = (m: string, re: RegExp) => requests.filter((r) => r.method === m && re.test(r.url));
  return { page, context, requests, writes };
}
async function openShare(page: Any, title: string) {
  await page.getByRole("button", { name: "Dashboard actions" }).click();
  await page.getByRole("menuitem", { name: "Share…" }).click();
  const d = page.getByRole("dialog", { name: `Share “${title}”` });
  await d.waitFor();
  await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).waitFor();
  return d;
}
async function openSourceAccess(page: Any, name: string) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Access…" }).click();
  const d = page.getByRole("dialog", { name: `Access to “${name}”` });
  await d.waitFor();
  await d.getByRole("radio", { name: /^Everyone in Paneloom/ }).waitFor();
  return d;
}
const text = async (loc: Any) => ((await loc.textContent()) ?? "").replace(/\s+/g, " ").trim();

const FAILED = "Couldn’t copy";
const SENTENCE = "Couldn’t copy. Select the link and copy it by hand.";
const REVENUE = "Revenue overview";
const noStraight = async (page: Any) => expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/Couldn't|Could not copy/);
/** the computed text style and colour of an element against probes: the token class and the token variable. */
const styleOf = (loc: Any, probeClass: string) =>
  loc.evaluate((el: HTMLElement, cls: string) => {
    const probe = document.createElement("span");
    probe.className = cls;
    probe.textContent = "x";
    document.body.append(probe);
    const pick = (e: Element) => { const c = getComputedStyle(e); return [c.fontSize, c.fontWeight, c.lineHeight, c.fontFamily].join("|"); };
    const col = document.createElement("span");
    col.style.color = "var(--color-status-error)";
    document.body.append(col);
    const out = { size: pick(el) === pick(probe), sizes: [pick(el), pick(probe)], color: getComputedStyle(el).color, want: getComputedStyle(col).color };
    probe.remove();
    col.remove();
    return out;
  }, probeClass);

describe("copy-button-errors in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Share: a failed Copy link shows her sentence (label, status-error), a read-only field with the link selected, focus on the button, no text next to the button", async () => {
    const id = await dash(REVENUE);
    const { page, context, requests } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const sentence = d.getByRole("status").filter({ hasText: SENTENCE });
    expect(await sentence.count(), "no block before a failure").toBe(0);
    await deny(page, true);
    const before = requests.length;
    const btn = d.getByRole("button", { name: /^Copy link$/ });
    await btn.click();
    await sentence.waitFor();
    expect((await text(sentence)).trim()).toBe(SENTENCE);
    const st = await styleOf(sentence, "pl-t-label");
    expect(st.size, JSON.stringify(st.sizes)).toBe(true);
    expect(st.color).toBe(st.want);
    const field = d.getByRole("textbox", { name: "Dashboard link", exact: true });
    expect(await field.count()).toBe(1);
    expect(await field.getAttribute("readonly")).not.toBeNull();
    const info = await field.evaluate((el: HTMLInputElement) => ({ v: el.value, s: el.selectionStart, e: el.selectionEnd, tab: el.tabIndex, active: document.activeElement === el }));
    expect(info.v).toContain(`#/dashboards/${id}`);
    expect(info.v.startsWith("http")).toBe(true);
    expect([info.s, info.e]).toEqual([0, info.v.length]);
    expect(info.tab).toBeGreaterThanOrEqual(0);
    // the label "Dashboard link" is visually hidden
    const hidden = await d.getByText("Dashboard link", { exact: true }).evaluateAll((els: HTMLElement[]) =>
      els.filter((e) => e.tagName !== "INPUT").map((e) => { const r = e.getBoundingClientRect(); return r.width <= 2 || r.height <= 2; }));
    expect(hidden.every(Boolean), "label is visually hidden").toBe(true);
    // no text next to the button
    expect(await btn.evaluate((b: HTMLElement) => b.parentElement!.textContent)).not.toContain("Couldn");
    // the block sits between body and footer
    const done = await d.getByRole("button", { name: "Done" }).boundingBox();
    const fb = await field.boundingBox();
    const sb2 = await sentence.boundingBox();
    expect(sb2!.y + sb2!.height).toBeLessThanOrEqual(fb!.y + 1);
    expect(fb!.y + fb!.height).toBeLessThanOrEqual(done!.y);
    expect(requests.length, "nothing is sent").toBe(before);
    await noStraight(page);
    // typing changes nothing
    await field.focus();
    await page.keyboard.type("zzz");
    expect(await field.inputValue()).toBe(info.v);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName)).toBeTruthy();
    await context.close();
  });

  it("Share: focus stays on the Copy link button when the block appears and on a repeat failure (the field is selected without taking focus)", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await deny(page, true);
    const btn = d.getByRole("button", { name: /^Copy link$/ });
    await btn.click();
    const field = d.getByRole("textbox", { name: "Dashboard link", exact: true });
    await field.waitFor();
    for (let i = 0; i < 2; i++) {
      expect(await field.evaluate((el: HTMLInputElement) => document.activeElement === el), `field has focus after failure ${i + 1}`).toBe(false);
      expect(await btn.evaluate((b: HTMLElement) => document.activeElement === b), `button keeps focus after failure ${i + 1}`).toBe(true);
      await btn.click();
      await page.waitForTimeout(200);
    }
    await context.close();
  });

  it("Share: the live region exists (empty) before the failure and the same element receives the sentence", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    const empties = await d.getByRole("status").evaluateAll((els: HTMLElement[]) => els.map((e) => (e.textContent ?? "").trim()));
    expect(empties.length, "a role=status is mounted before the failure").toBeGreaterThan(0);
    await page.evaluate(() => {
      const w = window as Any;
      const d = document.querySelector('[role="dialog"]')!;
      w.__live = [...d.querySelectorAll('[role="status"]')].filter((e) => !(e.textContent ?? "").trim());
    });
    await deny(page, true);
    await d.getByRole("button", { name: /^Copy link$/ }).click();
    await d.getByRole("status").filter({ hasText: SENTENCE }).waitFor();
    expect(await page.evaluate(() => (window as Any).__live.some((e: HTMLElement) => e.isConnected && e.textContent === "Couldn\u2019t copy. Select the link and copy it by hand.")), "the region that was empty before now holds the sentence").toBe(true);
    await context.close();
  });

  it("No blank frame between repeated results: Share's sentence, an inspector button's Couldn’t copy and Copied", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const sample = (sel: string) =>
      page.evaluate((q: string) => {
        const w = window as Any;
        w.__blank = { frames: 0, blank: 0 };
        const tick = () => {
          const els = [...document.querySelectorAll(q)] as HTMLElement[];
          w.__blank.frames++;
          if (!els.some((e) => (e.textContent ?? "").trim())) w.__blank.blank++;
          w.__r = requestAnimationFrame(tick);
        };
        tick();
      }, sel);
    const stop = () => page.evaluate(() => { cancelAnimationFrame((window as Any).__r); return (window as Any).__blank; });
    const d = await openShare(page, REVENUE);
    await deny(page, true);
    const btn = d.getByRole("button", { name: /^Copy link$/ });
    await btn.click();
    await d.getByRole("status").filter({ hasText: SENTENCE }).waitFor();
    await sample('[role="dialog"] [role="status"]');
    for (let i = 0; i < 3; i++) { await btn.click(); await page.waitForTimeout(200); }
    const a = await stop();
    expect(a.frames).toBeGreaterThan(10);
    expect(a.blank, "Share sentence blank frames").toBe(0);
    await d.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: /^Show query for / }).first().click();
    await page.getByRole("tab", { name: "Query" }).click();
    const b = page.getByRole("button", { name: "Copy SQL", exact: true });
    await b.waitFor();
    const st = b.locator("xpath=..").getByRole("status");
    await b.click();
    await st.filter({ hasText: FAILED }).first().waitFor({ timeout: 15000 });
    await sample('[role="main"] [role="status"], main [role="status"], aside [role="status"], [role="complementary"] [role="status"]');
    for (let i = 0; i < 3; i++) { await b.click(); await page.waitForTimeout(250); }
    const c = await stop();
    expect(c.blank, "failure repeat blank frames").toBe(0);
    await deny(page, false);
    await b.click();
    await st.filter({ hasText: "Copied" }).first().waitFor();
    await sample('[role="main"] [role="status"], main [role="status"], aside [role="status"], [role="complementary"] [role="status"]');
    for (let i = 0; i < 3; i++) { await b.click(); await page.waitForTimeout(250); }
    const e = await stop();
    expect(e.blank, "Copied repeat blank frames").toBe(0);
    await context.close();
  });

  it("Share: a second failure keeps the same element (no remount, no frame without it), reselects; success removes the block and shows Copied; closing removes it", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    const d = await openShare(page, REVENUE);
    await deny(page, true);
    const btn = d.getByRole("button", { name: /^Copy link$/ });
    await btn.click();
    const field = d.getByRole("textbox", { name: "Dashboard link", exact: true });
    await field.waitFor();
    await page.evaluate(() => {
      const w = window as Any;
      const q = () => [...document.querySelectorAll("input")].find((i) => i.getAttribute("aria-label") === "Dashboard link" || i.labels?.[0]?.textContent === "Dashboard link");
      w.__el = q();
      w.__frames = { total: 0, missing: 0, other: 0 };
      const tick = () => {
        const e = q();
        w.__frames.total++;
        if (!e) w.__frames.missing++;
        else if (e !== w.__el) w.__frames.other++;
        w.__raf = requestAnimationFrame(tick);
      };
      tick();
      // move the selection away so a re-select is visible
      (w.__el as HTMLInputElement).setSelectionRange(0, 0);
    });
    for (let i = 0; i < 3; i++) {
      await btn.click();
      await page.waitForTimeout(250);
    }
    const fr = await page.evaluate(() => { const w = window as Any; cancelAnimationFrame(w.__raf); return w.__frames; });
    expect(fr.total).toBeGreaterThan(10);
    expect(fr, "element identity and presence per frame").toMatchObject({ missing: 0, other: 0 });
    const sel = await field.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd, el.value.length]);
    expect(sel[0]).toBe(0);
    expect(sel[1]).toBe(sel[2]);
    expect(await d.getByRole("status").filter({ hasText: SENTENCE }).count()).toBe(1);
    // success
    await deny(page, false);
    await btn.click();
    await d.getByText("Copied", { exact: true }).first().waitFor();
    expect(await page.evaluate(() => (window as Any).__clip)).toContain(`#/dashboards/${id}`);
    expect(await d.getByRole("textbox", { name: "Dashboard link" }).count()).toBe(0);
    expect(await d.getByText(SENTENCE).count()).toBe(0);
    // fail again, then close and reopen: no block
    await deny(page, true);
    await d.getByRole("button", { name: /^Copy link$|^Copied$/ }).first().click();
    await d.getByRole("textbox", { name: "Dashboard link" }).waitFor();
    await d.getByRole("button", { name: "Done" }).click();
    await d.waitFor({ state: "detached" });
    const d2 = await openShare(page, REVENUE);
    expect(await d2.getByRole("textbox", { name: "Dashboard link" }).count()).toBe(0);
    expect(await d2.getByText(SENTENCE).count()).toBe(0);
    await context.close();
  });

  it("Share: also when navigator.clipboard is missing; dark theme and a narrow viewport keep the block inside the dialog", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`, { dark: true, width: 360 });
    const d = await openShare(page, REVENUE);
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }));
    await d.getByRole("button", { name: /^Copy link$/ }).click();
    const field = d.getByRole("textbox", { name: "Dashboard link", exact: true });
    await field.waitFor();
    const box = await d.boundingBox();
    const fb = await field.boundingBox();
    expect(fb!.x).toBeGreaterThanOrEqual(box!.x);
    expect(fb!.x + fb!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const sentence = d.getByRole("status").filter({ hasText: SENTENCE });
    const st = await styleOf(sentence, "pl-t-label");
    expect(st.color).toBe(st.want);
    await context.close();
  });

  it("A source's access dialog has no Copy link, no sentence and no field", async () => {
    const { page, context } = await openAs("ada", "#/sources");
    const d = await openSourceAccess(page, "Su CRM");
    expect(await d.getByRole("button", { name: /Copy link/ }).count()).toBe(0);
    expect(await d.getByText(/Select the link/).count()).toBe(0);
    expect(await d.getByRole("textbox", { name: "Dashboard link" }).count()).toBe(0);
    await noStraight(page);
    await context.close();
  });

  it("Dashboard menu: Copy link and Copy for AI say Couldn’t copy for a while and then recover; success says Copied and the text keeps its shape", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    await deny(page, true);
    for (const name of ["Copy link", "Copy for AI"]) {
      const item = page.getByRole("menuitem", { name: new RegExp(`^${name}`) });
      await item.click();
      await page.getByRole("menuitem", { name: FAILED }).or(page.getByRole("menuitem").filter({ hasText: FAILED })).first().waitFor({ timeout: 15000 });
      expect(await page.getByRole("menu").innerText()).not.toMatch(/Could not copy|Couldn't|Copied/);
      await noStraight(page);
    }
    await page.waitForTimeout(2600);
    expect(await page.getByRole("menu").innerText()).not.toContain("Couldn’t");
    await deny(page, false);
    await page.getByRole("menuitem", { name: /^Copy link/ }).click();
    await page.getByRole("menu").getByText("Copied").first().waitFor();
    expect(await page.evaluate(() => (window as Any).__clip)).toContain(`#/dashboards/${id}`);
    await page.waitForTimeout(2300);
    await page.getByRole("menuitem", { name: /^Copy for AI/ }).click();
    await page.getByRole("menu").getByText("Copied").first().waitFor({ timeout: 15000 });
    const t: string = await page.evaluate(() => (window as Any).__clip);
    expect(t.startsWith(`Dashboard: ${REVENUE}`)).toBe(true);
    expect(t).toContain("Help me understand and check this dashboard. The query and schema of each widget are below; no data is included.");
    expect(t).toMatch(/No filters applied/);
    expect(t).toContain("\n---\n");
    expect(t).not.toMatch(/Couldn|Could not/);
    await context.close();
  });

  it("Inspector: Copy for AI and Copy SQL show Couldn’t copy in caption and status-error until the next click; success then shows Copied", async () => {
    const id = await dash(REVENUE);
    const { page, context } = await openAs("nina", `#/dashboards/${id}`);
    await page.getByRole("button", { name: /^Show query for / }).first().click();
    await page.getByRole("tab", { name: "Query" }).click();
    await deny(page, true);
    for (const name of ["Copy for AI", "Copy SQL"]) {
      const b = page.getByRole("button", { name, exact: true });
      await b.waitFor();
      await b.click();
      const status = b.locator("xpath=..").getByRole("status").filter({ hasText: FAILED });
      await status.first().waitFor({ timeout: 15000 });
      const st = await styleOf(status.first(), "pl-t-caption");
      expect(st.size, JSON.stringify(st.sizes)).toBe(true);
      expect(st.color).toBe(st.want);
      await page.waitForTimeout(3000);
      expect(await status.first().textContent(), "stays until the next click").toBe(FAILED);
      await deny(page, false);
      await b.click();
      await b.locator("xpath=..").getByText("Copied", { exact: true }).first().waitFor({ timeout: 15000 });
      expect(await b.locator("xpath=..").getByText(FAILED).count()).toBe(0);
      expect(await page.evaluate(() => (window as Any).__clip)).toBeTruthy();
      await deny(page, true);
      await page.waitForTimeout(2200);
    }
    await noStraight(page);
    await context.close();
  });
});
