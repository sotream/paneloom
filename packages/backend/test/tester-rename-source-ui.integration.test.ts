import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of openspec/changes/rename-source (#1080): source-screens "A source card" (the menu), "Renaming a source in
 * place", "The source name input", "Keys of the source name input", "Saving a source's name", "A new source name shows everywhere".
 * From the specs only. Skipped without a build or a browser (set A11Y_BROWSER). Assumed: the input is found by its accessible name
 * "Source name", the failure Notice by its text, the Dashboards Source filter is the combobox "Source: <value>", the Ask AI source
 * trigger is the button "Data source ...", Copy for AI is the "Dashboard actions" menu item (clipboard replaced by a stub).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const CSV = { "content-type": "text/csv" };
const FAILED = "The name could not be saved. It is unchanged.";
let n = 0;

const csv = async (name: string) => {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: "id,amount\n1,10\n2,20\n", headers: CSV });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body as Any;
};
const dash = async (src: Any, title: string) => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId: src.id,
    dashboard: {
      version: 2,
      title,
      widgets: [
        {
          id: "k1", component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 },
          query: { source: src.key, table: src.dataset.table, measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
        },
      ],
    },
  });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
/** A fresh CSV source "<name>" with one dashboard "<name> board". */
const fresh = async (name: string) => {
  const src = await csv(name);
  const dashId = await dash(src, `${name} board`);
  return { src, dashId };
};

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-rename-source-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-rename-source-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  for (const role of ["admin", "editor", "viewer"] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `rs-${role}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[role] = t.body.token;
  }
  const pg = await s.api("POST", "/api/v1/sources", { name: "RS Postgres", key: "rs_pg", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(pg.status).toBe(201);
  ids.pg = pg.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Req = { method: string; body: string | null; path: string };
async function open(hash: string, o: { who?: string; dark?: boolean; failPatch?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: o.dark ? "dark" : "light", reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), tok[o.who ?? "admin"]!);
  await page.addInitScript(() => {
    const w = window as Any;
    w.__clip = null;
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t: string) => ((w.__clip = String(t)), Promise.resolve()) } });
  });
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/api/v1/")) reqs.push({ method: r.method(), body: r.postData(), path: u.pathname });
  });
  if (o.failPatch)
    await page.route(/\/api\/v1\/sources\/[^/]+$/, (route: Any) =>
      route.request().method() === "PATCH" ? route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"internal"}' }) : route.fallback(),
    );
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  return { page, context, reqs };
}
const patches = (reqs: Req[]) => reqs.filter((r) => r.method === "PATCH" && /^\/api\/v1\/sources\/[^/]+$/.test(r.path));
const nameLink = (page: Any, name: string) => page.getByRole("link", { name: `View data of ${name}`, exact: true });
const input = (page: Any) => page.getByRole("textbox", { name: "Source name" });
const menuBtn = (page: Any, name: string) => page.getByRole("button", { name: `Actions for ${name}`, exact: true });
const startRename = async (page: Any, name: string) => {
  await nameLink(page, name).waitFor();
  await menuBtn(page, name).click();
  await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
  await input(page).waitFor();
};
const menuItems = async (page: Any) =>
  page.getByRole("menu").locator(":scope > *").evaluateAll((els: Element[]) =>
    els.map((e) => (e.getAttribute("role") === "separator" || e.tagName === "HR" ? "---" : (e.textContent ?? "").trim())).filter(Boolean),
  );
const storedName = async (id: string) => (await s.api("GET", "/api/v1/sources")).body.sources.find((x: Any) => x.id === id).name as string;
const skipUnless = (ctx: Any) => {
  if (!ready) ctx.skip();
};

for (const dark of [false, true]) {
  describe(`rename a source (${dark ? "dark" : "light"})`, () => {
    it("the menu: Rename first for a CSV and a database; a viewer has no menu", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Menu ${++n} ${dark}`);
      const a = await open("#/sources", { dark });
      await menuBtn(a.page, src.name).click();
      expect(await menuItems(a.page)).toEqual(["Rename", "Currency…", "Replace file", "---", "Delete source"]);
      await a.page.keyboard.press("Escape");
      await a.page.getByRole("menu").waitFor({ state: "detached" });
      await menuBtn(a.page, "RS Postgres").click();
      expect(await menuItems(a.page)).toEqual(["Rename", "Currency…", "---", "Delete source"]);
      await a.context.close();
      for (const who of ["editor", "viewer"]) {
        const o = await open("#/sources", { who, dark });
        await nameLink(o.page, "RS Postgres").waitFor();
        expect(await o.page.getByRole("button", { name: /^Actions for / }).count()).toBe(0);
        await o.context.close();
      }
    });

    it("Rename opens the input focused with all text selected, named 'Source name', maxLength 80, the ⋯ visible; a click in it does not open View data", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Open ${++n} ${dark}`);
      const { page, context } = await open("#/sources", { dark });
      await startRename(page, src.name);
      const i = input(page);
      expect(await i.inputValue()).toBe(src.name);
      expect(await i.evaluate((e: HTMLInputElement) => document.activeElement === e && e.selectionStart === 0 && e.selectionEnd === e.value.length)).toBe(true);
      expect(await i.getAttribute("maxlength")).toBe("80");
      expect(await nameLink(page, src.name).count()).toBe(0);
      expect(await menuBtn(page, src.name).isVisible()).toBe(true);
      expect(Number(await menuBtn(page, src.name).evaluate((e: Element) => getComputedStyle(e).opacity))).toBeGreaterThan(0);
      await page.mouse.move(0, 0);
      expect(Number(await menuBtn(page, src.name).evaluate((e: Element) => getComputedStyle(e).opacity))).toBeGreaterThan(0);
      await i.click();
      expect(page.url()).toContain("#/sources");
      expect(page.url()).not.toMatch(/#\/sources\/./);
      await context.close();
    });

    it("the input look: 1 px border, space-2 padding, radius-control, surface-default background, focus ring", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Look ${++n} ${dark}`);
      const { page, context } = await open("#/sources", { dark });
      await startRename(page, src.name);
      const st = await input(page).evaluate((e: Element) => {
        const c = getComputedStyle(e);
        return { pad: c.paddingTop + "/" + c.paddingLeft, rad: c.borderRadius, bs: c.boxSizing, bw: c.borderTopWidth, h: e.getBoundingClientRect().height, bg: c.backgroundColor, outline: c.outlineStyle + c.boxShadow };
      });
      expect(st.bw).toBe("1px");
      expect(st.pad).toBe("0px/8px");
      expect(st.rad).toBe("4px");
      expect(st.bg).not.toBe("rgba(0, 0, 0, 0)");
      expect(st.outline).not.toMatch(/^none(none)?$/);
      await context.close();
    });

    // SPEC MISMATCH: "The source name input" says size-control-s high (28 px); the built app draws the input 20 px high (the shared card rename input, `height: var(--size-control-s)` is shrunk by its flex parent).
    it.fails("the input is size-control-s (28 px) high", async (ctx) => {
      skipUnless(ctx);
      if (!ready) throw new Error("skipped");
      const { src } = await fresh(`Height ${++n} ${dark}`);
      const { page, context } = await open("#/sources", { dark });
      await startRename(page, src.name);
      expect(await input(page).evaluate((e: Element) => e.getBoundingClientRect().height)).toBe(28);
      await context.close();
    });

    it("Enter saves: one PATCH { name }, the card shows the name, focus on its link, the ⋯ and link names follow", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Enter ${++n} ${dark}`);
      const { page, context, reqs } = await open("#/sources", { dark });
      await startRename(page, src.name);
      await input(page).fill("  Sales Q4 " + n);
      await page.keyboard.press("Enter");
      const nn = `Sales Q4 ${n}`;
      await nameLink(page, nn).waitFor();
      await menuBtn(page, nn).waitFor();
      await page.waitForTimeout(300);
      expect(patches(reqs)).toHaveLength(1);
      expect(JSON.parse(patches(reqs)[0]!.body!)).toEqual({ name: nn });
      expect(await nameLink(page, nn).evaluate((e: Element) => document.activeElement === e)).toBe(true);
      expect(await storedName(src.id)).toBe(nn);
      await context.close();
    });

    it("leaving the field saves once", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Blur ${++n} ${dark}`);
      const { page, context, reqs } = await open("#/sources", { dark });
      await startRename(page, src.name);
      const nn = `Blurred ${n}`;
      await input(page).fill(nn);
      await page.mouse.click(700, 700);
      await nameLink(page, nn).waitFor();
      await page.waitForTimeout(400);
      expect(patches(reqs)).toHaveLength(1);
      expect(JSON.parse(patches(reqs)[0]!.body!)).toEqual({ name: nn });
      await context.close();
    });

    it("Escape cancels: no request, the old name, focus on the link", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Esc ${++n} ${dark}`);
      const { page, context, reqs } = await open("#/sources", { dark });
      await startRename(page, src.name);
      await input(page).fill("Something else");
      await page.keyboard.press("Escape");
      await nameLink(page, src.name).waitFor();
      await page.waitForTimeout(300);
      expect(patches(reqs)).toHaveLength(0);
      expect(await nameLink(page, src.name).evaluate((e: Element) => document.activeElement === e)).toBe(true);
      expect(await storedName(src.id)).toBe(src.name);
      await context.close();
    });

    it("empty, blank and unchanged names send nothing and keep the name", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Noop ${++n} ${dark}`);
      const { page, context, reqs } = await open("#/sources", { dark });
      for (const text of ["", "    ", src.name, ` ${src.name} `]) {
        await startRename(page, src.name);
        await input(page).fill(text);
        await page.keyboard.press("Enter");
        await nameLink(page, src.name).waitFor();
      }
      await page.waitForTimeout(300);
      expect(patches(reqs)).toHaveLength(0);
      expect(await storedName(src.id)).toBe(src.name);
      await context.close();
    });

    it("a failed save keeps the old name and shows the Notice", async (ctx) => {
      skipUnless(ctx);
      const { src } = await fresh(`Fail ${++n} ${dark}`);
      const { page, context } = await open("#/sources", { dark, failPatch: true });
      await startRename(page, src.name);
      await input(page).fill("Never saved");
      await page.keyboard.press("Enter");
      await page.getByText(FAILED, { exact: true }).waitFor();
      await nameLink(page, src.name).waitFor();
      expect(await storedName(src.id)).toBe(src.name);
      await context.close();
    });

    it("another source can take the same name: both cards read it", async (ctx) => {
      skipUnless(ctx);
      const a = await fresh(`Twin A ${++n} ${dark}`);
      const b = await fresh(`Twin B ${n} ${dark}`);
      const { page, context } = await open("#/sources", { dark });
      await startRename(page, b.src.name);
      await input(page).fill(a.src.name);
      await page.keyboard.press("Enter");
      await page.waitForFunction((nm: string) => document.querySelectorAll(`a[aria-label="View data of ${nm}"]`).length === 2, a.src.name);
      expect(await page.getByText(/name is taken|already/i).count()).toBe(0);
      await context.close();
    });
  });
}

describe("a new name shows everywhere, without a reload", () => {
  it("the card, the dashboard meta line, the Source filter, the Ask AI select and Copy for AI", async (ctx) => {
    skipUnless(ctx);
    const src = await csv("sales_Q3");
    const dashId = await dash(src, "Quarterly board");
    const { page, context } = await open("#/dashboards");
    const board = "Quarterly board";
    await page.getByText(board).first().waitFor();
    await page.evaluate(() => ((window as Any).__marker = 1));
    // visit the screens first so that they may cache the list of sources
    await page.getByRole("main").getByRole("combobox", { name: /^Source: / }).click();
    await page.getByRole("option", { name: "sales_Q3", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Sources", exact: true }).first().click();
    await startRename(page, "sales_Q3");
    await input(page).fill("Sales Q4");
    await page.keyboard.press("Enter");
    await nameLink(page, "Sales Q4").waitFor();
    await menuBtn(page, "Sales Q4").waitFor();
    // dashboards: meta line and filter
    await page.getByRole("link", { name: "Dashboards", exact: true }).first().click();
    const card = page.getByRole("main").getByRole("listitem").filter({ hasText: board }).first();
    await card.waitFor();
    expect(await card.innerText()).toContain("Sales Q4");
    expect(await card.innerText()).not.toContain("sales_Q3");
    await page.getByRole("main").getByRole("combobox", { name: /^Source: / }).click();
    await page.getByRole("option", { name: "Sales Q4", exact: true }).waitFor();
    expect(await page.getByRole("option", { name: "sales_Q3", exact: true }).count()).toBe(0);
    await page.keyboard.press("Escape");
    // Ask AI source select
    await page.evaluate(() => (location.hash = "#/dashboards/new"));
    const trigger = page.getByRole("button", { name: /^Data source/ });
    await trigger.waitFor();
    await trigger.click();
    await page.getByRole("combobox", { name: "Search sources" }).waitFor();
    const titles: string[] = await page.getByRole("listbox", { name: "Data source" }).locator("[role=option][title]").evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("title") ?? ""));
    expect(titles).toContain("Sales Q4");
    expect(titles).not.toContain("sales_Q3");
    await page.keyboard.press("Escape");
    // Copy for AI
    await page.evaluate((id: string) => (location.hash = `#/dashboards/${id}`), dashId);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    await page.getByRole("menuitem", { name: /^Copy for AI/ }).click();
    await page.waitForFunction(() => (window as Any).__clip);
    const clip: string = await page.evaluate(() => (window as Any).__clip);
    expect(clip).toContain("Sales Q4");
    expect(clip).not.toContain("sales_Q3");
    // no reload happened
    expect(await page.evaluate(() => (window as Any).__marker)).toBe(1);
    expect(await storedName(src.id)).toBe("Sales Q4");
    await context.close();
  }, 90_000);
});
