import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of chart-compact-labels (#818), written by the tester from openspec/changes/chart-compact-labels
 * only. The real backend serves the built app; the data are CSV uploads with a currency (no model call, nothing billed).
 * Skipped without a build or a browser.
 *
 * Assumed: a widget is found by its title as the accessible name of its group; "Show as table" is its table toggle;
 * a bar row is a list item whose accessible name is "<label>, <exact value>"; a line chart's Y ticks are the right-aligned
 * (text-anchor end) texts of its svg that are not X labels; its caption is the element above that svg whose text is the
 * currency code; a bar chart folds into at most as many rows as fit, so "Other (n)" is read from the page.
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

const LINE_UAH = "month,amount,amount2,created_at\nJan,42000,21000,2026-01-10\nFeb,51500,25000,2026-02-10\nMar,100000,50000,2026-03-10\nApr,81000,40000,2026-04-10\n";
// millions of USD, one negative month, so the axis has wide labels
const LINE_USD = "amount,created_at\n-2500000,2026-01-10\n1500000,2026-02-10\n3000000,2026-03-10\n2000000,2026-04-10\n";
const CITIES: [string, number][] = [["Kyiv", 147320], ["Lviv", 90240], ["Odesa", 11510], ["Dnipro", 1634], ["Kharkiv", 900], ["Poltava", 800], ["Sumy", 700], ["Lutsk", 600], ["Rivne", 500], ["Zhytomyr", 400]];
const barCsv = (n: number) => "city,amount,created_at\n" + CITIES.slice(0, n).map(([c, a]) => `${c},${a},2026-01-10`).join("\n") + "\n";

async function upload(name: string, body: string, currency: string): Promise<Any> {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}&currency=${currency}`, undefined, { raw: body, headers: { "content-type": "text/csv", "x-paneloom-filename": `${name}.csv` } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
}
const widget = (src: Any, id: string, component: string, title: string, row: number, props: Any, query: Any, h = 4) => ({
  id, component, props: { title, ...props }, confidence: 0.9, layout: { col: 0, row, w: component === "KpiCard" ? 4 : 12, h },
  query: { source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...query },
});
const byMonth = (extra: Any[] = []) => ({ measures: [{ agg: "sum", field: "amount", alias: "revenue" }, ...extra], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }] });
const byCity = { measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "city", alias: "city" }], orderBy: [{ by: "revenue", dir: "desc" }] };

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-chart-compact-labels-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-chart-compact-labels-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const mk = async (name: string, src: Any, widgets: Any[]) => {
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: name, widgets } });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
    dash[name] = r.body.id;
  };
  const uah = await upload("uah_line", LINE_UAH, "UAH");
  await mk("Lines UAH", uah, [
    widget(uah, "l1", "LineChart", "Revenue single", 0, { yFormat: "currency" }, byMonth()),
    { ...widget(uah, "l2", "LineChart", "Revenue pair", 4, { yFormat: "currency" }, byMonth([{ agg: "sum", field: "amount2", alias: "half" }, { agg: "avg", field: "amount", alias: "mean" }])), layout: { col: 0, row: 4, w: 4, h: 4 } },
    // two neighbours in the row of the pair: three charts of 4 columns, so the body is under 560 px and the labels are a legend (frontend-components "LineChart" labels by width)
    { ...widget(uah, "l2b", "LineChart", "Neighbour one", 4, { yFormat: "currency" }, byMonth()), layout: { col: 4, row: 4, w: 4, h: 4 } },
    { ...widget(uah, "l2c", "LineChart", "Neighbour two", 4, { yFormat: "currency" }, byMonth()), layout: { col: 8, row: 4, w: 4, h: 4 } },
    widget(uah, "l3", "LineChart", "Revenue plain", 8, { yFormat: "number" }, byMonth()),
    widget(uah, "k1", "KpiCard", "Revenue total", 12, { format: "currency" }, { measures: [{ agg: "sum", field: "amount", alias: "revenue" }], limit: 1 }, 3),
  ]);
  const usd = await upload("usd_line", LINE_USD, "USD");
  await mk("Lines USD", usd, [widget(usd, "u1", "LineChart", "Swing", 0, { yFormat: "currency" }, byMonth())]);
  for (const n of [9, 10]) {
    const b = await upload(`uah_bars_${n}`, barCsv(n), "UAH");
    await mk(`Bars ${n}`, b, [{ ...widget(b, "b1", "BarChart", "By city", 0, { yFormat: "currency", summable: true }, byCity, 4), layout: { col: 0, row: 0, w: 6, h: 4 } }]);
  }
  const TIES = "city,amount,created_at\nA,1005000,2026-01-10\nB,999600,2026-01-10\nC,12350,2026-01-10\nD,9999.6,2026-01-10\nE,147000000,2026-01-10\nF,2500000000,2026-01-10\nG,1000,2026-01-10\nH,999.4,2026-01-10\n";
  const t = await upload("uah_ties", TIES, "UAH");
  await mk("Ties", t, [{ ...widget(t, "t1", "BarChart", "Ties", 0, { yFormat: "currency", summable: true }, byCity, 4), layout: { col: 0, row: 0, w: 6, h: 4 } }]);
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(name: string) {
  const context = await browser.newContext({ viewport: { width: 1800, height: 1400 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${dash[name]}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();

/** The Y ticks (text, box), the caption and the first gridline of the line chart in a widget. */
async function chartParts(page: Any, title: string) {
  await group(page, title).locator("svg polyline").first().waitFor({ timeout: 15_000 });
  return group(page, title).evaluate((g: HTMLElement) => {
    const svg = [...g.querySelectorAll("svg")].find((v) => v.querySelector("polyline"))!;
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right }; };
    const textBox = (e: Element) => { const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect(); const c = e.getBoundingClientRect(); return { x: r.x, y: c.y, w: r.width, h: c.height, r: r.right }; };
    const sv = svg.getBoundingClientRect();
    const ticks = [...svg.querySelectorAll("text")].filter((t) => t.getAttribute("text-anchor") === "end" && Math.abs(Number(t.getAttribute("x")) ) < Number(svg.getAttribute("width")) / 2).map((t) => ({ text: t.textContent ?? "", ...box(t) }));
    const grid = [...svg.querySelectorAll("line")].map((l) => ({ x1: Number(l.getAttribute("x1")), y1: Number(l.getAttribute("y1")) })).filter((l) => l.y1 > 0);
    const plotLeft = Math.min(...grid.map((l) => l.x1));
    const svgH = Number(svg.getAttribute("height"));
    const caption = [...g.querySelectorAll("div,span,p")].find((e) => e.children.length === 0 && /^[A-Z]{3}$/.test((e.textContent ?? "").trim()));
    const legend = g.querySelector("ul, [role=list]");
    return {
      ticks, plotLeft, svgH, svgLeft: sv.x, svgTop: sv.y,
      caption: caption ? { text: caption.textContent, ...textBox(caption), colour: getComputedStyle(caption).color, font: getComputedStyle(caption).fontSize } : null,
      legend: legend && svg.compareDocumentPosition(legend) ? box(legend) : null,
      text: (g as HTMLElement).innerText,
    };
  });
}

describe("compact chart labels in the browser", () => {
  const skip = (ctx: Any) => { if (!ready) ctx.skip(); };

  it("a UAH line chart: ticks 0 to 100K with no currency, UAH once above the axis, left-aligned with the widest tick", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Lines UAH");
    try {
      const p = await chartParts(page, "Revenue single");
      expect(p.ticks.map((t: Any) => t.text)).toEqual(["0", "25K", "50K", "75K", "100K"]);
      expect(p.ticks.every((t: Any) => !/UAH|₴/.test(t.text))).toBe(true);
      expect(p.caption?.text.trim()).toBe("UAH");
      const widest = p.ticks.reduce((a: Any, b: Any) => (b.w > a.w ? b : a));
      expect(Math.abs(p.caption!.x - widest.x), "caption left edge vs the widest tick").toBeLessThanOrEqual(2);
      expect(p.caption!.x).toBeGreaterThanOrEqual(p.svgLeft - 0.5);
      expect(p.caption!.h).toBeGreaterThanOrEqual(15.5);
      expect(p.caption!.h).toBeLessThanOrEqual(16.5);
      // it is above the plot
      expect(p.caption!.y + p.caption!.h).toBeLessThanOrEqual(p.svgTop + 0.5);
      // the usual tick labels keep the plot at x = 40
      expect(p.plotLeft).toBe(40);
    } finally { await context.close(); }
  });

  it("the caption row narrows the plot by 16 px; without a currency there is no row", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Lines UAH");
    try {
      const withCap = await chartParts(page, "Revenue single");
      const plain = await chartParts(page, "Revenue plain");
      expect(plain.caption).toBeNull();
      expect(plain.svgH - withCap.svgH).toBe(16);
      expect(plain.text).not.toMatch(/UAH/);
    } finally { await context.close(); }
  });

  it("with a legend the legend row is on top, the caption under it, and the plot is 28 and 16 px shorter", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Lines UAH");
    try {
      const pair = await chartParts(page, "Revenue pair");
      const single = await chartParts(page, "Revenue single");
      const g = group(page, "Revenue pair");
      // the legend entries: the visible leaf elements of the widget reading "Revenue" or "other" above the caption
      const legendBox = await g.evaluate((e: HTMLElement) => {
        const hits = [...e.querySelectorAll("*")].filter((x) => x.children.length === 0 && /^(Revenue|Half|Mean)$/.test((x.textContent ?? "").trim()) && x.getBoundingClientRect().height > 0 && !x.closest("[data-testid=chart-tooltip],table,[aria-live]")).map((x) => x.getBoundingClientRect());
        const top = hits.sort((a, b) => a.y - b.y)[0];
        return top ? { y: top.y, height: top.height } : null;
      });
      expect(legendBox, "legend entry").not.toBeNull();
      expect(pair.caption).not.toBeNull();
      expect(legendBox!.y + legendBox!.height).toBeLessThanOrEqual(pair.caption!.y + 1);
      expect(pair.caption!.y + pair.caption!.h).toBeLessThanOrEqual(pair.svgTop + 0.5);
      expect(single.svgH - pair.svgH).toBe(28);
    } finally { await context.close(); }
  });

  it("a wide tick label pushes the plot right: plot left = max(40, 8 + widest tick), no tick starts left of the chart", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Lines USD");
    try {
      const p = await chartParts(page, "Swing");
      expect(p.ticks.some((t: Any) => t.text.startsWith("-")), p.ticks.map((t: Any) => t.text).join(",")).toBe(true);
      const widest = Math.max(...p.ticks.map((t: Any) => t.w));
      expect(p.plotLeft).toBeGreaterThanOrEqual(40);
      expect(Math.abs(p.plotLeft - Math.max(40, 8 + widest)), `plot ${p.plotLeft}, widest ${widest}`).toBeLessThanOrEqual(2);
      for (const t of p.ticks) expect(t.x, `tick ${t.text}`).toBeGreaterThanOrEqual(p.svgLeft - 0.5);
      // the ticks end before the plot, none overlaps it
      for (const t of p.ticks) expect(t.r).toBeLessThanOrEqual(p.svgLeft + p.plotLeft + 0.5);
      expect(p.caption?.text.trim()).toBe("USD");
      expect(p.ticks.every((t: Any) => !/[$]|USD/.test(t.text))).toBe(true);
    } finally { await context.close(); }
  });

  it("the tooltip, the table view and the KPI keep full numbers", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Lines UAH");
    try {
      const g = group(page, "Revenue single");
      await chartParts(page, "Revenue single");
      const svg = g.locator("svg").filter({ has: page.locator("polyline") }).first();
      const b = await svg.boundingBox();
      await page.mouse.move(b!.x + b!.width * 0.6, b!.y + b!.height / 2);
      const tip = g.getByTestId("chart-tooltip");
      await tip.waitFor({ state: "visible", timeout: 5000 });
      expect((await tip.innerText()).replace(/\s/g, " ")).toMatch(/UAH 100,000\.00/);
      await g.getByRole("button", { name: /Show as table/ }).click();
      const tx = await g.locator("table").first().innerText();
      expect(tx).toMatch(/42,000/);
      expect(tx).toMatch(/100,000/);
      expect(tx).not.toMatch(/\d(K|M)\b/);
      const kpi = await group(page, "Revenue total").innerText();
      expect(kpi).toMatch(/274,500/);
      expect(kpi).not.toMatch(/274\.?\d*K/);
    } finally { await context.close(); }
  });

  for (const [name, n] of [["Bars 9", 9], ["Bars 10", 10]] as const)
    it(`${name}: compact value labels with currency, exact value in the name, tooltip only on shortened values, Other (n)`, async (ctx) => {
      skip(ctx);
      const { page, context } = await open(name);
      try {
        const g = group(page, "By city");
        const rows = g.getByRole("listitem");
        await rows.first().waitFor({ timeout: 15_000 });
        const names: string[] = await rows.evaluateAll((els: Element[]) => els.map((e) => e.getAttribute("aria-label") ?? ""));
        names.forEach((x, i) => (names[i] = x.replace(/\s/g, " ")));
        expect(names[0]).toBe("Kyiv, UAH 147,320.00");
        expect(names).toContain("Lviv, UAH 90,240.00");
        expect(names).toContain("Odesa, UAH 11,510.00");
        expect(names).toContain("Dnipro, UAH 1,634.00");
        const texts: string[] = await rows.evaluateAll((els: Element[]) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, " ").trim()));
        expect(texts[0]).toMatch(/Kyiv\s*UAH 147K$/);
        expect(texts[1]).toMatch(/Lviv\s*UAH 90\.2K$/);
        expect(texts[2]).toMatch(/Odesa\s*UAH 11\.5K$/);
        expect(texts[3]).toMatch(/Dnipro\s*UAH 1,634$/);
        // exact value in a tooltip on a shortened value; none on a value that is not shortened
        // a value is a tab stop (and has the tooltip) when the shown text is shorter than the exact one, and not otherwise
        const stops = await g.evaluate((e: HTMLElement) => [...e.querySelectorAll("li")].map((li) => {
          const exact = (li.getAttribute("aria-label") ?? "").replace(/^[^,]*, /, "").replace(/\s/g, " ");
          const v = [...li.querySelectorAll("span")].filter((x) => x.children.length === 0).pop()!;
          return { shown: (v.textContent ?? "").replace(/\s/g, " "), exact, tab: v.getAttribute("tabindex") === "0" };
        }));
        for (const r of stops) expect(r.tab, JSON.stringify(r)).toBe(r.shown.length < r.exact.length);
        expect(stops[0]!.tab).toBe(true);
        expect(stops[0]!.exact).toBe("UAH 147,320.00");
        await g.getByText("UAH 147K", { exact: true }).hover();
        await page.getByRole("tooltip").filter({ hasText: "UAH 147,320.00" }).waitFor({ timeout: 5000 });
        await page.mouse.move(0, 0);
        // the folded row: "Other (m)", m the number of folded categories, no word "categories" in the label
        const other = names.find((x) => /^Other \(\d+\)/.test(x));
        {
          expect(other, names.join(" | ")).toBeDefined();
          const m = Number(/^Other \((\d+)\)/.exec(other!)![1]);
          expect(m).toBe(n - (names.length - 1));
          const rest = CITIES.slice(names.length - 1, n).reduce((a, [, v]) => a + v, 0);
          expect(other).toMatch(new RegExp(`, UAH ${rest.toLocaleString("en-US")}\\.00$`));
        }
        const otherText = texts.find((x) => /^Other/.test(x))!;
        expect(otherText).not.toMatch(/categor/i);
      } finally { await context.close(); }
    });

  it("a bar chart's Show all table keeps full numbers", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Bars 10");
    try {
      const g = group(page, "By city");
      await g.getByRole("listitem").first().waitFor({ timeout: 15_000 });
      await g.getByRole("button", { name: "Show all" }).evaluate((b: HTMLElement) => b.click());
      const t = await page.locator("table").first().innerText();
      expect(t).toMatch(/147,320/);
      expect(t).not.toMatch(/147K/);
    } finally { await context.close(); }
  });

  it("rounding is half away from zero at 3 significant digits, and a value that rounds up moves to the next unit", async (ctx) => {
    skip(ctx);
    const { page, context } = await open("Ties");
    try {
      const g = group(page, "Ties");
      await g.getByRole("listitem").first().waitFor({ timeout: 15_000 });
      // the first paint folds the last bar into "Other (1)" before the widget's height is measured; read the settled rows
      await g.getByRole("listitem").filter({ hasText: /^H/ }).waitFor({ timeout: 15_000 });
      const got: Record<string, string> = await g.getByRole("listitem").evaluateAll((els: HTMLElement[]) => Object.fromEntries(els.map((e) => { const t = e.innerText.replace(/\s/g, " ").trim().split("\n").join(" "); return [t.split(" ")[0]!, t.replace(/^\S+ /, "")]; })));
      const want: Record<string, string> = { A: "UAH 1.01M", B: "UAH 1M", C: "UAH 12.4K", D: "UAH 10K", E: "UAH 147M", F: "UAH 2.5B", G: "UAH 1,000", H: "UAH 999" };
      for (const [k, v] of Object.entries(want)) expect(got[k], `${k}: ${JSON.stringify(got)}`).toBe(v);
    } finally { await context.close(); }
  });
});
