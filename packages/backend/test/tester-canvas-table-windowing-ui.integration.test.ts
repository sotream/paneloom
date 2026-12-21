import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";
import { chartBody, COLS, noteOf as noteText, nameOf, rowOf, ROWS, runBody, stubRuns, tableWidget } from "./tester-table-window-fixture.js";

/*
 * Black-box browser tests of change canvas-table-windowing (#1204), written from its delta specs (data-table "A canvas table draws only the
 * rows in view", "Accessibility of a windowed table", "Column widths", "The 100 ms budget", frontend-components "Table sort and rows that
 * fit", page-table-widths "Widget tables are out of scope") and design.md only. Real backend and built app; the run of each widget is
 * stubbed in the browser (page.route) with a 10,000 x 8 fixture, so no source or model is involved. Skipped without a build or a browser.
 *
 * Assumed: the scroll area is the [role=region][tabindex=0] named "<title> table" inside the widget's group; spacer rows are
 * `tbody tr[aria-hidden=true]`; a sort button is the button in the column's th; the note is the text "<n> rows[ · sorted by ...]".
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let big = "";
let side = "";
let perf = "";
let charts = "";
const BODY: Record<string, string> = {};
const ROW = 32;
const TOL = 4;

const pre = (c: Any[], keys: string[]) => c.filter((x) => keys.includes(x.field));

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-canvas-table-windowing-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch({ ...(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {}) });
  } catch (e) {
    return console.warn(`tester-canvas-table-windowing-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  const mk = async (title: string, widgets: Any[]) => {
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { ...D, title, widgets } });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
    return r.body.id as string;
  };
  const W = D.widgets as Any[];
  // big: a 12-wide table of 10,000 rows, a table of 12 rows and a table of 3 columns, so that the page is taller than the window
  big = await mk("Windowed", [
    tableWidget("big", "Big table", 10000, { col: 0, row: 0, w: 12, h: 5 }),
    // a widget's table area is at most about 300 px high here, so 12 rows scroll a little and 7 rows fit whole
    tableWidget("s12", "Small table", 12, { col: 0, row: 5, w: 4, h: 5 }),
    tableWidget("s7", "Seven rows", 7, { col: 4, row: 5, w: 4, h: 5 }),
    tableWidget("tri", "Three columns", 30, { col: 0, row: 10, w: 12, h: 5 }, pre(COLS, ["name", "region", "units"])),
  ]);
  const prio = (c: Any) => ({ ...c, priority: ["units", "share", "change"].includes(c.field) ? 3 : ["mrr", "created"].includes(c.field) ? 2 : 1 });
  // three tables share a row, so the first is about 300 px wide
  side = await mk("Wide", [
    tableWidget("wide", "Wide table", 9000, { col: 0, row: 0, w: 4, h: 5 }, COLS.map(prio)),
    tableWidget("f1", "Filler one", 7, { col: 4, row: 0, w: 4, h: 5 }),
    tableWidget("f2", "Filler two", 7, { col: 8, row: 0, w: 4, h: 5 }),
  ]);
  perf = await mk("Budget", [tableWidget("big", "Big table", 10000, { col: 0, row: 0, w: 12, h: 5 })]);
  charts = await mk("Charts", [
    { ...W[1], id: "ln", props: { ...W[1].props, title: "Monthly leads" }, layout: { col: 0, row: 0, w: 12, h: 4 } },
    { ...W[2], id: "bar", props: { ...W[2].props, title: "Stages" }, layout: { col: 0, row: 4, w: 12, h: 4 } },
  ]);
  BODY["big"] = JSON.stringify(runBody("big"));
  BODY["s12"] = JSON.stringify(runBody("s12", 12));
  BODY["s7"] = JSON.stringify(runBody("s7", 7));
  BODY["tri"] = JSON.stringify(runBody("tri", 30));
  BODY["f1"] = JSON.stringify(runBody("f1", 7));
  BODY["f2"] = JSON.stringify(runBody("f2", 7));
  // 9,000 rows so that the 60-character note (row 8999) is in the result: the priority-1 columns then add up to 127 + 78 + 280 px
  BODY["wide"] = JSON.stringify(runBody("wide", 9000));
  BODY["ln"] = JSON.stringify(chartBody("ln", "line", 5000));
  BODY["bar"] = JSON.stringify(chartBody("bar", "bar", 5000));
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

async function open(dashId: string, opts: { dark?: boolean; height?: number; bodies?: Record<string, string>; noTable?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: opts.height ?? 900 }, colorScheme: opts.dark ? "dark" : "light" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await stubRuns(page, opts.bodies ?? BODY);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dashId}`);
  await page.locator("section.widget[data-widget-id]").first().waitFor();
  if (!opts.noTable) await page.locator("tbody tr:not([aria-hidden]) td").first().waitFor({ timeout: 30_000 });
  await frames(page);
  return { page, context };
}
/** Waits until the scroll position has stopped moving (a smooth scroll is allowed to take its time). */
const still = async (reg: Any) => { await reg.page().waitForTimeout(200); let last = -1; for (let i = 0; i < 40; i++) { const t = await reg.evaluate((el: HTMLElement) => el.scrollTop); if (t === last) return; last = t; await reg.page().waitForTimeout(80); } };
const frames = (page: Any) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();
const region = (page: Any, title: string) => group(page, title).locator('[role="region"][tabindex="0"]').first();
const scrollTo = async (reg: Any, to: "end" | number) => {
  await reg.evaluate((el: HTMLElement, t: string | number) => { el.scrollTop = t === "end" ? el.scrollHeight : (t as number); }, to);
  await reg.page().evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
};

/** What the scroll area holds now. `drawn` are the body rows that are not spacers. */
const probe = (reg: Any) =>
  reg.evaluate((el: HTMLElement) => {
    const table = el.querySelector("table")!;
    const rows = [...table.querySelectorAll("tbody tr")] as HTMLElement[];
    const spacers = rows.filter((r) => r.getAttribute("aria-hidden") === "true");
    const drawn = rows.filter((r) => r.getAttribute("aria-hidden") !== "true");
    const box = el.getBoundingClientRect();
    const top0 = box.top + el.clientTop;
    const bot0 = top0 + el.clientHeight;
    const head = table.querySelector("thead th")!.getBoundingClientRect();
    const visible = drawn.filter((r) => { const b = r.getBoundingClientRect(); return b.bottom > top0 + head.height + 0.5 && b.top < bot0 - 0.5; });
    const first = drawn.find((r) => r.getBoundingClientRect().top >= top0 + head.height - 1);
    const last = [...drawn].reverse().find((r) => r.getBoundingClientRect().bottom <= bot0 + 1);
    // blank: the body area between the header and the bottom edge that no drawn row (or spacer) paints
    const spans = visible.map((r) => { const b = r.getBoundingClientRect(); return [Math.max(b.top, top0 + head.height), Math.min(b.bottom, bot0)] as [number, number]; }).sort((a, b) => a[0] - b[0]);
    let gap = 0; let at = top0 + head.height;
    for (const [a, b] of spans) { gap = Math.max(gap, a - at); at = Math.max(at, b); }
    gap = Math.max(gap, bot0 - at);
    return {
      scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, clientWidth: el.clientWidth, scrollWidth: el.scrollWidth, scrollLeft: el.scrollLeft,
      trs: rows.length, drawn: drawn.length, spacers: spacers.length, spacerHidden: spacers.every((r) => r.getAttribute("aria-hidden") === "true"),
      rowcount: table.getAttribute("aria-rowcount"), headIndex: table.querySelector("thead tr")!.getAttribute("aria-rowindex"),
      indexes: drawn.map((r) => r.getAttribute("aria-rowindex")), firstText: first?.querySelector("td")?.textContent ?? null, firstIndex: first?.getAttribute("aria-rowindex") ?? null,
      lastText: last?.querySelector("td")?.textContent ?? null, lastIndex: last?.getAttribute("aria-rowindex") ?? null,
      lastBottomGap: last ? bot0 - last.getBoundingClientRect().bottom : null,
      gap, headTop: head.top - top0,
      tableWidth: table.getBoundingClientRect().width, tableLeft: table.getBoundingClientRect().left - box.left,
      ths: [...table.querySelectorAll("thead th")].map((h) => ({ text: (h.textContent ?? "").trim(), w: h.getBoundingClientRect().width, sort: h.getAttribute("aria-sort") })),
      rowHeights: drawn.slice(0, 80).map((r) => r.getBoundingClientRect().height),
    };
  });
const widthsOf = async (reg: Any) => (await probe(reg)).ths.map((t: Any) => Math.round(t.w));
const noteOf = (g: Any) => g.getByText(/^(First )?[\d,]+ rows/).first().innerText().then((t: string) => t.replace(/\s+/g, " ").trim());
const sortBtn = (g: Any, label: string | RegExp) => g.locator("thead th").filter({ hasText: label }).getByRole("button").first();

describe("canvas table windowing: the window", () => {
  // it.fails until canvas-table-windowing implementation merges
  it.fails("10,000 rows: few rows in the page at the top, in the middle and at the end, the scroll height stands for all of them", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      const top = await probe(reg);
      expect(top.scrollHeight).toBe(ROW + ROW * ROWS);
      expect(top.firstText).toBe(nameOf(0));
      await scrollTo(reg, 4999 * ROW);
      const mid = await probe(reg);
      expect(mid.scrollHeight).toBe(ROW + ROW * ROWS);
      expect(mid.firstText).toBe(nameOf(4999));
      expect(mid.gap, "no blank part of the viewport").toBeLessThanOrEqual(1);
      expect(Math.abs(mid.headTop), "header still at the top").toBeLessThanOrEqual(1);
      await scrollTo(reg, "end");
      const end = await probe(reg);
      expect(end.lastText).toBe(nameOf(ROWS - 1));
      expect(end.gap).toBeLessThanOrEqual(1);
      // the window: at most 40 body rows (a 282 px area) and 60 rows in the page, spacers included
      expect(top.drawn, "top").toBeLessThanOrEqual(40);
      expect(mid.trs, "middle").toBeLessThanOrEqual(60);
      expect(end.trs, "end").toBeLessThanOrEqual(60);
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("the window follows the scroll: about 4,992nd to 5,018th row at the 5,000th, none blank", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      await scrollTo(reg, 4999 * ROW);
      const p = await probe(reg);
      expect(p.drawn).toBeLessThanOrEqual(40);
      expect(p.drawn, "rows are drawn").toBeGreaterThan(8);
      const names: string[] = await reg.evaluate((el: HTMLElement) => [...el.querySelectorAll("tbody tr:not([aria-hidden])")].map((r) => r.querySelector("td")?.textContent ?? ""));
      expect(names).toContain(nameOf(4999));
      expect(names).toContain(nameOf(4999 + 8));
      expect(names).not.toContain(nameOf(100));
      expect(names).not.toContain(nameOf(9000));
    } finally { await context.close(); }
  });

  it("a jump straight to the end and back draws the last row whole and no blank frame", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      for (const to of [ROWS * ROW, 0, 7000 * ROW, "end" as const]) {
        await reg.evaluate((el: HTMLElement, t: number | string) => { el.scrollTop = t === "end" ? el.scrollHeight : (t as number); }, to);
        await frames(page);
        const p = await probe(reg);
        expect(p.gap, `after one frame at ${String(to)}`).toBeLessThanOrEqual(1);
      }
      expect((await probe(reg)).lastText).toBe(nameOf(ROWS - 1));
    } finally { await context.close(); }
  });

  it("12 rows: all 12 are drawn and the note says 12 rows; 7 rows: all 7 and no scrollbar; the rows are 32 px", async () => {
    const { page, context } = await open(big);
    try {
      const p = await probe(region(page, "Small table"));
      expect(p.drawn).toBe(12);
      expect(await noteOf(group(page, "Small table"))).toMatch(/^12 rows/);
      const q = await probe(region(page, "Seven rows"));
      expect(q.drawn).toBe(7);
      expect(q.scrollHeight, "nothing to scroll").toBeLessThanOrEqual(q.clientHeight);
      expect(await noteOf(group(page, "Seven rows"))).toMatch(/^7 rows/);
      for (const h of [...p.rowHeights, ...q.rowHeights]) expect(h).toBeCloseTo(ROW, 0);
    } finally { await context.close(); }
  });

  it("no row wraps: a value wider than its column (60 characters in 280 px) ends with an ellipsis on one line and the row stays 32 px", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      await scrollTo(reg, 8999 * ROW);
      const r = await reg.evaluate((el: HTMLElement) => {
        const cell = [...el.querySelectorAll("tbody tr:not([aria-hidden]) td:nth-child(3) .pl-td__text")].find((c) => (c.textContent ?? "").startsWith("LLLL")) as HTMLElement | undefined;
        if (!cell) return null;
        const cs = getComputedStyle(cell);
        return { cut: cell.scrollWidth > cell.clientWidth, ws: cs.whiteSpace, to: cs.textOverflow, h: cell.closest("tr")!.getBoundingClientRect().height };
      });
      expect(r, "row 8999 is drawn").not.toBeNull();
      expect(r!.cut, "cut by the column, not wrapped").toBe(true);
      expect(r!.ws).toBe("nowrap");
      expect(r!.to).toBe("ellipsis");
      expect(r!.h).toBeCloseTo(ROW, 0);
    } finally { await context.close(); }
  });
});

describe("canvas table windowing: accessibility", () => {
  // it.fails until canvas-table-windowing implementation merges
  it.fails("aria-rowcount 10001, the header is row 1, the first drawn body row is 2, the spacers are aria-hidden", async () => {
    const { page, context } = await open(big);
    try {
      const p = await probe(region(page, "Big table"));
      expect(p.rowcount).toBe("10001");
      expect(p.headIndex).toBe("1");
      expect(p.indexes[0]).toBe("2");
      expect(p.indexes.every((x: string | null) => x !== null), "every drawn row has an index").toBe(true);
      expect(p.spacers, "a spacer above and one below").toBe(2);
      expect(p.spacerHidden).toBe(true);
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("after scrolling the row at position 4,999 has aria-rowindex 5001, and the indexes are consecutive", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      await scrollTo(reg, 4999 * ROW);
      const p = await probe(reg);
      expect(p.firstText).toBe(nameOf(4999));
      expect(p.firstIndex).toBe("5001");
      const idx = p.indexes.map(Number);
      idx.forEach((v: number, k: number) => k > 0 && expect(v).toBe(idx[k - 1] + 1));
      expect(p.rowcount).toBe("10001");
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("after a sort the first body row is 2 and shows the first row of the new order, aria-rowcount is the same, aria-sort is on the header", async () => {
    const { page, context } = await open(big);
    try {
      const g = group(page, "Big table");
      const reg = region(page, "Big table");
      await scrollTo(reg, 3000 * ROW);
      await sortBtn(g, "Units").click();
      await frames(page);
      const p = await probe(reg);
      let best = 0;
      for (let i = 1; i < ROWS; i++) if ((rowOf(i).units as number) > (rowOf(best).units as number)) best = i;
      expect(p.ths.find((t: Any) => t.text.startsWith("Units"))!.sort).toMatch(/^(de|a)scending$/);
      expect(p.firstText, "highest first on the first click of a number").toBe(nameOf(best));
      expect(p.scrollTop, "a sort goes to the first row").toBe(0);
      expect(p.firstIndex).toBe("2");
      expect(p.rowcount).toBe("10001");
      expect(p.spacerHidden).toBe(true);
    } finally { await context.close(); }
  });
});

describe("canvas table windowing: keys", () => {
  for (const dark of [false, true]) {
    it(`Tab reaches the region named "Big table table" with a visible ring (${dark ? "dark" : "light"})`, async () => {
      const { page, context } = await open(big, { dark });
      try {
        let hit = false;
        for (let i = 0; i < 60 && !hit; i++) {
          await page.keyboard.press("Tab");
          hit = await page.evaluate(() => { const a = document.activeElement; return a?.getAttribute("role") === "region" && a.getAttribute("aria-label") === "Big table table"; });
        }
        expect(hit, "the scroll area is a tab stop").toBe(true);
        const ring = await region(page, "Big table").evaluate((el: HTMLElement) => { const c = getComputedStyle(el); return { o: c.outlineStyle, w: c.outlineWidth, s: c.boxShadow }; });
        expect(ring.o !== "none" || ring.s !== "none", JSON.stringify(ring)).toBe(true);
      } finally { await context.close(); }
    });
  }

  /** Records, after the app's own handlers, whether a key's default was prevented. */
  const spy = (page: Any) => page.evaluate(() => { (window as Any).__prevented = []; document.addEventListener("keydown", (e) => (window as Any).__prevented.push([e.key, e.defaultPrevented]), false); });
  const prevented = (page: Any): Promise<[string, boolean][]> => page.evaluate(() => (window as Any).__prevented);

  // it.fails until canvas-table-windowing implementation merges
  it.fails("↓ 32 px, PgDn / PgUp the rows in view less one, Home to the top, and each is kept from the page", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      await spy(page);
      await reg.focus();
      const at = async () => (await probe(reg)).scrollTop;
      await page.keyboard.press("PageDown"); await still(reg);
      const p1 = await at();
      const view = ((await probe(reg)).clientHeight - ROW) / ROW;
      expect(p1 % ROW, "a whole number of rows").toBe(0);
      expect(p1 / ROW, `rows in view less one (view ${view})`).toBeGreaterThanOrEqual(Math.floor(view) - 1);
      expect(p1 / ROW).toBeLessThanOrEqual(Math.ceil(view));
      await page.keyboard.press("ArrowDown"); await still(reg);
      expect(await at()).toBe(p1 + ROW);
      await page.keyboard.press("PageUp"); await still(reg);
      expect(await at()).toBe(ROW);
      await page.keyboard.press("Home"); await still(reg);
      expect(await at()).toBe(0);
      expect((await prevented(page)).filter(([, d]) => !d), "every key is taken").toEqual([]);
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("End reaches the last row, whole at the bottom edge, aria-rowindex 10001, and the page does not scroll", async () => {
    const { page, context } = await open(big, { height: 520 });
    try {
      const reg = region(page, "Big table");
      await reg.focus();
      const y0 = await page.evaluate(() => [window.scrollY, document.scrollingElement!.scrollTop]);
      await page.keyboard.press("End"); await still(reg); await frames(page);
      const p = await probe(reg);
      expect(p.lastText).toBe(nameOf(ROWS - 1));
      expect(p.scrollTop).toBe(p.scrollHeight - p.clientHeight);
      expect(p.lastBottomGap, "whole at the bottom edge").toBeGreaterThanOrEqual(-1);
      expect(p.lastBottomGap).toBeLessThanOrEqual(1.5);
      expect(await page.evaluate(() => [window.scrollY, document.scrollingElement!.scrollTop])).toEqual(y0);
      expect(p.lastIndex).toBe("10001");
    } finally { await context.close(); }
  });

  it("a focused header button keeps ↓ (the scroll area does not take it); Ctrl+End is left to the browser", async () => {
    const { page, context } = await open(big);
    try {
      const g = group(page, "Big table");
      await page.evaluate(() => { (window as Any).__prevented = []; document.addEventListener("keydown", (e) => (window as Any).__prevented.push([e.key + (e.ctrlKey ? "+ctrl" : ""), e.defaultPrevented]), false); });
      await sortBtn(g, "Units").focus();
      await page.keyboard.press("ArrowDown");
      await region(page, "Big table").focus();
      await page.keyboard.press("Control+End");
      const k = await prevented(page);
      expect(k.find(([n]) => n === "ArrowDown")![1], "ArrowDown on a button").toBe(false);
      expect(k.find(([n]) => n === "End+ctrl")![1], "Ctrl+End").toBe(false);
    } finally { await context.close(); }
  });
});

describe("canvas table windowing: widths", () => {
  const tol = (got: number, want: number) => expect(Math.abs(got - want), `${got} vs ${want}`).toBeLessThanOrEqual(TOL);
  const clamp = (n: number) => Math.min(280, Math.max(72, n));

  // it.fails until canvas-table-windowing implementation merges
  it.fails("a text column is as wide as max(7 h + 20, 7 v) + 16 within 72..280; a number column is at least 72", async () => {
    const { page, context } = await open(big);
    try {
      const p = await probe(region(page, "Big table"));
      const w = Object.fromEntries(p.ths.map((t: Any) => [t.text.replace(/\s*[↑↓▲▼].*$/, ""), t.w]));
      tol(w["Customer name"], clamp(Math.max(7 * 13 + 20, 7 * nameOf(0).length) + 16)); // 127
      tol(w["Region"], clamp(Math.max(7 * 6 + 20, 7 * 5) + 16)); // 78
      tol(w["Note"], 280); // one value of 60 characters, 9,000 rows down
      for (const t of p.ths) { expect(t.w).toBeGreaterThanOrEqual(72 - 1); expect(t.w).toBeLessThanOrEqual(280 + 1); }
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("a column's width is the same at the top, in the middle, at the end and after one and two sorts, and the 280 px column is 280 at the top", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      const g = group(page, "Big table");
      const first = await widthsOf(reg);
      await scrollTo(reg, 4999 * ROW);
      expect(await widthsOf(reg), "middle").toEqual(first);
      await scrollTo(reg, "end");
      expect(await widthsOf(reg), "end").toEqual(first);
      await sortBtn(g, "Units").click(); await frames(page);
      expect(await widthsOf(reg), "one sort").toEqual(first);
      await sortBtn(g, "Customer name").click(); await frames(page);
      expect(await widthsOf(reg), "two sorts").toEqual(first);
      await scrollTo(reg, 6000 * ROW);
      expect(await widthsOf(reg), "scrolled after the sorts").toEqual(first);
      expect(first[2], "the Note column already fits its 60-character value, 9,000 rows down").toBeGreaterThanOrEqual(279);
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("a table of three columns is not stretched to the widget and sits at its left", async () => {
    const { page, context } = await open(big);
    try {
      const p = await probe(region(page, "Three columns"));
      const sum = p.ths.reduce((a: number, t: Any) => a + t.w, 0);
      expect(p.clientWidth, "the widget is wide").toBeGreaterThan(sum + 100);
      tol(p.tableWidth, sum);
      expect(p.tableWidth, "does not fill the card").toBeLessThan(p.clientWidth - 100);
      expect(Math.abs(p.tableLeft)).toBeLessThanOrEqual(2);
      tol(p.ths[0].w, 127);
      tol(p.ths[1].w, 78);
      expect(p.ths[2].w).toBeGreaterThanOrEqual(71);
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("columns wider than the widget scroll sideways inside the scroll area with the header on top; columns that do not fit are hidden", async () => {
    const { page, context } = await open(side);
    try {
      const reg = region(page, "Wide table");
      const g = group(page, "Wide table");
      const p = await probe(reg);
      expect(p.scrollWidth, "scrolls sideways").toBeGreaterThan(p.clientWidth + 20);
      await reg.evaluate((el: HTMLElement) => { el.scrollLeft = 120; el.scrollTop = 200; });
      await frames(page);
      const q = await probe(reg);
      expect(q.scrollLeft).toBeGreaterThan(0);
      expect(Math.abs(q.headTop), "header at the top of the scroll area while scrolled sideways").toBeLessThanOrEqual(1);
      expect(await g.getByText(/\d+ columns? hidden/).count(), "the hidden columns are still said").toBeGreaterThan(0);
    } finally { await context.close(); }
  });
});

describe("canvas table windowing: tooltip, note, sticky header", () => {
  it("a value past 37 characters is cut with an ellipsis and its full text is in the tooltip on hover; a short one is not cut", async () => {
    const { page, context } = await open(big);
    try {
      const reg = region(page, "Big table");
      await scrollTo(reg, 499 * ROW);
      const cell = reg.locator("tbody tr:not([aria-hidden]) td:nth-child(3) .pl-td__text", { hasText: "A rather long note for row 499" }).first();
      await cell.waitFor();
      await cell.hover();
      await page.getByRole("tooltip").filter({ hasText: noteText(499) }).first().waitFor({ timeout: 5000 });
      const short = reg.locator("tbody tr:not([aria-hidden]) td:nth-child(3) .pl-td__text", { hasText: /^Note \d+$/ }).first();
      expect(await short.evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth)).toBe(true);
    } finally { await context.close(); }
  });

  it("the note reads 10,000 rows at the top, in the middle and at the end, there is no Show all, and a sort names itself", async () => {
    const { page, context } = await open(big);
    try {
      const g = group(page, "Big table");
      const reg = region(page, "Big table");
      for (const to of [0, 4999 * ROW, "end" as const]) {
        await scrollTo(reg, to);
        expect(await noteOf(g)).toMatch(/^10,000 rows/);
      }
      expect(await g.getByRole("button", { name: /Show all|Show fewer/ }).count()).toBe(0);
      await sortBtn(g, "Units").click(); await frames(page);
      expect(await noteOf(g)).toMatch(/^10,000 rows\b.*sorted by/);
    } finally { await context.close(); }
  });

  it("a truncated result still counts its rows at every position: 'First 10,000 rows' or '10,000 rows'", async () => {
    const { page, context } = await open(perf, { bodies: { big: JSON.stringify(runBody("big", ROWS, true)) } });
    try {
      const g = group(page, "Big table");
      const reg = region(page, "Big table");
      const a = await noteOf(g);
      expect(a).toMatch(/^(First )?10,000 rows/);
      await scrollTo(reg, "end");
      expect(await noteOf(g)).toBe(a);
    } finally { await context.close(); }
  });

  // it.fails until canvas-table-windowing implementation merges
  it.fails("the header stays at the top at every position; a click on it sorts, sets aria-sort and goes to the first row", async () => {
    const { page, context } = await open(big);
    try {
      const g = group(page, "Big table");
      const reg = region(page, "Big table");
      for (const to of [0, 2500 * ROW, "end" as const]) {
        await scrollTo(reg, to);
        expect(Math.abs((await probe(reg)).headTop)).toBeLessThanOrEqual(1);
      }
      await scrollTo(reg, 5000 * ROW);
      await sortBtn(g, "MRR").click(); await frames(page);
      const p = await probe(reg);
      expect(p.ths.find((t: Any) => t.text.startsWith("MRR"))!.sort).toMatch(/^(de|a)scending$/);
      expect(p.scrollTop).toBe(0);
      expect(p.firstIndex).toBe("2");
      await sortBtn(g, "MRR").click(); await frames(page);
      expect((await probe(reg)).ths.find((t: Any) => t.text.startsWith("MRR"))!.sort).toMatch(/^(de|a)scending$/);
    } finally { await context.close(); }
  });
});

describe("canvas table windowing: light and dark", () => {
  for (const dark of [false, true]) {
    it(`rows drawn after a scroll still hover, no blank frame while wheeling, widths stay (${dark ? "dark" : "light"})`, async () => {
      const { page, context } = await open(big, { dark });
      try {
        const reg = region(page, "Big table");
        const box = await reg.boundingBox();
        await page.mouse.move(box.x + 40, box.y + 100);
        for (let k = 0; k < 8; k++) {
          await page.mouse.wheel(0, 1900);
          await still(reg);
          expect((await probe(reg)).gap, `wheel ${k}`).toBeLessThanOrEqual(1);
        }
        await frames(page);
        const widthsAfter = await widthsOf(reg);
        await scrollTo(reg, 5000 * ROW);
        expect(await widthsOf(reg)).toEqual(widthsAfter);
        const row = reg.locator("tbody tr:not([aria-hidden])").nth(10);
        const rest = await row.locator("td").first().evaluate((e: HTMLElement) => getComputedStyle(e).backgroundColor + getComputedStyle(e.parentElement!).backgroundColor);
        await row.hover();
        await page.waitForTimeout(400);
        const over = await row.locator("td").first().evaluate((e: HTMLElement) => getComputedStyle(e).backgroundColor + getComputedStyle(e.parentElement!).backgroundColor);
        expect(over, "the row fill changes on hover").not.toBe(rest);
        const before = await widthsOf(reg);
        await reg.locator("thead th").nth(3).getByRole("button").first().hover();
        await page.waitForTimeout(400);
        expect(await widthsOf(reg), "a header hover moves nothing").toEqual(before);
      } finally { await context.close(); }
    });
  }
});

describe("canvas table windowing: the table view of a chart", () => {
  for (const [title, kind, id] of [["Monthly leads", "line", "ln"], ["Stages", "bar", "bar"]] as const) {
    // it.fails until canvas-table-windowing implementation merges
    it.fails(`Show as table of a ${kind} chart with 5,000 rows is windowed, narrow where the content is, and the card does not grow`, async () => {
      const { page, context } = await open(charts, { noTable: true });
      try {
        const g = group(page, title);
        await g.getByRole("button", { name: "Show as table" }).waitFor({ timeout: 20_000 });
        const h0 = (await page.locator(`section.widget[data-widget-id="${id}"]`).boundingBox()).height;
        await g.getByRole("button", { name: "Show as table" }).click();
        await g.locator("table").first().waitFor();
        await frames(page);
        const reg = g.locator('[role="region"][tabindex="0"]').first();
        const p = await probe(reg);
        for (const t of p.ths) { expect(t.w).toBeGreaterThanOrEqual(71); expect(t.w).toBeLessThanOrEqual(281); }
        expect((await page.locator(`section.widget[data-widget-id="${id}"]`).boundingBox()).height, "the card does not grow").toBeCloseTo(h0, 0);
        expect(p.scrollHeight).toBe(ROW + ROW * 5000);
        expect(p.tableWidth, "not stretched").toBeLessThan(p.clientWidth - 100);
        expect(p.rowcount).toBe("5001");
        expect(p.drawn, "windowed").toBeLessThanOrEqual(40);
      } finally { await context.close(); }
    });
  }
});

describe("canvas table windowing: browser find (reported, not failed)", () => {
  it("text of a drawn row is in the page; text of a row that is not drawn is not (the accepted cost)", async () => {
    const { page, context } = await open(big);
    try {
      expect(await page.getByText(nameOf(3), { exact: true }).count(), "a drawn row is found").toBeGreaterThan(0);
      const far = await page.getByText(nameOf(6000), { exact: true }).count();
      console.info(`tester-canvas-table-windowing-ui: a row 6,000 deep is ${far === 0 ? "not " : ""}in the page (find ${far === 0 ? "cannot" : "can"} see it)`);
    } finally { await context.close(); }
  });
});

describe("canvas table windowing: the 100 ms budget (10,000 x 8, headless Chrome, no throttling)", () => {
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
  const taskMs = async (cdp: Any) => ((await cdp.send("Performance.getMetrics")).metrics.find((m: Any) => m.name === "TaskDuration").value as number) * 1000;
  const LONG_INIT = () => {
    const w = window as Any;
    w.__long = [] as { start: number; end: number }[];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__long.push({ start: e.startTime, end: e.startTime + e.duration }); }).observe({ type: "longtask", buffered: true });
    const f = window.fetch;
    window.fetch = function (this: unknown, ...a: Parameters<typeof fetch>) {
      return f.apply(this, a).then((r) => { if (/\/run(\?|$)/.test(String((a[0] as Request)?.url ?? a[0]))) w.__runAt ??= performance.now(); return r; });
    } as typeof fetch;
  };

  // it.fails until canvas-table-windowing implementation merges
  it.fails("first render: the median of five fresh pages is under 100 ms of main-thread work and there is no long task", async () => {
    const times: number[] = [];
    const longs: number[] = [];
    for (let k = 0; k < 5; k++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      try {
        await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
        const cdp = await context.newCDPSession(page);
        await cdp.send("Performance.enable");
        await page.addInitScript(LONG_INIT);
        let base = -1;
        await stubRuns(page, { big: BODY["big"]! }, async () => { base = await taskMs(cdp); });
        await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${perf}`);
        await page.locator("tbody tr:not([aria-hidden]) td").first().waitFor({ state: "visible", timeout: 60_000 });
        await frames(page);
        const end = await taskMs(cdp);
        times.push(end - base);
        longs.push(await page.evaluate(() => { const w = window as Any; return (w.__long as { end: number }[]).filter((e) => e.end > (w.__runAt ?? 0)).length; }));
        expect(base, "the baseline was taken when the result was fulfilled").toBeGreaterThanOrEqual(0);
      } finally { await context.close(); }
    }
    console.info(`tester-canvas-table-windowing-ui: first render ${times.map((t) => t.toFixed(0)).join(", ")} ms, median ${median(times).toFixed(0)} ms, long tasks ${longs.join(",")}`);
    expect(median(times), `first render ${times.map((t) => t.toFixed(0)).join(", ")} ms`).toBeLessThan(100);
    expect(longs.reduce((a, b) => a + b, 0), "no long task").toBe(0);
  }, 240_000);

  // it.fails until canvas-table-windowing implementation merges
  it.fails("a sort click: the median of five clicks (number, text, number, text, number) is under 100 ms, no long task, back at the first row, widths unchanged", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
      const cdp = await context.newCDPSession(page);
      await cdp.send("Performance.enable");
      await page.addInitScript(LONG_INIT);
      await stubRuns(page, { big: BODY["big"]! });
      await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${perf}`);
      await page.locator("tbody tr:not([aria-hidden]) td").first().waitFor({ state: "visible", timeout: 60_000 });
      await frames(page);
      await page.waitForTimeout(1000);
      const reg = region(page, "Big table");
      const g = group(page, "Big table");
      const widths0 = await widthsOf(reg);
      const times: number[] = [];
      let longs = 0;
      for (const label of ["Units", "Customer name", "Units", "Customer name", "Units"]) {
        const before = await page.evaluate(() => performance.now());
        const t0 = await taskMs(cdp);
        await sortBtn(g, label).click();
        await page.waitForFunction((l: string) => [...document.querySelectorAll("thead th")].some((h) => (h.textContent ?? "").includes(l) && h.getAttribute("aria-sort")), label, { timeout: 30_000 });
        await frames(page);
        times.push((await taskMs(cdp)) - t0);
        longs += await page.evaluate((b: number) => ((window as Any).__long as { end: number }[]).filter((e) => e.end > b).length, before);
        await page.waitForTimeout(300);
      }
      console.info(`tester-canvas-table-windowing-ui: sort ${times.map((t) => t.toFixed(0)).join(", ")} ms, median ${median(times).toFixed(0)} ms, long tasks ${longs}`);
      expect(median(times), `sort ${times.map((t) => t.toFixed(0)).join(", ")} ms`).toBeLessThan(100);
      expect(longs, "no long task").toBe(0);
      const p = await probe(reg);
      expect(p.scrollTop).toBe(0);
      expect(await widthsOf(reg)).toEqual(widths0);
    } finally { await context.close(); }
  }, 240_000);
});
