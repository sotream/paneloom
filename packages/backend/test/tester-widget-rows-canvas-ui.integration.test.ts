import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the drawing side of change widget-rows (#922), written from the delta specs (canvas "Grid placement",
 * layout-rules "Lines at a narrow width" and "Default sizes", widget-inspector "Grid by canvas width", chat-panel "Inspector overlay",
 * kpi-card, app-navigation "The thumbnail draws rows") and design.md only. Real backend and built app; dashboards are seeded through
 * the API (POST, then PUT .../layout). Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Lay = { col: number; row: number; w: number; h: number };
type Box = { id: string; x: number; y: number; w: number; h: number };
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-widget-rows-canvas-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-widget-rows-canvas-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

/* ---- fixtures: the crm-overview widgets (leads-total KPI 3x2 and leads-per-month line 9x4 at row 0, leads-by-stage bar 6x3 and recent-leads table 6x4 at row 4) ---- */
const W = D.widgets as Any[];
const [KPI0, LINE0, BAR0, TABLE0] = W;
const L = (col: number, row: number, w: number, h: number): Lay => ({ col, row, w, h });
const kpi = (id: string, l: Lay, o: { series?: boolean; variant?: string } = {}) => ({
  ...KPI0,
  id,
  props: { title: id, ...(o.variant ? { variant: o.variant } : {}) },
  layout: l,
  // a KpiCard may have one time dimension with a bucket: its series
  query: o.series ? { ...LINE0.query } : { ...KPI0.query },
});
const line = (id: string, l: Lay) => ({ ...LINE0, id, props: { ...LINE0.props, title: id }, layout: l });
const bar = (id: string, l: Lay) => ({ ...BAR0, id, props: { ...BAR0.props, title: id }, layout: l });
const table = (id: string, l: Lay) => ({ ...TABLE0, id, props: { ...TABLE0.props, title: id }, layout: l });
const FILTER = (id: string, targets: string[]) => ({
  id, component: "Filter", props: { label: "Stage", control: "select", targets }, confidence: 0.9, layout: L(0, 0, 3, 1),
  query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 },
});

let n = 0;
const seed = async (widgets: Any[]) => {
  const title = `Rows UI ${++n} ${Date.now() % 100000}`;
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(201);
  return { id: r.body.id as string, title };
};
const latest = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const layouts = (d: Any) => Object.fromEntries(d.dashboard.widgets.map((w: Any) => [w.id, w.layout]));
const putLayout = async (id: string, layout: Record<string, Lay>) => {
  const d = await latest(id);
  const r = await s.api("PUT", `/api/v1/dashboards/${id}/layout`, { baseVersion: d.version, layoutRevision: d.layoutRevision, layout });
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
};
const FOUR_KPI = (series = false) => [kpi("k1", L(0, 0, 3, 2), { series }), kpi("k2", L(3, 0, 3, 2), { series }), kpi("k3", L(6, 0, 3, 2), { series }), kpi("k4", L(9, 0, 3, 2), { series })];

/* ---- the browser ---- */
type O = { width?: number; height?: number; canvas?: number; dark?: boolean; collapse?: boolean; init?: string };
async function canvasW(page: Any): Promise<number> {
  return (await page.locator(".canvas").boundingBox()).width;
}
/** Opens a dashboard; `canvas` sets the viewport so that `.canvas` is that wide (the viewport is corrected until it is). */
async function open(id: string, o: O = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: o.height ?? 1200 }, colorScheme: o.dark ? "dark" : "light" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.init) await page.addInitScript(o.init);
  const writes: string[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET" && !r.url().endsWith("/run")) writes.push(`${r.method()} ${r.url()}`);
  });
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
  await page.locator("section.widget[data-widget-id]").first().waitFor();
  if (o.collapse) await page.getByRole("complementary", { name: "Ask AI" }).getByRole("button", { name: "Collapse Ask AI" }).click();
  if (o.canvas) {
    let v = o.width ?? (o.canvas >= 640 ? o.canvas + 388 : o.canvas + 48);
    for (let i = 0; i < 6; i++) {
      await page.setViewportSize({ width: v, height: o.height ?? 1200 });
      await page.waitForTimeout(250);
      const diff = o.canvas - (await canvasW(page));
      if (Math.abs(diff) < 0.5) break;
      v += Math.round(diff);
    }
  }
  await settle(page);
  return { context, page, writes };
}
const settle = async (page: Any, ms = 900) => {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(ms);
};
const boxes = (page: Any): Promise<Box[]> =>
  page.evaluate(() => {
    const c = document.querySelector(".canvas")!.getBoundingClientRect();
    return [...document.querySelectorAll("section.widget[data-widget-id]")].map((e) => {
      const r = e.getBoundingClientRect();
      return { id: (e as HTMLElement).dataset.widgetId!, x: r.x - c.x, y: r.y - c.y, w: r.width, h: r.height };
    });
  });
/** The drawn lines: the boxes grouped by their top, in DOM order inside a line. */
const linesOf = (bs: Box[]): Box[][] => {
  const out: Box[][] = [];
  for (const b of bs) {
    const l = out.find((x) => Math.abs(x[0]!.y - b.y) < 2);
    if (l) l.push(b);
    else out.push([b]);
  }
  return out.sort((a, b) => a[0]!.y - b[0]!.y);
};
const ids = (bs: Box[]) => bs.map((b) => b.id);
const near = (a: number, b: number, tol = 1.5) => Math.abs(a - b) <= tol;
const GUT = 16;
/** Expected widths of a line of widgets with twelfths `ws` filling `cw` px. */
const widthsFor = (ws: number[], cw: number) => ws.map((w) => ((cw - GUT * (ws.length - 1)) * w) / ws.reduce((a, b) => a + b, 0));
const unit = (h: number) => h * 72 + (h - 1) * 16;
function expectLine(line: Box[], ws: number[], h: number, cw: number, what: string) {
  const want = widthsFor(ws, cw);
  expect(line.length, `${what}: ${JSON.stringify(line)}`).toBe(ws.length);
  line.forEach((b, i) => {
    expect(near(b.w, want[i]!, 2), `${what}: width ${i} is ${b.w}, wanted ${want[i]} (canvas ${cw})`).toBe(true);
    expect(near(b.h, h, 0.6), `${what}: height ${i} is ${b.h}, wanted ${h}`).toBe(true);
  });
  expect(near(line[0]!.x, 0, 1), `${what}: starts at the left edge`).toBe(true);
  expect(near(line[line.length - 1]!.x + line[line.length - 1]!.w, cw, 1.5), `${what}: fills the canvas`).toBe(true);
}

describe("canvas Grid placement: the crm-overview fixture (model-sized rows) is read as rows", () => {
  it("1040 px: [3, 9] 336 px high, [6, 6] 424 px high, DOM order is the reading order, and reading stores nothing", async () => {
    const { id } = await seed(W);
    const before = await latest(id);
    const { page, context, writes } = await open(id, { canvas: 1040 });
    const cw = await canvasW(page);
    expect(near(cw, 1040, 1)).toBe(true);
    const bs = await boxes(page);
    expect(ids(bs)).toEqual(["leads-total", "leads-per-month", "leads-by-stage", "recent-leads"]);
    const ls = linesOf(bs);
    expect(ls.length).toBe(2);
    expectLine(ls[0]!, [3, 9], 336, cw, "line 1");
    expectLine(ls[1]!, [6, 6], 424, cw, "line 2");
    expect(near(ls[1]![0]!.y - (ls[0]![0]!.y + 336), GUT, 1), "a gutter between lines").toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(writes, "no write is sent by reading").toEqual([]);
    const after = await latest(id);
    expect(after.dashboard).toEqual(before.dashboard);
    expect(after.version).toBe(before.version);
    expect(after.layoutRevision).toBe(before.layoutRevision);
    expect(layouts(after)["leads-per-month"]).toEqual(L(3, 0, 9, 4)); // as stored by the fixture, never rewritten
    await context.close();
  });

  it("800 px: Leads total and Leads per month share the first line at equal widths, both 336 px high, then the second row in one line; 400 px: every section its own line, same order", async () => {
    const { id } = await seed(W);
    const a = await open(id, { canvas: 800 });
    const cw = await canvasW(a.page);
    const bs = await boxes(a.page);
    expect(ids(bs)).toEqual(["leads-total", "leads-per-month", "leads-by-stage", "recent-leads"]);
    const ls = linesOf(bs);
    expect(ls.length, JSON.stringify(ls)).toBe(2);
    expectLine(ls[0]!, [6, 6], 336, cw, "first line, equal widths");
    expectLine(ls[1]!, [6, 6], 424, cw, "second row");
    await a.context.close();
    const b = await open(id, { canvas: 400 });
    const cw4 = await canvasW(b.page);
    const bs4 = await boxes(b.page);
    expect(ids(bs4)).toEqual(["leads-total", "leads-per-month", "leads-by-stage", "recent-leads"]);
    const l4 = linesOf(bs4);
    expect(l4.length).toBe(4);
    expectLine(l4[0]!, [12], 160, cw4, "KPI alone");
    expectLine(l4[1]!, [12], 336, cw4, "chart alone");
    expectLine(l4[2]!, [12], 424, cw4, "bar alone");
    expectLine(l4[3]!, [12], 424, cw4, "table alone");
    expect(await b.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await b.context.close();
  });

  it("an old-style dashboard (model sizes, gaps, five in a row) is drawn in default sizes and reading stores nothing (item 18)", async () => {
    // KPI w5 h2 beside a chart w7 h3 at row 0; a KPI row at 5 (five cards on row 5: 2+2+2+3+3); a table at row 9 (gap rows 3-4, 7-8)
    const ws = [
      kpi("a", L(0, 0, 5, 2)), line("b", L(5, 0, 7, 3)),
      kpi("c1", L(0, 5, 2, 2)), kpi("c2", L(2, 5, 2, 2)), kpi("c3", L(4, 5, 2, 2)), kpi("c4", L(6, 5, 3, 2)), kpi("c5", L(9, 5, 3, 2)),
      table("t", L(0, 9, 12, 5)),
    ];
    const { id } = await seed(ws);
    const before = await latest(id);
    const { page, context, writes } = await open(id, { canvas: 1040 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length, JSON.stringify(ls)).toBe(4);
    expectLine(ls[0]!, [3, 9], 336, cw, "model-sized row: default [3, 9], 4 rows");
    expectLine(ls[1]!, [4, 4, 4], 160, cw, "five KPI cards: 3 ...");
    expectLine(ls[2]!, [6, 6], 160, cw, "... and 2");
    expectLine(ls[3]!, [12], 424, cw, "table row: 5 rows, nothing between the rows");
    expect(ids(ls.flat())).toEqual(["a", "b", "c1", "c2", "c3", "c4", "c5", "t"]);
    // no gap rows: line tops follow one another with one gutter
    for (let i = 1; i < ls.length; i++) expect(near(ls[i]![0]!.y - (ls[i - 1]![0]!.y + ls[i - 1]![0]!.h), GUT, 1), `gutter before line ${i}`).toBe(true);
    expect(writes).toEqual([]);
    expect((await latest(id)).dashboard).toEqual(before.dashboard);
    await context.close();
  });

  it("breakpoints by canvas width: four KPI cards are one line at 1040 and 880, every widget its own line at 500", async () => {
    const { id } = await seed(FOUR_KPI());
    for (const [c, nLines] of [[1040, 1], [880, 1], [500, 4]] as const) {
      const { page, context } = await open(id, { canvas: c });
      const cw = await canvasW(page);
      const ls = linesOf(await boxes(page));
      expect(ls.length, `canvas ${c}: ${JSON.stringify(ls)}`).toBe(nLines);
      if (nLines === 1) expectLine(ls[0]!, [3, 3, 3, 3], 160, cw, `canvas ${c}`);
      else ls.forEach((l, i) => expectLine(l, [12], 160, cw, `canvas ${c} line ${i}`));
      await context.close();
    }
  });

  it("a 6x4 chart is 336 px high at canvas 1040 (one line), 610 (two lines) and 500 (one column), and its content does not make it taller", async () => {
    // a bar chart with up to 50 categories (names) beside a line chart: the content is as tall as the data wants
    const tall = { ...bar("b1", L(0, 0, 6, 4)), query: { ...BAR0.query, dimensions: [{ field: "name", alias: "stage" }], limit: 50 } };
    const { id } = await seed([tall, line("l1", L(6, 0, 6, 4))]);
    for (const [c, nLines] of [[1040, 1], [610, 2], [500, 2]] as const) {
      const { page, context } = await open(id, { canvas: c });
      const bs = await boxes(page);
      const ls = linesOf(bs);
      expect(ls.length, `canvas ${c}: ${JSON.stringify(bs)}`).toBe(nLines);
      for (const b of bs) expect(near(b.h, 336, 0.6), `canvas ${c}: ${b.id} is ${b.h} px high`).toBe(true);
      await context.close();
    }
  });
});

describe("layout-rules: lines at a narrow width, as drawn", () => {
  it("908 px: four KPI cards are one line of 215 px each", async () => {
    const { id } = await seed(FOUR_KPI());
    const { page, context } = await open(id, { canvas: 908 });
    const bs = await boxes(page);
    expect(linesOf(bs).length).toBe(1);
    for (const b of bs) expect(near(b.w, 215, 1), `${b.w}`).toBe(true);
    await context.close();
  });

  it("the chat-open window of 1280 px has a canvas of 892 px (1280 - 340 - 48) and four KPI cards of 211 px", async () => {
    const { id } = await seed(FOUR_KPI());
    const { page, context } = await open(id, { width: 1280 });
    expect(Math.round(await canvasW(page))).toBe(892);
    const bs = await boxes(page);
    expect(bs.length).toBe(4);
    for (const b of bs) expect(near(b.w, 211, 1), `${b.w}`).toBe(true);
    await context.close();
  });

  it("760 px: two lines of two cards, each line filling the width, 160 px high", async () => {
    const { id } = await seed(FOUR_KPI());
    const { page, context } = await open(id, { canvas: 760 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length).toBe(2);
    ls.forEach((l, i) => expectLine(l, [6, 6], 160, cw, `line ${i}`));
    expect(ids(ls.flat())).toEqual(["k1", "k2", "k3", "k4"]);
    await context.close();
  });

  it("600 px: a KPI card and two charts [3, 5, 4] are two lines (KPI + first chart, then the second chart alone filling the width), 4 rows high", async () => {
    const { id } = await seed([kpi("k", L(0, 0, 3, 4)), bar("b1", L(3, 0, 5, 4)), line("l1", L(8, 0, 4, 4))]);
    const { page, context } = await open(id, { canvas: 600 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length, JSON.stringify(ls)).toBe(2);
    expectLine(ls[0]!, [3, 5], 336, cw, "line 1");
    expectLine(ls[1]!, [12], 336, cw, "line 2");
    await context.close();
  });

  it("600 px: two KPI cards and a chart are two lines, the KPI line 160 px and the chart keeps the row's 336 px", async () => {
    const { id } = await seed([kpi("k1", L(0, 0, 3, 4)), kpi("k2", L(3, 0, 3, 4)), bar("b1", L(6, 0, 6, 4))]);
    const { page, context } = await open(id, { canvas: 600 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length, JSON.stringify(ls)).toBe(2);
    expectLine(ls[0]!, [6, 6], 160, cw, "KPI line");
    expectLine(ls[1]!, [12], 336, cw, "chart line");
    await context.close();
  });

  it("500 px: every widget is a line of its own, in the reading order; a KPI-only line is 160 px, a chart line 336 px", async () => {
    const { id } = await seed([kpi("k1", L(0, 0, 3, 4)), kpi("k2", L(3, 0, 3, 4)), bar("b1", L(6, 0, 6, 4))]);
    const { page, context } = await open(id, { canvas: 500 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length).toBe(3);
    expectLine(ls[0]!, [12], 160, cw, "k1");
    expectLine(ls[1]!, [12], 160, cw, "k2");
    expectLine(ls[2]!, [12], 336, cw, "b1");
    expect(ids(ls.flat())).toEqual(["k1", "k2", "b1"]);
    await context.close();
  });

  it("the lines are a drawing only: the stored layout is the same at 1040 and at 500 and after both", async () => {
    const { id } = await seed(FOUR_KPI());
    const before = await latest(id);
    for (const c of [1040, 500]) {
      const { context, writes } = await open(id, { canvas: c });
      expect(writes).toEqual([]);
      await context.close();
    }
    const after = await latest(id);
    expect(after.dashboard).toEqual(before.dashboard);
    expect(after.version).toBe(before.version);
  });
});

describe("Default sizes: shares and heights drawn for a stored layout not in row form", () => {
  it("KPI card 3x2 with a line chart 9x3: drawn [3, 9] 4 rows high (not 3)", async () => {
    const { id } = await seed([kpi("k", L(0, 0, 3, 2)), line("l", L(3, 0, 9, 3))]);
    const { page, context } = await open(id, { canvas: 1040 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length).toBe(1);
    expectLine(ls[0]!, [3, 9], unit(4), cw, "model-sized row");
    await context.close();
  });

  it("a row in row form keeps its widths and height (8 + 4, 5 rows high)", async () => {
    const { id } = await seed([bar("b", L(0, 0, 8, 5)), line("l", L(8, 0, 4, 5))]);
    const { page, context } = await open(id, { canvas: 1040 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expectLine(ls[0]!, [8, 4], unit(5), cw, "row as stored");
    await context.close();
  });

  it("a KPI card with two charts: [3, 5, 4] widths and a table row 5 rows high", async () => {
    const { id } = await seed([kpi("k", L(0, 0, 3, 2)), bar("b", L(3, 0, 5, 3)), line("l", L(8, 0, 4, 3)), table("t", L(0, 3, 6, 4)), bar("b2", L(6, 3, 6, 3))]);
    const { page, context } = await open(id, { canvas: 1040 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length).toBe(2);
    expectLine(ls[0]!, [3, 5, 4], 336, cw, "KPI + 2 charts");
    expectLine(ls[1]!, [6, 6], 424, cw, "a chart and a table");
    await context.close();
  });
});

describe("widget-inspector and chat-panel: the rows follow the canvas width, not the viewport", () => {
  const open1 = async (page: Any, title: string) => {
    await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
    const insp = page.getByRole("complementary", { name: title });
    await insp.waitFor();
    await settle(page, 1000);
    return insp;
  };

  it("1440 with the panel open and the inspector open: the canvas is 652 px, four KPI cards are two lines of two, no horizontal scroll", async () => {
    const { id } = await seed(FOUR_KPI());
    const { page, context } = await open(id, { width: 1440 });
    expect(linesOf(await boxes(page)).length, "closed: one line").toBe(1);
    await open1(page, "k1");
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length, `canvas ${cw}: ${JSON.stringify(ls)}`).toBe(2);
    ls.forEach((l, i) => expectLine(l, [6, 6], 160, cw, `line ${i}`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no horizontal scroll").toBe(true);
    expect(Math.round(cw), `canvas ${cw}`).toBe(652);
    await context.close();
  });

  it("1280 with the panel open: the inspector floats over the canvas, which keeps its width and its lines", async () => {
    const { id } = await seed(FOUR_KPI());
    const { page, context } = await open(id, { width: 1280 });
    const c0 = await canvasW(page);
    const l0 = (await boxes(page)).map((b) => [b.x, b.y, b.w, b.h].map(Math.round));
    const insp = await open1(page, "k1");
    expect(await canvasW(page)).toBe(c0);
    expect((await boxes(page)).map((b) => [b.x, b.y, b.w, b.h].map(Math.round))).toEqual(l0);
    const ib = await insp.boundingBox();
    const cb = await page.locator(".canvas").boundingBox();
    expect(ib.x, "overlays the canvas").toBeLessThan(cb.x + cb.width - 100);
    await context.close();
  });

  // canvas-wide-screens
  it("a row [8, 4] of charts on 652 px is drawn equally and stores nothing; wide enough it is 8 to 4 again", async () => {
    const { id } = await seed([line("a", L(0, 0, 8, 4)), bar("b", L(8, 0, 4, 4))]);
    const { page, context, writes } = await open(id, { canvas: 652 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length, JSON.stringify(ls)).toBe(1);
    expectLine(ls[0]!, [6, 6], 336, cw, "equal");
    await page.setViewportSize({ width: 1440, height: 1200 });
    await settle(page);
    expectLine(linesOf(await boxes(page))[0]!, [8, 4], 336, await canvasW(page), "proportions");
    expect(writes).toEqual([]);
    expect(layouts(await latest(id)).a).toEqual(L(0, 0, 8, 4));
    await context.close();
  });

  for (const [width, canvas] of [[1440, 1052], [1920, 1532], [3440, 1872]] as const)
    it(`window ${width}, panel open: the canvas is ${canvas} px and starts next to the chat`, async () => {
      const { id } = await seed(FOUR_KPI());
      const { page, context } = await open(id, { width });
      const b = await page.locator(".canvas").boundingBox();
      expect(Math.round(b.width)).toBe(canvas);
      expect(Math.round(b.x), "left: the panel (340) and the page padding (24)").toBe(364);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await context.close();
    });

  it("3440: the inspector covers free room only; no widget moves or shrinks, and the panel stays open", async () => {
    const { id } = await seed(FOUR_KPI());
    const { page, context } = await open(id, { width: 3440 });
    const before = (await boxes(page)).map((b) => [b.x, b.y, b.w, b.h].map(Math.round));
    const insp = await open1(page, "k1");
    expect((await boxes(page)).map((b) => [b.x, b.y, b.w, b.h].map(Math.round))).toEqual(before);
    const cb = await page.locator(".canvas").boundingBox();
    expect((await insp.boundingBox()).x, "beside, not over").toBeGreaterThanOrEqual(cb.x + cb.width - 1);
    await expect.poll(() => page.getByRole("textbox", { name: "Message to Ask AI" }).isVisible()).toBe(true);
    await context.close();
  });

  const EDGE: [number, boolean, boolean][] = [
    [1388, false, true], // panel open
    [1387, false, false],
    [1096, true, true], // panel collapsed
    [1095, true, false],
  ];
  for (const [width, collapse, beside] of EDGE)
    it(`window ${width}${collapse ? " with the panel collapsed" : " with the panel open"}: the inspector ${beside ? "sits beside the canvas (canvas keeps 600 px or more)" : "floats"}`, async () => {
      const { id } = await seed(FOUR_KPI());
      const { page, context } = await open(id, { width, collapse });
      const c0 = await canvasW(page);
      const insp = await open1(page, "k1");
      const c1 = await canvasW(page);
      const ib = await insp.boundingBox();
      const cb = await page.locator(".canvas").boundingBox();
      if (beside) {
        expect(c1, `canvas ${c0} -> ${c1}`).toBeGreaterThanOrEqual(600);
        expect(near(c1, c0 - 400, 1.5), `canvas ${c0} -> ${c1}`).toBe(true);
        expect(ib.x, "beside, not over").toBeGreaterThanOrEqual(cb.x + cb.width - 1);
      } else {
        expect(c1, `canvas ${c0} -> ${c1}`).toBe(c0);
        expect(ib.x, "over the canvas").toBeLessThan(cb.x + cb.width - 50);
      }
      await context.close();
    });

  it("the selected widget is scrolled into view once the rows have settled beside the inspector", async () => {
    // closed at 1440 the chart is in view (a 720 px window); with the inspector the four KPI cards take two lines and push it below the fold
    const { id } = await seed([...FOUR_KPI(), bar("chart", L(0, 2, 12, 4)), table("tbl", L(0, 6, 12, 5))]);
    const { page, context } = await open(id, { width: 1440, height: 720 });
    const vis = async () => {
      const b = await page.locator('section.widget[data-widget-id="chart"]').boundingBox();
      return { top: b.y, bottom: b.y + b.height };
    };
    const v0 = await vis();
    expect(v0.bottom, `before: ${JSON.stringify(v0)}`).toBeLessThanOrEqual(720);
    await open1(page, "chart");
    const v1 = await vis();
    expect(v1.top, JSON.stringify(v1)).toBeGreaterThanOrEqual(-1);
    expect(v1.bottom, JSON.stringify(v1)).toBeLessThanOrEqual(721);
    await context.close();
  });
});

describe("kpi-card: the drawn variant follows the height", () => {
  const cls = (page: Any, id: string): Promise<string> => page.locator(`section.widget[data-widget-id="${id}"] .pl-kpi`).first().getAttribute("class");
  const spark = (page: Any, id: string) =>
    page.evaluate((i: string) => {
      const card = document.querySelector(`section.widget[data-widget-id="${i}"]`)!.getBoundingClientRect();
      const sv = document.querySelector(`section.widget[data-widget-id="${i}"] .pl-spark svg`);
      if (!sv) return null;
      const r = sv.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? { x: r.x - card.x, y: r.y - card.y, w: r.width, h: r.height, cw: card.width, ch: card.height } : null;
    }, id);

  it("inline at 2 rows: with a series and a card 248 px wide the Sparkline is inside the 160 px card, at the right of the value", async () => {
    const { id } = await seed(FOUR_KPI(true));
    const { page, context } = await open(id, { canvas: 1040 });
    await page.locator('section.widget[data-widget-id="k1"] .pl-spark svg').waitFor({ timeout: 8000 });
    const b = (await boxes(page))[0]!;
    expect(near(b.h, 160, 0.6)).toBe(true);
    expect(b.w).toBeGreaterThanOrEqual(240);
    expect(await cls(page, "k1")).toMatch(/inline/);
    const sp = await spark(page, "k1");
    expect(sp, "a Sparkline is drawn").not.toBeNull();
    expect(sp.x + sp.w).toBeLessThanOrEqual(sp.cw + 0.5);
    expect(sp.y).toBeGreaterThanOrEqual(-0.5);
    expect(sp.y + sp.h).toBeLessThanOrEqual(160.5);
    const valueBox = await page.locator('section.widget[data-widget-id="k1"] .pl-kpi__value').first().boundingBox();
    const cardBox = await page.locator('section.widget[data-widget-id="k1"]').boundingBox();
    expect(sp.x + cardBox.x, "at the right of the value text").toBeGreaterThan(valueBox.x + 20);
    await context.close();
  });

  it("inline at 2 rows: a card 336 px wide with a series shows the Sparkline", async () => {
    const { id } = await seed([kpi("w1", L(0, 0, 4, 2), { series: true }), kpi("w2", L(4, 0, 4, 2), { series: true }), kpi("w3", L(8, 0, 4, 2), { series: true })]);
    const { page, context } = await open(id, { canvas: 1040 });
    await page.locator('section.widget[data-widget-id="w1"] .pl-spark svg').waitFor({ timeout: 8000 });
    const sp = await spark(page, "w1");
    expect(sp.y + sp.h).toBeLessThanOrEqual(160.5);
    await context.close();
  });

  it("inline at 2 rows and a card 220 px wide: no Sparkline", async () => {
    const { id } = await seed(FOUR_KPI(true));
    const { page, context } = await open(id, { canvas: 928 });
    await settle(page, 1500);
    const b = (await boxes(page))[0]!;
    expect(near(b.w, 220, 1), `${b.w}`).toBe(true);
    expect(await spark(page, "k1")).toBeNull();
    expect(await page.locator('section.widget[data-widget-id="k1"] .pl-kpi__value').first().isVisible()).toBe(true);
    await context.close();
  });

  it("inline at 2 rows, wide, but with no series: no Sparkline", async () => {
    const { id } = await seed(FOUR_KPI(false));
    const { page, context } = await open(id, { canvas: 1040 });
    await settle(page, 1500);
    expect(await spark(page, "k1")).toBeNull();
    await context.close();
  });

  it("3 rows or more: the default variant, the Sparkline takes the height left; a KPI card as high as the chart beside it (4 rows) is 336 px", async () => {
    const { id } = await seed([kpi("k3", L(0, 0, 3, 4), { series: true }), line("l", L(3, 0, 9, 4)), kpi("m1", L(0, 4, 4, 3), { series: true }), kpi("m2", L(4, 4, 4, 3)), kpi("m3", L(8, 4, 4, 3))]);
    const { page, context } = await open(id, { canvas: 1040 });
    await page.locator('section.widget[data-widget-id="k3"] .pl-spark svg').waitFor({ timeout: 8000 });
    const bs = await boxes(page);
    expect(near(bs.find((b) => b.id === "k3")!.h, 336, 0.6)).toBe(true);
    expect(near(bs.find((b) => b.id === "m1")!.h, unit(3), 0.6)).toBe(true);
    expect(await cls(page, "k3")).toMatch(/default/);
    expect(await cls(page, "m1")).toMatch(/default/);
    const sp = await spark(page, "k3");
    expect(sp, "Sparkline of the 336 px card").not.toBeNull();
    expect(sp.h, `Sparkline height ${sp.h}`).toBeGreaterThan(120);
    expect(sp.y + sp.h).toBeLessThanOrEqual(336.5);
    await context.close();
  });

  it("props.variant compact stays compact at 2 rows and at 4 rows", async () => {
    const { id } = await seed([kpi("c2", L(0, 0, 3, 4), { variant: "compact" }), line("l", L(3, 0, 9, 4)), kpi("c1", L(0, 4, 6, 2), { variant: "compact" }), kpi("c3", L(6, 4, 6, 2), { variant: "compact", series: true })]);
    const { page, context } = await open(id, { canvas: 1040 });
    for (const k of ["c1", "c2", "c3"]) {
      const c = await cls(page, k);
      expect(c, `${k}: ${c}`).toMatch(/compact/);
      expect(c, `${k}: ${c}`).not.toMatch(/inline|default/);
    }
    await context.close();
  });
});

describe("app-navigation: the thumbnail draws rows", () => {
  type Cell = { x: number; y: number; w: number; h: number };
  async function thumbRows(title: string): Promise<Cell[][]> {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
    const li = page.locator("li").filter({ has: page.getByRole("link", { name: title, exact: true }) }).first();
    await li.locator("rect.pl-thumb__cell").first().waitFor();
    await settle(page, 400);
    const cells: Cell[] = await li.evaluate((el: HTMLElement) =>
      [...el.querySelectorAll("rect.pl-thumb__cell")].map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }),
    );
    await context.close();
    const rows: Cell[][] = [];
    for (const c of cells) {
      const r = rows.find((x) => Math.abs(x[0]!.y - c.y) < 1.5);
      if (r) r.push(c);
      else rows.push([c]);
    }
    return rows.sort((a, b) => a[0]!.y - b[0]!.y).map((r) => r.sort((a, b) => a.x - b.x));
  }
  /** Fractions of a thumbnail row's cells (widths over the sum). */
  const fr = (r: { w: number }[]) => r.map((c) => c.w / r.reduce((a, b) => a + b.w, 0));

  it("a row the model sized (KPI h2 beside a line h3) is one row of two cells at 3 to 9, as high as the four-row chart row under it", async () => {
    const { title } = await seed([kpi("k", L(0, 0, 3, 2)), line("l", L(3, 0, 9, 3)), bar("b", L(0, 3, 12, 4)), table("t", L(0, 7, 12, 5))]);
    const rows = await thumbRows(title);
    expect(rows.length, JSON.stringify(rows)).toBe(3);
    expect(rows[0]!.length).toBe(2);
    expect(near(fr(rows[0]!)[0]!, 0.25, 0.02), JSON.stringify(fr(rows[0]!))).toBe(true);
    expect(near(rows[0]![0]!.h, rows[0]![1]!.h, 0.5), "both cells as high").toBe(true);
    expect(near(rows[0]![0]!.h / rows[1]![0]!.h, 1, 0.03), `row 1 ${rows[0]![0]!.h} vs the 4-row chart row ${rows[1]![0]!.h}`).toBe(true);
    expect(near(rows[2]![0]!.h / rows[1]![0]!.h / (424 / 336), 1, 0.05), "a table row is 5 rows").toBe(true);
    expect(rows[1]!.length).toBe(1);
  });

  it("the crm-overview thumbnail has the rows and proportions of the canvas at 1040 px", async () => {
    const { id, title } = await seed(W);
    const rows = await thumbRows(title);
    const { page, context } = await open(id, { canvas: 1040 });
    const ls = linesOf(await boxes(page));
    await context.close();
    expect(rows.length).toBe(ls.length);
    rows.forEach((r, i) => {
      expect(r.length, `row ${i}`).toBe(ls[i]!.length);
      const want = ls[i]!.map((b) => b.w / ls[i]!.reduce((a, c) => a + c.w, 0));
      fr(r).forEach((f, j) => expect(near(f, want[j]!, 0.03), `row ${i} cell ${j}: ${f} vs ${want[j]}`).toBe(true));
    });
    expect(near(rows[1]![0]!.h / rows[0]![0]!.h / (424 / 336), 1, 0.04), `${rows[1]![0]!.h / rows[0]![0]!.h}`).toBe(true);
  });

  it("after the layout is saved by PUT .../layout the thumbnail follows, and so does the canvas", async () => {
    const { id, title } = await seed(W);
    expect((await thumbRows(title)).map((r) => r.length)).toEqual([2, 2]);
    await putLayout(id, {
      "leads-total": L(0, 0, 4, 3), "leads-per-month": L(4, 0, 8, 3),
      "leads-by-stage": L(0, 3, 12, 6), "recent-leads": L(0, 9, 12, 5),
    });
    const rows = await thumbRows(title);
    expect(rows.map((r) => r.length), JSON.stringify(rows)).toEqual([2, 1, 1]);
    expect(near(fr(rows[0]!)[0]!, 1 / 3, 0.03), JSON.stringify(fr(rows[0]!))).toBe(true);
    expect(near(rows[1]![0]!.h / rows[0]![0]!.h / (unit(6) / unit(3)), 1, 0.05), `6 rows vs 3 rows: ${JSON.stringify(rows)}`).toBe(true);
    expect(near(rows[2]![0]!.h / rows[0]![0]!.h / (unit(5) / unit(3)), 1, 0.05), `5 rows vs 3 rows: ${JSON.stringify(rows)}`).toBe(true);
    const { page, context } = await open(id, { canvas: 1040 });
    const cw = await canvasW(page);
    const ls = linesOf(await boxes(page));
    expect(ls.length).toBe(3);
    expectLine(ls[0]!, [4, 8], unit(3), cw, "saved row 1");
    expectLine(ls[1]!, [12], unit(6), cw, "saved row 2");
    expectLine(ls[2]!, [12], unit(5), cw, "saved row 3");
    await context.close();
  });
});

describe("both themes: no horizontal scroll, no overflow", () => {
  for (const dark of [false, true])
    for (const c of [1040, 500])
      it(`${dark ? "dark" : "light"}, canvas ${c} px`, async () => {
        const { id } = await seed([...FOUR_KPI(true), line("l", L(0, 2, 6, 4)), table("t", L(6, 2, 6, 5))]);
        const { page, context } = await open(id, { canvas: c, dark });
        await settle(page, 1200);
        const r = await page.evaluate(() => {
          const cv = document.querySelector(".canvas")!.getBoundingClientRect();
          const out: string[] = [];
          for (const e of document.querySelectorAll("section.widget[data-widget-id]")) {
            const b = e.getBoundingClientRect();
            if (b.left < cv.left - 1 || b.right > cv.right + 1) out.push(`${(e as HTMLElement).dataset.widgetId} leaves the canvas`);
            for (const sh of e.querySelectorAll(".pl-shell")) if (sh.scrollWidth > sh.clientWidth + 1) out.push(`${(e as HTMLElement).dataset.widgetId} shell scrolls sideways`);
          }
          const bg = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number);
          return { scroll: document.documentElement.scrollWidth - window.innerWidth, out, lum: (bg[0]! + bg[1]! + bg[2]!) / 3 };
        });
        expect(r.scroll, "horizontal scroll").toBeLessThanOrEqual(0);
        expect(r.out).toEqual([]);
        if (dark) expect(r.lum, "dark page").toBeLessThan(100);
        else expect(r.lum, "light page").toBeGreaterThan(150);
        const ls = linesOf(await boxes(page));
        for (const l of ls) for (const b of l) expect(b.h === 160 || near(b.h, 336, 0.6) || near(b.h, 424, 0.6) || near(b.h, 160, 0.6), `${b.id} ${b.h}`).toBe(true);
        await context.close();
      });
});

describe("no flash and no jump", () => {
  const SAMPLER = `
    window.__frames = [];
    const sample = () => {
      const cv = document.querySelector(".canvas");
      const ws = [...document.querySelectorAll("section.widget[data-widget-id]")].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.widgetId, Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; });
      if (ws.length) window.__frames.push({ c: cv ? Math.round(cv.getBoundingClientRect().width * 10) / 10 : 0, ws });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);`;

  it("the widget boxes are the same from the first frame they appear to the settled page", async () => {
    const { id } = await seed(W);
    const { page, context } = await open(id, { width: 1440, init: SAMPLER });
    await settle(page, 2500);
    const frames: { c: number; ws: [string, number, number, number, number][] }[] = await page.evaluate(() => (window as Any).__frames);
    expect(frames.length).toBeGreaterThan(5);
    const last = frames[frames.length - 1]!;
    const first = frames.findIndex((f) => f.ws.length === last.ws.length);
    const bad = frames.slice(first).filter((f) => JSON.stringify(f) !== JSON.stringify(last));
    expect(bad.length, `${bad.length} of ${frames.length - first} frames differ from the settled one; first: ${JSON.stringify(bad[0])} vs ${JSON.stringify(last)}`).toBe(0);
    await context.close();
  });

  it("a window resize does not change a height or the order; heights and tops stay while only widths change", async () => {
    const { id } = await seed(W);
    const { page, context } = await open(id, { canvas: 1040 });
    const v0 = (await page.viewportSize()).width;
    const base = await boxes(page);
    await page.setViewportSize({ width: v0 + 60, height: 1200 });
    await settle(page, 700);
    const wider = await boxes(page);
    expect(wider.map((b) => [b.id, Math.round(b.y), Math.round(b.h)])).toEqual(base.map((b) => [b.id, Math.round(b.y), Math.round(b.h)]));
    // a trip through the narrow modes and back restores the exact boxes
    for (const v of [900, 700, 500, 1100]) {
      await page.setViewportSize({ width: v, height: 1200 });
      await page.waitForTimeout(250);
    }
    await page.setViewportSize({ width: v0, height: 1200 });
    await settle(page, 700);
    const again = await boxes(page);
    expect(again.map((b) => [b.id, Math.round(b.y), Math.round(b.h)])).toEqual(base.map((b) => [b.id, Math.round(b.y), Math.round(b.h)]));
    await context.close();
  });

  it("a filter change moves and resizes no widget (the height does not follow the data)", async () => {
    const lows = [KPI0, LINE0, BAR0, TABLE0].map((w) => ({ ...w, layout: { ...w.layout, row: w.layout.row + 1 } }));
    const { id } = await seed([FILTER("flt", ["leads-by-stage", "recent-leads"]), ...lows]);
    const { page, context } = await open(id, { canvas: 1040 });
    await settle(page, 1500);
    const before = await boxes(page);
    const fb = page.getByRole("combobox", { name: "Stage" });
    const fbox = await fb.boundingBox();
    await fb.click();
    const opt = page.getByRole("option").filter({ hasNotText: /^All$/ }).first();
    await opt.waitFor({ timeout: 5000 }).catch(async (e: Error) => {
      throw new Error(`${e.message}\nFILTER DOM: ${await page.evaluate(() => [...document.querySelectorAll("[role=menu],[role=listbox],[role=dialog],[role=group]")].map((x) => x.outerHTML.slice(0, 700)).join("\n---\n"))}`);
    });
    await opt.click();
    await settle(page, 2500);
    const after = await boxes(page);
    expect(after.map((b) => [b.id, ...[b.x, b.y, b.w, b.h].map((v) => Math.round(v * 10) / 10)])).toEqual(before.map((b) => [b.id, ...[b.x, b.y, b.w, b.h].map((v) => Math.round(v * 10) / 10)]));
    expect(fbox).toBeTruthy();
    await context.close();
  });
});
