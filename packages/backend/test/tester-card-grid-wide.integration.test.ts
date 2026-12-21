import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/card-grid-wide (issue #1190), written by the tester from the delta specs
 * (app-shell "Card grid columns", "The cap follows the gap", "The row above and the empty states stay"; app-navigation
 * "Page inset", "Page widths") and the "Black-box tester tasks" of tasks.md only.
 * it.fails until card-grid-wide is merged: the cases that need the wide frame (more than three columns, a grid wider than
 * 1200 px, a "No dashboards found" centred between the insets). Plain `it` is behaviour that main already has.
 * Scrollbars are hidden (--hide-scrollbars) so that the window is the layout width. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let crmId = "";
const csv = "id,v\n1,1\n2,2\n";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-card-grid-wide: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(
      pathToFileURL(
        resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs"),
      ).href
    );
    browser = await pw.chromium.launch({
      ...(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {}),
      args: ["--hide-scrollbars"],
    });
  } catch (e) {
    return console.warn(
      `tester-card-grid-wide: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  crmId = (
    await s.api("POST", "/api/v1/sources", {
      name: "CRM",
      key: "crm",
      type: "postgres",
      url: SRC_URL,
      schema: "crm",
    })
  ).body.id;
  // ten sources in all: CRM and nine CSV uploads
  for (let i = 1; i <= 9; i++) {
    const up = await s.api(
      "POST",
      `/api/v1/sources/csv?name=${encodeURIComponent(`Grid file ${i}`)}&currency=UAH`,
      undefined,
      { raw: csv, headers: { "content-type": "text/csv", "x-paneloom-filename": `grid_${i}.csv` } },
    );
    expect(up.status, JSON.stringify(up.body).slice(0, 200)).toBe(201);
  }
  for (let i = 1; i <= 10; i++) {
    const r = await s.api("POST", "/api/v1/dashboards", {
      sourceId: crmId,
      dashboard: { ...D, title: `Grid dashboard ${i}` },
    });
    expect(r.status).toBe(201);
  }
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(
  path: "dashboards" | "sources",
  width: number,
  o: { empty?: boolean } = {},
) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.empty)
    await page.route(new RegExp(`/api/v1/${path}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(path === "sources" ? { sources: [] } : { dashboards: [], next: null }),
      });
    });
  await page.goto(`http://127.0.0.1:${s.port}/#/${path}`);
  await page.locator("main h1").first().waitFor();
  if (!o.empty) await page.locator("main .pl-card-grid > *").first().waitFor();
  await page.waitForTimeout(600);
  return { page, context };
}

const near = (a: number, b: number, tol: number, msg: string) =>
  expect(Math.abs(a - b), `${msg}: ${a} vs ${b}`).toBeLessThanOrEqual(tol);

async function measure(page: Any) {
  return page.evaluate(() => {
    const grid = document.querySelector("main .pl-card-grid") as HTMLElement;
    const g = grid.getBoundingClientRect();
    const items = Array.from(grid.children).map((x) => x.getBoundingClientRect());
    const lefts = [...new Set(items.map((r) => Math.round(r.left)))].sort((a, b) => a - b);
    const tops = [...new Set(items.map((r) => Math.round(r.top)))].sort((a, b) => a - b);
    const tb = document.querySelector("main .screen-toolbar")?.getBoundingClientRect();
    const cs = getComputedStyle(grid);
    return {
      n: items.length,
      cols: lefts.length,
      cardW: items[0]!.width,
      firstLeft: items[0]!.left,
      gridLeft: g.left,
      gridRight: g.right,
      toolbarLeft: tb ? tb.left : NaN,
      colGap: cs.columnGap,
      rowGap: cs.rowGap,
      rowStep: tops.length > 1 ? tops[1]! - tops[0]! : NaN,
      firstH: items[0]!.height,
      vw: window.innerWidth,
      scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
}

// design.md "Arithmetic" and tasks 2.1, 2.2: [window, columns, card width]
const DASH: [number, number, number][] = [
  [1024, 2, 456],
  [1280, 3, 378.67],
  [1440, 3, 432],
  [1920, 5, 342.4],
  [2560, 5, 470.4],
];
const SRC: [number, number, number][] = [
  [1024, 2, 460],
  [1280, 3, 384],
  [1440, 4, 322],
  [1920, 5, 348.8],
  [2560, 5, 476.8],
];
// main already gives these (the 1200 px frame fits them)
const SAME_ON_MAIN = new Set([1024, 1280]);

describe("card grid in the wide frame", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const [path, table, gap] of [
    ["dashboards", DASH, 32],
    ["sources", SRC, 24],
  ] as const) {
    for (const [w, cols, cardW] of table) {
      const t = SAME_ON_MAIN.has(w) && !(path === "sources" && w === 1440) ? it : it.fails;
      t(`${path} at ${w} px: ${cols} columns of ${cardW} px, ${gap} px gap, grid from 40 to ${w - 40}, toolbar row and first card on 40, no horizontal scroll`, async (ctx) => {
        if (!ready) ctx.skip();
        const { page, context } = await open(path, w);
        const m = await measure(page);
        await context.close();
        expect(m.n).toBe(10);
        expect(m.vw).toBe(w);
        expect(m.cols, "columns").toBe(cols);
        near(m.cardW, cardW, 0.6, "card width");
        expect(m.colGap).toBe(`${gap}px`);
        expect(m.rowGap).toBe(path === "dashboards" ? "48px" : "24px");
        near(m.gridLeft, 40, 0.6, "grid left");
        near(m.gridRight, w - 40, 0.6, "grid right");
        near(m.toolbarLeft, 40, 0.6, "toolbar row left");
        near(m.firstLeft, 40, 0.6, "first card left");
        expect(m.scroll, "horizontal scroll").toBe(false);
      }, 60_000);
    }

    it.fails(`${path} at 2560 px: five columns, not seven, and the cards fill the row from 40 to 2520`, async (ctx) => {
      if (!ready) ctx.skip();
      const { page, context } = await open(path, 2560);
      const m = await measure(page);
      await context.close();
      expect(m.cols).toBe(5);
      near(m.gridLeft, 40, 0.6, "grid left");
      near(m.gridRight, 2520, 0.6, "grid right: the row is not cut short");
      const gap = path === "dashboards" ? 32 : 24;
      near(5 * m.cardW + 4 * gap, 2480, 1, "five cards and four gaps fill the row");
    }, 60_000);

    for (const [w, cols, inset] of [
      [800, 2, 24],
      [600, 1, 16],
    ] as const)
      it(`${path} at ${w} px: ${cols} column${cols > 1 ? "s" : ""}, no horizontal scroll`, async (ctx) => {
        if (!ready) ctx.skip();
        const { page, context } = await open(path, w);
        const m = await measure(page);
        await context.close();
        expect(m.cols).toBe(cols);
        near(m.gridLeft, inset, 0.6, "inset");
        near(m.gridRight, w - inset, 0.6, "right inset");
        expect(m.scroll).toBe(false);
      }, 60_000);

    it(`${path} at 320 px: one column that fits the window (16 px insets), no horizontal scroll`, async (ctx) => {
      if (!ready) ctx.skip();
      const { page, context } = await open(path, 320);
      const m = await measure(page);
      await context.close();
      expect(m.cols).toBe(1);
      near(m.gridLeft, 16, 0.6, "left inset");
      near(m.gridRight, 304, 0.6, "right inset");
      near(m.cardW, 288, 0.6, "card fills the room");
      expect(m.scroll).toBe(false);
    }, 60_000);
  }
});

describe("the row above and the empty states", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Dashboards at 2560 px: the search starts 40 px from the left edge and is 320 px wide; the count and Sort follow it close by", async (ctx) => {
    if (!ready) ctx.skip();
    const { page, context } = await open("dashboards", 2560);
    const search = await page.getByPlaceholder("Search dashboards and widgets").boundingBox();
    const sort = await page
      .getByRole("main")
      .getByRole("combobox", { name: /^Sort: / })
      .boundingBox();
    await context.close();
    near(search.x, 40, 1, "search left");
    near(search.width, 320, 1, "search width");
    expect(sort.x + sort.width, "Sort is not pushed to the right edge").toBeLessThan(40 + 800);
  }, 60_000);

  for (const [path, heading] of [
    ["dashboards", /Build your first dashboard|No data yet/],
    ["sources", /No sources yet|Add your data/],
  ] as const)
    it(`empty ${path} at 1920 px: the empty state is centred between 40 and 1880`, async (ctx) => {
      if (!ready) ctx.skip();
      const { page, context } = await open(path, 1920, { empty: true });
      const c = await page
        .getByRole("main")
        .getByRole("heading", { name: heading })
        .first()
        .evaluate((h: HTMLElement) => {
          let el: HTMLElement = h;
          while (el.parentElement && el.parentElement.getBoundingClientRect().width <= 441)
            el = el.parentElement;
          const r = el.getBoundingClientRect();
          return r.left + r.width / 2;
        });
      await context.close();
      near(c, 960, 2, "centre of 40 to 1880");
    }, 60_000);

  it.fails("Dashboards at 1920 px: 'No dashboards found' (a search with no hit) is centred between 40 and 1880, the toolbar row stays on 40", async (ctx) => {
    if (!ready) ctx.skip();
    const { page, context } = await open("dashboards", 1920);
    await page.getByPlaceholder("Search dashboards and widgets").fill("zzzz-no-such-thing");
    await page.getByRole("heading", { name: "No dashboards found" }).waitFor();
    await page.waitForTimeout(300);
    const m = await page.getByRole("heading", { name: "No dashboards found" }).evaluate((h: HTMLElement) => {
      let el: HTMLElement = h;
      while (el.parentElement && el.parentElement.getBoundingClientRect().width <= 441)
        el = el.parentElement;
      const r = el.getBoundingClientRect();
      return {
        centre: r.left + r.width / 2,
        toolbar: document.querySelector("main .screen-toolbar")!.getBoundingClientRect().left,
      };
    });
    await context.close();
    near(m.toolbar, 40, 1, "toolbar row");
    near(m.centre, 960, 2, "centre of 40 to 1880, not of a 1200 area");
  }, 60_000);
});

describe("other pages keep their frame", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("at 2560 px: Settings General at most 720 px wide, the Monitoring table at most 960, the source page content at most 1200, all from 40", async (ctx) => {
    if (!ready) ctx.skip();
    const base = `http://127.0.0.1:${s.port}`;
    const context = await browser.newContext({ viewport: { width: 2560, height: 900 } });
    const page = await context.newPage();
    await signInWithToken(page, base, TOKEN);
    // content under the tab line: everything in main that is not the tab bar, a table or a screen-reader-only node
    const extent = () =>
      page.evaluate(() => {
        const els = Array.from(document.querySelectorAll("main *")).filter((e) => {
          const r = e.getBoundingClientRect();
          return (
            r.width > 1 &&
            r.height > 1 &&
            !e.closest(".pl-sr") &&
            !e.closest("[role=tablist]") &&
            !e.closest(".pl-tabs__bar") &&
            !e.closest("table")
          );
        });
        const R = (e: Element) => e.getBoundingClientRect();
        return {
          left: Math.min(...els.map((e) => R(e).left)),
          right: Math.max(...els.map((e) => R(e).right)),
        };
      });
    await page.goto(`${base}/#/settings/general`);
    await page.locator("main h1, main [role=tab]").first().waitFor();
    await page.waitForTimeout(700);
    const set = await page.evaluate(() => {
      const l = document.querySelector("main .pl-settings-list") as HTMLElement | null;
      const r = l?.getBoundingClientRect();
      return r ? { left: r.left, w: r.width } : null;
    });
    if (set) {
      near(set.left, 40, 1, "settings list left");
      expect(set.w, "settings list").toBeLessThanOrEqual(720.5);
    } else {
      const e = await extent();
      expect(e.right - e.left, "settings content").toBeLessThanOrEqual(720.5);
    }
    await page.goto(`${base}/#/alerts`);
    await page.locator("main").waitFor();
    await page.waitForTimeout(700);
    const mon = await page.evaluate(() => {
      const t = document.querySelector("main table") as HTMLElement | null;
      if (!t) return null;
      const wrap = (t.closest(".pl-jobs-wrap") as HTMLElement | null) ?? t;
      const r = wrap.getBoundingClientRect();
      return { left: r.left, w: r.width };
    });
    if (mon) {
      near(mon.left, 40, 1, "monitoring table left");
      expect(mon.w, "monitoring table").toBeLessThanOrEqual(960.5);
    }
    const src = await s.api("GET", "/api/v1/sources");
    const id = (src.body.sources as Any[]).find((x) => x.name === "CRM").id as string;
    await page.goto(`${base}/#/sources/${id}`);
    await page.locator("main table").first().waitFor();
    await page.waitForTimeout(500);
    const sp = await extent();
    await context.close();
    near(sp.left, 40, 1, "source page left");
    expect(sp.right - sp.left, "source page").toBeLessThanOrEqual(1200.5);
  }, 90_000);
});

describe("one measure", () => {
  it("1200px appears once in the token, design-system and frontend stylesheets", () => {
    const root = resolve(import.meta.dirname, "../..");
    const css: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = resolve(d, e.name);
        if (e.isDirectory()) {
          if (!["node_modules", "dist"].includes(e.name)) walk(p);
        } else if (e.name.endsWith(".css")) css.push(p);
      }
    };
    walk(resolve(root, "design-system/src"));
    walk(resolve(root, "frontend/src"));
    // the token export is a stylesheet too: --layout-max-page is its one 1200px
    const tokens = resolve(root, "catalog/dist/tokens.css");
    if (existsSync(tokens)) css.push(tokens);
    const hits = css.flatMap((f) =>
      (readFileSync(f, "utf8").match(/1200px/g) ?? []).map(() => f),
    );
    expect(css.length).toBeGreaterThan(0);
    expect(hits, hits.join(", ")).toHaveLength(1);
  });
});
