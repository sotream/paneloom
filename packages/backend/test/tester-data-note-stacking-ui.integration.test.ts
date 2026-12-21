import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/data-note-stacking (#1106), from its specs only (data-note, bar-chart, data-notes, query-details).
 * The built app (packages/frontend/dist) is served by the real backend; Chromium comes from `A11Y_BROWSER`. Without a build or a browser
 * the suite is skipped, and says so. The pure functions are in packages/design-system/test and packages/catalog/test (tester-data-note-stacking-*).
 * it.fails until data-note-stacking is merged: stacked notes 4 px apart, the KPI note naming the column, "MRR, $".
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let src: Any;
let dash: Any;

// 20 categories; amount is empty in 2 rows, mrr_usd in 3; dates run Jan to Jul 2026, so the last month is partial
const rows: string[] = ["category,amount,mrr_usd,mrr_pln,created_at"];
for (let i = 1; i <= 20; i++) {
  const month = String(1 + Math.floor((i - 1) / 3)).padStart(2, "0");
  const day = i === 20 ? "05" : "15";
  rows.push(`Cat${String(i).padStart(2, "0")},${i === 3 || i === 8 ? "" : i * 10},${i === 2 || i === 9 || i === 14 ? "" : i},${i},2026-${month}-${day}`);
}
const CSV = `${rows.join("\n")}\n`;
const T = { kpiRev: "Monthly revenue", kpiLeads: "Leads", line: "MRR over time", lineAmt: "Amount over time", lineCount: "Rows over time", linePln: "PLN over time", tbl: "Revenue table", bar1: "One note bars", bar1Sums: "One note bars" };
const HEIGHTS = [3, 4, 5, 6, 7, 8];

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-data-note-stacking-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-data-note-stacking-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const r0 = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent("ariel_product_metrics")}`, undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
  expect(r0.status, JSON.stringify(r0.body).slice(0, 200)).toBe(201);
  src = r0.body;
  const q = (o: Any) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
  const w = (id: string, component: string, props: Any, row: number, query: Any, h = 4) => ({ id, component, props, confidence: 0.9, layout: component === "KpiCard" ? { col: 0, row, w: 4, h: 3 } : { col: 0, row, w: 12, h }, query });
  const monthly = { dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }] };
  const byCat = { dimensions: [{ field: "category", alias: "category" }], orderBy: [{ by: "category", dir: "asc" }], limit: 50 };
  const widgets: Any[] = [
    w("kpi-rev", "KpiCard", { title: T.kpiRev }, 0, q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], limit: 1 })),
    w("kpi-leads", "KpiCard", { title: T.kpiLeads }, 3, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], limit: 1 })),
    w("line", "LineChart", { title: T.line }, 6, q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], ...monthly }), 5),
    w("line-amt", "LineChart", { title: T.lineAmt }, 11, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], ...monthly }), 5),
  ];
  widgets.push(w("line-pln", "LineChart", { title: T.linePln }, 60, q({ measures: [{ agg: "sum", field: "mrr_pln", alias: "mrr_pln" }], ...monthly }), 5));
  widgets.push(w("tbl", "DataTable", { title: T.tbl, columns: [{ field: "category", label: "Monthly revenue", type: "text", priority: 1 }, { field: "amount", label: "MRR, $", type: "number", priority: 1 }] }, 66, q({ dimensions: [{ field: "category", alias: "category" }], measures: [{ agg: "sum", field: "amount", alias: "amount" }], orderBy: [{ by: "category", dir: "asc" }], limit: 5 }), 5));
  widgets.push(w("line-count", "LineChart", { title: T.lineCount }, 16, q({ measures: [{ agg: "count", alias: "n" }], ...monthly }), 5));
  let row = 21;
  for (const h of HEIGHTS) {
    widgets.push(w(`b1-${h}`, "BarChart", { title: `Bars one ${h}` }, row, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], ...byCat }), h));
    row += h;
  }
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: "Data note stacking", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  dash = r.body;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(hash: string) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1400 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();
const textOf = async (page: Any, title: string): Promise<string> => {
  const g = group(page, title);
  await g.waitFor({ timeout: 15_000 });
  await g.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  return ((await g.innerText()) ?? "").replace(/\s+/g, " ");
};
async function showQuery(page: Any, title: string): Promise<string> {
  await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
  const insp = page.getByRole("complementary", { name: title });
  await insp.waitFor({ timeout: 10_000 });
  await insp.getByRole("heading", { name: "Query details", exact: true }).waitFor({ timeout: 10_000 });
  return (((await insp.innerText()) ?? "").replace(/\s+/g, " ").split(" SQL Copy SQL")[0] ?? "");
}

type Geo = { group: { top: number; bottom: number }; notes: { top: number; bottom: number; text: string }[]; between: number; rows: { text: string; bottom: number }[] };
/*
 * Geometry of a widget: the boxes of the smallest elements holding each note text (a note ends the sentence "... have no X" or "... is/are partial ..."),
 * the elements that sit in the gaps between notes, and the bar labels "CatNN". Boxes in page pixels.
 */
async function geometry(page: Any, title: string): Promise<Geo> {
  const g = group(page, title);
  await g.waitFor({ timeout: 15_000 });
  await g.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  return g.evaluate((root: Element) => {
    const isNote = (t: string) => /\d[\d,]* of [\d,]+ rows have no |(is|are) partial/.test(t);
    const leafs = [...root.querySelectorAll("*")].filter((e) => !(e as HTMLElement).closest("svg") && isNote(e.textContent ?? "") && ![...e.children].some((c) => isNote(c.textContent ?? "")));
    const notes = leafs.map((e) => {
      const r = e.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, text: (e.textContent ?? "").trim() };
    }).sort((a, b) => a.top - b.top);
    let between = 0;
    for (let i = 1; i < notes.length; i++) {
      const prev = notes[i - 1]!, next = notes[i]!;
      for (const e of root.querySelectorAll("*")) {
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        const inGap = r.height <= 4 && r.width > 0 && r.top >= prev.bottom - 0.5 && r.bottom <= next.top + 0.5;
        const border = ["Top", "Bottom"].some((side) => parseFloat(cs.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 && cs.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "none") && r.top >= prev.top && r.bottom <= next.bottom;
        if (inGap || border) between++;
      }
    }
    const rows = [...root.querySelectorAll("*")].filter((e) => /^Cat\d\d$/.test((e.textContent ?? "").trim()) && e.children.length === 0).map((e) => ({ text: (e.textContent ?? "").trim(), bottom: e.getBoundingClientRect().bottom }));
    const gr = root.getBoundingClientRect();
    return { group: { top: gr.top, bottom: gr.bottom }, notes, between, rows };
  });
}

describe("stacked notes in the browser (data-note, bar-chart)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("a LineChart with the partial-bucket and missing-values notes shows both, each 16 px high", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const geo = await geometry(page, T.line);
    expect(geo.notes.length).toBe(2);
    expect(geo.notes.some((n) => / partial/.test(n.text)) && geo.notes.some((n) => /rows have no MRR/.test(n.text))).toBe(true);
    for (const n of geo.notes) expect(Math.round(n.bottom - n.top), n.text).toBe(16);
    await context.close();
  }, 60_000);

  it("two notes: the texts are 4 px apart (6-22 px and 26-42 px of a 48 px block)", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const geo = await geometry(page, T.line);
    expect(geo.notes.length).toBe(2);
    const [a, b] = geo.notes as [Geo["notes"][number], Geo["notes"][number]];
    expect(Math.round(b.top - a.bottom)).toBe(4);
    expect(Math.round(b.top - a.top)).toBe(20);
    expect(Math.round(b.bottom - a.top)).toBe(36);
    await context.close();
  }, 60_000);

  it("no border, rule or element between two notes", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const geo = await geometry(page, T.line);
    expect(geo.notes.length).toBe(2);
    expect(geo.between).toBe(0);
    await context.close();
  }, 60_000);

  it("the block of two notes is 20 px higher than the block of one (same chart type and size): the first text sits 20 px higher over the widget's bottom edge", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const two = await geometry(page, T.line);
    const one = await geometry(page, T.lineCount);
    expect(two.notes.length).toBe(2);
    expect(one.notes.length).toBe(1);
    const fromBottom = (g: Geo, n: number) => g.group.bottom - (g.notes[n] as Geo["notes"][number]).top;
    // a LineChart's notes sit inside the widget box (a BarChart's notes are laid out by #1189, so it is not the reference); the same distance from the last text to the bottom as with two (the block ends 6 px under the last text)
    expect(Math.round(fromBottom(two, 1))).toBe(Math.round(fromBottom(one, 0)));
    expect(Math.round(fromBottom(two, 0) - fromBottom(one, 0))).toBe(20);
    await context.close();
  }, 60_000);

  it("a single note is one 16 px text", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const one = await geometry(page, T.lineCount);
    expect(one.notes.length).toBe(1);
    expect(Math.round(one.notes[0]!.bottom - one.notes[0]!.top)).toBe(16);
    await context.close();
  }, 60_000);

  it("a BarChart with one note: no row reaches into the note", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    for (const h of HEIGHTS) {
      const geo = await geometry(page, `Bars one ${h}`);
      if (geo.notes.length === 0 || geo.rows.length === 0) continue;
      const last = geo.rows.reduce((m, r) => Math.max(m, r.bottom), 0);
      expect(last, `h ${h}`).toBeLessThanOrEqual(geo.notes[0]!.top);
    }
    await context.close();
  }, 120_000);
});

describe("the missing-values note names the column (data-notes)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("a KPI titled 'Monthly revenue' on mrr_usd: '3 of 20 rows have no MRR, $', not the title", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const t = await textOf(page, T.kpiRev);
    expect(t).toContain("3 of 20 rows have no MRR, $");
    expect(t).not.toMatch(/have no Monthly revenue|mrr usd|mrr_usd|ariel product metrics/i);
    await context.close();
  }, 60_000);

  it("a KPI titled 'Leads' on amount: '2 of 20 rows have no Amount', not 'Leads'", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const t = await textOf(page, T.kpiLeads);
    expect(t).toContain("2 of 20 rows have no Amount");
    expect(t).not.toContain("have no Leads");
    await context.close();
  }, 60_000);

  it("a LineChart on mrr_usd with no label: '3 of 20 rows have no MRR, $'", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const t = await textOf(page, T.line);
    expect(t).toContain("3 of 20 rows have no MRR, $");
    expect(t).not.toMatch(/mrr usd|mrr_usd/i);
    await context.close();
  }, 60_000);

  it("a LineChart on amount: '2 of 20 rows have no Amount'", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    expect(await textOf(page, T.lineAmt)).toContain("2 of 20 rows have no Amount");
    await context.close();
  }, 60_000);

  it("a BarChart on amount: '2 of 20 rows have no Amount'", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    expect(await textOf(page, "Bars one 5")).toContain("2 of 20 rows have no Amount");
    await context.close();
  }, 60_000);
});

describe("Query details (query-details)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("a LineChart on mrr_usd: Aggregation 'Sum of MRR, $'", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const text = await showQuery(page, T.line);
    expect(text).toContain("Sum of MRR, $");
    expect(text).not.toMatch(/Sum of MRR usd/i);
    await context.close();
  }, 60_000);

  // it.fails until column-names-follow-up implementation merges
  it.fails("a KPI titled 'Leads' over amount reads 'Sum of Amount' (column-names-follow-up)", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const text = await showQuery(page, T.kpiLeads);
    expect(text).toContain("Sum of Amount");
    expect(text).not.toContain("Sum of Leads");
    await context.close();
  }, 60_000);

  // it.fails until column-names-follow-up implementation merges
  it.fails("a KPI titled 'Monthly revenue' over mrr_usd reads 'Sum of MRR, $' (column-names-follow-up)", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const text = await showQuery(page, T.kpiRev);
    expect(text).toContain("Sum of MRR, $");
    expect(text).not.toContain("Sum of Monthly revenue");
    await context.close();
  }, 60_000);

  // it.fails until column-names-follow-up implementation merges
  it.fails("a LineChart over mrr_pln: legend/table read 'MRR, PLN' (column-names-follow-up)", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const t = await textOf(page, T.linePln);
    expect(t).toContain("MRR, PLN");
    expect(t).not.toMatch(/mrr pln|mrr_pln/i);
    await context.close();
  }, 60_000);

  it("a DataTable header is its stored label as written ('MRR, $', 'Monthly revenue')", async () => {
    const { page, context } = await open(`#/dashboards/${dash.id}`);
    const t = await textOf(page, T.tbl);
    expect(t).toContain("MRR, $");
    expect(t).toContain("Monthly revenue");
    expect(t).not.toMatch(/MRR usd/i);
    await context.close();
  }, 60_000);

  it("Copy for AI keeps the keys: 'sum of mrr_usd as mrr'", async () => {
    const r = await s.api("POST", `/api/v1/dashboards/${dash.id}/widgets/kpi-rev/copy`, {});
    expect(r.status).toBe(200);
    expect(String(r.body.forAi)).toContain("sum of mrr_usd as mrr");
  });
});
