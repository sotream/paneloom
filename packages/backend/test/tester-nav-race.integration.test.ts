import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box tests of quick navigations during the page transition, written by the tester from app-navigation
 * ("Page transitions"), app-shell ("after a route change the h1 SHALL receive focus") and docs/ui.md only.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-nav-race: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-nav-race: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D });
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const HEADINGS: Record<string, string> = { Dashboards: "Dashboards", Sources: "Sources" };
async function open(hash: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  await page.waitForTimeout(600);
  return { page, context };
}
const navLink = (page: Any, name: string) => page.getByRole("navigation").first().getByRole("link", { name, exact: true });

/** What the person sees once things settle: the h1's text, its effective opacity, whether it has focus. */
async function settled(page: Any) {
  await page.waitForTimeout(3000);
  return page.evaluate(() => {
    const h = document.querySelector("main h1") as HTMLElement | null;
    let op = 1;
    for (let el: HTMLElement | null = h; el; el = el.parentElement) op *= Number(getComputedStyle(el).opacity);
    const r = h?.getBoundingClientRect();
    return { title: h?.textContent?.trim() ?? null, opacity: Math.round(op * 100) / 100, visible: !!r && r.width > 0 && r.height > 0, focused: !!h && document.activeElement === h, hash: location.hash, h1s: document.querySelectorAll("main h1").length };
  });
}
const expectShown = (st: Any, title: string, label0: string) => {
  const label = `${label0}: ${JSON.stringify(st)}`;
  expect(st.title, label).toBe(title);
  expect(st.h1s, label).toBe(1);
  expect(st.visible, label).toBe(true);
  expect(st.opacity, label).toBe(1);
  expect(st.focused, label).toBe(true);
};

describe("quick navigations during the page transition", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const gap of [0, 30, 80, 150]) {
    it(`two nav links ${gap} ms apart: the second page is shown with focus on its title`, async () => {
      for (const [from, a, b] of [["#/settings", "Dashboards", "Sources"], ["#/settings", "Sources", "Dashboards"]] as const) {
        const { page, context } = await open(from);
        try {
          await navLink(page, a).click();
          if (gap) await page.waitForTimeout(gap);
          await navLink(page, b).click();
          expectShown(await settled(page), HEADINGS[b]!, `${from} ${a} then ${b} at ${gap} ms`);
        } finally {
          await context.close();
        }
      }
    });

    // returning to the page being left within ~80 ms leaves it blank (opacity 0) and its title without focus
    const quick = gap <= 80;
    (quick ? it.fails : it)(`${quick ? "BUG: " : ""}back ${gap} ms after a click: the first page is shown again with focus on its title`, async () => {
      const { page, context } = await open("#/dashboards");
      try {
        await navLink(page, "Sources").click();
        if (gap) await page.waitForTimeout(gap);
        await page.goBack();
        const st = await settled(page);
        expect(st.hash).toBe("#/dashboards");
        expectShown(st, "Dashboards", `back at ${gap} ms`);
      } finally {
        await context.close();
      }
    });

    (quick ? it.fails : it)(`${quick ? "BUG: " : ""}a click back to the page being left, ${gap} ms into its fade-out: it is shown with focus on its title`, async () => {
      const { page, context } = await open("#/dashboards");
      try {
        await navLink(page, "Sources").click();
        if (gap) await page.waitForTimeout(gap);
        await navLink(page, "Dashboards").click();
        expectShown(await settled(page), "Dashboards", `return at ${gap} ms`);
      } finally {
        await context.close();
      }
    });
  }

  it.fails("BUG: four links in a row 40 ms apart ending on the first page leave it blank", async () => {
    const { page, context } = await open("#/dashboards");
    try {
      await navLink(page, "Sources").click();
      await page.waitForTimeout(40);
      await navLink(page, "Dashboards").click();
      await page.waitForTimeout(40);
      await navLink(page, "Sources").click();
      await page.waitForTimeout(40);
      await navLink(page, "Dashboards").click();
      expectShown(await settled(page), "Dashboards", "four in a row");
    } finally {
      await context.close();
    }
  });

  it("a dashboard link during the fade of another navigation", async () => {
    const { page, context } = await open("#/sources");
    try {
      await navLink(page, "Dashboards").click();
      await page.waitForTimeout(60);
      await page.getByRole("link", { name: D.title }).first().click();
      expectShown(await settled(page), D.title, "dashboard during the fade");
    } finally {
      await context.close();
    }
  });
});
