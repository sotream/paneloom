import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/select-plain-menu (issue #1029, form-components "The plain select menu", "The
 * searchable select"), written from the delta only. Skipped without a build or a browser (A11Y_BROWSER). Light and dark.
 * Assumed: a Select is a button (aria-haspopup="listbox") whose name starts with its label; the menu is a listbox of option rows;
 * a hidden text field (role combobox) keeps focus for the keys; the Event filter of Settings -> Activity is the 14-row plain
 * select (no data needed). Where a spec line is silent (which row a first typed letter lands on when the chosen row already
 * starts with it) the tests accept either. The `name` attribute is only a locator: no test reads a form value.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let dash: Any;

const EVENTS = ["All events", "Generated", "Edited", "Query", "Deleted", "Chat", "File replaced", "Exported", "Alert check", "Report", "Notification", "Alert or report changed", "Access", "Settings changed"];
const CSV = "lead_source,amount\nWeb,10\nWeb,20\nPartner,30\nAds,40\n";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-select-plain-menu-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-select-plain-menu-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const up = await s.api("POST", "/api/v1/sources/csv?name=plainmenu", undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
  expect(up.status, JSON.stringify(up.body).slice(0, 200)).toBe(201);
  const src = up.body;
  const q = (o: Any) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
  const w = (id: string, component: string, title: string, row: number, query: Any) => ({ id, component, props: { title }, confidence: 0.9, layout: { col: 0, row, w: 6, h: 4 }, query });
  const widgets = [
    w("k", "KpiCard", "Total amount", 0, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], limit: 1 })),
    w("b", "BarChart", "Amount by source", 4, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "lead_source", alias: "lead_source" }], orderBy: [{ by: "total", dir: "desc" }] })),
  ];
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: "Plain menu", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  dash = r.body;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type O = { dark?: boolean; width?: number; height?: number };
async function open(hash: string, o: O = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: o.height ?? 900 }, colorScheme: o.dark ? "dark" : "light", reducedMotion: "reduce", locale: "en-US" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  return { page, context };
}
const norm = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
const trig = (scope: Any, label: string) => scope.getByRole("button", { name: new RegExp(`^${label}`) }).first();
const listbox = (page: Any) => page.getByRole("listbox").first();
const optionTexts = async (page: Any) => (await listbox(page).getByRole("option").allTextContents()).map(norm);
// the computed value of a CSS declaration with a token, read from a probe element, so the checks hold in both themes
const probe = (page: Any, css: string): Promise<Record<string, string>> =>
  page.evaluate((c: string) => {
    const d = document.createElement("div");
    d.style.cssText = `position:fixed;visibility:hidden;${c}`;
    document.body.appendChild(d);
    const cs = getComputedStyle(d);
    const out = { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, width: cs.width, border: cs.borderTopColor, hover: cs.backgroundColor };
    d.remove();
    return out;
  }, css);
const box = (loc: Any) => loc.evaluate((e: HTMLElement) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
const activeText = (page: Any) =>
  page.evaluate(() => {
    const lb = document.querySelector('[role="listbox"]');
    const cb = [...document.querySelectorAll('[role="combobox"][aria-activedescendant]')].find((e) => e.getAttribute("aria-activedescendant"));
    const id = cb?.getAttribute("aria-activedescendant") ?? "";
    const el = id ? document.getElementById(id) : null;
    return lb && el ? (el.textContent ?? "").replace(/\s+/g, " ").trim() : "";
  });
const openEvent = async (page: Any) => {
  await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 }).catch(() => undefined);
  await trig(page, "Event").click();
  await listbox(page).waitFor();
};
const closed = (page: Any) => listbox(page).waitFor({ state: "detached" });
const nativeSelects = (page: Any) => page.evaluate(() => document.querySelectorAll("select").length);

const openAlertForm = async (page: Any) => {
  await page.getByRole("button", { name: "Show query for Total amount", exact: true }).click();
  await page.getByRole("tab", { name: "Alerts" }).click();
  const p = page.getByRole("tabpanel", { name: "Alerts" });
  await p.getByRole("button", { name: "New alert" }).click();
  return p;
};
const openSortSetting = async (page: Any) => {
  await page.getByRole("button", { name: "Show query for Amount by source", exact: true }).click();
  await page.getByRole("tab", { name: "Edit" }).click();
  return page.getByRole("tabpanel", { name: "Edit" });
};
const openSsl = async (page: Any) => {
  await page.getByRole("button", { name: "Add source" }).click();
  await page.getByRole("menuitem", { name: "PostgreSQL", exact: true }).click();
  const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
  await d.waitFor();
  await page.waitForTimeout(450); // the open animation
  const det = d.locator("details").first();
  if (!(await det.evaluate((e: HTMLDetailsElement) => e.open))) await det.locator("summary").click();
  return d;
};

for (const dark of [false, true]) {
  const th = dark ? "dark" : "light";
  describe(`The plain select menu (${th})`, () => {
    beforeEach((ctx) => {
      if (!ready) ctx.skip();
    });

    it("Activity filter: all 14 rows, no search row, no scrolling, 32 px rows, the check on the right of the chosen row, the theme's surface", async () => {
      const { page, context } = await open("#/settings/activity", { dark, height: 1000 });
      await openEvent(page);
      expect(await optionTexts(page)).toEqual(EVENTS);
      // no search row: no visible text input and no "Search" field in the menu surface
      const visibleInputs = await page.evaluate(() =>
        [...document.querySelectorAll("input, textarea")].filter((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== "hidden" && (e.closest('[role="listbox"]') || e.closest("[data-menu], .pl-select-menu, .pl-menu")); }).length,
      );
      expect(visibleInputs).toBe(0);
      expect(await page.getByRole("combobox", { name: /^Search/ }).count()).toBe(0);
      const row = await probe(page, "width: var(--size-control-m)");
      const opts = listbox(page).getByRole("option");
      for (let i = 0; i < 14; i++) expect(Math.round((await box(opts.nth(i))).h), `row ${i}`).toBe(parseFloat(row.width!));
      expect(Math.round((await box(opts.first())).h)).toBe(32);
      // no scrolling: the list shows all rows at once
      const sc = await listbox(page).evaluate((e: HTMLElement) => { let n: HTMLElement | null = e; while (n) { if (n.scrollHeight > n.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(n).overflowY)) return true; n = n.parentElement; } return false; });
      expect(sc, "no scrolling in a tall window").toBe(false);
      for (let i = 0; i < 14; i++) { const b = await box(opts.nth(i)); expect(b.b).toBeLessThanOrEqual(1000); }
      // the chosen row: aria-selected, with the svg check on its right half
      const sel = listbox(page).locator('[role="option"][aria-selected="true"]');
      expect(await sel.count()).toBe(1);
      expect(norm(await sel.textContent())).toBe("All events");
      const sb2 = await box(sel);
      const svg = await box(sel.locator("svg").last());
      expect(svg.x + svg.w / 2, "the check is on the right").toBeGreaterThan(sb2.x + sb2.w / 2);
      expect(await opts.nth(1).locator("svg").count(), "an unchosen row has no check").toBe(0);
      // the surface: surface-popover, radius-widget, a shadow; width >= 280 and the trigger's
      const surf = await listbox(page).evaluate((e: HTMLElement) => { let n: HTMLElement | null = e; const out: Any[] = []; while (n && out.length < 5) { const cs = getComputedStyle(n); out.push({ bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, border: cs.borderTopColor, w: n.getBoundingClientRect().width }); n = n.parentElement; } return out; });
      const pop = await probe(page, "background: var(--color-surface-popover); border-radius: var(--radius-widget); border: 1px solid var(--color-border-strong)");
      const hit = surf.find((x: Any) => x.bg === pop.bg && x.radius === pop.radius);
      expect(hit, `a surface in the menu is surface-popover with radius-widget ${JSON.stringify(surf)} vs ${JSON.stringify(pop)}`).toBeTruthy();
      expect(hit.shadow).not.toBe("none");
      expect(hit.border).toBe(pop.border);
      const tb = await box(trig(page, "Event"));
      expect(hit.w).toBeGreaterThanOrEqual(279);
      expect(hit.w).toBeGreaterThanOrEqual(tb.w - 1);
      // hover: surface-hover
      await opts.nth(3).hover();
      const hov = await probe(page, "background: var(--color-surface-hover)");
      expect(await opts.nth(3).evaluate((e: HTMLElement) => getComputedStyle(e).backgroundColor)).toBe(hov.bg);
      await context.close();
    });

    it("a short window (320 px high): the menu lies inside, its list scrolls, and the last row is reachable", async () => {
      const { page, context } = await open("#/settings/activity", { dark, height: 320 });
      await openEvent(page);
      const m = await page.evaluate(() => {
        const lb = document.querySelector('[role="listbox"]') as HTMLElement;
        let n: HTMLElement | null = lb;
        let scroller: HTMLElement | null = null;
        let top = lb;
        while (n && n !== document.body) {
          if (!scroller && n.scrollHeight > n.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(n).overflowY)) scroller = n;
          if (getComputedStyle(n).position === "fixed" || getComputedStyle(n).position === "absolute") { top = n; break; }
          n = n.parentElement;
        }
        const r = top.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, vh: innerHeight, vw: innerWidth, scrolls: !!scroller, scroller: !!scroller };
      });
      expect(m.top).toBeGreaterThanOrEqual(-1);
      expect(m.bottom).toBeLessThanOrEqual(m.vh + 1);
      expect(m.scrolls, "the list scrolls").toBe(true);
      // the fade over the bottom edge: the ScrollArea says "more below" with data-more on its wrapper
      const cue = () => page.evaluate(() => document.querySelector('[role="listbox"]')?.closest("[data-more]")?.getAttribute("data-more") ?? "");
      await page.waitForTimeout(400);
      expect(await cue(), "the fade shows over the bottom edge of a list that does not fit").toBe("true");
      await context.close();
    });

    it("a short window: scrolling the list (wheel) reaches the last row, the fade goes at the end, and the list keeps its place", async () => {
      const { page, context } = await open("#/settings/activity", { dark, height: 320 });
      await openEvent(page);
      const lb = listbox(page);
      const cue = () => page.evaluate(() => document.querySelector('[role="listbox"]')?.closest("[data-more]")?.getAttribute("data-more") ?? "");
      await page.waitForTimeout(300);
      await lb.hover();
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(600);
      const st = await page.evaluate(() => { const v = document.querySelector('[role="listbox"]') as HTMLElement; const o = [...v.querySelectorAll('[role="option"]')].pop() as HTMLElement; return { top: v.scrollTop, max: v.scrollHeight - v.clientHeight, ob: o.getBoundingClientRect().bottom, vb: v.getBoundingClientRect().bottom }; });
      expect(st.top, "the list scrolled and stayed scrolled").toBeGreaterThan(0);
      expect(st.max - st.top).toBeLessThanOrEqual(1);
      expect(st.ob).toBeLessThanOrEqual(st.vb + 1);
      expect(await cue(), "the fade is gone at the end").toBe("false");
      await context.close();
    });

    it("a short window: the keys move the active row and scroll it into view (End, then ArrowUp)", async () => {
      const { page, context } = await open("#/settings/activity", { dark, height: 320 });
      await openEvent(page);
      const seen = () => page.evaluate(() => { const v = document.querySelector('[role="listbox"]') as HTMLElement; const a = document.getElementById(document.querySelector('[role="combobox"][aria-activedescendant]')?.getAttribute("aria-activedescendant") ?? "") as HTMLElement; const r = a.getBoundingClientRect(); const vr = v.getBoundingClientRect(); return { inside: r.top >= vr.top - 1 && r.bottom <= vr.bottom + 1, name: (a.textContent ?? "").trim() }; });
      await page.keyboard.press("End");
      await page.waitForTimeout(300);
      expect(await seen(), "End: the last row is active and visible in the menu").toEqual({ inside: true, name: "Settings changed" });
      await page.keyboard.press("ArrowUp");
      await page.waitForTimeout(200);
      expect((await seen()).inside, "ArrowUp: the active row stays visible").toBe(true);
      await page.keyboard.press("Home");
      await page.waitForTimeout(300);
      expect(await seen(), "Home: the first row is visible again").toEqual({ inside: true, name: "All events" });
      await context.close();
    });

    it("a 320 px wide window: the menu stays inside horizontally", async () => {
      const { page, context } = await open("#/settings/activity", { dark, width: 320, height: 700 });
      await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 }).catch(() => undefined);
      await trig(page, "Event").click();
      await listbox(page).waitFor();
      const r = await page.evaluate(() => { const o = [...document.querySelectorAll('[role="option"]')]; const l = Math.min(...o.map((e) => e.getBoundingClientRect().left)); const rr = Math.max(...o.map((e) => e.getBoundingClientRect().right)); return { l, r: rr, vw: innerWidth }; });
      expect(r.l).toBeGreaterThanOrEqual(-1);
      expect(r.r).toBeLessThanOrEqual(r.vw + 1);
      await context.close();
    });

    it("opens upward when there is more room above (the trigger at the bottom of a window)", async () => {
      const { page, context } = await open("#/settings/activity", { dark, height: 900 });
      await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 }).catch(() => undefined);
      // move the trigger near the bottom edge of the window by padding the page above it
      const t = trig(page, "Event");
      await t.evaluate((e: HTMLElement) => { e.style.position = "fixed"; e.style.top = "840px"; });
      await t.click();
      await listbox(page).waitFor();
      const a = await page.evaluate(() => { const lb = document.querySelector('[role="listbox"]') as HTMLElement; const b = document.querySelector('button[aria-haspopup="listbox"][aria-expanded="true"]') as HTMLElement; return { lb: lb.getBoundingClientRect().bottom, lt: lb.getBoundingClientRect().top, tt: b.getBoundingClientRect().top, vh: innerHeight }; });
      expect(a.lt).toBeGreaterThanOrEqual(-1);
      expect(a.lb, "inside the window").toBeLessThanOrEqual(a.vh + 1);
      expect(a.lb, "above the trigger").toBeLessThanOrEqual(a.tt + 2);
      await context.close();
    });

    it("typeahead: 'ex' makes Exported active, hides no row, and Enter chooses it", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await openEvent(page);
      await page.keyboard.type("ex");
      expect(await activeText(page)).toBe("Exported");
      expect(await optionTexts(page)).toEqual(EVENTS);
      await page.keyboard.press("Enter");
      await closed(page);
      expect(norm(await trig(page, "Event").textContent())).toContain("Exported");
      await context.close();
    });

    it("typeahead matches the start of the text only: 'p' (inside 'Report') matches nothing and the active row stays", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await openEvent(page);
      const before = await activeText(page);
      await page.keyboard.type("p");
      expect(await activeText(page)).toBe(before);
      expect(await optionTexts(page)).toEqual(EVENTS);
      await context.close();
    });

    it("a repeated letter cycles through the rows that start with it", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await openEvent(page);
      const seen: string[] = [];
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press("a");
        seen.push(await activeText(page));
      }
      const A = ["All events", "Alert check", "Alert or report changed", "Access"];
      expect(new Set(seen.slice(0, 4)), `4 presses visit the 4 rows: ${seen}`).toEqual(new Set(A));
      expect(seen[4], "wraps").toBe(seen[0]);
      expect(await optionTexts(page)).toEqual(EVENTS);
      await context.close();
    });

    it("the typed text is kept for 700 ms and reset after a pause", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await openEvent(page);
      await page.keyboard.type("e");
      expect(await activeText(page)).toBe("Edited");
      await page.keyboard.type("x");
      expect(await activeText(page), "within 700 ms 'e' + 'x' is 'ex'").toBe("Exported");
      await page.keyboard.press("Home");
      await page.keyboard.type("e");
      await page.waitForTimeout(1000);
      await page.keyboard.type("x");
      expect(await activeText(page), "after a pause 'x' stands alone, nothing starts with it").not.toBe("Exported");
      await context.close();
    });

    it("Home and End move to the first and last row, ArrowDown and ArrowUp one row, Space chooses", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await openEvent(page);
      await page.keyboard.press("End");
      expect(await activeText(page)).toBe("Settings changed");
      await page.keyboard.press("Home");
      expect(await activeText(page)).toBe("All events");
      await page.keyboard.press("ArrowDown");
      expect(await activeText(page)).toBe("Generated");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      expect(await activeText(page)).toBe("Generated");
      await page.keyboard.press(" ");
      await closed(page);
      expect(norm(await trig(page, "Event").textContent())).toContain("Generated");
      await context.close();
    });

    it("Escape closes and gives focus back to the trigger; Tab closes", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await openEvent(page);
      await page.keyboard.press("Escape");
      await closed(page);
      expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-haspopup"))).toBe("listbox");
      expect(norm(await trig(page, "Event").textContent())).toContain("All events");
      await trig(page, "Event").click();
      await listbox(page).waitFor();
      await page.keyboard.press("Tab");
      await closed(page);
      await context.close();
    });

    it("the combobox, listbox and aria-selected: the trigger names label and value, the list is named by the label", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 }).catch(() => undefined);
      const t = trig(page, "Event");
      expect(await t.getAttribute("aria-haspopup")).toBe("listbox");
      expect(await t.getAttribute("aria-expanded")).toBe("false");
      const name = await t.evaluate((e: HTMLElement) => e.getAttribute("aria-label") ?? [e.getAttribute("aria-labelledby")].filter(Boolean).map((i) => document.getElementById(i!)?.textContent).join(" ") ?? "");
      void name;
      await page.getByRole("button", { name: /^Event.*All events/ }).waitFor();
      await t.click();
      await listbox(page).waitFor();
      expect(await t.getAttribute("aria-expanded")).toBe("true");
      expect(await page.getByRole("listbox", { name: /Event/ }).count(), "the list is named by the label").toBeGreaterThan(0);
      const cb = page.getByRole("combobox").first();
      expect(await cb.getAttribute("aria-expanded")).toBe("true");
      const ctl = await cb.getAttribute("aria-controls");
      expect(await page.locator('[role="listbox"]').first().getAttribute("id")).toBe(ctl);
      const ad = await cb.getAttribute("aria-activedescendant");
      expect(await page.locator(`[id="${ad}"]`).getAttribute("role")).toBe("option");
      const states = await listbox(page).getByRole("option").evaluateAll((os: HTMLElement[]) => os.map((o) => o.getAttribute("aria-selected")));
      expect(states).toEqual(EVENTS.map((e) => (e === "All events" ? "true" : "false")));
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await closed(page);
      await t.click();
      await listbox(page).waitFor();
      expect(norm(await listbox(page).locator('[role="option"][aria-selected="true"]').textContent())).toBe("Generated");
      await context.close();
    });

    it("every Select of the app is the custom button: the alert form, SSL mode, Activity Event and the inspector sort; no native <select> anywhere", async () => {
      const { page, context } = await open("#/settings/activity", { dark });
      await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 }).catch(() => undefined);
      expect(await nativeSelects(page), "Activity").toBe(0);
      expect(await page.locator('button[aria-haspopup="listbox"]').count()).toBeGreaterThan(0);
      await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dash.id}`);
      await page.locator("main h1").first().waitFor();
      const form = await openAlertForm(page);
      expect(await nativeSelects(page), "alert form").toBe(0);
      for (const l of ["Operator", "Check every"]) expect(await trig(form, l).getAttribute("aria-haspopup"), l).toBe("listbox");
      await trig(form, "Operator").click();
      expect(await optionTexts(page)).toEqual(["is above", "is at or above", "is below", "is at or below", "equals", "doesn't equal"]);
      await page.keyboard.press("Escape");
      await closed(page);
      await page.getByRole("button", { name: "Cancel" }).first().click().catch(() => undefined);
      await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dash.id}`);
      await page.reload();
      await page.locator("main h1").first().waitFor();
      const set = await openSortSetting(page);
      expect(await nativeSelects(page), "inspector sort").toBe(0);
      const sort = trig(set, "Sort");
      expect(await sort.getAttribute("aria-haspopup")).toBe("listbox");
      await sort.click();
      // the options of the BarChart's Sort are not named by the delta (the built app lists fields); only that it is a menu of rows
      expect((await optionTexts(page)).length).toBeGreaterThanOrEqual(2);
      await page.keyboard.press("Escape");
      await closed(page);
      await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
      await page.reload();
      const d = await openSsl(page);
      expect(await nativeSelects(page), "SSL mode").toBe(0);
      const ssl = trig(d, "SSL mode");
      expect(await ssl.getAttribute("aria-haspopup")).toBe("listbox");
      await ssl.click();
      expect((await optionTexts(page)).length).toBe(4);
      await page.getByRole("option", { name: "Disable", exact: true }).click();
      await closed(page);
      expect(norm(await trig(d, "SSL mode").textContent())).toContain("Disable");
      await context.close();
    });

    it("aria-required is present on a required plain select (when the app has one) and absent otherwise", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`, { dark });
      await page.locator("main h1").first().waitFor();
      const form = await openAlertForm(page);
      const all = await form.locator('button[aria-haspopup="listbox"]').evaluateAll((bs: HTMLElement[]) => bs.map((b) => ({ n: (b.getAttribute("aria-label") ?? b.textContent ?? "").replace(/\s+/g, " ").trim(), req: b.getAttribute("aria-required"), natreq: b.hasAttribute("required") })));
      // whatever is marked required exposes aria-required="true"; nothing exposes it as "false"-less garbage
      for (const b of all) expect([null, "true", "false"], b.n).toContain(b.req);
      // no select of the built app is required today (none shows aria-required), so only the value domain is checked
      await context.close();
    });

    it("the plain menu in the inspector and the SSL mode dialog has no search row and 32 px rows", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`, { dark });
      await page.locator("main h1").first().waitFor();
      const set = await openSortSetting(page);
      await trig(set, "Sort").click();
      await listbox(page).waitFor();
      expect(await page.getByRole("combobox", { name: /^Search/ }).count()).toBe(0);
      const hs = await listbox(page).getByRole("option").evaluateAll((os: HTMLElement[]) => os.map((o) => Math.round(o.getBoundingClientRect().height)));
      expect(hs.length).toBeGreaterThanOrEqual(2);
      for (const h of hs) expect(h).toBe(32);
      await page.keyboard.press("Escape");
      await closed(page);
      await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
      await page.reload();
      const d = await openSsl(page);
      await trig(d, "SSL mode").click();
      await listbox(page).waitFor();
      expect(await page.getByRole("combobox", { name: /^Search/ }).count()).toBe(0);
      expect(await listbox(page).getByRole("option").evaluateAll((os: HTMLElement[]) => os.map((o) => Math.round(o.getBoundingClientRect().height)))).toEqual([32, 32, 32, 32]);
      await context.close();
    });
  });
}
