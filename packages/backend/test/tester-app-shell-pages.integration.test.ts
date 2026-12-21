import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the Dashboards and Sources pages of the app shell (groups 6 and 7), written by the tester from
 * openspec/changes/app-shell (app-navigation: Dashboards page, Dashboard page header, Page header, Empty pages; app-shell:
 * Page frame and grid; source-screens and sources-screen) only. The real backend serves the built app; skipped without a
 * build or a browser. A role other than admin is drawn by rewriting the session answer in the browser (the UI's decisions only).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let crmId = "";
let shopId = "";
const SHOP = "Shop orders";
const csv = (() => {
  const cols = Array.from({ length: 15 }, (_, i) => (i === 0 ? "id" : `c${i}`));
  const rows = Array.from({ length: 3808 }, (_, r) =>
    cols.map((_, i) => (i === 0 ? r + 1 : r % 7)).join(","),
  );
  return [cols.join(","), ...rows].join("\n") + "\n";
})();

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-app-shell-pages: skipped, packages/frontend/dist is not built");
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
      `tester-app-shell-pages: skipped, no browser (${String(e).split("\n")[0]})`,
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
  const up = await s.api(
    "POST",
    `/api/v1/sources/csv?name=${encodeURIComponent(SHOP)}&currency=UAH`,
    undefined,
    { raw: csv, headers: { "content-type": "text/csv", "x-paneloom-filename": "shop_orders.csv" } },
  );
  expect(up.status, JSON.stringify(up.body).slice(0, 200)).toBe(201);
  shopId = up.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Req = { method: string; url: string; body: Any };
async function open(
  hash: string,
  o: {
    role?: string;
    width?: number;
    empty?: ("sources" | "dashboards")[];
    failSources?: boolean;
  } = {},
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
  for (const what of o.empty ?? [])
    await page.route(new RegExp(`/api/v1/${what}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(what === "sources" ? { sources: [] } : { dashboards: [], next: null }),
      });
    });
  let sourceCalls = 0;
  if (o.failSources)
    await page.route(/\/api\/v1\/sources(\?.*)?$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      sourceCalls++;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: '{"error":"internal"}',
      });
    });
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      let body: Any;
      try {
        body = JSON.parse(r.postData() ?? "null");
      } catch {
        body = r.postData();
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  await page.waitForTimeout(500);
  return { page, context, requests, sourceCalls: () => sourceCalls };
}
let n = 0;
const dash = async (title: string, widgets: Any[] = D.widgets, sourceId = crmId) => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId,
    dashboard: { ...D, title, widgets },
  });
  expect(r.status).toBe(201);
  return r.body.id as string;
};
const text = (loc: Any) =>
  loc.textContent().then((t: string | null) => (t ?? "").replace(/\s+/g, " ").trim());
const menuItems = (page: Any) =>
  page
    .getByRole("menu")
    .locator(":scope > *")
    .evaluateAll((els: Element[]) =>
      els
        .map((e) =>
          e.getAttribute("role") === "separator" || e.tagName === "HR"
            ? "---"
            : (e.textContent ?? "").trim(),
        )
        .filter(Boolean),
    );
const cardOf = (page: Any, name: string) =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name, exact: true }) })
    .first();
const usedIn = async (sourceId: string) => {
  const list = (await s.api("GET", `/api/v1/dashboards?sourceId=${sourceId}&limit=200`)).body
    .dashboards as Any[];
  return list.length === 0
    ? "Not used yet"
    : `Used in ${list.length} dashboard${list.length === 1 ? "" : "s"}`;
};
/** list-page-layout: the h1 is in the accessibility tree but not drawn (no visible page title). */
const hiddenH1 = (page: Any, name: string) =>
  page.getByRole("heading", { level: 1 }).evaluateAll((els: HTMLElement[], nm: string) => {
    const h = els[0]!;
    const r = h.getBoundingClientRect();
    const c = getComputedStyle(h);
    return {
      count: els.length,
      name: (h.textContent ?? "").trim() === nm,
      drawn: r.width > 1 && r.height > 1 && c.clip === "auto" && c.visibility === "visible",
    };
  }, name);

describe("the app-shell pages in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("Dashboards", () => {
    it("no visible title: the h1 Dashboards is visually hidden, and no page action", async () => {
      const { page, context } = await open("#/dashboards");
      expect(await text(page.locator("main h1").first())).toBe("Dashboards");
      expect(await hiddenH1(page, "Dashboards")).toEqual({ count: 1, name: true, drawn: false });
      // no toolbar row and no page action
      expect(
        await page
          .getByRole("main")
          .getByRole("button", { name: /New dashboard|Add source/ })
          .count(),
      ).toBe(0);
      await context.close();
    });

    it("a card: the title links to the dashboard, the meta line, a hidden thumbnail with no text, the ⋯ outside the link", async () => {
      const title = `Sales pipeline ${++n}`;
      const id = await dash(title);
      const { page, context } = await open("#/dashboards");
      const card = cardOf(page, title);
      await card.waitFor();
      const link = card.getByRole("link", { name: title, exact: true });
      expect(await link.getAttribute("href")).toBe(`#/dashboards/${id}`);
      expect(await text(card)).toContain(`CRM · ${D.widgets.length} widgets · Updated just now`);
      const thumb = await card.evaluate((li: HTMLElement) => {
        const hidden = Array.from(li.querySelectorAll("[aria-hidden=true]")).find(
          (x) => x.getBoundingClientRect().width > 200,
        ) as HTMLElement | undefined;
        const r = hidden?.getBoundingClientRect();
        return {
          found: !!hidden,
          text: (hidden?.textContent ?? "").trim(),
          ratio: r ? r.width / r.height : 0,
          width: r?.width ?? 0,
        };
      });
      expect(thumb.found).toBe(true);
      expect(thumb.text).toBe("");
      expect(thumb.ratio).toBeCloseTo(1.6, 1);
      const menu = card.getByRole("button", { name: `Actions for ${title}` });
      expect(await menu.evaluate((b: HTMLElement) => !!b.closest("a"))).toBe(false);
      await menu.focus();
      expect(await menu.isVisible()).toBe(true);
      // a click on the thumbnail follows the card's link
      const box = await card.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + 40);
      await page.waitForURL(new RegExp(`#/dashboards/${id}$`));
      await context.close();
    });

    it("an empty dashboard: the meta line says No widgets yet and so does the thumbnail's label", async () => {
      const title = `Empty board ${++n}`;
      await dash(title, []);
      const { page, context } = await open("#/dashboards");
      const card = cardOf(page, title);
      await card.waitFor();
      expect(await text(card)).toContain("CRM · No widgets yet · Updated just now");
      const labels = await card.evaluate((li: HTMLElement) =>
        Array.from(li.querySelectorAll("[aria-hidden=true]"))
          .map((x) => (x.textContent ?? "").trim())
          .join("|"),
      );
      expect(labels).toContain("No widgets yet");
      await context.close();
    });

    it("hover gives the thumbnail border-strong and shadow-popover and does not lift the card (dashboard-card-tilt); keyboard focus draws a ring", async () => {
      const title = `Hover ${++n}`;
      await dash(title);
      const { page, context } = await open("#/dashboards");
      const card = cardOf(page, title);
      await card.waitFor();
      const thumbStyle = () =>
        card.evaluate((li: HTMLElement) => {
          const t = Array.from(li.querySelectorAll("[aria-hidden=true]")).find(
            (x) => x.getBoundingClientRect().width > 200,
          ) as HTMLElement;
          const c = getComputedStyle(t);
          return {
            border: c.borderTopColor,
            shadow: c.boxShadow,
            outline: c.outlineStyle,
            top: li.getBoundingClientRect().top,
            cardTransform: getComputedStyle(li).transform,
          };
        });
      await page.mouse.move(5, 5);
      await page.waitForTimeout(300);
      const rest = await thumbStyle();
      await card.hover({ position: { x: 60, y: 60 } });
      await page.waitForTimeout(400);
      const hover = await thumbStyle();
      expect(hover.border).not.toBe(rest.border);
      expect(hover.shadow).not.toBe("none");
      expect(rest.top - hover.top, "the card does not lift").toBe(0);
      expect(hover.cardTransform).toBe("none");
      expect(await card.getByRole("button", { name: `Actions for ${title}` }).isVisible()).toBe(
        true,
      );
      await page.mouse.move(5, 5);
      await page.waitForTimeout(300);
      await card.getByRole("link", { name: title, exact: true }).focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await page.waitForTimeout(300);
      const focus = await card.evaluate((li: HTMLElement) => {
        const t = Array.from(li.querySelectorAll("[aria-hidden=true]")).find(
          (x) => x.getBoundingClientRect().width > 200,
        ) as HTMLElement;
        const c = getComputedStyle(t);
        return { outline: c.outlineStyle, shadow: c.boxShadow };
      });
      expect(focus.outline !== "none" || focus.shadow !== rest.shadow).toBe(true);
      await context.close();
    });

    // it.fails until card-grid-wide is merged
    it.fails("the grid: three columns of 432 px with a 32 px column gap and a 48 px row gap at 1440 (card-grid-wide); two at 800; one at 600; the grid runs from 40 to 1880 at 1920", async () => {
      for (let i = 0; i < 6; i++) await dash(`Grid ${++n}`);
      const measure = async (width: number) => {
        const { page, context } = await open("#/dashboards", { width });
        const m = await page
          .getByRole("main")
          .getByRole("listitem")
          .first()
          .evaluate((li: HTMLElement) => {
            const ul = li.parentElement!;
            const items = Array.from(ul.children).map((x) => x.getBoundingClientRect());
            const lefts = [...new Set(items.map((r) => Math.round(r.left)))].sort((a, b) => a - b);
            return {
              cols: lefts.length,
              width: Math.round(items[0]!.width),
              colGap: getComputedStyle(ul).columnGap,
              rowGap: getComputedStyle(ul).rowGap,
              gridLeft: Math.round(ul.getBoundingClientRect().left),
              gridWidth: Math.round(ul.getBoundingClientRect().width),
              vw: window.innerWidth,
              scroll: document.documentElement.scrollWidth > window.innerWidth,
            };
          });
        await context.close();
        return m;
      };
      const w1440 = await measure(1440);
      expect([w1440.cols, w1440.width, w1440.colGap, w1440.rowGap]).toEqual([
        3,
        Math.round((1440 - 80 - 2 * 32) / 3),
        "32px",
        "48px",
      ]);
      const w800 = await measure(800);
      expect(w800.cols).toBe(2);
      expect(w800.gridLeft, "layout-page-inset 24 px from 640 to 1023 px").toBe(24);
      expect(800 - w800.gridLeft - w800.gridWidth).toBe(24);
      const w600 = await measure(600);
      expect(w600.cols).toBe(1);
      const w1920 = await measure(1920);
      // card-grid-wide: no maximum width, from the 40 px inset (page-layout-inset) to 40 px from the right edge
      expect(w1920.gridWidth).toBe(1920 - 80);
      expect(Math.abs(w1920.gridLeft - 40)).toBeLessThanOrEqual(1);
      for (const m of [w1440, w800, w600, w1920]) expect(m.scroll).toBe(false);
    }, 120_000);

    it("empty pages: Build your first dashboard with New dashboard; a viewer gets no button; no source shows Add your data to Sources; centred, at most 440 px, with its illustration", async () => {
      const ed = await open("#/dashboards", { role: "editor", empty: ["dashboards"] });
      const main = ed.page.getByRole("main");
      await main.getByText("Build your first dashboard", { exact: true }).waitFor();
      expect(await text(main)).toContain(
        "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number.",
      );
      expect(
        await main
          .getByRole("button", { name: "New dashboard" })
          .or(main.getByRole("link", { name: "New dashboard" }))
          .count(),
      ).toBe(1);
      const box = await main
        .getByText("Build your first dashboard", { exact: true })
        .evaluate((h: HTMLElement) => {
          let el: HTMLElement = h;
          while (el.parentElement && el.parentElement.getBoundingClientRect().width <= 440 + 1)
            el = el.parentElement;
          return {
            width: el.getBoundingClientRect().width,
            left: Math.round(el.getBoundingClientRect().left),
            top: Math.round(el.getBoundingClientRect().top),
          };
        });
      expect(box.width).toBeLessThanOrEqual(440);
      // list-page-layout-2 "The empty state is centred in its block": centred between the insets (40 to 1400 at 1440), not in a 1200 px area
      expect(Math.abs(box.left + box.width / 2 - 720)).toBeLessThanOrEqual(1);
      expect(
        await main
          .locator("svg[aria-hidden='true']")
          .evaluateAll(
            (l: Element[]) =>
              l.filter(
                (v) =>
                  Math.round(v.getBoundingClientRect().width) === 440 &&
                  Math.round(v.getBoundingClientRect().height) === 240,
              ).length,
          ),
      ).toBe(1);
      // list-page-layout: the empty state is space-8 (48 px) under the top bar
      const bar = await ed.page
        .getByRole("navigation", { name: "Main" })
        .evaluate((n: HTMLElement) => {
          let el: HTMLElement = n;
          while (
            el.parentElement &&
            !el.parentElement.querySelector("main") &&
            el.parentElement !== document.body
          )
            el = el.parentElement;
          return Math.round(el.getBoundingClientRect().bottom);
        });
      expect(box.top - bar).toBe(48);
      await ed.context.close();
      const vw = await open("#/dashboards", { role: "viewer", empty: ["dashboards"] });
      const vmain = vw.page.getByRole("main");
      await vw.page.waitForTimeout(300);
      expect(await vmain.getByRole("button").count()).toBe(0);
      expect(await vmain.getByRole("link", { name: "New dashboard" }).count()).toBe(0);
      expect(await vmain.getByRole("heading").count()).toBeGreaterThanOrEqual(2);
      await vw.context.close();
      // review-fixes-3-corrections: an editor with no source gets No data yet and no button; an admin still gets Add your data
      const ns = await open("#/dashboards", { role: "editor", empty: ["dashboards", "sources"] });
      const nmain = ns.page.getByRole("main");
      await nmain.getByText("No data yet", { exact: true }).first().waitFor();
      expect(await text(nmain)).toContain(
        "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.",
      );
      expect(await nmain.getByRole("button").count()).toBe(0);
      expect(await nmain.getByRole("link", { name: "Add your data" }).count()).toBe(0);
      await ns.context.close();
      const na = await open("#/dashboards", { empty: ["dashboards", "sources"] });
      const amain = na.page.getByRole("main");
      await amain.getByText("Add your data", { exact: true }).first().waitFor();
      const go = amain
        .getByRole("link", { name: "Add your data" })
        .or(amain.getByRole("button", { name: "Add your data" }))
        .first();
      await go.click();
      await na.page.waitForURL(/#\/sources$/);
      await na.context.close();
    });
  });

  describe("the dashboard page header", () => {
    it("the link back, the title with Dashboard actions at its right, the meta row; the menu per role; the link back focuses the Dashboards h1", async () => {
      const title = `Sales overview ${++n}`;
      const id = await dash(title);
      const ed = await open(`#/dashboards/${id}`);
      const h1 = ed.page.locator("main h1").first();
      expect(await text(h1)).toBe(title);
      const order = await h1.evaluate((el: HTMLElement) => {
        const back = document.querySelector("main a[href='#/dashboards']") as HTMLElement | null;
        const actions = Array.from(document.querySelectorAll("main button")).find(
          (b) => b.getAttribute("aria-label") === "Dashboard actions",
        ) as HTMLElement | undefined;
        const r = el.getBoundingClientRect();
        return {
          back: !!back && back.getBoundingClientRect().bottom <= r.top + 1,
          backText: (back?.textContent ?? "").trim(),
          backIcon: !!back?.querySelector("svg"),
          actionsRight:
            !!actions &&
            actions.getBoundingClientRect().left >= r.right - 1 &&
            Math.abs(
              actions.getBoundingClientRect().top +
                actions.getBoundingClientRect().height / 2 -
                (r.top + r.height / 2),
            ) < 12,
        };
      });
      expect(order).toEqual({
        back: true,
        backText: "Dashboards",
        backIcon: true,
        actionsRight: true,
      });
      expect(await text(ed.page.getByRole("main"))).toContain(
        `CRM · ${D.widgets.length} widgets · Updated just now`,
      );
      await ed.page.getByRole("button", { name: "Dashboard actions" }).click();
      expect(await menuItems(ed.page)).toEqual([
        "Copy link",
        "Copy for AI",
        "Email report…",
        "---",
        "Rename",
        "Duplicate",
        "Version history",
        "---",
        "Delete dashboard",
      ]);
      await ed.page.keyboard.press("Escape");
      await ed.page.locator("main a[href='#/dashboards']").first().click();
      await ed.page.waitForURL(/#\/dashboards$/);
      await ed.page.waitForTimeout(800);
      expect(
        await ed.page.evaluate(() => document.activeElement === document.querySelector("main h1")),
      ).toBe(true);
      await ed.context.close();
      const vw = await open(`#/dashboards/${id}`, { role: "viewer" });
      await vw.page.getByRole("button", { name: "Dashboard actions" }).click();
      expect(await menuItems(vw.page)).toEqual([
        "Copy link",
        "Copy for AI",
        "---",
        "Version history",
      ]);
      await vw.context.close();
    });
  });

  describe("Sources", () => {
    it("the cards: the CSV and database lines, the link View data of <name> to the source, no separate View data link", async () => {
      const { page, context } = await open("#/sources");
      const shop = cardOf(page, `View data of ${SHOP}`);
      await shop.waitFor();
      const shopText = await text(shop);
      expect(shopText).toContain(SHOP);
      expect(shopText).toContain("CSV · 3,808 rows · 15 columns · UAH");
      expect(shopText).toContain(`Uploaded just now · ${await usedIn(shopId)}`);
      expect(
        await shop.getByRole("link", { name: `View data of ${SHOP}` }).getAttribute("href"),
      ).toBe(`#/sources/${shopId}`);
      const crm = cardOf(page, "View data of CRM");
      const crmText = await text(crm);
      expect(crmText).toMatch(/PostgreSQL(?! ·\s*\d)/);
      expect(crmText).not.toMatch(/tables?/);
      expect(crmText).toContain(`Connected just now · ${await usedIn(crmId)}`);
      expect(
        await page.getByRole("main").getByRole("link", { name: "View data", exact: true }).count(),
      ).toBe(0);
      // one link to View data per card (Create dashboard is a link-styled button to #/dashboards/new, not a second View data)
      for (const card of [shop, crm]) {
        const hrefs = await card
          .getByRole("link")
          .evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("href")));
        expect(hrefs.filter((h: string | null) => h?.startsWith("#/sources/"))).toHaveLength(1);
        expect(
          hrefs.filter(
            (h: string | null) => !h?.startsWith("#/sources/") && h !== "#/dashboards/new",
          ),
        ).toEqual([]);
      }
      await context.close();
    });

    it("a click on the card outside its buttons opens View data; the ⋯ and Create dashboard do not", async () => {
      const { page, context } = await open("#/sources");
      const shop = cardOf(page, `View data of ${SHOP}`);
      await shop.getByRole("button", { name: `Actions for ${SHOP}` }).click();
      await page.keyboard.press("Escape");
      expect(new URL(page.url()).hash).toBe("#/sources");
      const box = await shop.boundingBox();
      await page.mouse.click(box.x + box.width - 30, box.y + box.height / 2);
      await page.waitForURL(new RegExp(`#/sources/${shopId}$`));
      await context.close();
    });

    it("the menu: an admin's CSV card has Currency, Replace file, a divider, Delete source; a database card has Currency, a divider, Delete source; others have no ⋯", async () => {
      const ad = await open("#/sources");
      await ad.page.getByRole("button", { name: `Actions for ${SHOP}` }).click();
      expect(await menuItems(ad.page)).toEqual([
        "Rename",
        "Currency…",
        "Replace file",
        "---",
        "Delete source",
      ]);
      await ad.page.keyboard.press("Escape");
      await ad.page.getByRole("menu").waitFor({ state: "detached" });
      await ad.page.getByRole("button", { name: "Actions for CRM" }).click();
      expect(await menuItems(ad.page)).toEqual(["Rename", "Currency…", "---", "Delete source"]);
      await ad.context.close();
      for (const role of ["editor", "viewer"]) {
        const o = await open("#/sources", { role });
        await cardOf(o.page, "View data of CRM").waitFor();
        expect(await o.page.getByRole("button", { name: /^Actions for / }).count(), role).toBe(0);
        expect(await text(cardOf(o.page, `View data of ${SHOP}`)), role).toContain("UAH");
        await o.context.close();
      }
    });

    it("Currency: the dialog Currency of <name> with the select and its help; Save sends one PATCH and the card shows it; Cancel sends nothing", async () => {
      const name = `Cur ${++n}`;
      await s.api("POST", "/api/v1/sources", {
        name,
        key: `cur_${n}`,
        type: "postgres",
        url: SRC_URL,
        schema: "crm",
      });
      const { page, context, requests } = await open("#/sources");
      const card = cardOf(page, `View data of ${name}`);
      await card.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Currency…" }).click();
      const d = page.getByRole("dialog", { name: `Currency of “${name}”` });
      await d.waitFor();
      expect(await text(d)).toContain("Money values show as plain numbers: 1,240.5");
      await d.getByRole("button", { name: "Cancel" }).click();
      await d.waitFor({ state: "detached" });
      expect(requests.filter((r) => r.method === "PATCH")).toEqual([]);
      await card.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Currency…" }).click();
      await d.getByRole("button", { name: /^Show money values in / }).click();
      await page.getByRole("combobox", { name: "Search currencies" }).fill("eur");
      await page.keyboard.press("Enter");
      await d.getByRole("button", { name: "Save" }).click();
      await d.waitFor({ state: "detached" });
      const patches = requests.filter((r) => r.method === "PATCH");
      expect(patches).toHaveLength(1);
      expect(patches[0]!.body).toEqual({ currency: "EUR" });
      await card.getByText("PostgreSQL · EUR").waitFor();
      await context.close();
    });

    it("Add source: an admin's page action with CSV file, PostgreSQL and MySQL or MariaDB in its menu; an editor has none", async () => {
      const ad = await open("#/sources");
      const add = ad.page.getByRole("button", { name: "Add source" });
      await add.click();
      expect(
        (await ad.page.getByRole("menu").getByRole("menuitem").allTextContents()).map((t: string) =>
          t.trim(),
        ),
      ).toEqual(["CSV file", "PostgreSQL", "MySQL or MariaDB"]);
      await ad.page.getByRole("menuitem", { name: "CSV file", exact: true }).click();
      await ad.page.getByRole("dialog", { name: "Upload CSV" }).waitFor();
      await ad.context.close();
      const ed = await open("#/sources", { role: "editor" });
      await cardOf(ed.page, "View data of CRM").waitFor();
      expect(await ed.page.getByRole("button", { name: "Add source" }).count()).toBe(0);
      await ed.context.close();
    });

    it("Create dashboard on <name>: for an editor, opens a draft with that source chosen, sends nothing and leaves the remembered source (paneloom.chat.source) alone; a viewer has none", async () => {
      const vw = await open("#/sources", { role: "viewer" });
      await cardOf(vw.page, "View data of CRM").waitFor();
      expect(
        await vw.page
          .getByRole("button", { name: /^Create dashboard on / })
          .or(vw.page.getByRole("link", { name: /^Create dashboard on / }))
          .count(),
      ).toBe(0);
      await vw.context.close();
      const ed = await open("#/sources", { role: "editor" });
      const remembered = () => ed.page.evaluate(() => localStorage.getItem("paneloom.chat.source"));
      const before = await remembered();
      const btn = ed.page
        .getByRole("button", { name: "Create dashboard on CRM" })
        .or(ed.page.getByRole("link", { name: "Create dashboard on CRM" }))
        .first();
      await btn.click();
      await ed.page.waitForURL(/#\/dashboards\/new$/, { timeout: 15_000 });
      // a draft is the start screen (dashboard-start-screen): no panel, the source is the trigger in the field
      await ed.page
        .getByRole("heading", { level: 2, name: "Describe the dashboard you want" })
        .waitFor();
      await ed.page.waitForTimeout(800);
      expect(await ed.page.getByRole("complementary", { name: "Ask AI" }).count()).toBe(0);
      expect(
        ed.requests.filter((r) => r.method === "POST" && r.url.endsWith("/api/v1/dashboards")),
      ).toHaveLength(0);
      expect(
        (await ed.page.getByRole("button", { name: /^Data source/ }).textContent()) ?? "",
      ).toContain("CRM");
      expect(await remembered()).toBe(before);
      await ed.context.close();
    });

    it("right after an upload: the dialog closes, the person stays on Sources, and the new card is washed and shows Create dashboard", async () => {
      const { page, context } = await open("#/sources");
      await page.getByRole("button", { name: "Add source" }).click();
      await page.getByRole("menuitem", { name: "CSV file", exact: true }).click();
      const d = page.getByRole("dialog", { name: "Upload CSV" });
      await d.locator("input[type=file]").setInputFiles({
        name: `fresh_${++n}.csv`,
        mimeType: "text/csv",
        buffer: Buffer.from("id,a\n1,2\n"),
      });
      await d.getByRole("button", { name: "Upload" }).click();
      await d.waitFor({ state: "detached" });
      const card = cardOf(page, `View data of Fresh ${n}`);
      await card.waitFor();
      expect(new URL(page.url()).hash).toBe("#/sources");
      expect(
        await card
          .getByRole("button", { name: `Create dashboard on Fresh ${n}` })
          .or(card.getByRole("link", { name: `Create dashboard on Fresh ${n}` }))
          .count(),
      ).toBe(1);
      const animated = await card.evaluate((li: HTMLElement) =>
        [li, ...Array.from(li.querySelectorAll("*"))].some(
          (el) =>
            getComputedStyle(el).animationName !== "none" ||
            getComputedStyle(el, "::before").animationName !== "none",
        ),
      );
      expect(animated).toBe(true);
      await context.close();
    });

    it("no visible title: the h1 Sources is hidden, Add source first in the toolbar row, on the inset line, for an admin", async () => {
      const { page, context } = await open("#/sources");
      expect(await hiddenH1(page, "Sources")).toEqual({ count: 1, name: true, drawn: false });
      // list-page-layout-2: "Add source" is the first item of the toolbar row, on the inset line (nothing is aligned right)
      const b = await page
        .getByRole("button", { name: "Add source" })
        .evaluate((x: HTMLElement) => {
          const r = x.getBoundingClientRect();
          return { right: Math.round(r.right), left: Math.round(r.left) };
        });
      expect(Math.abs(b.left - 40)).toBeLessThanOrEqual(1);
      expect(b.right).toBeLessThan(400);
      await context.close();
    });

    it("the empty page: an admin gets Add your data with Connect Postgres and Upload CSV and no Add source; an editor gets No sources yet and no button", async () => {
      const ad = await open("#/sources", { empty: ["sources"] });
      const main = ad.page.getByRole("main");
      await main.getByText("Add your data", { exact: true }).waitFor();
      expect(await text(main)).toContain(
        "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.",
      );
      expect(await main.getByRole("button", { name: "Upload CSV", exact: true }).count()).toBe(1);
      expect(
        await main.getByRole("button", { name: "Connect Postgres", exact: true }).count(),
      ).toBe(1);
      expect(await ad.page.getByRole("button", { name: "Add source" }).count()).toBe(0);
      await ad.context.close();
      const ed = await open("#/sources", { role: "editor", empty: ["sources"] });
      const emain = ed.page.getByRole("main");
      await emain.getByText("No sources yet", { exact: true }).waitFor();
      expect(await text(emain)).toContain(
        "Ask an admin to connect a database or upload a CSV file.",
      );
      expect(await emain.getByRole("button").count()).toBe(0);
      // empty-state-illustrations: an illustration, no database tile and no animated P for a person who is not an admin
      expect(await emain.locator("#paneloom-p").count()).toBe(0);
      expect(await emain.locator("svg[class*=lucide-database]").count()).toBe(0);
      expect(await emain.locator("svg[aria-hidden='true']").count()).toBe(1);
      await ed.context.close();
    });

    it("a failed load shows the alert and Try again, which asks again", async () => {
      const o = await open("#/sources", { failSources: true });
      const alert = o.page
        .getByRole("alert")
        .filter({ hasText: "The sources could not be loaded." });
      await alert.waitFor();
      const before = o.sourceCalls();
      await o.page.getByRole("button", { name: "Try again" }).click();
      await o.page.waitForTimeout(500);
      expect(o.sourceCalls()).toBeGreaterThan(before);
      await o.context.close();
    });

    it("View data is a nested page: the link Sources with a chevron above the title, a meta row, and no ⋯", async () => {
      const { page, context } = await open(`#/sources/${shopId}`);
      const h1 = page.locator("main h1").first();
      expect(await text(h1)).toBe(SHOP);
      const st = await h1.evaluate((el: HTMLElement) => {
        const back = document.querySelector("main a[href='#/sources']") as HTMLElement | null;
        return {
          back: !!back && back.getBoundingClientRect().bottom <= el.getBoundingClientRect().top + 1,
          text: (back?.textContent ?? "").trim(),
          icon: !!back?.querySelector("svg"),
        };
      });
      expect(st).toEqual({ back: true, text: "Sources", icon: true });
      expect(
        await page
          .getByRole("main")
          .getByRole("button", { name: /actions/i })
          .count(),
      ).toBe(0);
      await context.close();
    });
  });
});
