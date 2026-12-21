import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/widget-content-fit (#1189), from its delta specs (canvas, kpi-card, data-notes, line-chart,
 * bar-chart, data-table) and the black-box tasks of tasks.md only. The built app (packages/frontend/dist) is served by the real backend;
 * Chromium comes from `A11Y_BROWSER`. Without a build or a browser the suite is skipped, and says so.
 * it.fails until widget-content-fit is merged: every behaviour the change adds or replaces. Plain `it` is behaviour that already holds.
 *
 * Numbers: the shell has a 1 px border top and bottom, so the plot of a 6 × 4 chart with two notes is 194 px (not 196), the scroll area of the 12 × 5 table 282 px (owner's decision of 21 Dec).
 *
 * Assumed:
 * - Sizes are named by height ("4 × 3" is a widget of 3 rows): the widths are 6 of 12 (or 3 of 12 for a KPI) so every row adds up to 12 with equal heights and keeps its stored sizes (layout-rules "Rows of a layout").
 * - The widget is `section.widget[data-widget-id]` (as the other canvas suites read it); its box is the box of that section.
 * - The "plot" of a LineChart is the largest `svg` in the widget; its height is the chart's height.
 * - The notes are found by their text ("... rows have no ...", "... of 0 or less", "... partial"); a KPI's line is the smallest element holding "Low confidence" and a note.
 * - "Dragging taller" and "a filter" are read from sibling widgets of the same type and data at the taller size, and from the dashboard's Filter widget.
 * - The notes are two per widget by data: a partial last month and "3 of 40 rows have no MRR, $" (LineChart); `avg` of a score with zeros and gaps,
 *   "<n> ... of 0 or less" then "<n> of 40 rows have no Score" (BarChart, KpiCard); "no Amount" and "no MRR, $" (DataTable).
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
const pages = new Map<string, Any>();

// 40 rows over Jan to Jul 2026 (the last month is partial); amount is empty in 2 rows, mrr_usd in 3, score is 0 in 8 and empty in 4
const rows: string[] = ["category,amount,mrr_usd,score,created_at"];
for (let i = 1; i <= 40; i++) {
  const month = String(1 + Math.floor((i - 1) / 6)).padStart(2, "0");
  const day = i === 40 ? "05" : "15";
  const score = i % 5 === 0 ? "0" : i % 7 === 0 ? "" : String(i);
  rows.push(`Cat${String(i).padStart(2, "0")},${i === 3 || i === 8 ? "" : i * 10},${i === 2 || i === 9 || i === 14 ? "" : i},${score},2026-${month}-${day}`);
}
const CSV = `${rows.join("\n")}\n`;

const T = {
  flt: "Category",
  line64: "Fit line 6x4",
  line61: "Fit line one note",
  bars64: "Fit bars 6x4",
  table125: "Fit table 12x5",
  kpiLow: "Fit KPI low",
  kpiPlain: "Fit KPI plain",
  line43: "Fit line h3",
  line43low: "Fit line h3 low",
  line44low: "Fit line h4 low",
  line66: "Fit line h6",
  table63low: "Fit table h3 low",
};
// [title, h]: the widgets that take part in the row checks, in DOM order 
const ROWS: [string, number][] = [
  [T.line64, 4], [T.line61, 4], [T.bars64, 4], ["Fit line 6x4 b", 4], [T.table125, 5], [T.kpiPlain, 2], ["Fit filler KPI 1", 2], [T.kpiLow, 2], ["Fit filler KPI 2", 2], ["Fit filler KPI 3", 2], ["Fit filler KPI 4", 2],
  [T.line43, 3], [T.line43low, 3], [T.line44low, 4], ["Fit line h4", 4], [T.line66, 6], ["Fit line h6 b", 6], [T.table63low, 3], ["Fit line h3 c", 3], ["Fit bars h3 low", 3], ["Fit line h3 d", 3],
];
const boxH = (h: number) => h * 72 + (h - 1) * 16;
// the notes block of the notes' own change: 8 px, the first note 28 px, each next 20 px
// with a footer the body keeps 2 (borders) + 56 (header) + 8 + 12 (the padding under the footer's content) of the box; the footer takes the rest, measured (the hint may wrap)
const BODY_LOW = 78;
const block = (n: number) => (n === 0 ? 0 : 8 + 28 + 20 * (n - 1));
const MISSING_SCORE = /rows have no Score/;
const NON_POS = /of 0 or less/;
const HINT = "Low confidence. The model was unsure about this widget. Check the query before relying on it.";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-widget-content-fit-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-widget-content-fit-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const r0 = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent("ariel_product_metrics")}`, undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
  expect(r0.status, JSON.stringify(r0.body).slice(0, 200)).toBe(201);
  const src = r0.body;
  const q = (o: Any) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
  const monthly = { dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }] };
  const byCat = { dimensions: [{ field: "category", alias: "category" }], orderBy: [{ by: "category", dir: "asc" }], limit: 50 };
  const sumMrr = q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], ...monthly });
  const tableQ = q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], ...byCat });
  const tableQ3 = q({ measures: [{ agg: "sum", field: "amount", alias: "total" }, { agg: "sum", field: "mrr_usd", alias: "mrr" }], ...byCat });
  const tableProps3 = (title: string) => ({ title, columns: [{ field: "category", label: "Category", type: "text", priority: 1 }, { field: "total", label: "Amount", type: "number", priority: 1 }, { field: "mrr", label: "MRR, $", type: "number", priority: 1 }] });
  const tableProps = (title: string) => ({ title, columns: [{ field: "category", label: "Category", type: "text", priority: 1 }, { field: "total", label: "Amount", type: "number", priority: 1 }] });
  let row = 0;
  // widgets with the same `row` form one row of the canvas (layout-rules "Rows of a layout"): the widths add up to 12 and the heights are equal, so the stored sizes are kept
  const w = (id: string, component: string, props: Any, ww: number, h: number, query: Any, o: { confidence?: number; col?: number; last?: boolean } = {}) => {
    const x = { id, component, props, confidence: o.confidence ?? 0.9, layout: { col: o.col ?? 0, row, w: ww, h }, query };
    if (o.last !== false) row += h;
    return x;
  };
  const kpiQ = (o: Any) => q({ limit: 1, ...o });
  const widgets: Any[] = [
    w("flt", "Filter", { label: "Category", control: "select", targets: ["line-64", "bars-64", "table-125"] }, 3, 1, q({ dimensions: [{ field: "category", alias: "category" }] })),
    w("line-64", "LineChart", { title: T.line64 }, 6, 4, sumMrr, { last: false }),
    w("line-61", "LineChart", { title: T.line61 }, 6, 4, q({ measures: [{ agg: "count", alias: "n" }], ...monthly }), { col: 6 }),
    w("bars-64", "BarChart", { title: T.bars64 }, 6, 4, q({ measures: [{ agg: "avg", field: "score", alias: "score" }], ...byCat }), { last: false }),
    w("line-64-b", "LineChart", { title: "Fit line 6x4 b" }, 6, 4, sumMrr, { col: 6 }),
    w("table-125", "DataTable", tableProps(T.table125), 12, 5, tableQ),
    w("kpi-plain", "KpiCard", { title: T.kpiPlain }, 6, 2, kpiQ({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }] }), { last: false }),
    w("kpi-f1", "KpiCard", { title: "Fit filler KPI 1" }, 6, 2, kpiQ({ measures: [{ agg: "count", alias: "n" }] }), { col: 6 }),
    w("kpi-low", "KpiCard", { title: T.kpiLow }, 3, 2, kpiQ({ measures: [{ agg: "avg", field: "score", alias: "score" }] }), { confidence: 0.5, last: false }),
    w("kpi-f2", "KpiCard", { title: "Fit filler KPI 2" }, 3, 2, kpiQ({ measures: [{ agg: "count", alias: "n" }] }), { col: 3, last: false }),
    w("kpi-f3", "KpiCard", { title: "Fit filler KPI 3" }, 3, 2, kpiQ({ measures: [{ agg: "count", alias: "n" }] }), { col: 6, last: false }),
    w("kpi-f4", "KpiCard", { title: "Fit filler KPI 4" }, 3, 2, kpiQ({ measures: [{ agg: "count", alias: "n" }] }), { col: 9 }),
    w("line-h3", "LineChart", { title: T.line43 }, 6, 3, sumMrr, { last: false }),
    w("line-h3-low", "LineChart", { title: T.line43low }, 6, 3, sumMrr, { confidence: 0.5, col: 6 }),
    w("line-h4-low", "LineChart", { title: T.line44low }, 6, 4, sumMrr, { confidence: 0.5, last: false }),
    w("line-h4", "LineChart", { title: "Fit line h4" }, 6, 4, sumMrr, { col: 6 }),
    w("line-h6", "LineChart", { title: T.line66 }, 6, 6, sumMrr, { last: false }),
    w("line-h6-b", "LineChart", { title: "Fit line h6 b" }, 6, 6, sumMrr, { col: 6 }),
    w("table-h3-low", "DataTable", tableProps3(T.table63low), 6, 3, tableQ3, { confidence: 0.5, last: false }),
    w("line-h3-c", "LineChart", { title: "Fit line h3 c" }, 6, 3, sumMrr, { col: 6 }),
    w("bars-h3-low", "BarChart", { title: "Fit bars h3 low" }, 6, 3, q({ measures: [{ agg: "avg", field: "score", alias: "score" }], ...byCat }), { confidence: 0.5, last: false }),
    w("line-h3-d", "LineChart", { title: "Fit line h3 d" }, 6, 3, sumMrr, { col: 6 }),
  ];
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: "Widget content fit", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  dash = r.body;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const canvasW = async (page: Any) => Math.round((await page.locator(".canvas").boundingBox()).width);
const settle = async (page: Any, ms = 1800) => {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.locator("[aria-busy=true]").first().waitFor({ state: "detached", timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(ms);
};
/** A page on the dashboard at a canvas width: 1040, 400, or 880 with the inspector of "Fit KPI low" open. Kept for the whole run. */
async function at(mode: "1040" | "880i" | "400" | "1040f" | "1040g"): Promise<Any> {
  const have = pages.get(mode);
  if (have) return have;
  const target = parseInt(mode, 10);
  const context = await browser.newContext({ viewport: { width: target >= 640 ? target + 388 : target + 48, height: 6000 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dash.id}`);
  await page.locator("section.widget[data-widget-id]").first().waitFor();
  if (mode.endsWith("i")) {
    await page.setViewportSize({ width: 1500, height: 6000 });
    await page.getByRole("button", { name: `Show query for ${T.kpiLow}`, exact: true }).click();
    await page.getByRole("complementary", { name: T.kpiLow }).waitFor({ timeout: 10_000 });
  }
  let v = (await page.viewportSize()).width;
  for (let i = 0; i < 8; i++) {
    await page.setViewportSize({ width: v, height: 6000 });
    await page.waitForTimeout(300);
    const diff = target - (await canvasW(page));
    if (Math.abs(diff) < 0.5) break;
    v += Math.round(diff);
  }
  await settle(page);
  pages.set(mode, page);
  return page;
}
afterAll(async () => {
  for (const p of pages.values()) await p.context().close();
});

const sec = (page: Any, title: string) => (title === T.flt ? page.locator('section.widget[data-widget-id="flt"]') : page.getByRole("region", { name: title, exact: true }));

type Probe = {
  box: { top: number; bottom: number; left: number; right: number; height: number; width: number };
  outside: string[];
  notes: { top: number; bottom: number; left: number; right: number; text: string; covered: boolean }[];
  svg: { height: number; width: number } | null;
  barRows: number;
  /** Height of the low-confidence footer (the box's bottom border excluded), or 0 when there is none. */
  footer: number;
  scroller: { client: number; scrollH: number; top: number; bottom: number } | null;
  clipped: string[];
  text: string;
};
/** Everything one widget shows, in page pixels, measured in the page. */
async function probe(page: Any, title: string): Promise<Probe> {
  const el = sec(page, title);
  await el.waitFor({ timeout: 20_000 });
  return el.evaluate((root: Element): Probe => {
    const rr = root.getBoundingClientRect();
    const vis = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const scrollerOf = (e: Element) => {
      const o = getComputedStyle(e).overflowY;
      return o === "auto" || o === "scroll";
    };
    const all = [root, ...root.querySelectorAll("*")];
    const insideScroller = (e: Element) => {
      for (let p = e.parentElement; p && p !== root.parentElement; p = p.parentElement) if (p !== root && scrollerOf(p)) return true;
      return false;
    };
    const outside: string[] = [];
    // text kept for assistive technology only (clipped to nothing) is not drawn
    const srOnly = (e: Element) => {
      for (let p: Element | null = e; p && p !== root; p = p.parentElement) {
        const cs = getComputedStyle(p);
        const r = p.getBoundingClientRect();
        if ((cs.clip !== "auto" && cs.clip !== "") || cs.clipPath !== "none" || ((cs.overflow === "hidden" || cs.overflow === "clip") && (r.width <= 1 || r.height <= 1))) return true;
      }
      return false;
    };
    for (const e of root.querySelectorAll("*")) {
      if (!vis(e) || srOnly(e) || e.closest("[role=tooltip]") || (e.closest("svg") && e.closest("svg") !== e) || insideScroller(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.bottom > rr.bottom + 0.5 || r.top < rr.top - 0.5 || r.right > rr.right + 0.5 || r.left < rr.left - 0.5) {
        outside.push(`${e.tagName.toLowerCase()}.${String((e as HTMLElement).className).slice(0, 40)} "${(e.textContent ?? "").trim().slice(0, 40)}" bottom ${Math.round(r.bottom - rr.bottom)}`);
      }
    }
    // "40 rows" is the table's own note
    const NOTE = /rows have no |of 0 or less|(is|are) partial|^\d[\d,]* rows$/;
    const isNote = (t: string) => NOTE.test(t.trim());
    const leafs = all.filter((e) => !e.closest("svg") && !e.closest("[role=tooltip]") && vis(e) && isNote(e.textContent ?? "") && ![...e.children].some((c) => vis(c) && isNote(c.textContent ?? "")));
    const notes = leafs.map((e) => {
      const r = e.getBoundingClientRect();
      const pts: [number, number][] = [[r.left + 1, r.top + 1], [r.right - 1, r.top + 1], [r.left + 1, r.bottom - 1], [r.right - 1, r.bottom - 1]];
      const covered = pts.some(([x, y]) => {
        const hit = document.elementFromPoint(x, y);
        // a point outside the viewport has no element: not measurable, never "covered"
        return !!hit && !e.contains(hit);
      });
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, text: (e.textContent ?? "").trim(), covered };
    }).sort((a, b) => a.top - b.top);
    let svg: Probe["svg"] = null;
    let area = 0;
    for (const e of root.querySelectorAll("svg")) {
      if (e.closest("button") || e.closest("[role=tooltip]")) continue;
      const r = e.getBoundingClientRect();
      if (r.width * r.height > area && r.width > 60 && r.height > 40) {
        area = r.width * r.height;
        svg = { height: r.height, width: r.width };
      }
    }
    let scroller: Probe["scroller"] = null;
    for (const e of all) {
      if (scrollerOf(e) && e.clientHeight > 30 && (!scroller || e.clientHeight > scroller.client)) {
        const r = e.getBoundingClientRect();
        scroller = { client: e.clientHeight, scrollH: e.scrollHeight, top: r.top, bottom: r.bottom };
      }
    }
    const clipped = all.filter((e) => !srOnly(e) && ["hidden", "clip"].includes(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map((e) => `${e.tagName.toLowerCase()}.${String((e as HTMLElement).className).slice(0, 40)} ${e.scrollHeight}>${e.clientHeight}`);
    return {
      box: { top: rr.top, bottom: rr.bottom, left: rr.left, right: rr.right, height: rr.height, width: rr.width },
      outside,
      notes,
      svg,
      barRows: root.querySelectorAll(".pl-bar-row").length,
      footer: (() => {
        const leaf = all.filter((e) => !e.closest("[role=tooltip]") && vis(e) && /Check the query before relying/.test(e.textContent ?? "") && ![...e.children].some((c) => /Check the query before relying/.test(c.textContent ?? "")))[0];
        if (!leaf) return 0;
        let best: Element = leaf;
        for (let q = leaf.parentElement; q && q !== root; q = q.parentElement) {
          const b = q.getBoundingClientRect();
          if (b.bottom >= rr.bottom - 3 && b.height < 100) best = q;
        }
        return rr.bottom - 1 - best.getBoundingClientRect().top;
      })(),
      scroller,
      clipped,
      text: ((root as HTMLElement).innerText ?? "").replace(/\s+/g, " "),
    };
  });
}

const MODES = ["1040", "880i", "400"] as const;
const state = (mode: string) => (mode === "880i" ? "880 px with the inspector open" : `${mode} px`);

describe("widget content fits its row (canvas)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const mode of MODES) {
    it(`${state(mode)}: every widget's box is h × 72 + (h − 1) × 16 high`, async () => {
      const page = await at(mode);
      for (const [title, h] of ROWS) expect(Math.round((await probe(page, title)).box.height), title).toBe(boxH(h));
    }, 120_000);

    it(`${state(mode)}: each line starts 16 px under the box above, and the boxes follow the reading order`, async () => {
      const page = await at(mode);
      const ps = [];
      for (const [title] of ROWS) ps.push({ title, ...(await probe(page, title)) });
      for (let i = 1; i < ps.length; i++) {
        const a = ps[i - 1]!, b = ps[i]!;
        if (b.box.top < a.box.top - 0.5) throw new Error(`${b.title} is above ${a.title}`);
        if (b.box.top > a.box.top + 1) expect(Math.round(b.box.top - a.box.bottom), `${a.title} -> ${b.title}`).toBeGreaterThanOrEqual(16);
      }
    }, 120_000);

    it.fails(`${state(mode)}: nothing in a widget (notes, badge, plot, rows) reaches outside its box, so none reaches into the next row`, async () => {
      const page = await at(mode);
      const bad: string[] = [];
      for (const [title] of ROWS) for (const o of (await probe(page, title)).outside) bad.push(`${title}: ${o}`);
      expect(bad).toEqual([]);
    }, 120_000);

    it.fails(`${state(mode)}: every note is whole, at least 20 px above the widget's bottom edge, and not covered`, async () => {
      const page = await at(mode);
      const bad: string[] = [];
      let seen = 0;
      for (const [title] of ROWS) {
        const p = await probe(page, title);
        for (const n of p.notes) {
          seen++;
          if (p.box.bottom - n.bottom < 20 - 0.5) bad.push(`${title}: "${n.text.slice(0, 30)}" ${Math.round(p.box.bottom - n.bottom)} px above the edge`);
          if (n.covered) bad.push(`${title}: "${n.text.slice(0, 30)}" is covered`);
          if (n.right > p.box.right + 0.5 || n.left < p.box.left - 0.5) bad.push(`${title}: "${n.text.slice(0, 30)}" leaves the box sideways`);
        }
      }
      expect(seen, "notes found").toBeGreaterThanOrEqual(10);
      expect(bad).toEqual([]);
    }, 120_000);

    it.fails(`${state(mode)}: no body clips its content: no scrollHeight above clientHeight except the table's scroll area`, async () => {
      const page = await at(mode);
      const bad: string[] = [];
      for (const [title] of ROWS) for (const c of (await probe(page, title)).clipped) bad.push(`${title}: ${c}`);
      expect(bad).toEqual([]);
    }, 120_000);
  }
});

describe("the plot gives room to the notes (line-chart, bar-chart)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it.fails("a LineChart 6 × 4 with two notes: the chart is 194 px high and both notes show (28 px block, 20 px more)", async () => {
    const p = await probe(await at("1040"), T.line64);
    expect(p.notes.length).toBe(2);
    expect(Math.round(p.svg!.height)).toBe(194);
  }, 60_000);

  it.fails("a LineChart 6 × 4 with one note: the chart is 214 px high, 20 px more than with two", async () => {
    const p = await probe(await at("1040"), T.line61);
    expect(p.notes.length).toBe(1);
    expect(Math.round(p.svg!.height)).toBe(214);
  }, 60_000);

  it("a LineChart with two notes has a shorter plot than with one, and the widget keeps its height", async () => {
    const page = await at("1040");
    const two = await probe(page, T.line64);
    const one = await probe(page, T.line61);
    expect(Math.round(two.box.height)).toBe(Math.round(one.box.height));
    expect(two.svg!.height).toBeLessThan(one.svg!.height);
    expect(Math.round(one.svg!.height - two.svg!.height)).toBe(20);
  }, 60_000);

  it.fails("a LineChart 4 × 3 with two notes (body 164 px): the chart is 106 px high and both notes show whole", async () => {
    const p = await probe(await at("1040"), T.line43);
    expect(p.notes.length).toBe(2);
    expect(Math.round(p.svg!.height)).toBe(106);
  }, 60_000);

  it("a LineChart 6 × 6 gets the extra room: the chart is 176 px higher than the 6 × 4 one, and the notes keep their geometry at the bottom", async () => {
    const page = await at("1040");
    const tall = await probe(page, T.line66);
    const base = await probe(page, T.line64);
    expect(tall.notes.length).toBe(2);
    expect(Math.round(tall.svg!.height - base.svg!.height)).toBe(176);
    expect(Math.round(tall.notes[1]!.top - tall.notes[0]!.top)).toBe(20);
    expect(Math.round(tall.box.bottom - tall.notes[1]!.bottom)).toBe(Math.round(base.box.bottom - base.notes[1]!.bottom));
    expect(Math.round(tall.box.bottom - tall.notes[1]!.bottom)).toBeGreaterThanOrEqual(20);
  }, 60_000);

  it.fails("a BarChart 6 × 4 with two notes: 5 rows above the notes (the \"Top N of M\" note keeps its own 36 px under the bars), no row reaches into a note, and the notes are inside the widget", async () => {
    const p = await probe(await at("1040"), T.bars64);
    expect(p.notes.length).toBe(2);
    expect(p.barRows).toBe(5);
    expect(p.text).toMatch(/Top 5 of 40 categories/);
    expect(p.text.indexOf("Top 5 of 40 categories"), "the fold note is under the bars and above the data notes").toBeLessThan(p.text.indexOf("of 0 or less"));
    expect(p.notes[1]!.bottom).toBeLessThanOrEqual(p.box.bottom - 20 + 0.5);
    expect(p.outside).toEqual([]);
  }, 60_000);
});

describe("the notes collapse into one line (line-chart)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it.fails("a LineChart 4 × 3 in low_confidence with two notes: one note line (both texts joined by ' · '), the plot is the body less the footer and the one line", async () => {
    const page = await at("1040");
    const p = await probe(page, T.line43low);
        expect(p.notes.length).toBe(1);
    const t = p.notes[0]!.text;
    expect(t).toContain(" · ");
    expect(t).toMatch(/partial/);
    expect(t).toMatch(/rows have no MRR, \$/);
    expect(Math.round(p.notes[0]!.bottom - p.notes[0]!.top)).toBe(16);
    // the plot is the box less 78 px, the measured footer (the hint may wrap) and the one line
    expect(p.footer, "the hint's footer").toBeGreaterThan(30);
    expect(Math.abs(p.svg!.height - (p.box.height - BODY_LOW - p.footer - block(1)))).toBeLessThanOrEqual(1);
    expect(p.box.bottom - p.notes[0]!.bottom).toBeGreaterThanOrEqual(19.5);
  }, 60_000);

  it.fails("the collapsed line is a tab stop; its tooltip lists each note on its own line, Esc closes it and the focus stays", async () => {
    const page = await at("1040");
    const handle = await sec(page, T.line43low).evaluateHandle((root: Element) => {
      const all = [...root.querySelectorAll("*")].filter((e) => !e.closest("svg") && /partial/.test(e.textContent ?? "") && /rows have no/.test(e.textContent ?? ""));
      return all.filter((e) => ![...e.children].some((c) => /partial/.test(c.textContent ?? "") && /rows have no/.test(c.textContent ?? "")))[0] ?? null;
    });
    const line = handle.asElement();
    expect(line, "collapsed line").toBeTruthy();
    await line!.evaluate((e: HTMLElement) => e.setAttribute("data-tfit-line", "c"));
    const reached = await tabTo(page, "[data-tfit-line=c]");
    expect(reached, "Tab reaches the collapsed line").toBe(true);
    await waitTip(page, true);
    const lines = await tipLines(page);
    expect(lines.length).toBe(2);
    expect(lines[0]).toMatch(/partial/);
    expect(lines[1]).toMatch(/rows have no MRR, \$/);
    await page.keyboard.press("Escape");
    await waitTip(page, false);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-tfit-line"))).toBe("c");
    await line!.evaluate((e: HTMLElement) => e.removeAttribute("data-tfit-line"));
  }, 90_000);

  it.fails("dragged to 4 × 4 (a sibling at that size): the plot is the body less the footer and the notes block; the notes are separate unless that leaves under 96 px", async () => {
    const page = await at("1040");
    const p = await probe(page, T.line44low);
        expect(p.footer, "the hint's footer").toBeGreaterThan(30);
    const separate = p.box.height - BODY_LOW - p.footer - block(2);
    if (separate >= 96) {
      expect(p.notes.length).toBe(2);
      expect(Math.round(p.notes[1]!.top - p.notes[0]!.top)).toBe(20);
      expect(Math.abs(p.svg!.height - separate)).toBeLessThanOrEqual(1);
    } else {
      expect(p.notes.length).toBe(1);
      expect(Math.abs(p.svg!.height - (p.box.height - BODY_LOW - p.footer - block(1)))).toBeLessThanOrEqual(1);
    }
  }, 60_000);
});

describe("a low-confidence BarChart 6 × 3 (bar-chart)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it.fails("two data notes collapse into one line and the bars take what is left under the fold note (1 row with a one-line hint)", async () => {
    const p = await probe(await at("1040"), "Fit bars h3 low");
    expect(p.notes.length, "the data notes are one line").toBe(1);
    expect(p.notes[0]!.text).toContain(" · ");
    expect(p.footer, "the hint's footer").toBeGreaterThan(30);
    // box − 78 less the footer, the collapsed line (36) and the fold note (36); rows of 28 px
    const left = p.box.height - BODY_LOW - p.footer - block(1) - 36;
    expect(p.barRows).toBe(Math.max(0, Math.floor(left / 28)));
    expect(p.outside).toEqual([]);
  }, 60_000);
});

describe("the table body scrolls, the notes stay (data-table)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it.fails("a DataTable 12 × 5 with 40 rows and two notes (\"40 rows\", the missing amounts): the scroll area is 282 px high and scrolls; both notes are whole under it", async () => {
    const p = await probe(await at("1040"), T.table125);
    expect(p.notes.map((n) => n.text)).toEqual(["40 rows", "2 of 40 rows have no Amount"]);
    expect(p.scroller, "scroll area").toBeTruthy();
    expect(Math.round(p.scroller!.client)).toBe(282);
    expect(p.scroller!.scrollH).toBeGreaterThan(p.scroller!.client + 10);
    expect(p.scroller!.bottom).toBeLessThanOrEqual(p.notes[0]!.top + 0.5);
  }, 60_000);

  it.fails("scrolled to the last row: both notes stay in place and whole, and the widget's box does not change", async () => {
    const page = await at("1040");
    const before = await probe(page, T.table125);
    await sec(page, T.table125).evaluate((root: Element) => {
      for (const e of [root, ...root.querySelectorAll("*")]) {
        const o = getComputedStyle(e).overflowY;
        if ((o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight + 10) e.scrollTop = e.scrollHeight;
      }
    });
    await page.waitForTimeout(400);
    const after = await probe(page, T.table125);
    expect(after.notes.length).toBe(2);
    expect(after.notes.map((n) => [Math.round(n.top), Math.round(n.bottom), n.text])).toEqual(before.notes.map((n) => [Math.round(n.top), Math.round(n.bottom), n.text]));
    expect(after.notes.every((n) => !n.covered)).toBe(true);
    expect(Math.round(after.box.height)).toBe(Math.round(before.box.height));
    expect(after.text).toContain("Cat40");
    await sec(page, T.table125).evaluate((root: Element) => {
      for (const e of [root, ...root.querySelectorAll("*")]) if (e.scrollTop) e.scrollTop = 0;
    });
  }, 60_000);

  it.fails("a DataTable 6 × 3 in low_confidence with three notes: 248 px high, the notes are one line, the scroll area is the body less the footer and that line (82 px with a one-line hint)", async () => {
    const p = await probe(await at("1040"), T.table63low);
    expect(Math.round(p.box.height)).toBe(248);
    expect(p.outside).toEqual([]);
    expect(p.notes.length, "three notes collapse into one line").toBe(1);
    expect(p.notes[0]!.text).toContain(" · ");
    expect(p.footer, "the hint's footer").toBeGreaterThan(30);
    // the body is the box less 78 px and the measured footer
    expect(p.scroller, "scroll area").toBeTruthy();
    expect(Math.abs(p.scroller!.client - (p.box.height - BODY_LOW - p.footer - block(1)))).toBeLessThanOrEqual(1);
    expect(p.box.bottom - p.notes[0]!.bottom).toBeGreaterThanOrEqual(19.5);
  }, 60_000);
});

/** The tooltips drawn right now (all are in the page, closed ones are not shown), as their lines of text. */
const openTips = () =>
  [...document.querySelectorAll("[role=tooltip]")]
    .filter((e) => {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0.5 && r.width > 1 && r.height > 1 && e.getAttribute("data-state") !== "closed";
    })
    .map((e) => (e as HTMLElement).innerText);
const tipLines = async (page: Any): Promise<string[]> => {
  const t: string[] = await page.evaluate(openTips);
  return t.flatMap((x) => x.split("\n")).map((x) => x.trim()).filter(Boolean);
};
const waitTip = async (page: Any, open: boolean) => {
  for (let i = 0; i < 50; i++) {
    if ((((await page.evaluate(openTips)) as string[]).length > 0) === open) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`tooltip did not ${open ? "open" : "close"}`);
};

/** Tabs from the top of the page until the element matching `sel` (or one inside it) has the focus; false after 200 presses. */
async function tabTo(page: Any, sel: string): Promise<boolean> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.click(1, 1).catch(() => undefined);
  for (let i = 0; i < 200; i++) {
    await page.keyboard.press("Tab");
    const on = await page.evaluate((q: string) => {
      const a = document.activeElement;
      const t = document.querySelector(q);
      return !!a && !!t && (t === a || t.contains(a) || a.contains(t)) && a !== document.body && a.tagName !== "SECTION";
    }, sel);
    if (on) return true;
  }
  return false;
}

/** Marks the KPI's one line (the smallest element holding "Low confidence" or the note, and the notes) and returns its facts. */
async function kpiLine(page: Any, title: string, withBadge: boolean) {
  const root = sec(page, title);
  await root.evaluate((r: Element, badge: boolean) => {
    document.querySelectorAll("[data-tfit-line]").forEach((e) => e.removeAttribute("data-tfit-line"));
    const has = (e: Element) => (!badge || /Low confidence/.test(e.textContent ?? "")) && /rows have no|of 0 or less/.test(e.textContent ?? "");
    const c = [...r.querySelectorAll("*")].filter((e) => !e.closest("svg") && !e.closest("[role=tooltip]") && e.getBoundingClientRect().width > 1 && has(e) && ![...e.children].some((k) => has(k) && k.getBoundingClientRect().width > 1));
    c[0]?.setAttribute("data-tfit-line", "k");
  }, withBadge);
  const line = page.locator("[data-tfit-line=k]");
  await line.waitFor({ state: "attached", timeout: 10_000 });
  return line;
}

describe("a KPI's badge and notes are one line (kpi-card, data-notes)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const mode of MODES) {
    it.fails(`${state(mode)}: the KPI in low_confidence is 160 px high, its badge and both notes are one line, in order, with no footer hint`, async () => {
      const page = await at(mode);
      const p = await probe(page, T.kpiLow);
      expect(Math.round(p.box.height)).toBe(160);
      const line = await kpiLine(page, T.kpiLow, true);
      const f = await line.evaluate((e: HTMLElement) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        const r = e.getBoundingClientRect();
        return { text: e.innerText.replace(/\s+/g, " ").trim(), height: r.height, spread: Math.max(...rects.map((x) => x.top)) - Math.min(...rects.map((x) => x.top)) };
      });
      expect(f.text).toMatch(/^Low confidence · .*of 0 or less.* · .*rows have no Score$/);
      expect(f.height, "one line high").toBeLessThanOrEqual(24);
      expect(f.spread, "one line box").toBeLessThan(6);
      // no footer hint: the canvas's hint sentence is not drawn anywhere in the card before a tooltip is open
      const hint = await sec(page, T.kpiLow).evaluate((r: Element) => [...r.querySelectorAll("*")].filter((e) => !e.closest("[role=tooltip]") && /Check the query before relying/.test(e.textContent ?? "") && e.getBoundingClientRect().height > 4 && e.getBoundingClientRect().width > 4 && (e as HTMLElement).checkVisibility?.() !== false).length);
      expect(hint, "visible footer hint").toBe(0);
    }, 90_000);

    it.fails(`${state(mode)}: the line is cut with an ellipsis (never wrapped), the card does not grow, the badge is whole before the notes`, async () => {
      const page = await at(mode);
      const line = await kpiLine(page, T.kpiLow, true);
      const f = await line.evaluate((e: HTMLElement) => {
        const cs = getComputedStyle(e);
        // the badge is whole when its text sits inside the line's box
        const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        let badgeRight = 0;
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const i = (n.textContent ?? "").indexOf("Low confidence");
          if (i >= 0) {
            const rg = document.createRange();
            rg.setStart(n, i);
            rg.setEnd(n, i + "Low confidence".length);
            badgeRight = rg.getBoundingClientRect().right;
            break;
          }
        }
        return { height: e.getBoundingClientRect().height, ellipsis: cs.textOverflow === "ellipsis" || [...e.querySelectorAll("*")].some((c) => getComputedStyle(c).textOverflow === "ellipsis"), nowrap: cs.whiteSpace.startsWith("nowrap") || [...e.querySelectorAll("*")].some((c) => getComputedStyle(c).whiteSpace.startsWith("nowrap")), cut: e.scrollWidth > e.clientWidth + 1 || [...e.querySelectorAll("*")].some((c) => c.scrollWidth > c.clientWidth + 1), badgeRight, right: e.getBoundingClientRect().right };
      });
      expect(f.height, "one line high").toBeLessThanOrEqual(24);
      expect(f.ellipsis, "text-overflow: ellipsis").toBe(true);
      expect(f.nowrap, "no wrap").toBe(true);
      expect(f.cut, "the full text is longer than the line").toBe(true);
      expect(f.badgeRight).toBeLessThanOrEqual(f.right + 0.5);
      expect(Math.round((await probe(page, T.kpiLow)).box.height)).toBe(160);
    }, 90_000);
  }

  it("the narrow card (inspector open) is about 207 px wide", async () => {
    const p = await probe(await at("880i"), T.kpiLow);
    expect(p.box.width).toBeGreaterThan(195);
    expect(p.box.width).toBeLessThan(220);
  }, 60_000);

  it.fails("Tab reaches the line; its tooltip lists the hint, then each note, on its own line; aria-describedby points at it; Esc closes it and keeps the focus", async () => {
    const page = await at("1040");
    await kpiLine(page, T.kpiLow, true);
    expect(await tabTo(page, "[data-tfit-line=k]"), "Tab reaches the line").toBe(true);
    await waitTip(page, true);
    const lines = await tipLines(page);
    expect(lines.length).toBe(3);
    expect(lines[0]).toBe(HINT);
    expect(lines[1]).toMatch(NON_POS);
    expect(lines[2]).toMatch(MISSING_SCORE);
    const d = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      const holder = a?.closest("[aria-describedby]") ?? a?.querySelector("[aria-describedby]");
      const id = holder?.getAttribute("aria-describedby") ?? "";
      return { id, text: id ? (document.getElementById(id)?.textContent ?? "") : "" };
    });
    expect(d.id, "aria-describedby").not.toBe("");
    expect(d.text).toContain("Check the query before relying on it.");
    await page.keyboard.press("Escape");
    await waitTip(page, false);
    expect(await page.evaluate(() => document.querySelector("[data-tfit-line=k]")?.contains(document.activeElement) || document.activeElement?.contains(document.querySelector("[data-tfit-line=k]"))), "focus kept").toBe(true);
  }, 90_000);

  it.fails("for assistive technology the card reads 'Low confidence' and both notes whole, with the tooltip closed", async () => {
    const page = await at("880i");
    const snap = ((await sec(page, T.kpiLow).ariaSnapshot()) as string).replace(/\s+/g, " ");
    expect(snap).toContain("Low confidence");
    expect(snap).toMatch(/\d+ \w[\w ]* have \w+ of 0 or less/);
    expect(snap).toMatch(/\d+ of 40 rows have no Score/);
  }, 60_000);

  it.fails("one short note and no badge: a KPI line that is whole is plain text, with no tab stop and no tooltip", async () => {
    const page = await at("1040");
    const line = await kpiLine(page, T.kpiPlain, false);
    const f = await line.evaluate((e: HTMLElement) => {
      let bad = 0;
      // the line and the elements around it that are no bigger than a row of text (the card itself may be a focusable section)
      for (let p: Element | null = e; p && p.getBoundingClientRect().height < 60; p = p.parentElement) if ((p as HTMLElement).tabIndex >= 0) bad++;
      for (const c of e.querySelectorAll("*")) if ((c as HTMLElement).tabIndex >= 0) bad++;
      return { bad, who: [e, ...e.querySelectorAll("*")].filter((c) => (c as HTMLElement).tabIndex >= 0).map((c) => c.tagName).join(), cut: e.scrollWidth > e.clientWidth + 1, text: e.innerText.trim(), described: e.hasAttribute("aria-describedby") };
    });
    expect(f.text).toMatch(/^3 of 40 rows have no MRR, \$$/);
    expect(f.cut, "this note fits").toBe(false);
    expect(f.bad, `tabbable elements on the line (${f.who})`).toBe(0);
    expect(f.described).toBe(false);
    expect(Math.round((await probe(page, T.kpiPlain)).box.height)).toBe(160);
  }, 60_000);
});

describe("the row height does not follow the data (canvas)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("a chart with two notes and one with one note have the same box height", async () => {
    const page = await at("1040");
    expect(Math.round((await probe(page, T.line64)).box.height)).toBe(Math.round((await probe(page, T.line61)).box.height));
  }, 60_000);

  /** Picks the first category in the dashboard's Filter on a page of its own (the filter state is the page's), and reads the boxes and the first chart before and after. */
  async function filtered(key: "1040f" | "1040g") {
    const page = await at(key);
    const boxes = async () => {
      const o: Any[] = [];
      for (const [title] of ROWS) {
        const b = (await probe(page, title)).box;
        o.push([title, ...[b.left, b.top, b.width, b.height].map((v) => Math.round(v * 10) / 10)]);
      }
      return o;
    };
    const before = await boxes();
    const b0 = await probe(page, T.line64);
    await page.getByRole("combobox", { name: "Category" }).click();
    await page.getByRole("option").filter({ hasNotText: /^All$/ }).first().click();
    await settle(page, 2500);
    return { before, after: await boxes(), b0, b1: await probe(page, T.line64) };
  }

  it("a filter that changes the notes: the box and the position of every widget stay", async () => {
    const f = await filtered("1040f");
    expect(f.after).toEqual(f.before);
    expect(f.b1.notes.length, "the filter changes the notes of the chart").not.toBe(f.b0.notes.length);
  }, 120_000);

  it.fails("after a filter that changes the notes the chart's plot is the body less the notes block, before and after", async () => {
    const f = await filtered("1040g");
    expect(Math.round(f.b0.svg!.height)).toBe(250 - block(f.b0.notes.length));
    expect(f.b1.notes.length).not.toBe(f.b0.notes.length);
    expect(Math.round(f.b1.svg!.height)).toBe(250 - block(f.b1.notes.length));
  }, 120_000);
});
