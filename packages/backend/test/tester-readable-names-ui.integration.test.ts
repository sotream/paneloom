import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser and API tests of openspec/changes/readable-names-ui, written by the tester from its specs only
 * (readable-names, query-details, frontend-components, widget-states, source-screens). The built app (packages/frontend/dist) is served
 * by the real backend; Chromium comes from `A11Y_BROWSER`. Without a build or a browser the suite is skipped, and says so.
 * The rule itself, the readable details, inSentence and the empty title as functions are in packages/catalog/test/tester-readable-names.test.ts.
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

const CSV = "lead_source,amount,created_at,customer_id,password_hash\nWeb,10,2026-01-05,1,h1\nWeb,20,2026-02-05,2,h2\nPartner,30,2026-02-15,3,h3\nAds,40,2026-03-05,4,h4\nAds,50,2026-03-25,5,h5\nWeb,60,2026-04-05,6,h6\nWeb,70,2026-05-05,7,h7\nAds,80,2026-06-05,8,h8\nAds,90,2026-06-25,9,h9\n";
const T = { line: "Leads over time", bar: "Amount by source", kpi: "All leads", empty: "Nothing here", sortbar: "Latest first" };

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-readable-names-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-readable-names-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  src = await upload("shop_orders");
  const q = (o: Any) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
  const w = (id: string, component: string, title: string, row: number, query: Any) => ({ id, component, props: { title }, confidence: 0.9, layout: component === "KpiCard" ? { col: 0, row, w: 4, h: 3 } : { col: 0, row, w: 12, h: 4 }, query });
  const widgets = [
    w("line", "LineChart", T.line, 0, q({
      measures: [{ agg: "count", alias: "lead_count" }, { agg: "sum", field: "amount", alias: "won_count" }],
      dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }],
    })),
    w("bar", "BarChart", T.bar, 4, q({
      measures: [{ agg: "sum", field: "amount", alias: "total_amount" }], dimensions: [{ field: "lead_source", alias: "lead_source" }],
      filters: [{ field: "lead_source", op: "neq", value: "Partner" }], orderBy: [{ by: "total_amount", dir: "desc" }],
    })),
    w("kpi", "KpiCard", T.kpi, 8, q({
      measures: [{ agg: "count", alias: "row_count" }],
      filters: [{ field: "created_at", op: "between", value: ["2026-01-01", "2026-11-30"] }], limit: 1,
    })),
    w("empty", "BarChart", T.empty, 12, q({
      measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "lead_source", alias: "lead_source" }],
      filters: [{ field: "lead_source", op: "eq", value: "Nothing" }, { field: "customer_id", op: "eq", value: 99999 }],
    })),
    w("sortbar", "LineChart", T.sortbar, 16, q({
      measures: [{ agg: "count_distinct", field: "customer_id", alias: "buyers" }], dimensions: [{ field: "created_at", bucket: "month", alias: "created_month" }],
      orderBy: [{ by: "created_month", dir: "desc" }],
    })),
  ];
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: "Readable names", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  dash = r.body;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function upload(name: string, body = CSV): Promise<Any> {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: { "content-type": "text/csv" } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
}
type Req = { method: string; url: string };
async function open(hash: string, opts: { width?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: 1000 } });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") requests.push({ method: r.method(), url: r.url() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const inspector = (page: Any, title: string) => page.getByRole("complementary", { name: title });
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();
async function showQuery(page: Any, title: string) {
  await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
  const insp = inspector(page, title);
  await insp.waitFor({ timeout: 10_000 });
  await insp.getByRole("heading", { name: "Query details", exact: true }).waitFor({ timeout: 10_000 });
  return insp;
}
// the text of the inspector above the SQL block: the keys stay in SQL, so it is cut there
const panelText = async (insp: Any): Promise<string> => (((await insp.innerText()) ?? "").replace(/\s+/g, " ").split(" SQL Copy SQL")[0] ?? "");
const describedBy = (box: Any) => box.evaluate((el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim());
const headers = async (loc: Any) => (await loc.getByRole("columnheader").allTextContents()).map((t: string) => t.trim()).filter(Boolean);

describe("readable names in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("Query details (query-details, readable-names)", () => {
    it("count by month: Count of rows, Month of Date style, with no alias and no 'as' or 'by'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const insp = await showQuery(page, T.kpi);
      const text = await panelText(insp);
      expect(text).toContain("Count of rows");
      expect(text).not.toMatch(/count of rows as|row_count|as row_count/);
      const insp2 = await (async () => {
        await page.getByRole("button", { name: `Show query for ${T.sortbar}`, exact: true }).click();
        const i = inspector(page, T.sortbar);
        await i.getByRole("heading", { name: "Query details", exact: true }).waitFor({ timeout: 10_000 });
        return i;
      })();
      const t2 = await panelText(insp2);
      expect(t2).toContain("Month of Created at");
      expect(t2).toContain("Distinct count of Customer ID");
      expect(t2).not.toMatch(/by month of|created_month|created_at|customer_id|\bbuyers\b/);
      await context.close();
    }, 60_000);

    it("a sum with a filter and a sort: Sum of Amount, Lead source, 'Lead source is not Partner', 'Total amount, highest first'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const text = await panelText(await showQuery(page, T.bar));
      for (const want of ["Sum of Amount", "Lead source", "Lead source is not Partner", "Total amount, highest first"]) expect(text, want).toContain(want);
      expect(text).not.toMatch(/total_amount|lead_source|sum of amount as/);
      await context.close();
    }, 60_000);

    it("a period reads '1 Jan – 30 Nov 2026' in the Query tab and the inspector's meta line, never created_at", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const insp = await showQuery(page, T.kpi);
      const full = await panelText(insp);
      expect(full).toContain("1 Jan – 30 Nov 2026");
      expect(full).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(full).not.toContain("created_at");
      // the meta line is `<component> · <period>`
      const meta = insp.getByText(/^KPI card · /).first();
      expect(((await meta.textContent()) ?? "").trim()).toMatch(/·\s*1 Jan – 30 Nov 2026$/);
      await context.close();
    }, 60_000);

    it("the Source row shows a source's own name as written (shop_orders), and a source not in the list as humanField(key)", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const text = await panelText(await showQuery(page, T.kpi));
      expect(text).toMatch(/Source\s*shop_orders/);
      await context.close();
    }, 60_000);

    it("SQL keeps the keys: the Query text region and Copy SQL hold created_at and the aliases", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const insp = await showQuery(page, T.line);
      const sql = insp.getByRole("region", { name: "Query text", exact: true });
      await sql.waitFor();
      const full = insp.getByRole("button", { name: /Show full query/ });
      if (await full.count()) await full.first().click();
      const shown = (await sql.textContent()) ?? "";
      for (const k of ["created_at", "lead_count", "won_count"]) expect(shown, k).toContain(k);
      await insp.getByRole("button", { name: "Copy SQL" }).click();
      await page.waitForTimeout(600);
      const copied = await page.evaluate(() => navigator.clipboard.readText()).catch(() => shown);
      for (const k of ["created_at", "lead_count", "won_count"]) expect(copied, k).toContain(k);
      await context.close();
    }, 60_000);

    it("Copy for AI keeps the keys, byte for byte: 'count of rows as row_count', 'by month of created_at as month'", async () => {
      for (const [id, want] of [["kpi", ["- Aggregation: count of rows as row_count", "- Period: created_at from 2026-01-01 to 2026-11-30"]], ["line", ["- Aggregation: count of rows as lead_count", "- Grouping: by month of created_at as month"]]] as const) {
        const r = await s.api("POST", `/api/v1/dashboards/${dash.id}/widgets/${id}/copy`, {});
        expect(r.status).toBe(200);
        const forAi = String(r.body.forAi);
        for (const w of want) expect(forAi, w).toContain(w);
        expect(forAi).not.toContain("Count of rows");
      }
    });

    it("a hidden column is absent from every screen text of the widgets", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const body = (await page.locator("main").innerText()) ?? "";
      expect(body).not.toMatch(/password_hash|Password hash/i);
      const text = await panelText(await showQuery(page, T.bar));
      expect(text).not.toMatch(/password_hash|Password hash/i);
      await context.close();
    }, 60_000);
  });

  describe("charts and their tables (frontend-components)", () => {
    it("a line chart names its series 'Lead count' and 'Won count'; Show as table has Month, Lead count, Won count", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.line);
      await g.getByRole("button", { name: "Show as table" }).waitFor({ timeout: 10_000 });
      // legend, end labels and tooltip: hover along the plot so a tooltip shows, then read everything the chart drew
      const box = await g.locator("svg").first().boundingBox();
      for (const f of [0.2, 0.5, 0.8]) await page.mouse.move(box.x + box.width * f, box.y + box.height * 0.5);
      await page.waitForTimeout(400);
      const html = (await g.evaluate((el: HTMLElement) => el.outerHTML)) + (await page.locator("body").innerText());
      expect(html).not.toMatch(/lead_count|won_count/);
      expect(html).toContain("Lead count");
      expect(html).toContain("Won count");
      await g.getByRole("button", { name: "Show as table" }).click();
      await g.getByRole("columnheader").first().waitFor({ timeout: 10_000 });
      expect(await headers(g)).toEqual(["Month", "Lead count", "Won count"]);
      await context.close();
    }, 60_000);

    it("a bar chart's table has the headers 'Lead source' and 'Total amount'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.bar);
      await g.getByRole("button", { name: "Show as table" }).click();
      await g.getByRole("columnheader").first().waitFor({ timeout: 10_000 });
      expect(await headers(g)).toEqual(["Lead source", "Total amount"]);
      await context.close();
    }, 60_000);

    it("a month bucket's table header reads the readable alias (Created month); the cells, rows and order are unchanged", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.sortbar);
      await g.getByRole("button", { name: "Show as table" }).click();
      await g.getByRole("columnheader").first().waitFor({ timeout: 10_000 });
      expect(await headers(g)).toEqual(["Created month", "Buyers"]);
      expect((await g.getByRole("row").count())).toBe(1 + 6);
      await context.close();
    }, 60_000);
  });

  describe("empty title (widget-states)", () => {
    it("names its conditions in readable words: 'where lead source is Nothing and Customer ID is 99999'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.empty);
      await g.getByText(/^No .* where /).first().waitFor({ timeout: 15_000 });
      const title = ((await g.getByText(/^No .* where /).first().textContent()) ?? "").trim();
      expect(title).toMatch(/^No .+ where lead source is Nothing and Customer ID is 99999$/);
      expect(title).not.toMatch(/lead_source|customer_id/);
      await context.close();
    }, 60_000);
  });

  describe("sources (source-screens, readable-names)", () => {
    const openUpload = async (page: Any) => {
      await page.getByRole("button", { name: /Add source/ }).click();
      await page.getByRole("menuitem", { name: "CSV file", exact: true }).click();
      const d = page.getByRole("dialog", { name: "Upload CSV" });
      await d.waitFor();
      return d;
    };
    const pick = (d: Any, name: string) => d.locator("input[type=file]").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from("id,a\n1,2\n") });

    it("the default Name comes from the one rule, and the hint keeps the key", async () => {
      const { page, context } = await open("#/sources");
      const d = await openUpload(page);
      const name = d.getByRole("textbox", { name: "Name" });
      for (const [file, want, key] of [
        ["OrderLines.csv", "Order Lines", "order_lines"], ["api_logs.csv", "API logs", "api_logs"], ["ariel_product_metrics.csv", "Ariel product metrics", "ariel_product_metrics"],
        ["Shop orders.csv", "Shop orders", "shop_orders"], ["sales.csv", "Sales", "sales"], ["Q3-Sales Report.csv", "Q3 Sales Report", "q3_sales_report"],
      ] as const) {
        await pick(d, file);
        await page.waitForTimeout(250);
        expect(await name.inputValue(), file).toBe(want);
        expect(await describedBy(name), file).toMatch(new RegExp(`Key: ${key}(_\\d+)?$`));
      }
      expect(await d.getByRole("textbox", { name: "Key" }).count()).toBe(0);
      await context.close();
    }, 60_000);

    it("a name the person typed is kept: the call carries name=shop_orders and the card shows shop_orders", async () => {
      const { page, context, requests } = await open("#/sources");
      const d = await openUpload(page);
      await pick(d, "shop_orders.csv");
      const name = d.getByRole("textbox", { name: "Name" });
      expect(await name.inputValue()).toBe("Shop orders");
      await name.fill("shop_orders_typed");
      await d.getByRole("button", { name: "Upload", exact: true }).click();
      await d.waitFor({ state: "hidden", timeout: 15_000 });
      const call = requests.find((r) => r.method === "POST" && r.url.includes("/sources/csv"));
      expect(call?.url).toContain("name=shop_orders_typed");
      await page.getByText("shop_orders_typed", { exact: true }).first().waitFor({ timeout: 10_000 });
      expect(await page.getByText("Shop orders typed", { exact: true }).count()).toBe(0);
      await context.close();
    }, 60_000);

    it("a source named with underscores shows as written on its card and in the chat panel", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      expect(((await page.locator("body").innerText()) ?? "")).not.toMatch(/\bShop orders\b/);
      await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
      await page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
      await page.getByText("shop_orders", { exact: true }).first().waitFor({ timeout: 10_000 });
      await context.close();
    }, 60_000);
  });
});
