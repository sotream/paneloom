import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser and API tests of openspec/changes/readable-data-notes (#1106 item 3), written by the tester from its specs only
 * (data-notes, query-details, readable-names). The built app (packages/frontend/dist) is served
 * by the real backend; Chromium comes from `A11Y_BROWSER`. Without a build or a browser the suite is skipped, and says so.
 * The functions are in packages/catalog/test/tester-readable-data-notes.test.ts.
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

// 10 rows: 4 have no amount, 2 have no mrr_usd
const CSV = "lead_source,amount,mrr_usd,created_at\nWeb,10,5,2026-01-05\nWeb,,6,2026-02-05\nPartner,,7,2026-02-15\nAds,40,8,2026-03-05\nAds,,9,2026-03-25\nWeb,60,,2026-04-05\nWeb,70,,2026-05-05\nAds,,12,2026-06-05\nAds,90,13,2026-06-25\nAds,100,14,2026-07-05\n";
const T = { kpi: "MRR, $", line: "MRR over time", bar: "Amount by source", table: "Amount table" };

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-readable-data-notes-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-readable-data-notes-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const r0 = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent("ariel_product_metrics")}`, undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
  expect(r0.status, JSON.stringify(r0.body).slice(0, 200)).toBe(201);
  src = r0.body;
  const q = (o: Any) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
  const w = (id: string, component: string, props: Any, row: number, query: Any) => ({ id, component, props, confidence: 0.9, layout: component === "KpiCard" ? { col: 0, row, w: 4, h: 3 } : { col: 0, row, w: 12, h: 4 }, query });
  const widgets = [
    w("kpi", "KpiCard", { title: T.kpi }, 0, q({ measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], limit: 1 })),
    w("line", "LineChart", { title: T.line }, 3, q({
      measures: [{ agg: "sum", field: "mrr_usd", alias: "mrr" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }],
    })),
    w("bar", "BarChart", { title: T.bar }, 7, q({
      measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "lead_source", alias: "lead_source" }], orderBy: [{ by: "total", dir: "desc" }],
    })),
    w("table", "DataTable", {
      title: T.table, columns: [{ field: "lead_source", label: "Source", type: "text", priority: 1 }, { field: "total", label: "Amount, $", type: "number", priority: 2 }],
    }, 11, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "lead_source", alias: "lead_source" }], orderBy: [{ by: "total", dir: "desc" }] })),
  ];
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: "Readable data notes", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  dash = r.body;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(hash: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1400 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();
// the text of a widget, whitespace collapsed
const textOf = async (page: Any, title: string): Promise<string> => {
  const g = group(page, title);
  await g.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  return ((await g.innerText()) ?? "").replace(/\s+/g, " ");
};
const noteOf = (text: string): string => text.match(/\d+ of \d+ [^.]*? have no [^·]*?(?=$|\s{2,}|Show |Last |First )/)?.[0] ?? "";
async function showQuery(page: Any, title: string): Promise<string> {
  await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
  const insp = page.getByRole("complementary", { name: title });
  await insp.waitFor({ timeout: 10_000 });
  await insp.getByRole("heading", { name: "Query details", exact: true }).waitFor({ timeout: 10_000 });
  return (((await insp.innerText()) ?? "").replace(/\s+/g, " ").split(" SQL Copy SQL")[0] ?? "");
}

describe("readable data notes in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("missing-values note (data-notes)", () => {
    it("a KPI titled 'MRR, $': '2 of 10 rows have no MRR, $', no table name, no 'mrr usd'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const t = await textOf(page, T.kpi);
      expect(t).toContain("2 of 10 rows have no MRR, $");
      expect(t).not.toMatch(/ariel product metrics|mrr usd|mrr_usd/i);
      await context.close();
    }, 60_000);

    it("a table column labelled 'Amount, $': '4 of 10 rows have no Amount, $'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const t = await textOf(page, T.table);
      expect(t).toContain("4 of 10 rows have no Amount, $");
      expect(t).not.toMatch(/ariel product metrics/i);
      await context.close();
    }, 60_000);

    it("a bar chart with no stored label: '4 of 10 rows have no Amount'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const t = await textOf(page, T.bar);
      expect(t).toContain("4 of 10 rows have no Amount");
      expect(t).not.toMatch(/ariel product metrics|\bamount\b/);
      await context.close();
    }, 60_000);

    // it.fails until data-note-stacking is merged (data-notes: humanColumn)
    it.fails("a line chart with mrr_usd and no label: '2 of 10 rows have no MRR, $', no underscore", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const t = await textOf(page, T.line);
      expect(t).toContain("2 of 10 rows have no MRR, $");
      expect(t).not.toMatch(/ariel product metrics|mrr_usd|mrr usd/i);
      await context.close();
    }, 60_000);

    it("the note exists on every widget and never names the table (current behaviour kept)", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      for (const title of [T.kpi, T.line, T.bar, T.table]) {
        const t = await textOf(page, title);
        expect(noteOf(t) || t, title).toMatch(/\d+ of 10 /);
        expect(t, title).not.toContain("ariel product metrics");
      }
      await context.close();
    }, 90_000);
  });

  describe("Query details (query-details)", () => {
    it("a KPI titled 'MRR, $': Aggregation 'Sum of MRR, $'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const text = await showQuery(page, T.kpi);
      expect(text).toContain("Sum of MRR, $");
      expect(text).not.toContain("Sum of Mrr usd");
      expect(text).not.toContain("Sum of MRR usd");
      await context.close();
    }, 60_000);

    // it.fails until data-note-stacking is merged (query-details: humanColumn)
    it.fails("a line chart with no label: 'Sum of MRR, $'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const text = await showQuery(page, T.line);
      expect(text).toContain("Sum of MRR, $");
      expect(text).not.toContain("MRR usd");
      expect(text).not.toContain("Mrr usd");
      await context.close();
    }, 60_000);

    it("a table column labelled 'Amount, $': 'Sum of Amount, $'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      expect(await showQuery(page, T.table)).toContain("Sum of Amount, $");
      await context.close();
    }, 60_000);

    it("a bar chart with no stored label keeps 'Sum of Amount'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      expect(await showQuery(page, T.bar)).toContain("Sum of Amount");
      await context.close();
    }, 60_000);

    it("Copy for AI keeps the keys: 'sum of mrr_usd as mrr'", async () => {
      const r = await s.api("POST", `/api/v1/dashboards/${dash.id}/widgets/kpi/copy`, {});
      expect(r.status).toBe(200);
      expect(String(r.body.forAi)).toContain("sum of mrr_usd as mrr");
    });
  });
});
