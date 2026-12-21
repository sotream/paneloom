import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of change table-scroll-cue, written from its delta specs (data-table "ScrollArea" and "A table that scrolls shows
 * that it does", frontend-components "Table sort and rows that fit" and "One table mode for every chart", sql-display "A long line wraps")
 * and design.md only. Real backend, built app, in a light and a dark theme. Skipped without a build or a browser.
 *
 * Updated for widget-content-fit (#1189): the canvas DataTable always scrolls through every row under a sticky header; it has no "Show all" or "Show fewer". The tests that clicked
 * Show all now find the scroll region at once: it.fails until widget-content-fit is merged.
 *
 * Assumed: the scroll region of a table is the one [role=region][tabindex=0] with an aria-label inside the widget's group; the fade is an
 * aria-hidden element with a gradient background near the bottom edge of that region (or of its parent), shown when its display is not none;
 * the note is the text "<n> rows" (or "First 10,000 rows"; with an optional sort suffix), the same at any scroll position (bar-ties-labels); the scrollbar is real (not hidden) in this run.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let dashId = "";
const LONG_ALIAS = "a_rather_long_alias_for_the_first_column";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-table-scroll-cue-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    // headless Chrome hides scrollbars by default; the scrollbar is the subject here
    browser = await pw.chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"], args: ["--disable-features=OverlayScrollbar,FluentOverlayScrollbar"], ...(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {}) });
  } catch (e) {
    return console.warn(`tester-table-scroll-cue-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  const W = D.widgets as Any[];
  const [, LINE0, , TABLE0] = W;
  const tbl = (id: string, title: string, limit: number, layout: Any, extra: Any = {}) => ({
    ...TABLE0, id, props: { ...TABLE0.props, title }, layout,
    query: { ...TABLE0.query, limit, ...extra },
  });
  const widgets = [
    tbl("t13", "Scrolling leads", 13, { col: 0, row: 0, w: 6, h: 4 }),
    tbl("t2", "Short leads", 2, { col: 6, row: 0, w: 6, h: 6 }),
    { ...LINE0, id: "ln", props: { ...LINE0.props, title: "Monthly leads" }, layout: { col: 0, row: 6, w: 6, h: 3 } },
    tbl("tq", "Long query", 5, { col: 6, row: 6, w: 6, h: 4 }, {
      measures: [{ agg: "sum", field: "amount", alias: LONG_ALIAS }],
      dimensions: [{ field: "name", alias: "name" }, { field: "stage", alias: "stage" }, { field: "created_at", alias: "created" }],
      orderBy: [{ by: LONG_ALIAS, dir: "desc" }],
    }),
  ];
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { ...D, title: "Scroll cue", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
  dashId = r.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

async function open(dark: boolean) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1200 }, colorScheme: dark ? "dark" : "light" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dashId}`);
  await page.locator("section.widget[data-widget-id]").first().waitFor();
  await page.waitForLoadState("networkidle").catch(() => undefined);
  return { page, context };
}
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();
const region = (g: Any) => g.locator('[role="region"][tabindex="0"]').first();
const noteOf = async (g: Any): Promise<string> => {
  const t = await g.getByText(/^(\d+ rows|First [\d,]+ rows)/).first().innerText();
  return t.replace(/\s+/g, " ").trim();
};
const settle = (page: Any) => page.waitForTimeout(300);

/** What a ScrollArea shows: its geometry, scrollbar, and the fade (an aria-hidden gradient element in the region or its parent). */
const probe = (reg: Any) =>
  reg.evaluate((el: HTMLElement) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const track = el.offsetWidth - el.clientWidth - el.clientLeft * 2 - (parseFloat(cs.borderRightWidth) - el.clientLeft);
    const scope = el.parentElement ?? el;
    const fades = [...scope.querySelectorAll("*")].filter((e) => e.getAttribute("aria-hidden") === "true" && /gradient/.test(getComputedStyle(e).backgroundImage));
    const f = fades.find((e) => getComputedStyle(e).display !== "none");
    const fr = f?.getBoundingClientRect();
    let under: Element | null = null;
    if (f && fr) under = document.elementFromPoint(fr.x + fr.width / 2, fr.y + fr.height / 2);
    const overflowY = el.scrollHeight - el.clientHeight;
    return {
      scrollbarWidth: cs.scrollbarWidth, scrollbarColor: cs.scrollbarColor, gutter: cs.scrollbarGutter,
      track: Math.max(0, Math.round(el.offsetWidth - el.clientWidth - 2 * el.clientLeft)),
      overflowY, scrollTop: el.scrollTop, atEnd: el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
      region: { x: r.x, y: r.y, r: r.right, b: r.bottom, cr: r.x + el.clientLeft + el.clientWidth, cb: r.y + el.clientTop + el.clientHeight },
      fadeCount: fades.length,
      fade: f && fr ? { x: fr.x, y: fr.y, r: fr.right, b: fr.bottom, h: fr.height, pe: getComputedStyle(f).pointerEvents, opacity: getComputedStyle(f).opacity, passes: under !== f && !(f.contains(under)) } : null,
      trackUnused: track,
    };
  });
const scrollTo = async (reg: Any, to: "end" | "top" | number) => {
  await reg.evaluate((el: HTMLElement, t: string | number) => { el.scrollTop = t === "end" ? el.scrollHeight : t === "top" ? 0 : (t as number); }, to);
};

for (const dark of [false, true]) {
  describe(`table scroll cue, ${dark ? "dark" : "light"} theme`, () => {
    it("a long table scrolls with no Show all: a thin scrollbar in its own track, a fade over the bottom edge that does not cover the scrollbar and lets clicks through", async () => {
      const { page, context } = await open(dark);
      try {
        const g = group(page, "Scrolling leads");
        expect(await noteOf(g)).toMatch(/^13 rows/);
        const reg = region(g);
        await settle(page);
        expect(await reg.count(), "the table scrolls all its rows on its own (no Show all)").toBe(1);
        await settle(page);
        const p = await probe(reg);
        expect(p.overflowY, "the 13 rows overflow the table").toBeGreaterThan(0);
        expect(p.scrollbarWidth).toBe("thin");
        expect(p.gutter).toContain("stable");
        expect(p.scrollbarColor, "track is transparent").toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
        expect(p.track, "a vertical scrollbar track of its own").toBeGreaterThan(0);
        expect(p.track).toBeLessThanOrEqual(12);
        expect(p.fade, JSON.stringify(p)).not.toBeNull();
        expect(p.fade!.pe).toBe("none");
        expect(p.fade!.opacity, "display, not opacity").toBe("1");
        expect(p.fade!.passes, "a click on the fade reaches the content under it").toBe(true);
        expect(p.fade!.b, "at the bottom edge").toBeGreaterThan(p.region.cb - 2);
        expect(p.fade!.b).toBeLessThanOrEqual(p.region.cb + 1);
        expect(p.fade!.r, "ends before the scrollbar track").toBeLessThanOrEqual(p.region.cr + 1);
        // the cell under the fade takes a click
        const label = await reg.evaluate((el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          const b = el.getBoundingClientRect().bottom - 8;
          const c = document.elementFromPoint(r.x + 20, b);
          return c ? c.tagName : "";
        });
        expect(label).not.toBe("");
      } finally { await context.close(); }
    });

    it("the note reads 'n rows' at the top, in the middle and at the end of the scroll; the fade is gone at the end", async () => {
      const { page, context } = await open(dark);
      try {
        const g = group(page, "Scrolling leads");
        const cut = await noteOf(g);
        const reg = region(g);
        await settle(page);
        expect(await reg.count(), "the table scrolls all its rows on its own (no Show all)").toBe(1);
        await settle(page);
        const note0 = await noteOf(g);
        expect(note0, "the note describes the data").toMatch(/^13 rows/);
        expect(note0, "same as before scrolling").toBe(cut);
        // a first scroll step: still more below, note and fade unchanged
        await scrollTo(reg, 30);
        await settle(page);
        const mid = await probe(reg);
        expect(await noteOf(g), "same note in the middle").toBe(note0);
        if (!mid.atEnd) expect(mid.fade, "fade while more rows follow").not.toBeNull();
        await scrollTo(reg, "end");
        await settle(page);
        const end = await probe(reg);
        expect(end.atEnd).toBe(true);
        expect(await noteOf(g), "same note at the end").toBe(note0);
        expect(end.fade, "no fade at the end").toBeNull();
        // back up: the fade again
        await scrollTo(reg, "top");
        await settle(page);
        expect(await noteOf(g)).toBe(note0);
        expect((await probe(reg)).fade).not.toBeNull();
      } finally { await context.close(); }
    });

    it("the note does not change in any frame of a scroll, and the fade goes at the end", async () => {
      const { page, context } = await open(dark);
      try {
        const g = group(page, "Scrolling leads");
        const reg = region(g);
        await settle(page);
        expect(await reg.count(), "the table scrolls all its rows on its own (no Show all)").toBe(1);
        await settle(page);
        const bad = await reg.evaluate((el: HTMLElement) => new Promise<string[]>((done) => {
          const issues: string[] = [];
          // the "n rows" note sits in the stacked notes block under the scroll area, so it is looked for in the whole widget
          const scope = el.closest("section.widget") ?? document.body;
          let top0: number | null = null;
          const state = () => {
            const f = [...el.parentElement!.querySelectorAll("*")].some((e) => e.getAttribute("aria-hidden") === "true" && /gradient/.test(getComputedStyle(e).backgroundImage) && getComputedStyle(e).display !== "none");
            const note = [...scope.querySelectorAll("*")].find((e) => e.children.length === 0 && /^(\d+ rows|First [\d,]+ rows)/.test((e.textContent ?? "").trim()));
            if (note && top0 === null) top0 = note.getBoundingClientRect().top;
            return { fade: f, note: (note?.textContent ?? "").trim(), moved: note ? Math.abs(note.getBoundingClientRect().top - (top0 ?? 0)) : 0, end: el.scrollTop + el.clientHeight >= el.scrollHeight - 1 };
          };
          let n = 0;
          const tick = () => {
            const st = state();
            if (st.moved > 0.5) issues.push(`frame ${n}: the note moved by ${st.moved}`);
            if (!/^13 rows/.test(st.note)) issues.push(`frame ${n}: note=${st.note} top=${el.scrollTop}`);
            if (st.end === st.fade) issues.push(`frame ${n}: fade=${st.fade} end=${st.end} top=${el.scrollTop}`);
            n++;
            el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + 3);
            if (n < 80) requestAnimationFrame(tick);
            else done(issues);
          };
          el.scrollTop = 0;
          requestAnimationFrame(tick);
        }));
        expect(bad).toEqual([]);
      } finally { await context.close(); }
    });

    it("a table that fits shows neither a scrollbar nor a fade, and the note reads 'n rows'", async () => {
      const { page, context } = await open(dark);
      try {
        const g = group(page, "Short leads");
        expect(await noteOf(g)).toMatch(/^2 rows/);
        await expect(g.getByRole("button", { name: "Show all" }).count()).resolves.toBe(0);
        const reg = region(g);
        if (await reg.count()) {
          const p = await probe(reg);
          expect(p.overflowY).toBeLessThanOrEqual(1);
          expect(p.fade).toBeNull();
        }
      } finally { await context.close(); }
    });

    it("the scrolling region is a keyboard stop with a name, and the arrow keys scroll it", async () => {
      const { page, context } = await open(dark);
      try {
        const g = group(page, "Scrolling leads");
        const reg = region(g);
        await settle(page);
        expect(await reg.count(), "the table scrolls all its rows on its own (no Show all)").toBe(1);
        expect(((await reg.getAttribute("aria-label")) ?? "").trim()).not.toBe("");
        expect(await reg.getAttribute("tabindex")).toBe("0");
        const handle = await reg.elementHandle();
        let hit = false;
        await page.locator("body").click({ position: { x: 1, y: 1 } });
        for (let i = 0; i < 80 && !hit; i++) {
          await page.keyboard.press("Tab");
          hit = await page.evaluate((e: Element) => document.activeElement === e, handle);
        }
        expect(hit, "reached by Tab").toBe(true);
        const before = (await probe(reg)).scrollTop;
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("ArrowDown");
        await settle(page);
        expect((await probe(reg)).scrollTop).toBeGreaterThan(before);
        const ring = await reg.evaluate((el: HTMLElement) => { const c = getComputedStyle(el); return { o: c.outlineStyle, w: c.outlineWidth, s: c.boxShadow }; });
        expect(ring.o !== "none" || ring.s !== "none", JSON.stringify(ring)).toBe(true);
      } finally { await context.close(); }
    });

    // it.fails until canvas-table-windowing implementation merges
    it.fails("a line chart's table view is the same table: note 'n rows', no action, rows scroll inside and the card does not grow", async () => {
      const { page, context } = await open(dark);
      try {
        const g = group(page, "Monthly leads");
        await g.locator("svg polyline").first().waitFor({ timeout: 15_000 });
        const h0 = (await page.locator('section.widget[data-widget-id="ln"]').boundingBox()).height;
        await g.getByRole("button", { name: "Show as table" }).click();
        await g.locator("table").first().waitFor();
        await settle(page);
        const note = await noteOf(g);
        expect(note).toMatch(/^\d+ rows/);
        // canvas-table-windowing (#1204): only the rows in view are drawn, so the count is read from aria-rowcount (rows + the header)
        const rowcount = await g.locator("table").first().getAttribute("aria-rowcount");
        expect(rowcount, "aria-rowcount on the table").not.toBeNull();
        expect(Number(/(\d+) rows/.exec(note)![1])).toBe(Number(rowcount) - 1);
        expect(await g.getByRole("button", { name: "Show all" }).count()).toBe(0);
        expect((await page.locator('section.widget[data-widget-id="ln"]').boundingBox()).height, "card does not grow").toBeCloseTo(h0, 0);
        const reg = region(g);
        await reg.waitFor();
        const p = await probe(reg);
        if (p.overflowY > 0) {
          expect(p.fade).not.toBeNull();
          await scrollTo(reg, "end");
          await settle(page);
          expect(await noteOf(g), "same note at the end").toBe(note);
          expect((await probe(reg)).fade).toBeNull();
        } else {
          expect(p.fade).toBeNull();
        }
        await g.getByRole("button", { name: "Show as chart" }).click();
        await g.getByRole("button", { name: "Show as table" }).waitFor();
      } finally { await context.close(); }
    });

    it("the SQL block keeps its border, wraps a long line, has no fade and is a focusable 'Query text' region", async () => {
      const { page, context } = await open(dark);
      try {
        await page.getByRole("button", { name: "Show query for Long query", exact: true }).click();
        const insp = page.getByRole("complementary", { name: "Long query" });
        await insp.getByRole("heading", { name: "Query details", exact: true }).waitFor({ timeout: 10_000 });
        const full = insp.getByRole("button", { name: /Show full query/ });
        if (await full.count()) await full.first().click();
        const sql = insp.getByRole("region", { name: "Query text", exact: true });
        await sql.waitFor();
        expect(await sql.getAttribute("tabindex")).toBe("0");
        const info = await sql.evaluate((el: HTMLElement) => {
          const cs = getComputedStyle(el);
          const scope = el.parentElement ?? el;
          const gradients = [...scope.querySelectorAll("*"), el].filter((e) => /gradient/.test(getComputedStyle(e).backgroundImage) && getComputedStyle(e).display !== "none").length;
          return {
            bw: cs.borderTopWidth, bs: cs.borderTopStyle, bc: cs.borderTopColor, shadow: cs.boxShadow, bg: cs.backgroundImage, gradients,
            sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, ws: cs.whiteSpace, text: el.textContent ?? "",
            panelScroll: (el.closest("aside") ?? document.documentElement).scrollWidth - (el.closest("aside") ?? document.documentElement).clientWidth,
            track: el.offsetWidth - el.clientWidth - 2 * el.clientLeft,
          };
        });
        expect(info.bw).toBe("1px");
        expect(info.bs).toBe("solid");
        expect(info.bc).not.toMatch(/rgba\(0, 0, 0, 0\)/);
        expect(info.shadow, "no edge shadow").toBe("none");
        expect(info.gradients, "no fade").toBe(0);
        expect(info.text).toContain(LONG_ALIAS);
        expect(info.sw, "a long line wraps at spaces, nothing scrolls sideways").toBeLessThanOrEqual(info.cw + 1);
        expect(info.sh, "never scrolls vertically").toBeLessThanOrEqual(info.ch + 1);
        expect(info.track, "no scrollbar track while nothing scrolls").toBeLessThanOrEqual(0);
        expect(info.panelScroll).toBeLessThanOrEqual(0);
        await page.keyboard.press("Shift");
        await sql.focus();
        const ring = await sql.evaluate((el: HTMLElement) => { const c = getComputedStyle(el); return { o: c.outlineStyle, s: c.boxShadow }; });
        expect(ring.o !== "none" || ring.s !== "none", JSON.stringify(ring)).toBe(true);
      } finally { await context.close(); }
    });
  });
}
