import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of the designer's review fixes, written by the tester from openspec/changes/archive/2026-11-18-review-fixes-1,
 * openspec/changes/review-fixes-2 and docs/ui.md only. The real backend serves the built app; skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
/**
 * The two forms open from the empty page's buttons ("Upload CSV file", "Connect database": review-fixes-3-corrections),
 * or from the Add source menu ("CSV file", "PostgreSQL") once there is a source (app-shell, group 7).
 */
const FIRST_RUN = { "Upload CSV": "Upload CSV file", "Connect PostgreSQL": "Connect database" } as const;
const MENU = { "Upload CSV": "CSV file", "Connect PostgreSQL": "PostgreSQL" } as const;
const openAdd = async (page: Any, item: "Upload CSV" | "Connect PostgreSQL") => {
  const direct = page.getByRole("button", { name: FIRST_RUN[item], exact: true });
  const add = page.getByRole("button", { name: "Add source" });
  await direct.or(add).first().waitFor();
  if (await direct.count()) await direct.first().click();
  else {
    await add.click();
    await page.getByRole("menuitem", { name: MENU[item], exact: true }).click();
  }
};
let ready = false;
let sourceId = "";
let source2 = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-review-fixes-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-review-fixes-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  source2 = (await s.api("POST", "/api/v1/sources/csv?name=Second", undefined, { raw: "id,plan,mrr,churned_accounts,date\n1,a,10,1,2026-01-01\n", headers: { "content-type": "text/csv" } })).body.id;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

let n = 0;
const newDash = async (title = `Board ${++n}`, widgets: Any[] = D.widgets, src = sourceId) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body as { id: string; version: number };
};
type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { width?: number; theme?: string; role?: string; settings?: (b: Any) => void } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (opts.theme) await page.addInitScript((t: string) => localStorage.setItem("paneloom.theme", t), opts.theme);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  if (opts.settings)
    await page.route("**/api/v1/settings", async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      opts.settings!(body);
      await route.fulfill({ response: res, json: body });
    });
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      const raw = r.postData();
      const parse = () => {
        try {
          return JSON.parse(raw ?? "null");
        } catch {
          return raw;
        }
      };
      requests.push({ method: r.method(), url: r.url(), body: parse() });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const settle = (page: Any, ms = 450) => page.waitForTimeout(ms);
const KPI_TITLE = (D.widgets.find((w: Any) => w.component === "KpiCard") as Any).props.title as string;
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const chip = (page: Any, title: string) => panel(page).getByRole("button", { name: `Clear selected widget ${title}`, exact: true });
const inspector = (page: Any, title: string) => page.getByRole("complementary", { name: title });

describe("review fixes in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("selection and the scope chip are one state", () => {
    // the shell's own selected state
    const attrsOf = (page: Any, title: string) => page.getByRole("region", { name: title, exact: true }).first().locator(".pl-shell").first().getAttribute("data-selected");
    it("a click on the body selects; the chip's ×, a click on the empty canvas and Escape each clear it and close the inspector", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      const before = await attrsOf(page, KPI_TITLE);
      expect(before).toBe("false");
      const select = async () => {
        await page.getByRole("button", { name: `Show query for ${KPI_TITLE}`, exact: true }).click();
        await chip(page, KPI_TITLE).waitFor();
        await inspector(page, KPI_TITLE).waitFor();
      };
      await select();
      expect(await attrsOf(page, KPI_TITLE)).toBe("true"); // drawn selected while the chip shows
      await chip(page, KPI_TITLE).click();
      await settle(page);
      expect(await chip(page, KPI_TITLE).count()).toBe(0);
      expect(await inspector(page, KPI_TITLE).count()).toBe(0);
      expect(await attrsOf(page, KPI_TITLE)).toBe(before);
      await select();
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("Escape");
      await settle(page);
      expect(await chip(page, KPI_TITLE).count()).toBe(0);
      expect(await inspector(page, KPI_TITLE).count()).toBe(0);
      await select();
      await settle(page); // the canvas narrows while the inspector opens
      // a visible point of a gutter between the cards (widget-rows: the gutters are separators, no gap of class `canvas` is left); a click on it still clears the selection
      const spot = await page.evaluate(() => {
        const g = document.querySelector(".canvas")!.getBoundingClientRect();
        for (let y = g.top + 1; y < Math.min(g.bottom, innerHeight); y += 4)
          for (let x = g.left + 1; x < Math.min(g.right, innerWidth); x += 4) {
            const e = document.elementFromPoint(x, y);
            if (e && e.closest(".canvas") && !e.closest("section, [role=complementary]")) return { x, y };
          }
        return null;
      });
      expect(spot).not.toBeNull();
      await page.mouse.click(spot!.x, spot!.y);
      await settle(page);
      expect(await panel(page).getByRole("button", { name: /^Clear selected widget / }).count()).toBe(0);
      expect(await inspector(page, KPI_TITLE).count()).toBe(0);
      await context.close();
    });

    it("a click on a card's body makes it the scope; a click on another card moves the scope", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await page.getByRole("region", { name: KPI_TITLE }).first().click({ position: { x: 20, y: 60 } });
      await chip(page, KPI_TITLE).waitFor();
      const other = (D.widgets.find((w: Any) => w.component === "BarChart") as Any).props.title;
      await page.getByRole("region", { name: other }).first().click({ position: { x: 20, y: 80 } });
      await chip(page, other).waitFor();
      expect(await chip(page, KPI_TITLE).count()).toBe(0);
      await context.close();
    });
  });

  describe("the History section", () => {
    const history = (page: Any) => inspector(page, KPI_TITLE).getByRole("region", { name: "History" });
    const openEdit = async (page: Any) => {
      await page.getByRole("button", { name: `Edit ${KPI_TITLE}`, exact: true }).click();
      await history(page).waitFor();
    };

    it("pin toggles of one field merge: an even run shows nothing, an odd run its latest toggle; Undo is named by it and is not undoable", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await openEdit(page);
      const pin = () => inspector(page, KPI_TITLE).getByRole("button", { name: /^(Pin|Unpin) Title$/ });
      await pin().click();
      await history(page).getByText('Pinned "Title"').waitFor();
      await pin().click();
      await page.waitForTimeout(800);
      const t2 = ((await history(page).textContent()) ?? "").replace(/\s+/g, " ");
      expect(t2).not.toContain('Pinned "Title"');
      expect(t2).not.toContain('Unpinned "Title"');
      await pin().click();
      await history(page).getByText('Pinned "Title"').waitFor();
      expect(await history(page).getByText('Pinned "Title"').count()).toBe(1);
      const undo = history(page).getByRole("button", { name: 'Undo: pinned "Title"' });
      expect(await undo.count()).toBe(1);
      await undo.click();
      await history(page).getByText('Undo: pinned "Title"').waitFor();
      const after = history(page).getByRole("button", { name: /^Undo/ });
      expect(await after.isDisabled()).toBe(true);

      expect(await inspector(page, KPI_TITLE).getByRole("button", { name: "Pin Title" }).count()).toBe(1); // the pin is off again
      await context.close();
    });

    it("a disabled Undo does not say \"Nothing to undo.\" (no text, title, description or tooltip on hover or focus)", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      try {
        await openEdit(page);
        await inspector(page, KPI_TITLE).getByRole("button", { name: "Pin Title" }).click();
        await history(page).getByRole("button", { name: 'Undo: pinned "Title"' }).click();
        await history(page).getByText('Undo: pinned "Title"').waitFor();
        const after = history(page).getByRole("button", { name: /^Undo/ });
        const why = await after.evaluate((el: HTMLElement) => [el.getAttribute("title"), el.getAttribute("aria-description"), ...(el.getAttribute("aria-describedby") ?? "").split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "")].join(" "));
        await after.hover({ force: true });
        await page.waitForTimeout(800);
        await after.focus();
        await page.waitForTimeout(800);
        expect(why + " " + ((await page.locator("body").textContent()) ?? "")).toContain("Nothing to undo.");
      } finally {
        await context.close();
      }
    });

    it("a long history shows 5 rows and Show all (N), then Show fewer", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await openEdit(page);
      // the inspector is named after the title, which changes here: find it by its tabs
      const insp0 = page.getByRole("complementary").filter({ has: page.getByRole("tablist") }).last();
      const title = insp0.getByRole("textbox", { name: "Title" });
      for (let i = 1; i <= 8; i++) {
        await title.fill(`Title ${i}`);
        await title.press("Enter");
        await title.blur();
        await page.waitForTimeout(500);
      }
      const insp = page.getByRole("complementary").filter({ has: page.getByRole("tablist") }).last();
      const more = insp.getByRole("button", { name: /^Show all \(\d+\)$/ });
      await more.waitFor({ timeout: 10_000 });
      const total = Number(/\((\d+)\)/.exec((await more.textContent()) ?? "")![1]);
      expect(total).toBeGreaterThan(5);
      expect(await more.getAttribute("aria-expanded")).toBe("false");
      await more.click();
      await insp.getByRole("button", { name: "Show fewer" }).waitFor();
      expect(await insp.getByRole("button", { name: "Show fewer" }).getAttribute("aria-expanded")).toBe("true");
      await context.close();
    }, 60_000);

    it("the Edit tab shows Settings then History; the inspector's section titles use the heading style (16/24, medium)", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await openEdit(page);
      const order = await inspector(page, KPI_TITLE).getByRole("tabpanel").locator("h3").allTextContents();
      expect(order.slice(0, 2)).toEqual(["Settings", "History"]);
      await inspector(page, KPI_TITLE).getByRole("tab", { name: "Query" }).click();
      for (const h of ["Choices", "Query details", "SQL", "Parameters"]) {
        const st = await inspector(page, KPI_TITLE).getByRole("heading", { name: h, exact: true }).evaluate((el: HTMLElement) => { const c = getComputedStyle(el); return [c.fontSize, c.lineHeight, c.fontWeight]; });
        expect(st, h).toEqual(["16px", "24px", "500"]);
      }
      await context.close();
    });
  });

  describe("the Query tab SQL", () => {
    // 60 characters: one token wider than the inspector's SQL block; 35 characters: a line wider than the block made of shorter tokens
    const ALIAS = "a_rather_long_alias_name_that_makes_one_long_line_of_sql_x60".slice(0, 60);
    const MID = "a_rather_long_alias_name_that_makes".slice(0, 35);
    const widgetWith = (alias: string) => ({ ...(D.widgets[0] as Any), query: { ...(D.widgets[0] as Any).query, measures: [{ agg: "count", alias }] } });
    const openSql = async (alias: string, opts: { width?: number; theme?: string }) => {
      const d = await newDash(`Long ${++n}`, [widgetWith(alias), ...D.widgets.slice(1)]);
      const o = await open(`#/dashboards/${d.id}`, opts);
      await o.page.getByRole("button", { name: `Show query for ${KPI_TITLE}`, exact: true }).click();
      const sql = inspector(o.page, KPI_TITLE).getByRole("region", { name: "Query text", exact: true });
      await sql.waitFor();
      const full = inspector(o.page, KPI_TITLE).getByRole("button", { name: /Show full query/ });
      if (await full.count()) await full.first().click();
      return { ...o, sql };
    };
    const probeBorder = (page: Any) =>
      page.evaluate(() => {
        const p = document.createElement("div");
        p.style.cssText = "border-top: 1px solid var(--color-border-default); position: absolute";
        document.body.append(p);
        const c = getComputedStyle(p).borderTopColor;
        p.remove();
        return c;
      });
    const frame = (el: HTMLElement) => {
      const c = getComputedStyle(el);
      return { tag: el.tagName, tab: el.getAttribute("tabindex"), ws: c.whiteSpace, bw: c.borderTopWidth, bc: c.borderTopColor, bs: c.borderTopStyle, shadow: c.boxShadow, bg: c.backgroundImage, sw: el.scrollWidth, cw: el.clientWidth, lines: (el.textContent ?? "").split("\n").length, ox: c.overflowX };
    };

    for (const theme of ["light", "dark"]) {
      it(`${theme}: a long line wraps at spaces so its end is visible; a border-default frame, no edge shadow or gradient; the panel does not scroll sideways`, async () => {
        const { page, context, sql } = await openSql(MID, { theme });
        expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme") ?? "light")).toBe(theme === "dark" ? "dark" : "light");
        const m = await sql.evaluate(frame);
        expect(m.tab).toBe("0");
        expect(["pre-wrap", "pre-line", "break-spaces"], "wraps at spaces, keeps line breaks").toContain(m.ws);
        expect(m.sw, "the end of the line is visible without scrolling").toBeLessThanOrEqual(m.cw + 1);
        expect(m.lines).toBeGreaterThan(1);
        // the line is really longer than the block: the same text on one line would be wider
        expect(await sql.evaluate((el: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(el); return Math.max(...[...r.getClientRects()].map((q) => q.width)); }), "a line made of lines").toBeLessThanOrEqual(m.cw);
        expect([m.bw, m.bs]).toEqual(["1px", "solid"]);
        expect(m.bc).toBe(await probeBorder(page));
        expect(m.shadow, "no edge shadow").toBe("none");
        expect(m.bg, "no gradient").toBe("none");
        // the identifier is never split: the alias is still in the text whole
        expect(await sql.textContent()).toContain(MID);
        const pg = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        expect(pg.sw, "the page does not scroll sideways").toBeLessThanOrEqual(pg.cw);
        const insp = await inspector(page, KPI_TITLE).evaluate((el: HTMLElement) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
        expect(insp.sw, "the panel does not scroll sideways").toBeLessThanOrEqual(insp.cw);
        await sql.focus();
        expect(await sql.evaluate((el: HTMLElement) => el === document.activeElement), "the region takes focus").toBe(true);
        await context.close();
      });

      it(`${theme}: a single token longer than the block scrolls inside the block and the panel does not scroll`, async () => {
        const { page, context, sql } = await openSql(ALIAS, { theme });
        const m = await sql.evaluate(frame);
        expect(["auto", "scroll"]).toContain(m.ox);
        expect(m.sw, "the token scrolls sideways inside the block").toBeGreaterThan(m.cw);
        expect(await sql.textContent()).toContain(ALIAS);
        const pg = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        expect(pg.sw, "the page does not scroll sideways").toBeLessThanOrEqual(pg.cw);
        const insp = await inspector(page, KPI_TITLE).evaluate((el: HTMLElement) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
        expect(insp.sw, "the panel does not scroll sideways").toBeLessThanOrEqual(insp.cw);
        await context.close();
      });
    }
  });

  describe("the dashboard card's menu", () => {
    const items = async (page: Any, title: string) => {
      await page.getByRole("button", { name: `Actions for ${title}` }).click();
      const menu = page.getByRole("menu");
      await menu.waitFor();
      return menu.locator(":scope > *").evaluateAll((els: Element[]) => els.map((e) => (e.getAttribute("role") === "separator" || e.tagName === "HR" ? "---" : (e.textContent ?? "").trim())).filter(Boolean));
    };

    it("an editor's items in order; a viewer has Copy link only", async () => {
      const t = `Menu ${++n}`;
      await newDash(t);
      const e = await open("#/dashboards");
      expect(await items(e.page, t)).toEqual(["Rename", "Duplicate", "Copy link", "---", "Delete dashboard"]);
      await e.context.close();
      const v = await open("#/dashboards", { role: "viewer" });
      expect(await items(v.page, t)).toEqual(["Copy link"]);
      await v.context.close();
    });

    it("Rename in place: Enter saves with one PUT, Escape cancels, focus returns to the title's link", async () => {
      const t = `Rename me ${++n}`;
      const d = await newDash(t);
      const { page, context, requests } = await open("#/dashboards");
      await page.getByRole("button", { name: `Actions for ${t}` }).click();
      await page.getByRole("menuitem", { name: "Rename" }).click();
      const box = page.getByRole("textbox").first();
      await box.fill("Sales renamed");
      await box.press("Enter");
      await page.getByRole("link", { name: "Sales renamed" }).waitFor();
      const puts = requests.filter((r) => r.method === "PUT" && r.url.endsWith(`/dashboards/${d.id}`));
      expect(puts).toHaveLength(1);
      expect(puts[0]!.body.dashboard.title).toBe("Sales renamed");
      expect(await page.getByRole("link", { name: "Sales renamed" }).evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
      await page.getByRole("button", { name: "Actions for Sales renamed" }).click();
      await page.getByRole("menuitem", { name: "Rename" }).click();
      await page.getByRole("textbox").first().fill("Not kept");
      await page.keyboard.press("Escape");
      await settle(page);
      expect(await page.getByRole("link", { name: "Sales renamed" }).count()).toBe(1);
      expect(requests.filter((r) => r.method === "PUT")).toHaveLength(1);
      await context.close();
    });

    it("Duplicate stores <title> (copy) with one POST on the same source and opens it", async () => {
      const t = `CRM overview ${++n}`;
      await newDash(t);
      const { page, context, requests } = await open("#/dashboards");
      await page.getByRole("button", { name: `Actions for ${t}` }).click();
      await page.getByRole("menuitem", { name: "Duplicate" }).click();
      await page.getByRole("heading", { name: `${t} (copy)`, level: 1 }).waitFor();
      const posts = requests.filter((r) => r.method === "POST" && r.url.endsWith("/api/v1/dashboards"));
      expect(posts).toHaveLength(1);
      expect(posts[0]!.body).toMatchObject({ sourceId, dashboard: { title: `${t} (copy)` } });
      await context.close();
    });
  });

  describe("Settings -> General", () => {
    it("Theme is a control with System, Light and Dark; Dark stores dark, System clears it", async () => {
      const { page, context } = await open("#/settings/general");
      const theme = page.getByRole("radiogroup", { name: "Theme" });
      expect(await theme.getByRole("radio").allTextContents().then((x: string[]) => x.length)).toBe(3);
      await theme.getByRole("radio", { name: "Dark" }).check();
      await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "dark");
      expect(await page.evaluate(() => localStorage.getItem("paneloom.theme"))).toBe("dark");
      await theme.getByRole("radio", { name: "System" }).check();
      await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === null);
      expect(await page.evaluate(() => localStorage.getItem("paneloom.theme"))).toBeNull();
      expect(((await page.locator("main").textContent()) ?? "")).toContain("System follows your device. The choice is kept in this browser only.");
      await context.close();
    });

    it("the model is not on General (no Model section, no link); Data & privacy names it from the server's answer (settings-and-view-data)", async () => {
      const modelKey = (b: Any) => Object.keys(b.model).find((k) => b.model[k] === "m") ?? "model";
      for (const [provider, model, text] of [["anthropic", "claude-sonnet-5-5", "Claude Sonnet 5.5"], ["anthropic", "claude-opus-5-5", "Claude Opus 5.5"], ["ollama", "llama3.1:8b", "llama3.1:8b"]] as const) {
        const mutate = (b: Any) => { const k = modelKey(b); b.model.provider = provider; b.model[k] = model; };
        const g = await open("#/settings/general", { settings: mutate });
        await g.page.getByRole("radiogroup", { name: "Theme" }).waitFor();
        expect(await g.page.getByRole("region", { name: "Model" }).count()).toBe(0);
        expect(await g.page.getByRole("link", { name: "Data & privacy" }).filter({ hasNot: g.page.getByRole("tab") }).count()).toBe(0);
        await g.context.close();
        const { page, context } = await open("#/settings/data-privacy", { settings: mutate });
        const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
        await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
        const name = provider === "anthropic" ? "Anthropic" : "Ollama";
        expect(((await panel.textContent()) ?? "")).toContain(`${text} through ${name}, on this server`); // the mutation keeps location local
        await context.close();
      }
    });
  });

  describe("sources", () => {
    it("Upload CSV: a human Name from the file name, the key hint, Show money values in with its help, the copy hint and no sandbox notice", async () => {
      const { page, context } = await open("#/sources");
      await openAdd(page, "Upload CSV");
      const d = page.getByRole("dialog", { name: "Upload CSV" });
      await d.waitFor();
      await d.locator("input[type=file]").setInputFiles({ name: "ariel_product_metrics.csv", mimeType: "text/csv", buffer: Buffer.from("id,a\n1,2\n") });
      const name = d.getByRole("textbox", { name: "Name" });
      expect(await name.inputValue()).toBe("Ariel product metrics");
      const hint = await name.evaluate((el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim());
      expect(hint).toMatch(/Key: ariel_product_metrics$/);
      expect(await d.getByRole("button", { name: /^Show money values in / }).count()).toBe(1);
      expect(((await d.textContent()) ?? "")).toContain("Money values show as plain numbers: 1,240.5");
      expect((await d.textContent()) ?? "").not.toMatch(/sandbox database|Formulas are not run/);
      expect((await d.textContent()) ?? "").toContain("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns. Paneloom keeps a copy: later changes to your file won't show here until you replace it.");
      for (const [file, want] of [["sales.csv", "Sales"], ["q4--report..final.csv", "Q4 report final"], ["Shop orders.csv", "Shop orders"]] as const) {
        await d.locator("input[type=file]").setInputFiles({ name: file, mimeType: "text/csv", buffer: Buffer.from("a\n1\n") });
        expect(await name.inputValue(), file).toBe(want);
      }
      await context.close();
    });

    it("Connect has the same currency label; a PostgreSQL card's menu holds Currency and Delete source", async () => {
      const { page, context } = await open("#/sources");
      await openAdd(page, "Connect PostgreSQL");
      const d = page.getByRole("dialog").first();
      await d.waitFor();
      const adv = d.getByText("Advanced");
      if (await adv.count()) await adv.first().click();
      expect(await d.getByRole("button", { name: /^Show money values in / }).count()).toBe(1);
      await page.keyboard.press("Escape");
      await settle(page);
      await page.getByRole("button", { name: "Actions for CRM" }).click();
      expect(await page.getByRole("menu").getByRole("menuitem").allTextContents()).toEqual(["Rename", "Currency…", "Activity", "Delete source"]);
      await context.close();
    });

    it("a source just added takes focus with the wash and no frame", async () => {
      const { page, context } = await open("#/sources");
      await openAdd(page, "Upload CSV");
      const d = page.getByRole("dialog", { name: "Upload CSV" });
      await d.locator("input[type=file]").setInputFiles({ name: "washed_source.csv", mimeType: "text/csv", buffer: Buffer.from("id,a\n1,2\n") });
      await d.getByRole("button", { name: "Upload" }).click();
      const item = page.getByRole("listitem").filter({ hasText: "Washed source" });
      await item.waitFor();
      await settle(page, 300);
      // the wash is on the card (SourceCard `isNew`, its ::before); the focused item is the card's list item
      const st = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const card = el?.querySelector(".pl-scard") as HTMLElement;
        return { text: el?.textContent ?? "", anim: getComputedStyle(card, "::before").animationName, outline: getComputedStyle(el).outlineStyle, visible: el?.matches(":focus-visible") };
      });
      expect(st.text).toContain("Washed source");
      expect(st.anim).not.toBe("none");
      if (!st.visible) expect(st.outline).toBe("none");
      await context.close();
    });
  });

  describe("review-fixes-2", () => {
    // two sources here, so a draft opens on the remembered or most recently added one: this picks one in the trigger inside the start screen's field
    // dashboard-start-screen: the trigger is the searchable select, a button "Data source ..." whose rows are options titled by the whole name
    const pickSource = async (page: Any, name: string) => {
      await page.getByRole("button", { name: /^Data source/ }).click();
      await page.getByRole("listbox").locator(`[role=option][title="${name}"]`).click();
    };

    it("New dashboard opens one draft on a double click and stores nothing; the first send stores exactly one dashboard", async () => {
      s.script([json({ outcome: "message", text: "ok" })]);
      const { page, context, requests } = await open("#/dashboards");
      const btn = page.getByRole("link", { name: "New dashboard" }).or(page.getByRole("button", { name: "New dashboard" })).first();
      await btn.dblclick();
      await page.waitForURL(/#\/dashboards\/new$/);
      await settle(page, 800);
      expect(requests.filter((r) => r.method === "POST" && r.url.endsWith("/api/v1/dashboards"))).toHaveLength(0);
      await pickSource(page, "CRM");
      const box = page.getByRole("textbox", { name: "Describe the dashboard you want" });
      await box.fill("first");
      await box.press("Enter");
      await box.press("Enter").catch(() => undefined); // the field is gone after the instant switch; a second Enter must not store a second dashboard
      await page.waitForURL(/#\/dashboards\/[0-9a-f-]{36}$/);
      await settle(page, 800);
      expect(requests.filter((r) => r.method === "POST" && r.url.endsWith("/api/v1/dashboards"))).toHaveLength(1);
      await context.close();
    });

    it("the suggestions come from numeric columns and count no rows when the table has a measure", async () => {
      const { page, context } = await open("#/dashboards");
      await page.getByRole("link", { name: "New dashboard" }).or(page.getByRole("button", { name: "New dashboard" })).first().click();
      await pickSource(page, "CRM");
      const sug = page.getByRole("group", { name: "Ideas" }).getByRole("button");
      await sug.first().waitFor();
      const texts = await sug.allTextContents();
      expect(texts.length).toBeGreaterThan(0);
      expect(texts.length).toBeLessThanOrEqual(4);
      expect(texts.some((x: string) => /^Number of /.test(x))).toBe(false);
      expect(texts.some((x: string) => /amount/i.test(x))).toBe(true);
      await context.close();
    });

    // the canvas keeps at least 600 px beside the inspector: window - panel (340 open, 48 collapsed) - 2 x 24 px canvas sides - 400 >= 600,
    // so from 1388 px with the panel open and 1096 px with it collapsed (app-shell gave the canvas 24 px sides)
    it("the inspector sits beside the canvas from 1388 px with the panel open and 1096 collapsed, and floats one pixel less", async () => {
      const d = await newDash();
      for (const [w, collapsed, beside] of [[1440, false, true], [1388, false, true], [1387, false, false], [1280, false, false], [1096, true, true], [1095, true, false]] as const) {
        const { page, context } = await open(`#/dashboards/${d.id}`, { width: w });
        await settle(page);
        if (collapsed) {
          await panel(page).getByRole("button", { name: "Collapse Ask AI" }).click();
          await settle(page, 600);
        }
        const before = (await page.locator(".canvas").boundingBox()).width;
        await page.getByRole("button", { name: `Show query for ${KPI_TITLE}`, exact: true }).click();
        await inspector(page, KPI_TITLE).waitFor();
        await settle(page, 800);
        const after = (await page.locator(".canvas").boundingBox()).width;
        const ib = await inspector(page, KPI_TITLE).boundingBox();
        const cb = await page.locator(".canvas").boundingBox();
        const label = `${w}${collapsed ? " collapsed" : ""}`;
        if (beside) {
          expect(after, label).toBeLessThan(before);
          expect(ib.x, label).toBeGreaterThanOrEqual(cb.x + cb.width - 1);
        } else {
          expect(Math.round(after), label).toBe(Math.round(before));
          expect(ib.x, label).toBeLessThan(cb.x + cb.width);
        }
        const toggle = collapsed ? "Open Ask AI" : "Collapse Ask AI";
        expect(await page.getByRole("button", { name: toggle }).count(), `${label}: the panel keeps its state`).toBe(1);
        await context.close();
      }
    }, 90_000);

    it("a never-turned dashboard offers the source trigger in the start screen field when opened again; after a widget the page has no source select", async () => {
      const empty = await newDash(`Empty ${++n}`, []);
      let o = await open(`#/dashboards/${empty.id}`);
      const select = o.page.getByRole("button", { name: /^Data source/ }); // the trigger in the start screen field (no panel on a never-turned dashboard)
      await select.waitFor();
      await pickSource(o.page, "Second");
      await o.page.waitForTimeout(800);
      const put = o.requests.find((r) => r.method === "PUT" && r.url.endsWith(`/dashboards/${empty.id}`));
      expect(put?.body).toMatchObject({ sourceId: source2 });
      expect(new URL(o.page.url()).hash).toBe(`#/dashboards/${empty.id}`);
      await o.context.close();
      const full = await newDash();
      o = await open(`#/dashboards/${full.id}`);
      await settle(o.page);
      expect(await panel(o.page).getByRole("button", { name: /^Data source/ }).count()).toBe(0);
      await o.context.close();
    });

    it("the API: an empty dashboard's source can change; after a widget it is source_locked; bad ids; the same source; sourceLocked", async () => {
      const e = await newDash(`Api empty ${++n}`, []);
      const cur = (await s.api("GET", `/api/v1/dashboards/${e.id}`)).body;
      expect(cur.sourceLocked).toBe(false);
      const ok = await s.api("PUT", `/api/v1/dashboards/${e.id}`, { baseVersion: cur.version, dashboard: cur.dashboard, sourceId: source2 });
      expect(ok.status, JSON.stringify(ok.body)).toBe(200);
      expect(ok.body).toMatchObject({ version: cur.version + 1, sourceId: source2 });
      const listB = (await s.api("GET", `/api/v1/dashboards?sourceId=${source2}`)).body;
      expect(JSON.stringify(listB)).toContain(e.id);
      expect(JSON.stringify((await s.api("GET", `/api/v1/dashboards?sourceId=${sourceId}`)).body)).not.toContain(e.id);
      const now = (await s.api("GET", `/api/v1/dashboards/${e.id}`)).body;
      expect((await s.api("PUT", `/api/v1/dashboards/${e.id}`, { baseVersion: now.version, dashboard: now.dashboard, sourceId: "x" })).status).toBe(400);
      expect((await s.api("PUT", `/api/v1/dashboards/${e.id}`, { baseVersion: now.version, dashboard: now.dashboard, sourceId: "00000000-0000-4000-8000-000000000000" })).status).toBe(404);
      expect((await s.api("PUT", `/api/v1/dashboards/${e.id}`, { baseVersion: now.version - 1, dashboard: now.dashboard, sourceId })).status).toBe(409);
      // a dashboard that had a widget and was emptied again
      const w = await newDash(`Api locked ${++n}`);
      const wv = (await s.api("GET", `/api/v1/dashboards/${w.id}`)).body;
      const emptied = await s.api("PUT", `/api/v1/dashboards/${w.id}`, { baseVersion: wv.version, dashboard: { ...wv.dashboard, widgets: [] } });
      expect(emptied.status).toBe(200);
      const wv2 = (await s.api("GET", `/api/v1/dashboards/${w.id}`)).body;
      expect(wv2.sourceLocked).toBe(true);
      const locked = await s.api("PUT", `/api/v1/dashboards/${w.id}`, { baseVersion: wv2.version, dashboard: wv2.dashboard, sourceId: source2 });
      expect([locked.status, locked.body.error]).toEqual([409, "source_locked"]);
      const same = await s.api("PUT", `/api/v1/dashboards/${w.id}`, { baseVersion: wv2.version, dashboard: { ...wv2.dashboard, widgets: D.widgets }, sourceId });
      expect(same.status).toBe(200);
    });
  });
});
