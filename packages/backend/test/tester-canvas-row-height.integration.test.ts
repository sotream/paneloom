import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { admin, createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of canvas-row-height group 3 (3.1 and 3.2), written by the tester from
 * openspec/changes/canvas-row-height only. The real backend serves the built app; an editor signs in with an API token.
 * Skipped without a build or a browser (check the skipped count: A11Y_BROWSER must point at Chrome).
 *
 * Assumed:
 * - 3.3 (Storybook `Frame` 6x4) is not driven here: the stories are not read.
 * - The column count is read from the computed `grid-template-columns` of the grid that holds the widget sections.
 * - The canvas width is the width of the `.canvas` element; window sizes and the Ask AI panel (open or collapsed) are
 *   chosen so it falls in each band, and the test asserts the band before it asserts the height.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let token = "";
let dashId = "";

const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const byId = (id: string) => structuredClone(base.find((w) => w.id === id)!);
const KPI = "leads-total";
const KPI_TITLE = byId(KPI).props.title as string;
const barWidget = (id: string, title: string, table: string, layout: Any) => {
  const w = byId("leads-by-stage");
  return { ...w, id, props: { title, summable: true }, query: { ...w.query, table, dimensions: [{ field: "k", alias: "k" }], filters: [], limit: 20 }, layout };
};
const doc = () => ({
  ...D,
  title: "crh widgets",
  widgets: [
    barWidget("b12", "crh bars 12", "crh_c12", { col: 0, row: 0, w: 6, h: 4 }),
    { ...byId(KPI), layout: { col: 6, row: 0, w: 3, h: 2 } },
  ],
});

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-canvas-row-height: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-canvas-row-height: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  await admin("CREATE TABLE crm.crh_c12 (k text); INSERT INTO crm.crh_c12 SELECT 'cat' || lpad(g::text, 2, '0') FROM generate_series(1, 12) g; GRANT SELECT ON crm.crh_c12 TO pa_reader;", "pa_src");
  s = await startService({ STATIC_DIR: dist, SCHEDULER_ENABLED: "false", SOURCE_QUERY_BUDGET: "100000" });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  const t = await s.api("POST", "/api/v1/tokens", { name: "crh-editor", role: "editor", expiresInDays: 1 });
  expect(t.status).toBe(201);
  token = t.body.token;
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc() }, { token });
  expect(d.status).toBeLessThan(300);
  dashId = d.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const widget = (page: Any, title: string) => page.getByRole("region", { name: title, exact: true });
const box = async (loc: Any) => (await loc.boundingBox()) as { x: number; y: number; width: number; height: number };
const settle = (page: Any, ms = 500) => page.waitForLoadState("networkidle").catch(() => undefined).then(() => page.waitForTimeout(ms));

async function open(width: number, collapsed = false) {
  const context = await browser.newContext({ viewport: { width, height: 1200 } });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), token);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dashId}`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await widget(page, "crh bars 12").locator(".pl-bar-row").first().waitFor();
  if (collapsed) await panel(page).getByRole("button", { name: "Collapse Ask AI" }).click();
  // (narrow windows do not show the panel beside the canvas; nothing to collapse there)
  await settle(page);
  return { page, context };
}
const canvasWidth = async (page: Any) => Math.round((await box(page.locator(".canvas"))).width);
/** The number of grid columns, read from the grid that holds the widget section. */
const columns = (page: Any): Promise<number> =>
  widget(page, "crh bars 12").evaluate((el: HTMLElement) => getComputedStyle(el.parentElement!).gridTemplateColumns.split(" ").length);

describe("canvas-row-height browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("3.1 a 6x4 widget is 336 px high in every column mode", () => {
    // [window width, panel collapsed, band of the canvas width, columns]
    const cases = [
      [1440, false, [960, 5000], 12],
      [1280, true, [960, 5000], 12],
      [1280, false, [600, 959], 6],
      [880, false, [600, 959], 6],
      [560, false, [300, 599], 1],
      [500, false, [300, 599], 1],
    ] as const;
    for (const [w, collapsed, [lo, hi], cols] of cases) {
      it(`window ${w}${collapsed ? " with the panel collapsed" : ""}: canvas ${lo}-${hi} px, ${cols} columns, 336 px high`, async () => {
        const { page, context } = await open(w, collapsed);
        const cw = await canvasWidth(page);
        expect(cw, "canvas width").toBeGreaterThanOrEqual(lo);
        expect(cw, "canvas width").toBeLessThanOrEqual(hi);
        expect(await columns(page), "columns").toBe(cols);
        expect(Math.round((await box(widget(page, "crh bars 12"))).height)).toBe(336);
        await context.close();
      });
    }
  });

  describe("3.2 the inspector open at 1440 px", () => {
    it("the canvas is 6 columns and the 6x4 bar chart shows the same rows and Other as with the inspector closed", async () => {
      const { page, context } = await open(1440);
      const rows = (p: Any) => widget(p, "crh bars 12").locator(".pl-bar-row").allInnerTexts();
      const norm = (a: string[]) => a.map((t) => t.replace(/\s+/g, " ").trim());
      const closed = norm(await rows(page));
      expect(await columns(page), "closed: 12 columns").toBe(12);
      await page.getByRole("button", { name: `Show query for ${KPI_TITLE}`, exact: true }).click();
      await page.getByRole("complementary", { name: KPI_TITLE }).waitFor();
      await settle(page, 800);
      const cw = await canvasWidth(page);
      expect(cw, "canvas width").toBeGreaterThanOrEqual(600);
      expect(cw, "canvas width").toBeLessThanOrEqual(959);
      expect(await columns(page), "open: 6 columns").toBe(6);
      expect(Math.round((await box(widget(page, "crh bars 12"))).height)).toBe(336);
      const beside = norm(await rows(page));
      expect(beside).toEqual(closed);
      expect(beside.length, "top 6 and Other").toBe(7);
      expect(beside.at(-1)).toContain("Other");
      await context.close();
    }, 60_000);
  });
});
