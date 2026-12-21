import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/bar-ties-labels (#1146), written by the tester from its specs only: the width of the label
 * column (it needs real layout), the tooltip of a truncated label on hover and on focus, the order and the note of tied categories, and the
 * note of a table that does not move. The real backend serves the built app; the data are CSV uploads (no model call, nothing billed).
 * Skipped without a build or a browser.
 *
 * Assumed: a widget is found by its title as the accessible name of its group; a bar row is a list item whose accessible name is
 * "<label>, <exact value>"; the label column is the `.pl-bar-row__label` of a row (a border box: padding included); the widget's
 * table is a region named "<title> table" once "Show all" is chosen; the note is read from the widget's text.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
const dash: Record<string, string> = {};

const LONG = (i: number) => `Enterprise accounts of the north-eastern distribution region, segment number ${i}`;
// the rows come in a database order that is not the order by name
const SCRAMBLED = [7, 12, 2, 15, 1, 10, 9, 3, 14, 6, 13, 5, 11, 4, 8];
const csv = (label: (i: number) => string, amount: (i: number) => number) => "city,amount,created_at\n" + SCRAMBLED.map((i) => `"${label(i)}",${amount(i)},2026-01-10`).join("\n") + "\n";

async function upload(name: string, body: string): Promise<Any> {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: { "content-type": "text/csv", "x-paneloom-filename": `${name}.csv` } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
}
const byCity = { measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "city", alias: "city" }], orderBy: [{ by: "total", dir: "desc" }] };
const widget = (src: Any, id: string, component: string, title: string, props: Any, h = 4) => ({
  id, component, props: { title, ...props }, confidence: 0.9, layout: { col: 0, row: 0, w: 12, h },
  query: { source: src.key, table: src.dataset.table, filters: [], limit: 50, ...byCity },
});
const tableProps = { columns: [{ field: "city", label: "City", type: "text", priority: 1 }, { field: "total", label: "Total", type: "number", priority: 1 }] };

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-bar-ties-labels-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-bar-ties-labels-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const mk = async (name: string, src: Any, widgets: Any[]) => {
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: name, widgets } });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
    dash[name] = r.body.id;
  };
  const equal = await upload("t1146_equal", csv((i) => `Item ${i}`, () => 1));
  await mk("Equal", equal, [widget(equal, "b1", "BarChart", "Equal bars", { summable: true })]);
  await mk("Equal table", equal, [widget(equal, "t1", "DataTable", "Equal table", tableProps)]);
  await mk("Equal bars as table", equal, [widget(equal, "b2", "BarChart", "Equal bars", { summable: true })]);
  const long = await upload("t1146_long", csv((i) => (i === 1 ? "Kyiv" : LONG(i)), (i) => 100 - i));
  await mk("Labels", long, [widget(long, "b3", "BarChart", "Labels", { summable: true })]);
  const spread = await upload("t1146_spread", csv((i) => `Item ${i}`, (i) => 200 - i * 10));
  await mk("Spread", spread, [widget(spread, "b4", "BarChart", "Spread bars", { summable: true })]);
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(name: string, width = 1800) {
  const context = await browser.newContext({ viewport: { width, height: 1400 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dash[name]}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();
const skip = (ctx: Any) => { if (!ready) ctx.skip(); };
/** The settled rows of a bar chart widget: [name, label column width, row width]. */
async function rows(g: Any) {
  await g.getByRole("listitem").first().waitFor({ timeout: 15_000 });
  return g.evaluate((e: HTMLElement) => [...e.querySelectorAll("li")].map((li) => ({
    name: li.getAttribute("aria-label") ?? "", label: (li.querySelector(".pl-bar-row__label") as HTMLElement).getBoundingClientRect().width, row: li.getBoundingClientRect().width,
  })));
}
const clamp = (row: number) => Math.min(240, Math.max(112, row * 0.3));

describe("the label column", () => {
  it("is 30% of the chart width, at least 112 px, at most 240 px, over a range of widths", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Spread", 1800);
    try {
      const g = group(page, "Spread bars");
      const seen: number[] = [];
      for (const w of [420, 520, 640, 760, 900, 1100, 1400, 1800]) {
        await page.setViewportSize({ width: w, height: 1400 });
        await page.waitForTimeout(250);
        const r = await rows(g);
        for (const x of r) expect(x.label, `viewport ${w}, row ${x.row}`).toBeCloseTo(clamp(x.row), 0);
        seen.push(Math.round(r[0].label));
      }
      expect(seen.some((x) => x === 112), `widths seen: ${seen}`).toBe(true);
      expect(seen.some((x) => x === 240), `widths seen: ${seen}`).toBe(true);
      expect(seen.some((x) => x > 112 && x < 240), `widths seen: ${seen}`).toBe(true);
    } finally { await context.close(); }
  });

  it("a wide chart (about 1000 px of rows or more) has a 240 px column", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Spread", 1800);
    try {
      const r = await rows(group(page, "Spread bars"));
      expect(r[0].row).toBeGreaterThanOrEqual(800);
      expect(r[0].label).toBeCloseTo(240, 0);
    } finally { await context.close(); }
  });

  it("a long label is cut, can be focused, and shows its full text in a tooltip on hover and on focus; a short one has no tab stop", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Labels", 1800);
    try {
      const g = group(page, "Labels");
      await rows(g);
      const full = LONG(2);
      const label = g.locator(".pl-bar-row__label", { hasText: full }).first();
      // cut with an ellipsis: the text is wider than its column
      expect(await label.evaluate((e: HTMLElement) => { const t = e.querySelector(".pl-bar-row__text") as HTMLElement; return t.scrollWidth > t.clientWidth; })).toBe(true);
      await label.hover();
      await page.getByRole("tooltip").filter({ hasText: full }).waitFor({ timeout: 5000 });
      await page.mouse.move(0, 0);
      await page.getByRole("tooltip").waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
      // keyboard: tab until the label is focused, the tooltip shows at once
      let focused = "";
      for (let i = 0; i < 40 && !focused.includes(full); i++) {
        await page.keyboard.press("Tab");
        focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
      }
      expect(focused).toContain(full);
      await page.getByRole("tooltip").filter({ hasText: full }).waitFor({ timeout: 3000 });
      // a short label fits: not a tab stop, no tooltip on hover
      const short = g.locator(".pl-bar-row__label", { hasText: "Kyiv" }).first();
      expect(await short.evaluate((e: HTMLElement) => e.querySelector("[tabindex]") !== null || e.getAttribute("tabindex") !== null)).toBe(false);
      await page.mouse.move(0, 0);
      await short.hover();
      await page.waitForTimeout(900);
      expect(await page.getByRole("tooltip").filter({ hasText: /^Kyiv$/ }).count()).toBe(0);
    } finally { await context.close(); }
  });
});

describe("tied categories in the browser", () => {
  it("15 categories of value 1 in a scrambled database order: the first by name (Item 2 before Item 10) and one note 'all at 1'", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Equal", 1800);
    try {
      const g = group(page, "Equal bars");
      const r = await rows(g);
      const kept = r.filter((x: Any) => !x.name.startsWith("Other"));
      expect(kept.length).toBeGreaterThanOrEqual(2);
      const order = (n: number) => Array.from({ length: n }, (_, i) => `Item ${i + 1}, 1`);
      expect(kept.map((x: Any) => x.name)).toEqual(order(kept.length).sort((a, b) => a.localeCompare(b, "en", { numeric: true })));
      expect(kept[1].name).toBe("Item 2, 1");
      const last = r[r.length - 1];
      expect(last.name).toBe(`Other (${15 - kept.length}), ${15 - kept.length}`);
      expect(await g.getByText("15 categories, all at 1", { exact: true }).count()).toBe(1);
      expect(await g.getByRole("button", { name: "Show all" }).count()).toBe(1);
      expect(await g.innerText()).not.toMatch(/summed as Other|of total|tied/);
    } finally { await context.close(); }
  });

  it("different values: 'Top k of 15 categories · N% of total' with the share the shown ones make", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Spread", 1800);
    try {
      const g = group(page, "Spread bars");
      const r = await rows(g);
      const kept = r.filter((x: Any) => !x.name.startsWith("Other")).length;
      const amounts = (n: number) => Array.from({ length: n }, (_, i) => 200 - (i + 1) * 10);
      const total = amounts(15).reduce((a, b) => a + b, 0);
      const share = Math.round((amounts(kept).reduce((a, b) => a + b, 0) / total) * 100);
      await g.getByText(`Top ${kept} of 15 categories · ${share}% of total`, { exact: true }).waitFor({ timeout: 5000 });
    } finally { await context.close(); }
  });
});

describe("the note of a table in the browser", () => {
  // widget-content-fit (#1189): the canvas table always scrolls all its rows, there is no Show all; it.fails until that change is merged
  it.fails("'15 rows' at the default height and at every scroll position, with no Show all", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Equal table", 1800);
    try {
      const g = group(page, "Equal table");
      await g.getByText("15 rows", { exact: true }).waitFor({ timeout: 15_000 });
      expect(await g.getByRole("button", { name: "Show all" }).count(), "no Show all on a table").toBe(0);
      const region = g.getByRole("region", { name: /table/i }).first();
      expect(await region.count(), "the table scrolls all its rows").toBe(1);
      for (const frac of [0, 0.3, 0.6, 1]) {
        await region.evaluate((e: HTMLElement, f: number) => { e.scrollTop = (e.scrollHeight - e.clientHeight) * f; }, frac);
        await page.waitForTimeout(150);
        expect(await g.getByText("15 rows", { exact: true }).count(), `scroll ${frac}`).toBe(1);
        expect(await g.innerText()).not.toMatch(/\d+ of 15 rows|All 15 rows/);
      }
    } finally { await context.close(); }
  });

  it("a bar chart's table, opened by Show all or by the header toggle, reads '15 rows'", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Equal bars as table", 1800);
    try {
      const g = group(page, "Equal bars");
      await rows(g);
      await g.getByRole("button", { name: "Show all" }).click();
      await g.getByText("15 rows", { exact: true }).waitFor({ timeout: 5000 });
      await g.getByRole("button", { name: "Show as chart" }).click();
      await rows(g);
      await g.getByRole("button", { name: "Show as table" }).click();
      await g.getByText("15 rows", { exact: true }).waitFor({ timeout: 5000 });
      expect(await g.innerText()).not.toMatch(/of 15 rows|All 15 rows/);
    } finally { await context.close(); }
  });
});
