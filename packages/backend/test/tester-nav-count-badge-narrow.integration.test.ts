import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of nav-count-badge-narrow (app-navigation "Top bar" and "The Menu button shows the attention
 * count", app-shell "Accessibility, themes and responsiveness"), written by the tester from the specs only. The real
 * backend serves the built app; the attention count is set by answering the three count reads (GET /alerts and /reports
 * with a `state` filter) with Playwright's routing, so 3, 1, 0 and 100 ("99+") are available on demand. Skipped without a
 * build or a browser.
 *
 * Assumed: the dot is the only `aria-hidden` element with a non-empty box inside the Menu button, found by its computed
 * size (8 px) rather than by a class name.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let browser: Any;
let s: Service;
let ready = false;
const tok: Record<string, string> = {};

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-nav-count-badge-narrow: skipped, packages/frontend/dist is not built",
    );
  try {
    const pw = await import(
      pathToFileURL(
        resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs"),
      ).href
    );
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-nav-count-badge-narrow: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  for (const role of ["editor", "viewer"]) {
    const t = await s.api("POST", "/api/v1/tokens", {
      name: `pt-ncbn-${role}`,
      role,
      expiresInDays: 1,
    });
    expect(t.status).toBe(201);
    tok[role] = t.body.token;
  }
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

/** Opens the Dashboards page at `width`; `count` triggered alerts are reported to the count reads. */
async function open(role: "editor" | "viewer", width: number, count: number) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, tok[role]);
  await page.route(/\/api\/v1\/(alerts|reports)\?/, (route: Any) => {
    const u = new URL(route.request().url());
    const kind = u.pathname.endsWith("/alerts") ? "alerts" : "reports";
    if (!u.searchParams.has("state") || u.searchParams.has("dashboardId")) return route.fallback();
    const n =
      kind === "alerts" && u.searchParams.get("state") === "triggered"
        ? Math.min(count, Number(u.searchParams.get("limit") ?? 50))
        : 0;
    const items = Array.from({ length: n }, (_, i) => ({
      id: `x${i}`,
      name: `A${i}`,
      enabled: true,
      state: "triggered",
    }));
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ [kind]: items, next: null }),
    });
  });
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
  await page.locator("main h1").first().waitFor();
  await page.waitForLoadState("networkidle").catch(() => undefined);
  return { page, context };
}
const noScroll = (page: Any) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const bar = (page: Any) => page.getByRole("banner");
/** The corner dot: an aria-hidden 8 px circle inside the Menu button. */
const dots = (btn: Any) =>
  btn.evaluate(
    (b: HTMLElement) =>
      [...b.querySelectorAll("*")].filter(
        (e) =>
          e.closest('[aria-hidden="true"]') &&
          Math.round(e.getBoundingClientRect().width) === 8 &&
          Math.round(e.getBoundingClientRect().height) === 8,
      ).length,
  );

describe("nav-count-badge-narrow", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("New dashboard between 640 and 719 px", () => {
    for (const w of [640, 680, 719]) {
      it(`${w} px with 99+: icon-only, named "New dashboard", a tooltip on hover and focus, no horizontal scroll`, async () => {
        const { page, context } = await open("editor", w, 100);
        const link = page
          .getByRole("navigation", { name: "Main" })
          .getByRole("link", { name: /^Monitoring, \d+ need attention$/ });
        await link.waitFor();
        expect(await link.textContent()).toContain("Monitoring");
        expect(
          await link.locator('[aria-hidden="true"]', { hasText: /^99\+$/ }).count(),
          "the visible badge 99+, aria-hidden",
        ).toBeGreaterThan(0);
        expect(
          await page.getByRole("button", { name: /^Menu(,|$)/ }).count(),
          "the bar, not the Menu",
        ).toBe(0);
        const nd = bar(page)
          .getByRole("link", { name: "New dashboard", exact: true })
          .or(bar(page).getByRole("button", { name: "New dashboard", exact: true }));
        await nd.waitFor();
        expect(((await nd.innerText()) ?? "").trim(), "no visible text").toBe("");
        expect(await nd.getAttribute("aria-label")).toBe("New dashboard");
        expect(await nd.locator("svg").count(), "the plus icon").toBeGreaterThan(0);
        await nd.hover();
        await page
          .getByRole("tooltip")
          .filter({ hasText: "New dashboard" })
          .first()
          .waitFor({ timeout: 5000 });
        await page.mouse.move(5, 400);
        await page
          .getByRole("tooltip")
          .filter({ hasText: "New dashboard" })
          .first()
          .waitFor({ state: "hidden", timeout: 5000 });
        await page.keyboard.press("Tab"); // reach it by keyboard: tab until it has focus
        for (
          let i = 0;
          i < 12 && !(await nd.evaluate((e: HTMLElement) => e === document.activeElement));
          i++
        )
          await page.keyboard.press("Tab");
        expect(
          await nd.evaluate((e: HTMLElement) => e === document.activeElement),
          "reachable by keyboard",
        ).toBe(true);
        await page
          .getByRole("tooltip")
          .filter({ hasText: "New dashboard" })
          .first()
          .waitFor({ timeout: 5000 });
        expect(await noScroll(page), "no horizontal page scroll").toBe(true);
        const r = await bar(page).evaluate((e: HTMLElement) => ({
          right: e.getBoundingClientRect().right,
          sw: e.scrollWidth,
          cw: e.clientWidth,
        }));
        expect(r.right).toBeLessThanOrEqual(w);
        expect(r.sw).toBeLessThanOrEqual(r.cw);
        await context.close();
      });
    }

    it("the icon-only button is still the New dashboard button: it goes to #/dashboards/new", async () => {
      const { page, context } = await open("editor", 680, 3);
      await bar(page).getByLabel("New dashboard", { exact: true }).click();
      await page.waitForURL(/#\/dashboards\/new/);
      await context.close();
    });
  });

  describe("New dashboard from 720 px", () => {
    for (const w of [720, 900]) {
      it(`${w} px with 99+: shows the text "New dashboard", named "New dashboard", no horizontal scroll`, async () => {
        const { page, context } = await open("editor", w, 100);
        await page.getByRole("link", { name: /^Monitoring, \d+ need attention$/ }).waitFor();
        const nd = bar(page)
          .getByRole("link", { name: "New dashboard", exact: true })
          .or(bar(page).getByRole("button", { name: "New dashboard", exact: true }));
        expect(((await nd.innerText()) ?? "").trim()).toBe("New dashboard");
        expect(await noScroll(page)).toBe(true);
        await context.close();
      });
    }
  });

  describe("The bar at 640 px", () => {
    it("with 99+ the bar is shown (no Menu button) and the page has no horizontal scroll; at 639 px the Menu button replaces it", async () => {
      const { page, context } = await open("editor", 640, 100);
      await page.getByRole("link", { name: /^Monitoring, \d+ need attention$/ }).waitFor();
      expect(await page.getByRole("button", { name: /^Menu(,|$)/ }).count()).toBe(0);
      expect(await noScroll(page)).toBe(true);
      await page.setViewportSize({ width: 639, height: 800 });
      await page.getByRole("button", { name: /^Menu(,|$)/ }).waitFor();
      expect(
        await page
          .getByRole("navigation", { name: "Main" })
          .getByRole("link", { name: /^Monitoring/ })
          .count(),
        "links hidden until the Menu is pressed",
      ).toBe(0);
      expect(await noScroll(page)).toBe(true);
      await context.close();
    });
  });

  describe("The Menu button below 640 px", () => {
    it("count 3: dot, name 'Menu, 3 need attention', and the open menu's Monitoring item keeps its badge", async () => {
      const { page, context } = await open("editor", 639, 3);
      const btn = page.getByRole("button", { name: "Menu, 3 need attention", exact: true });
      await btn.waitFor();
      expect(await btn.getAttribute("aria-expanded")).toBe("false");
      expect(await dots(btn), "one dot").toBe(1);
      expect(
        ((await btn.innerText()) ?? "").replace(/\d/g, "#"),
        "the dot carries no number",
      ).not.toContain("#");
      // the dot sits at the button's top-right corner
      const pos = await btn.evaluate((b: HTMLElement) => {
        const d = [...b.querySelectorAll("*")]
          .find((e) => Math.round(e.getBoundingClientRect().width) === 8)!
          .getBoundingClientRect();
        const r = b.getBoundingClientRect();
        return {
          dx: Math.abs(d.left + d.width / 2 - r.right),
          dy: Math.abs(d.top + d.height / 2 - r.top),
        };
      });
      expect(pos.dx).toBeLessThanOrEqual(3);
      expect(pos.dy).toBeLessThanOrEqual(3);
      await btn.click();
      expect(await btn.getAttribute("aria-expanded")).toBe("true");
      const item = page.getByRole("link", { name: "Monitoring, 3 need attention", exact: true });
      await item.waitFor();
      expect(await item.textContent()).toContain("Monitoring");
      expect(
        await item.locator('[aria-hidden="true"]', { hasText: /^3$/ }).count(),
        "the badge 3",
      ).toBeGreaterThan(0);
      expect(
        await item.locator('[aria-hidden="true"]', { hasText: "3" }).count(),
        "the badge digit is aria-hidden",
      ).toBeGreaterThan(0);
      expect(await noScroll(page)).toBe(true);
      await context.close();
    });

    it("count 1: 'Menu, 1 needs attention'", async () => {
      const { page, context } = await open("editor", 600, 1);
      const btn = page.getByRole("button", { name: "Menu, 1 needs attention", exact: true });
      await btn.waitFor();
      expect(await dots(btn)).toBe(1);
      await context.close();
    });

    it("count 100: 'Menu, 100 need attention' at 639 px, no scroll", async () => {
      const { page, context } = await open("editor", 639, 100);
      const btn = page.getByRole("button", { name: /^Menu, 100 need attention$/ });
      await btn.waitFor();
      expect(await dots(btn)).toBe(1);
      expect(await noScroll(page)).toBe(true);
      await context.close();
    });

    it("count 0: named 'Menu', no dot, and the open menu's Monitoring item has no badge", async () => {
      const { page, context } = await open("editor", 600, 0);
      const btn = page.getByRole("button", { name: "Menu", exact: true });
      await btn.waitFor();
      await page.waitForTimeout(500); // the count reads have answered
      expect(await dots(btn)).toBe(0);
      expect(await page.getByRole("button", { name: /^Menu, / }).count()).toBe(0);
      await btn.click();
      const item = page.getByRole("link", { name: "Monitoring", exact: true });
      await item.waitFor();
      expect((await item.textContent())!.trim()).toBe("Monitoring");
      await context.close();
    });

    it("a viewer (even if the API reported attention): named 'Menu', no dot, no Monitoring item", async () => {
      const { page, context } = await open("viewer", 600, 3);
      const btn = page.getByRole("button", { name: "Menu", exact: true });
      await btn.waitFor();
      await page.waitForTimeout(500);
      expect(await dots(btn)).toBe(0);
      await btn.click();
      await page.getByRole("link", { name: "Dashboards", exact: true }).waitFor();
      expect(await page.getByRole("link", { name: /^Monitoring/ }).count()).toBe(0);
      await context.close();
    });

    it("320 px with a count: no horizontal scroll", async () => {
      const { page, context } = await open("editor", 320, 100);
      await page.getByRole("button", { name: /^Menu, 100 need attention$/ }).waitFor();
      expect(await noScroll(page)).toBe(true);
      await context.close();
    });
  });
});
