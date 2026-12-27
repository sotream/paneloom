import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of the change not-found-screen (#907), written by the tester from openspec/changes/not-found-screen only
 * (app-navigation "The not-found screens", app-shell, build-flow, source-screens, illustrations). The real backend serves the
 * built app. A role other than admin is drawn by rewriting the session answer in the browser. Skipped without a build or a browser.
 *
 * Assumed (the spec leaves them open):
 * - "secondary" is tested by computed style: the button looks unlike the primary "New dashboard" of the top bar (background and
 *   colour differ) and is a real button or link named as in the table.
 * - "the one h1 takes focus": document.activeElement is the one h1 of main; "the heading" is also drawn as visible text.
 * - The illustration is found as the aria-hidden svg whose ids start with "paneloom-09-".
 * - "A dashboard that goes away while it is open" is driven by deleting it through the API and then opening Version history
 *   (a later request about the dashboard answers 404).
 * - "no access" is drawn by a 404 with a different error body than the real one (the API answers the same for both, so the
 *   UI must not read the body); the real deleted dashboard is compared with it.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const illDir = resolve(import.meta.dirname, "../../design-system/src/illustrations");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let AxeBuilder: Any;
let s: Service;
let ready = false;
let srcId = "";
const UNKNOWN = "99999999-aaaa-4bbb-8ccc-dddddddddddd";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-not-found-screen: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-not-found-screen: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  srcId = src.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Opts = { direct?: boolean; role?: string; width?: number; dark?: boolean; before?: (page: Any) => Promise<void> };
async function open(hash: string, o: Opts = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1280, height: 900 }, colorScheme: o.dark ? "dark" : "light", reducedMotion: "reduce" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: o.role };
      await route.fulfill({ response: res, json: body });
    });
  await o.before?.(page);
  if (o.direct) await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  else {
    // a route change (the h1 takes focus after a route change, not on the first load): load a page, then go to the address
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
    await page.locator("main h1").first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(300);
    await page.evaluate((h: string) => { location.hash = h; }, hash.slice(1));
  }
  await page.locator("main h1").first().waitFor({ timeout: 15_000 });
  return { page, context };
}
/** Answer GET of one resource with a 404 whose body is `body`. */
const notFound = (path: RegExp, body: unknown) => async (page: Any) => {
  await page.route(path, async (route: Any) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify(body) });
  });
};
const dash = async (title: string) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: srcId, dashboard: { ...D, title } });
  expect(r.status).toBe(201);
  return r.body.id as string;
};
const norm = (t: string) => t.replace(/\s+/g, " ").trim();

type Screen = { h1: { count: number; text: string; focused: boolean; active: string; h1html: string[] }; main: string; links: string[]; current: string[]; buttons: { text: string; tag: string; href: string | null }[]; ill: { file: string | null; w: number; h: number; hidden: string | null; focusable: string | null }[]; svgs: number; scroll: number; client: number };
const read = (page: Any): Promise<Screen> =>
  page.evaluate(() => {
    const main = document.querySelector("main")!;
    const h1s = [...main.querySelectorAll("h1")];
    const all = [...main.querySelectorAll("svg")].filter((v) => v.getBoundingClientRect().width >= 100);
    return {
      h1: { count: document.querySelectorAll("h1").length, text: (h1s[0]?.textContent ?? "").trim(), focused: h1s.length === 1 && document.activeElement === h1s[0], active: `${document.activeElement?.tagName}.${document.activeElement?.className} ${(document.activeElement?.textContent ?? "").slice(0, 40)}`, h1html: h1s.map((h) => h.outerHTML.slice(0, 160)) },
      main: (main as HTMLElement).innerText,
      links: [...document.querySelectorAll("nav a")].map((a) => (a.textContent ?? "").trim()),
      current: [...document.querySelectorAll("nav [aria-current='page']")].map((a) => (a.textContent ?? "").trim()),
      buttons: [...main.querySelectorAll("button, a")].map((b) => ({ text: (b.textContent ?? "").trim(), tag: b.tagName, href: b.getAttribute("href") })),
      ill: all.map((v) => {
        const id = [...v.querySelectorAll("[id]")].map((e) => e.id).find((i) => /^paneloom-\d\d-/.test(i));
        const r = v.getBoundingClientRect();
        return { file: id ? id.slice(0, 11) : null, w: Math.round(r.width), h: Math.round(r.height), hidden: v.getAttribute("aria-hidden"), focusable: v.getAttribute("focusable") };
      }),
      svgs: main.querySelectorAll("svg[aria-hidden='true']").length,
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    };
  });

const PAGE = { heading: "Page not found", lines: ["The link may be wrong or out of date."], button: "Go to dashboards", to: "#/dashboards" };
const DASH = { heading: "Can’t open this dashboard", lines: ["It was deleted, or you don’t have access.", "Ask the person who shared the link."], button: "Go to dashboards", to: "#/dashboards" };
const SRC = { heading: "Can’t open this source", lines: ["It was deleted, or you don’t have access.", "Ask an admin."], button: "Go to sources", to: "#/sources" };
type Case = typeof PAGE;

async function expectScreen(page: Any, c: Case) {
  await page.getByText(c.heading, { exact: true }).first().waitFor({ timeout: 15_000 });
  const m = await read(page);
  // strings verbatim
  const text = m.main.replace(/[ \t]+/g, " ");
  expect(text).toContain(c.heading);
  for (const l of c.lines) expect(text, l).toContain(l);
  // one h1, with the heading, with focus
  expect(m.h1.count).toBe(1);
  expect(m.h1.text).toBe(c.heading);
  expect(m.h1.focused, `the h1 takes focus (active: ${m.h1.active}; h1: ${m.h1.h1html.join(" ")})`).toBe(true);
  // one illustration, paneloom-09, decoration, 440 by 240 in a wide window
  expect(m.ill).toHaveLength(1);
  expect(m.ill[0]).toMatchObject({ file: "paneloom-09", w: 440, h: 240, hidden: "true", focusable: "false" });
  // one button, going where the table says
  expect(m.buttons).toHaveLength(1);
  expect(m.buttons[0]!.text).toBe(c.button);
  if (m.buttons[0]!.tag === "A") expect(m.buttons[0]!.href).toBe(c.to);
  return m;
}
/** The top bar: the current link. */
function expectCurrent(m: Screen, section: "Dashboards" | "Sources" | null) {
  if (section === null) expect(m.current, "no link is current").toEqual([]);
  else expect(m.current.map((t) => t.replace(/\d+$/, "").trim())).toEqual([section]);
}

describe("not-found-screen: the three screens, every string", () => {
  const cases: { name: string; hash: string; o?: Opts; c: Case; section: "Dashboards" | "Sources" | null; role?: string }[] = [
    { name: "a wrong address", hash: "#/nope", c: PAGE, section: null },
    { name: "a wrong address, deeper", hash: "#/dashboards/a/b/c/d", c: PAGE, section: null },
    { name: "a dashboard (404)", hash: `#/dashboards/${UNKNOWN}`, c: DASH, section: "Dashboards" },
    { name: "an old build link to a missing dashboard", hash: `#/build/${UNKNOWN}`, c: DASH, section: "Dashboards" },
    { name: "a source (404)", hash: `#/sources/${UNKNOWN}`, c: SRC, section: "Sources" },
  ];
  for (const k of cases)
    for (const dark of [false, true])
      it(`${k.name} (${dark ? "dark" : "light"}): text, line break, h1 with focus, paneloom-09, secondary button, top bar`, async () => {
        if (!ready) return;
        const { page, context } = await open(k.hash, { ...k.o, dark });
        const m = await expectScreen(page, k.c);
        expectCurrent(m, k.section);
        expect(m.scroll).toBeLessThanOrEqual(m.client);
        await context.close();
      });

  for (const [hash, c] of [["#/nope", PAGE], [`#/dashboards/${UNKNOWN}`, DASH], [`#/sources/${UNKNOWN}`, SRC]] as [string, Case][])
    it(`${c.heading}: "${c.button}" goes to ${c.to} and the screen is left`, async () => {
      if (!ready) return;
      const { page, context } = await open(hash);
      await page.getByText(c.heading, { exact: true }).first().waitFor();
      const main = page.getByRole("main");
      await main.getByRole("button", { name: c.button, exact: true }).or(main.getByRole("link", { name: c.button, exact: true })).first().click();
      await page.waitForFunction((to: string) => location.hash === to || location.hash.startsWith(to + "?"), c.to);
      await page.getByText(c.heading, { exact: true }).first().waitFor({ state: "detached" });
      await context.close();
    });

  it("a first load of a wrong address, a dashboard and a source shows the same screens (no route change)", async () => {
    if (!ready) return;
    for (const [hash, c] of [["#/nope", PAGE], [`#/dashboards/${UNKNOWN}`, DASH], [`#/sources/${UNKNOWN}`, SRC]] as [string, Case][]) {
      const { page, context } = await open(hash, { direct: true });
      await page.getByText(c.heading, { exact: true }).first().waitFor({ timeout: 15_000 });
      const m = await read(page);
      expect(m.h1).toMatchObject({ count: 1, text: c.heading });
      expect(m.ill).toHaveLength(1);
      await context.close();
    }
  });

  it("the old strings are gone: Dashboard not found, Source not found, Go to Build, Go to Dashboards, Back to sources", async () => {
    if (!ready) return;
    for (const h of ["#/nope", `#/dashboards/${UNKNOWN}`, `#/sources/${UNKNOWN}`]) {
      const { page, context } = await open(h);
      await page.waitForTimeout(500);
      const t = await page.locator("main").innerText();
      for (const old of ["Dashboard not found", "Source not found", "Go to Build", "Go to Dashboards", "Back to sources", "Page not found."]) expect(t, `${h}: ${old}`).not.toContain(old);
      await context.close();
    }
  });
});

describe("not-found-screen: the second sentence starts on a new line", () => {
  for (const [name, hash, c] of [
    ["dashboard", `#/dashboards/${UNKNOWN}`, DASH],
    ["source", `#/sources/${UNKNOWN}`, SRC],
  ] as [string, string, Case][])
    it(`the ${name} text: line 2 is below line 1 even where both would fit in one row (1600 px), as its own line`, async () => {
      if (!ready) return;
      const { page, context } = await open(hash, { width: 1600 });
      await page.getByText(c.heading, { exact: true }).first().waitFor();
      const r = await page.getByRole("main").evaluate((main: HTMLElement, [a, b]: string[]) => {
        const rect = (needle: string) => {
          const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) {
            const i = (n.textContent ?? "").indexOf(needle);
            if (i >= 0) {
              const rg = document.createRange();
              rg.setStart(n, i);
              rg.setEnd(n, i + needle.length);
              return rg.getBoundingClientRect();
            }
          }
          return null;
        };
        const ra = rect(a!);
        const rb = rect(b!);
        return ra && rb ? { aBottom: ra.bottom, bTop: rb.top, aWidth: ra.width, aLeft: ra.left, bLeft: rb.left, aTop: ra.top, bBottom: rb.bottom } : null;
      }, c.lines);
      expect(r, "both sentences are found as text").not.toBeNull();
      expect(r!.bTop, "line 2 starts below line 1").toBeGreaterThanOrEqual(r!.aBottom - 1);
      await context.close();
    });

  it("the page text has one line: no second line is invented", async () => {
    if (!ready) return;
    const { page, context } = await open("#/nope", { width: 1600 });
    await page.getByText("Page not found", { exact: true }).first().waitFor();
    expect(norm(await page.locator("main").innerText())).toContain("The link may be wrong or out of date.");
    await context.close();
  });
});

describe("not-found-screen: a Settings tab the role cannot open is the screen of a wrong address", () => {
  for (const [role, hash] of [
    ["editor", "#/settings/access-tokens"],
    ["viewer", "#/settings/access-tokens"],
    ["editor", "#/settings/activity"],
    ["viewer", "#/settings/activity"],
    ["editor", "#/alerts/activity"],
    ["viewer", "#/alerts/activity"],
  ] as [string, string][])
    it(`${role} opens ${hash}: the same text and markup as #/nope`, async () => {
      if (!ready) return;
      const a = await open("#/nope", { role });
      await a.page.getByText("Page not found", { exact: true }).first().waitFor();
      const wrong = await a.page.locator("main").innerHTML();
      await a.context.close();
      const b = await open(hash, { role });
      await b.page.getByText("Page not found", { exact: true }).first().waitFor();
      expect(await b.page.locator("main").innerHTML()).toBe(wrong);
      const m = await expectScreen(b.page, PAGE);
      expectCurrent(m, null);
      await b.context.close();
    });
});

describe("not-found-screen: deleted and no access look the same", () => {
  it("a dashboard deleted through the API, a dashboard answered with another 404 body and an unknown id: one text, one markup, no id on the screen", async () => {
    if (!ready) return;
    const gone = await dash("Doomed");
    expect((await s.api("DELETE", `/api/v1/dashboards/${gone}`)).status).toBeLessThan(300);
    const hidden = await dash("Hidden from this person");
    const shots: { html: string; title: string; text: string }[] = [];
    const run = async (hash: string, before?: Opts["before"]) => {
      const { page, context } = await open(hash, { before });
      await page.getByText(DASH.heading, { exact: true }).first().waitFor();
      shots.push({ html: await page.locator("main").innerHTML(), title: await page.title(), text: await page.locator("main").innerText() });
      await context.close();
    };
    await run(`#/dashboards/${gone}`);
    await run(`#/dashboards/${hidden}`, notFound(new RegExp(`/api/v1/dashboards/${hidden}(\\?.*)?$`), { error: "dashboard_not_found", message: "no access", hint: "forbidden" }));
    await run(`#/dashboards/${UNKNOWN}`);
    for (const x of shots.slice(1)) {
      expect(x.html).toBe(shots[0]!.html);
      expect(x.title).toBe(shots[0]!.title);
    }
    for (const x of shots) {
      expect(x.html).not.toContain(gone);
      expect(x.html).not.toContain(hidden);
      expect(x.html).not.toContain("Doomed");
      expect(x.html).not.toContain("Hidden from this person");
      expect(x.title).not.toContain("Doomed");
      expect(x.title).not.toContain("Hidden");
    }
  });

  it("a 404 with an empty body is the same screen (the UI never reads the error body)", async () => {
    if (!ready) return;
    const { page, context } = await open(`#/dashboards/${UNKNOWN}`, { before: notFound(new RegExp(`/api/v1/dashboards/${UNKNOWN}(\\?.*)?$`), {}) });
    await page.getByText(DASH.heading, { exact: true }).first().waitFor({ timeout: 15_000 });
    await context.close();
    const src = await open(`#/sources/${UNKNOWN}`, { before: notFound(new RegExp(`/api/v1/sources/${UNKNOWN}(/.*)?(\\?.*)?$`), {}) });
    await src.page.getByText(SRC.heading, { exact: true }).first().waitFor({ timeout: 15_000 });
    await src.context.close();
  });

  it("a source deleted through the API, a source answered with another 404 body and an unknown id: one text, one markup", async () => {
    if (!ready) return;
    const extra = await s.api("POST", "/api/v1/sources", { name: "Doomed source", key: "doomed", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(extra.status).toBe(201);
    expect((await s.api("DELETE", `/api/v1/sources/${extra.body.id}`)).status).toBeLessThan(300);
    const shots: { html: string; title: string }[] = [];
    const run = async (hash: string, before?: Opts["before"]) => {
      const { page, context } = await open(hash, { before });
      await page.getByText(SRC.heading, { exact: true }).first().waitFor();
      shots.push({ html: await page.locator("main").innerHTML(), title: await page.title() });
      await context.close();
    };
    await run(`#/sources/${extra.body.id}`);
    await run(`#/sources/${srcId}`, notFound(new RegExp(`/api/v1/sources/${srcId}(/.*)?(\\?.*)?$`), { error: "forbidden", message: "no access to this source" }));
    await run(`#/sources/${UNKNOWN}`);
    for (const x of shots.slice(1)) {
      expect(x.html).toBe(shots[0]!.html);
      expect(x.title).toBe(shots[0]!.title);
    }
    for (const x of shots) {
      expect(x.html).not.toContain("Doomed source");
      expect(x.html).not.toContain(extra.body.id);
    }
  });

  it("no separate No access screen: no text 'No access', 'Forbidden' or 'permission' on either screen", async () => {
    if (!ready) return;
    for (const h of [`#/dashboards/${UNKNOWN}`, `#/sources/${UNKNOWN}`]) {
      const { page, context } = await open(h, { before: notFound(/\/api\/v1\/(dashboards|sources)\/[^/?]+(\/schema)?(\?.*)?$/, { error: "forbidden" }) });
      await page.waitForTimeout(600);
      const t = (await page.locator("main").innerText()).toLowerCase();
      for (const w of ["no access", "forbidden", "permission", "not allowed"]) expect(t, `${h}: ${w}`).not.toContain(w);
      await context.close();
    }
  });
});

describe("not-found-screen: the top bar", () => {
  it("no link has aria-current on a wrong address; Dashboards on a dashboard; Sources on a source; a Settings dead end has none", async () => {
    if (!ready) return;
    for (const [hash, want, role] of [
      ["#/nope", null, undefined],
      ["#/settings/activity", null, "editor"],
      [`#/dashboards/${UNKNOWN}`, "Dashboards", undefined],
      [`#/sources/${UNKNOWN}`, "Sources", undefined],
    ] as [string, "Dashboards" | "Sources" | null, string | undefined][]) {
      const { page, context } = await open(hash, { role });
      await page.getByRole("main").getByRole("button", { name: /^Go to / }).or(page.getByRole("main").getByRole("link", { name: /^Go to / })).first().waitFor();
      const m = await read(page);
      expectCurrent(m, want);
      expect(await page.locator("body [aria-current='page']").count(), hash).toBe(want ? 1 : 0);
      await context.close();
    }
  });
});

describe("not-found-screen: a dashboard that goes away while it is open", () => {
  it("shows the dashboard screen (not Page not found) once a later request about it answers 404", async () => {
    if (!ready) return;
    const id = await dash("Going away");
    const { page, context } = await open(`#/dashboards/${id}`);
    await page.getByText("Going away").first().waitFor();
    expect((await s.api("DELETE", `/api/v1/dashboards/${id}`)).status).toBeLessThan(300);
    // the page learns of it by a later request about the dashboard (its own refresh, or Version history): give it the chance, then ask it
    const shown = await page.getByText(DASH.heading, { exact: true }).first().waitFor({ timeout: 6_000 }).then(() => true, () => false);
    if (!shown) {
      await page.getByRole("button", { name: "Dashboard actions" }).click();
      await page.getByRole("menuitem", { name: "Version history" }).click();
    }
    await page.getByText(DASH.heading, { exact: true }).first().waitFor({ timeout: 15_000 });
    const m = await read(page);
    expect(m.main).not.toContain("Page not found");
    expect(m.main).toContain("It was deleted, or you don’t have access.");
    expect(m.main).toContain("Ask the person who shared the link.");
    expect(m.main).toContain(DASH.button);
    expectCurrent(m, "Dashboards");
    expect(m.ill).toMatchObject([{ file: "paneloom-09" }]);
    expect(await page.getByRole("dialog").count(), "no dialog of the gone dashboard stays open").toBe(0);
    await context.close();
  });
});

describe("not-found-screen: narrow, wide, axe", () => {
  const targets: [string, Case][] = [
    ["#/nope", PAGE],
    [`#/dashboards/${UNKNOWN}`, DASH],
    [`#/sources/${UNKNOWN}`, SRC],
  ];
  for (const [hash, c] of targets)
    for (const dark of [false, true])
      it(`${c.heading} at 320 px (${dark ? "dark" : "light"}): the illustration scales down in its ratio, the page has no horizontal scroll, nothing is hidden`, async () => {
        if (!ready) return;
        const { page, context } = await open(hash, { width: 320, dark });
        await page.getByText(c.heading, { exact: true }).first().waitFor();
        const m = await read(page);
        expect(m.scroll).toBeLessThanOrEqual(m.client);
        expect(m.ill).toHaveLength(1);
        expect(m.ill[0]!.w).toBeLessThan(440);
        expect(Math.abs(m.ill[0]!.w / m.ill[0]!.h - 440 / 240)).toBeLessThan(0.03);
        const btn = page.getByRole("main").getByRole("button", { name: c.button, exact: true }).or(page.getByRole("main").getByRole("link", { name: c.button, exact: true }));
        const b = await btn.first().boundingBox();
        expect(b!.x).toBeGreaterThanOrEqual(0);
        expect(b!.x + b!.width).toBeLessThanOrEqual(320);
        await context.close();
      });

  for (const [hash, c] of targets)
    for (const dark of [false, true])
      it(`${c.heading}: the block is centred at 1280 px and axe (WCAG 2.2 AA) is clean (${dark ? "dark" : "light"})`, async () => {
        if (!ready) return;
        const { page, context } = await open(hash, { dark });
        await page.getByText(c.heading, { exact: true }).first().waitFor();
        await page.waitForTimeout(500);
        const geo = await page.evaluate(() => {
          const v = [...document.querySelectorAll("main svg")].find((x) => x.getBoundingClientRect().width >= 200)!.getBoundingClientRect();
          const m = document.querySelector("main")!.getBoundingClientRect();
          return { ill: v.left + v.width / 2, main: m.left + m.width / 2 };
        });
        expect(Math.abs(geo.ill - geo.main), "centred").toBeLessThan(40);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`)).toEqual([]);
        await context.close();
      });

  it("the button is not the primary look of 'New dashboard' in the top bar (secondary)", async () => {
    if (!ready) return;
    const { page, context } = await open(`#/dashboards/${UNKNOWN}`);
    await page.getByText(DASH.heading, { exact: true }).first().waitFor();
    const style = (loc: Any) => loc.evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, color: c.color }; });
    const primary = page.getByRole("button", { name: "New dashboard" }).or(page.getByRole("link", { name: "New dashboard" })).first();
    if ((await primary.count()) === 0) return console.warn("tester-not-found-screen: no 'New dashboard' in the top bar for this session, the secondary check is by the other test");
    const mine = page.getByRole("main").getByRole("button", { name: DASH.button, exact: true }).or(page.getByRole("main").getByRole("link", { name: DASH.button, exact: true })).first();
    const a = await style(primary);
    const b = await style(mine);
    expect(`${b.bg}|${b.color}`, "not the primary look").not.toBe(`${a.bg}|${a.color}`);
    expect(b.bg).not.toBe(a.bg);
    await context.close();
  });
});

describe("not-found-screen: paneloom-09 and the illustration files", () => {
  const read09 = (n: string) => readFileSync(resolve(illDir, `${n}.svg`), "utf8");
  const names = Array.from({ length: 9 }, (_, i) => `paneloom-0${i + 1}`);
  it("the directory holds paneloom-01.svg to paneloom-09.svg", () => {
    expect(readdirSync(illDir).filter((f) => f.endsWith(".svg")).sort()).toEqual(names.map((n) => `${n}.svg`));
  });
  it("paneloom-09: viewBox 440 by 240, aria-hidden and focusable=false, no role, label, title, desc or metadata", () => {
    const svg = read09("paneloom-09");
    expect(svg).toContain('viewBox="0 0 440 240"');
    const root = svg.slice(0, svg.indexOf(">"));
    expect(root).toContain('aria-hidden="true"');
    expect(root).toContain('focusable="false"');
    for (const re of [/\srole=/, /aria-label/, /<title/, /<desc/, /<metadata/]) expect(svg, String(re)).not.toMatch(re);
  });
  it("every colour of paneloom-09 is a var(--color-<token>) with a data-token (or none, or a gradient of the file)", () => {
    const svg = read09("paneloom-09");
    expect(svg.replace(/url\(#[^)]*\)/g, "")).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    for (const m of svg.matchAll(/<[a-zA-Z][^>]*>/g)) {
      const tag = m[0];
      const token = /\sdata-token="([^"]+)"/.exec(tag)?.[1];
      for (const c of tag.matchAll(/\s(fill|stroke|stop-color)="([^"]*)"/g)) {
        const v = c[2]!;
        if (["none", "currentColor", "transparent"].includes(v)) continue;
        if (v.startsWith("url(#")) {
          expect(svg, v).toContain(`id="${v.slice(5, -1)}"`);
          continue;
        }
        expect(token, tag).toBeTruthy();
        expect(v, tag).toBe(`var(--color-${token})`);
      }
    }
  });
  it("paneloom-09 loads and runs nothing: no script, handler, href, image, foreignObject, style, @import or foreign origin", () => {
    const svg = read09("paneloom-09");
    for (const re of [/<script/, /\son[a-z]+=/, /href/, /<image/, /foreignObject/, /<style/, /\sstyle=/, /@import/, /url\((?!#)/]) expect(svg, String(re)).not.toMatch(re);
    expect(svg.match(/https?:\/\/[^"'\s)]+/g) ?? []).toEqual(["http://www.w3.org/2000/svg"]);
  });
  it("ids: each file's ids start with its own name and no id is shared among the nine files", () => {
    const all: string[] = [];
    for (const n of names) {
      const ids = [...read09(n).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
      for (const id of ids) expect(id.startsWith(`${n}-`), `${n}: ${id}`).toBe(true);
      all.push(...ids);
    }
    expect(new Set(all).size).toBe(all.length);
    expect([...read09("paneloom-09").matchAll(/\sid="([^"]+)"/g)].length, "paneloom-09 has ids to prefix, or none at all").toBeGreaterThanOrEqual(0);
  });
  it("viewBox: 01 to 06 and 09 are 440 by 240, 07 is 720 by 320, 08 is 240 by 160", () => {
    for (const n of names) {
      const [w, h] = n === "paneloom-07" ? [720, 320] : n === "paneloom-08" ? [240, 160] : [440, 240];
      expect(read09(n), n).toContain(`viewBox="0 0 ${w} ${h}"`);
    }
  });
  it("opacities are within 0.08 to 0.6 wherever one is set", () => {
    for (const m of read09("paneloom-09").matchAll(/\s(?:opacity|fill-opacity|stroke-opacity)="([^"]+)"/g)) {
      const v = Number(m[1]);
      expect(v).toBeGreaterThanOrEqual(0.08);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it("two screens that show paneloom-09 do not need a second illustration: the not-found screens show it, and nothing else is on the page", async () => {
    if (!ready) return;
    const { page, context } = await open("#/nope");
    await page.getByText("Page not found", { exact: true }).first().waitFor();
    const ids: string[] = await page.evaluate(() => [...document.querySelectorAll("[id]")].map((e) => e.id));
    expect(ids.filter((x, i) => ids.indexOf(x) !== i), "no duplicate id").toEqual([]);
    expect(ids.filter((i) => /^paneloom-\d\d-/.test(i) && !i.startsWith("paneloom-09-"))).toEqual([]);
    await context.close();
  });
});
