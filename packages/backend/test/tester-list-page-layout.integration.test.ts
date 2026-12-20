import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of list-page-layout (app-navigation "List page layout", "Page header", "The Alerts section";
 * app-shell "Page frame and grid"; alerts-screens "The Reports page"; source-screens), written by the tester from
 * openspec/changes/list-page-layout only. The real backend serves the built app; skipped without a build or a browser.
 * An editor is drawn by rewriting the session answer; empty lists by answering the list route.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let smtp: FakeSmtp;
let ready = false;
let crmId = "";
let dashN = 0;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-list-page-layout: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(
      pathToFileURL(
        resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs"),
      ).href
    );
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-list-page-layout: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    STATIC_DIR: dist,
    SMTP_HOST: "localhost",
    SMTP_PORT: String(smtp.port),
    SMTP_TLS: "none",
    SMTP_FROM: "alerts@example.test",
    SMTP_ALLOWED_DOMAINS: "example.test",
    JOBS_MIN_PERIOD: "5",
    SCHEDULER_ENABLED: "false",
  });
  crmId = (
    await s.api("POST", "/api/v1/sources", {
      name: "CRM",
      key: "crm",
      type: "postgres",
      url: SRC_URL,
      schema: "crm",
    })
  ).body.id;
  for (let i = 0; i < 3; i++) await dash();
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
});

const dash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId: crmId,
    dashboard: { ...D, title: `Layout ${++dashN}` },
  });
  expect(r.status).toBe(201);
  return r.body.id as string;
};
async function open(
  hash: string,
  o: { role?: string; width?: number; empty?: "sources" | "dashboards" } = {},
) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: o.role };
      await route.fulfill({ response: res, json: body });
    });
  if (o.empty)
    await page.route(new RegExp(`/api/v1/${o.empty}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          o.empty === "sources" ? { sources: [] } : { dashboards: [], next: null },
        ),
      });
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor({ state: "attached" });
  await page.waitForTimeout(700);
  return { page, context };
}

/** Bottom of the top bar (AppNav). */
const barBottom = (page: Any): Promise<number> =>
  page.getByRole("navigation", { name: "Main" }).evaluate((n: HTMLElement) => {
    let el: HTMLElement = n;
    // the bar is the widest ancestor that is still only the bar: stop before one that also holds the main landmark
    while (
      el.parentElement &&
      !el.parentElement.querySelector("main") &&
      el.parentElement !== document.body
    )
      el = el.parentElement;
    return Math.round(el.getBoundingClientRect().bottom);
  });
/** The tab bar: the element drawing the line under the tabs, which spans the tabbed block (app-navigation "A tabbed page is one block"); its box and its first tab's left edge. */
const tabBar = (page: Any) =>
  page
    .getByRole("tablist")
    .first()
    .evaluate((tl: HTMLElement) => {
      // the bar is the tablist or the nearest ancestor drawing the line under the tabs (the line spans the block, not the window)
      let el: HTMLElement = tl;
      while (
        el.parentElement &&
        parseFloat(getComputedStyle(el).borderBottomWidth) < 1 &&
        el.parentElement !== document.body
      )
        el = el.parentElement;
      const r = el.getBoundingClientRect();
      const first = tl.querySelector('[role="tab"]')!.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        width: Math.round(r.width),
        right: Math.round(r.right),
        tabLeft: Math.round(first.left),
        vw: window.innerWidth,
      };
    });
const top = (loc: Any): Promise<number> =>
  loc.evaluate((e: HTMLElement) => Math.round(e.getBoundingClientRect().top));
const bottom = (loc: Any): Promise<number> =>
  loc.evaluate((e: HTMLElement) => Math.round(e.getBoundingClientRect().bottom));
/** The EmptyState block: the widest ancestor of its heading that is at most 441 px wide. */
const emptyTop = (page: Any, heading: string): Promise<number> =>
  page
    .getByRole("main")
    .getByText(heading, { exact: true })
    .evaluate((h: HTMLElement) => {
      let el: HTMLElement = h;
      while (el.parentElement && el.parentElement.getBoundingClientRect().width <= 441)
        el = el.parentElement;
      return Math.round(el.getBoundingClientRect().top);
    });
const hiddenH1 = (page: Any) =>
  page.getByRole("heading", { level: 1 }).evaluateAll((els: HTMLElement[]) => {
    const h = els[0]!;
    const r = h.getBoundingClientRect();
    const c = getComputedStyle(h);
    return {
      count: els.length,
      text: (h.textContent ?? "").trim(),
      drawn: r.width > 1 && r.height > 1 && c.clip === "auto" && c.visibility === "visible",
    };
  });
const count = (page: Any, name: string) =>
  page
    .getByRole("main")
    .getByRole("button", { name, exact: true })
    .or(page.getByRole("main").getByRole("link", { name, exact: true }))
    .count();
const withinOne = (a: number, b: number) =>
  expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(1);

describe("list-page-layout in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const width of [1440, 1920]) {
    const left = 40; // left-aligned at layout-page-inset, not centred
    describe(`${width} px`, () => {
      it("Dashboards: no title, toolbar row 32 px under the top bar, cards 24 px under it, New dashboard only in the top bar", async () => {
        const { page, context } = await open("#/dashboards", { role: "editor", width });
        expect(await hiddenH1(page)).toEqual({ count: 1, text: "Dashboards", drawn: false });
        const search = page.getByRole("main").getByPlaceholder("Search dashboards and widgets");
        withinOne((await top(search)) - (await barBottom(page)), 32);
        const row = await search.evaluate((e: HTMLElement) => {
          const grid = document.querySelector("main ul, main ol")!;
          let el: HTMLElement = e;
          while (el.parentElement && !el.parentElement.contains(grid)) el = el.parentElement;
          return Math.round(el.getBoundingClientRect().bottom);
        });
        withinOne((await top(page.getByRole("main").getByRole("listitem").first())) - row, 24);
        expect(
          await page
            .getByRole("main")
            .getByRole("button")
            .filter({ hasText: /^New dashboard$/ })
            .count(),
        ).toBe(0);
        expect(
          await page
            .getByRole("button", { name: "New dashboard" })
            .or(page.getByRole("link", { name: "New dashboard" }))
            .count(),
          "once on the page, in the top bar",
        ).toBe(1);
        withinOne(
          await page
            .getByRole("main")
            .getByRole("listitem")
            .first()
            .evaluate((li: HTMLElement) => li.parentElement!.getBoundingClientRect().left),
          left,
        );
        await context.close();
      });

      it("Sources, admin with sources: toolbar 32 under the bar with Add source first on the inset line, grid 24 under it", async () => {
        const { page, context } = await open("#/sources", { width });
        expect(await hiddenH1(page)).toEqual({ count: 1, text: "Sources", drawn: false });
        const add = page.getByRole("button", { name: "Add source" });
        expect(await count(page, "Add source")).toBe(1);
        withinOne((await top(add)) - (await barBottom(page)), 32);
        withinOne(await add.evaluate((b: HTMLElement) => b.getBoundingClientRect().left), left);
        expect(await page.locator(".screen-toolbar").innerText()).toMatch(
          /Add source[\s\S]*\d+ sources?$/,
        );
        withinOne(
          (await top(page.getByRole("main").getByRole("listitem").first())) - (await bottom(add)),
          24,
        );
        await context.close();
      });

      it("Sources, editor: the toolbar row holds the count only, on the inset line, 32 under the bar; grid 24 under it", async () => {
        const { page, context } = await open("#/sources", { role: "editor", width });
        expect(await count(page, "Add source")).toBe(0);
        const row = page.locator(".screen-toolbar");
        expect((await row.innerText()).trim()).toMatch(/^\d+ sources?$/);
        withinOne((await top(row)) - (await barBottom(page)), 32);
        withinOne(
          await row.evaluate((e: HTMLElement) => e.firstElementChild!.getBoundingClientRect().left),
          left,
        );
        withinOne(
          (await top(page.getByRole("main").getByRole("listitem").first())) - (await bottom(row)),
          24,
        );
        await context.close();
      });

      it("empty Dashboards and Sources: no toolbar, the empty state 48 px under the bar, the action once", async () => {
        const d = await open("#/dashboards", { role: "editor", empty: "dashboards", width });
        expect(await hiddenH1(d.page)).toEqual({ count: 1, text: "Dashboards", drawn: false });
        withinOne(
          (await emptyTop(d.page, "Build your first dashboard")) - (await barBottom(d.page)),
          48,
        );
        expect(await count(d.page, "New dashboard")).toBe(1);
        await d.context.close();
        const e = await open("#/sources", { empty: "sources", width });
        expect(await hiddenH1(e.page)).toEqual({ count: 1, text: "Sources", drawn: false });
        withinOne((await emptyTop(e.page, "Add your data")) - (await barBottom(e.page)), 48);
        expect(await count(e.page, "Add source")).toBe(0);
        expect(await e.page.getByRole("main").getByRole("button").count()).toBeGreaterThan(0);
        await e.context.close();
      });

      it("Monitoring, empty Reports tab: the tab bar under the top bar, the empty state 48 under it, New report once", async () => {
        const { page, context } = await open("#/alerts/reports", { width });
        expect(await hiddenH1(page)).toEqual({ count: 1, text: "Monitoring", drawn: false });
        const tb = await tabBar(page);
        withinOne(tb.width, width - 2 * left); // the line runs inset to inset
        withinOne(tb.top, await barBottom(page));
        withinOne(tb.tabLeft, left);
        const act = page
          .getByRole("main")
          .getByRole("button", { name: "New report", exact: true })
          .or(page.getByRole("main").getByRole("link", { name: "New report", exact: true }))
          .first();
        // the empty state: the widest ancestor of its button that is at most 441 px wide
        const es = await act.evaluate((b: HTMLElement) => {
          let el: HTMLElement = b;
          while (el.parentElement && el.parentElement.getBoundingClientRect().width <= 441)
            el = el.parentElement;
          return Math.round(el.getBoundingClientRect().top);
        });
        withinOne(es - tb.bottom, 48);
        expect(await count(page, "New report")).toBe(1);
        expect(
          await page
            .getByRole("button", { name: "New report" })
            .or(page.getByRole("link", { name: "New report" }))
            .count(),
          "once on the whole page",
        ).toBe(1);
        await context.close();
      });

      it("Monitoring, Alerts tab: the toolbar row holds the count only and no button is outside the rows, the line runs inset to inset, first tab on the inset line", async () => {
        for (const n of [1, 2]) {
          const a = await s.api("POST", "/api/v1/alerts", {
            name: `Alert ${width}-${n}`,
            dashboardId: await dash(),
            widgetId: "leads-total",
            condition: { operator: "lt", threshold: 100 },
            schedule: { everyMinutes: 15 },
            recipients: ["ops@example.test"],
          });
          expect(a.status, JSON.stringify(a.body).slice(0, 200)).toBeLessThan(300);
        }
        const { page, context } = await open("#/alerts", { width });
        expect(new URL(page.url()).hash).toBe("#/alerts");
        expect(await hiddenH1(page)).toEqual({ count: 1, text: "Monitoring", drawn: false });
        const tb = await tabBar(page);
        withinOne(tb.width, width - 2 * left); // the line runs inset to inset
        withinOne(tb.top, await barBottom(page));
        withinOne(tb.tabLeft, left);
        const strays = await page.getByRole("main").evaluate((m: HTMLElement) =>
          Array.from(m.querySelectorAll("button, a[role=button]"))
            .filter(
              (b) =>
                !b.closest(
                  "table, [role=table], [role=grid], [role=row], [role=tablist], [role=tab]",
                ),
            )
            .map((b) => (b.textContent ?? "").trim()),
        );
        expect(strays).toEqual([]);
        const row = page.locator(".screen-toolbar");
        expect(await row.count()).toBe(1);
        expect((await row.innerText()).trim()).toMatch(/^\d+ alerts?\b/);
        await context.close();
      });

      it("Monitoring, Alerts tab: the toolbar row is 32 px under the tab bar, the table frame 12 px under the row", async () => {
        const { page, context } = await open("#/alerts", { width });
        const tb = await tabBar(page);
        const table = page.getByRole("main").locator("table, [role=table], [role=grid]").first();
        try {
          const row = page.locator(".screen-toolbar");
          withinOne((await top(row)) - tb.bottom, 32);
          withinOne((await top(table.locator("xpath=.."))) - (await bottom(row)), 12);
        } finally {
          await context.close();
        }
      });
    });
  }

  // after the empty Reports tests of both widths: a report exists from here on
  for (const width of [1440, 1920]) {
    const left = 40; // page-layout-inset: left-aligned at layout-page-inset, not centred
    it("Monitoring, Reports with a report: the tab bar holds the tabs only, New report first in the toolbar row on the inset line, row 32 under the bar, table 12 under the row", async () => {
      const r = await s.api("POST", "/api/v1/reports", {
        name: `Weekly ${width}`,
        dashboardId: await dash(),
        schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
        timezone: "UTC",
        recipients: ["ops@example.test"],
      });
      expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBeLessThan(300);
      const { page, context } = await open("#/alerts/reports", { width });
      const tb = await tabBar(page);
      const add = page
        .getByRole("button", { name: "New report" })
        .or(page.getByRole("link", { name: "New report" }));
      expect(await add.count(), "once on the whole page").toBe(1);
      const row = page.locator(".screen-toolbar");
      expect(
        await add.evaluate((b: HTMLElement) => !!b.closest("[role=tablist], .pl-tabs__bar")),
        "not in the tab bar",
      ).toBe(false);
      withinOne((await top(row)) - tb.bottom, 32);
      withinOne(await add.evaluate((b: HTMLElement) => b.getBoundingClientRect().left), left);
      expect((await row.innerText()).replace(/\s+/g, " ")).toMatch(/^New report \d+ reports?$/);
      withinOne(
        (await top(
          page
            .getByRole("main")
            .locator("table, [role=table], [role=grid]")
            .first()
            .locator("xpath=.."),
        )) - (await bottom(row)),
        12,
      );
      await context.close();
    });
  }

  it("320 px: no horizontal scroll on Dashboards, Sources, Alerts and Reports", async () => {
    for (const hash of ["#/dashboards", "#/sources", "#/alerts", "#/alerts/reports"]) {
      const { page, context } = await open(hash, { width: 320 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        hash,
      ).toBe(true);
      await context.close();
    }
  });

  it("following the Monitoring item (and Sources) gives the hidden h1 the focus; the address is #/alerts", async () => {
    const { page, context } = await open("#/dashboards");
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: /^Monitoring/ })
      .click();
    await page.waitForURL(/#\/alerts$/);
    const focused = () =>
      page.evaluate(() => ({
        tag: document.activeElement?.tagName,
        text: document.activeElement?.textContent?.trim(),
      }));
    await page.waitForFunction(() => document.activeElement?.tagName === "H1");
    expect(await focused()).toEqual({ tag: "H1", text: "Monitoring" });
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: /^Sources/ })
      .click();
    await page.waitForFunction(
      () =>
        document.activeElement?.tagName === "H1" &&
        document.activeElement.textContent?.trim() === "Sources",
    );
    expect(await focused()).toEqual({ tag: "H1", text: "Sources" });
    await context.close();
  });

  it("Settings: no title drawn, the h1 Settings visually hidden, the tabs in the tab bar under the top bar", async () => {
    const { page, context } = await open("#/settings/general");
    expect(await hiddenH1(page)).toEqual({ count: 1, text: "Settings", drawn: false });
    expect(await page.getByRole("tab").count()).toBeGreaterThan(1);
    const bar = await tabBar(page);
    withinOne(bar.top, await barBottom(page));
    await context.close();
  });

  it("Settings: the tab bar at 1920 px, line from 40 to 1880, first tab on the inset line; Webhooks content 32 px under it", async () => {
    const { page, context } = await open("#/settings/webhooks", { width: 1920 });
    const bar = await tabBar(page);
    withinOne(bar.top, await barBottom(page));
    withinOne(bar.width, 1920 - 80);
    withinOne(bar.tabLeft, 40);
    expect(await page.getByRole("tab", { name: "General settings" }).count()).toBe(1);
    const first = await page
      .getByRole("tabpanel")
      .first()
      .evaluate((p: HTMLElement) => {
        const el = [...p.querySelectorAll<HTMLElement>("*")].find(
          (e) => e.getBoundingClientRect().height > 0,
        )!;
        return Math.round(el.getBoundingClientRect().top);
      });
    withinOne(first - bar.bottom, 32);
    await context.close();
  });

  it("Settings: the first tab reads General settings, no tab reads General, route stays #/settings/general", async () => {
    const { page, context } = await open("#/settings/general");
    const tab = page.getByRole("tab", { name: "General settings", exact: true });
    expect(await tab.getAttribute("aria-selected")).toBe("true");
    expect(await tab.isVisible()).toBe(true);
    expect(await page.getByRole("tab", { name: "General", exact: true }).count()).toBe(0);
    expect(new URL(page.url()).hash).toBe("#/settings/general");
    await page.getByRole("tab", { name: "Data & privacy" }).click();
    expect(await tab.isVisible(), "the label stays in the tab bar").toBe(true);
    await context.close();
  });

  for (const [role, tokens, webhooks] of [
    ["admin", true, true],
    ["editor", false, true],
    ["viewer", false, false],
  ] as const)
    it(`Settings tabs for ${role}: Access tokens ${tokens ? "shown" : "absent"}, Webhooks ${webhooks ? "shown" : "absent"}`, async () => {
      const { page, context } = await open("#/settings/general", { role });
      expect(await page.getByRole("tab", { name: "Access tokens" }).count()).toBe(tokens ? 1 : 0);
      expect(await page.getByRole("tab", { name: "Webhooks" }).count()).toBe(webhooks ? 1 : 0);
      await context.close();
    });

  it("Settings: arrow keys move between tabs, one tab stop", async () => {
    const { page, context } = await open("#/settings/general");
    await page.getByRole("tab", { name: "General settings" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("role") === "tab" &&
        document.activeElement.textContent?.trim() === "Data & privacy",
    );
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(
      () => document.activeElement?.textContent?.trim() === "General settings",
    );
    const stops = await page
      .getByRole("tab")
      .evaluateAll((els: HTMLElement[]) => els.filter((e) => e.tabIndex >= 0).length);
    expect(stops).toBe(1);
    await context.close();
  });

  it("Settings: switching to Access tokens puts #/settings/access-tokens in the hash and a reload keeps it", async () => {
    const { page, context } = await open("#/settings/general");
    await page.getByRole("tab", { name: "Access tokens" }).click();
    await page.waitForURL(/#\/settings\/access-tokens$/);
    await page.reload();
    await page.getByRole("tab", { selected: true }).waitFor();
    expect(await page.getByRole("tab", { selected: true }).textContent()).toContain(
      "Access tokens",
    );
    await context.close();
  });
});
