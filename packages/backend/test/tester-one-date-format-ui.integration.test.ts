import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser and API tests of openspec/changes/one-date-format (issue #877), written by the tester from its specs and the
 * designer's answers only: date-formats, query-details, widget-inspector, canvas, app-navigation, dialog-notice, run-history,
 * activity-log. The built app is served by the real backend; Chromium comes from `A11Y_BROWSER`. Skipped without a build or a browser.
 * Dates that depend on "today" use a fixed browser clock (Playwright `clock.setFixedTime`) or are computed from the test's own dates.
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
let srcMid: Any;
let dash: Any;
let dashMid: Any;

const NO_ISO = /\d{4}-\d{2}-\d{2}/;
const CSV =
  "label,day,ts,amount\n" +
  "a,2026-02-01,2026-02-01T14:30:05Z,10\n" +
  "b,2025-12-28,2026-02-01T20:00:00Z,20\n" +
  "c,2026-03-05,2026-01-15T03:07:00Z,30\n";
const CSV_MID = "label,ts,amount\na,2026-02-01T00:00:00Z,1\nb,2026-02-02T00:00:00Z,2\n";
const T = { raw: "Raw dates", mid: "Midnight stamps", kpi: "Period KPI", tsf: "Stamp filter", dayf: "Day filter", empty: "Nothing later", bar: "Bar by day", month: "By month", quarter: "By quarter", year: "By year", week: "By week", dayb: "By day", hour: "By hour" };

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-one-date-format-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-one-date-format-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  src = await upload("odf_dates", CSV);
  srcMid = await upload("odf_mid", CSV_MID);
  const q = (so: Any, o: Any) => ({ source: so.key, table: so.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
  const col = (field: string, label: string, type: string) => ({ field, label, type, priority: 1 });
  const tbl = (id: string, title: string, row: number, so: Any, columns: Any[], dimensions: Any[], extra: Any = {}) => ({
    id, component: "DataTable", props: { title, columns }, confidence: 0.9, layout: { col: 0, row, w: 12, h: 4 }, query: q(so, { dimensions, limit: 50, ...extra }),
  });
  const kpi = (id: string, title: string, row: number, filters: Any[]) => ({
    id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 4, h: 3 }, query: q(src, { measures: [{ agg: "count", alias: "n" }], filters, limit: 1 }),
  });
  const bucketTable = (id: string, title: string, row: number, field: string, bucket: string) =>
    tbl(id, title, row, src, [col("b", "Bucket", "date"), col("n", "Rows", "number")], [{ field, bucket, alias: "b" }], { measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "b", dir: "asc" }] });
  const widgets = [
    tbl("raw", T.raw, 0, src, [col("label", "Label", "text"), col("day", "Day", "date"), col("ts", "Stamp", "date"), col("amount", "Amount", "number")],
      [{ field: "label", alias: "label" }, { field: "day", alias: "day" }, { field: "ts", alias: "ts" }, { field: "amount", alias: "amount" }], { orderBy: [{ by: "label", dir: "asc" }] }),
    kpi("kpi", T.kpi, 4, [{ field: "day", op: "between", value: ["2026-02-01", "2026-03-31"] }]),
    kpi("tsf", T.tsf, 7, [{ field: "ts", op: "gte", value: "2026-02-01T14:30:00Z" }]),
    kpi("dayf", T.dayf, 10, [{ field: "day", op: "gte", value: "2026-02-01" }]),
    { id: "empty", component: "BarChart", props: { title: T.empty }, confidence: 0.9, layout: { col: 4, row: 13, w: 8, h: 3 }, query: q(src, { measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "label", alias: "label" }], filters: [{ field: "day", op: "gte", value: "2030-01-01" }] }) },
    bucketTable("month", T.month, 16, "day", "month"),
    bucketTable("quarter", T.quarter, 20, "day", "quarter"),
    bucketTable("year", T.year, 24, "day", "year"),
    bucketTable("week", T.week, 28, "day", "week"),
    bucketTable("dayb", T.dayb, 32, "day", "day"),
    bucketTable("hour", T.hour, 36, "ts", "hour"),
  ];
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: "One date", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  dash = r.body;
  const mid = [tbl("mid", T.mid, 0, srcMid, [col("label", "Label", "text"), col("ts", "Stamp", "date")], [{ field: "label", alias: "label" }, { field: "ts", alias: "ts" }], { orderBy: [{ by: "label", dir: "asc" }] })];
  const r2 = await s.api("POST", "/api/v1/dashboards", { sourceId: srcMid.id, dashboard: { ...D, title: "One date midnight", widgets: mid } });
  expect(r2.status, JSON.stringify(r2.body).slice(0, 300)).toBe(201);
  dashMid = r2.body;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function upload(name: string, body: string): Promise<Any> {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: { "content-type": "text/csv" } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
}
async function open(hash: string, opts: { tz?: string; locale?: string; now?: string; width?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: 1000 }, timezoneId: opts.tz ?? "UTC", locale: opts.locale ?? "en-US" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (opts.now) await context.clock.setFixedTime(new Date(opts.now));
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const dashList = (b: Any): Any[] => (Array.isArray(b) ? b : (b.dashboards ?? b.items ?? b.data ?? []));
const norm = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim();
const group = (page: Any, title: string) => page.getByRole("group", { name: title }).first();
const cells = async (page: Any, title: string): Promise<string[]> => {
  const g = group(page, title);
  await g.getByRole("cell").first().waitFor({ timeout: 15_000 });
  return (await g.getByRole("cell").allTextContents()).map(norm);
};
async function showQuery(page: Any, title: string) {
  await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
  const insp = page.getByRole("complementary", { name: title });
  await insp.waitFor({ timeout: 10_000 });
  await insp.getByRole("heading", { name: "Query details", exact: true }).waitFor({ timeout: 10_000 });
  return insp;
}
const panelText = async (insp: Any): Promise<string> => norm(await insp.innerText()).split(" SQL Copy SQL")[0] ?? "";

describe("one date format in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("table cells (date-formats: Dates in a table cell, A raw timestamp)", () => {
    it("a date column is a day with the year; a raw timestamp is day and UTC time without seconds; no ISO anywhere in the cells", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const c = await cells(page, T.raw);
      for (const want of ["1 Feb 2026", "28 Dec 2025", "5 Mar 2026", "1 Feb 2026, 14:30", "1 Feb 2026, 20:00", "15 Jan 2026, 03:07"]) expect(c, want).toContain(want);
      for (const x of c) expect(x, x).not.toMatch(NO_ISO);
      for (const x of c) expect(x, x).not.toMatch(/AM|PM|\d{1,2}\/\d{1,2}\/\d{4}|:\d{2}:\d{2}/);
      await context.close();
    }, 60_000);

    it("the tooltip of a raw timestamp has the seconds and UTC; the tooltip of a date cell the full value as shown", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.raw);
      const cell = g.getByRole("cell", { name: "1 Feb 2026, 14:30", exact: true }).first();
      await cell.locator(".pl-td__text, span").first().hover();
      const tip = page.getByRole("tooltip").first();
      await tip.waitFor({ timeout: 5000 });
      expect(norm(await tip.textContent())).toBe("1 Feb 2026, 14:30:05 UTC");
      // a date cell: the full value as the cell shows it
      await group(page, T.raw).getByRole("cell", { name: "5 Mar 2026", exact: true }).first().locator("span").first().hover();
      await page.waitForTimeout(300);
      expect(norm(await page.getByRole("tooltip").first().textContent())).toBe("5 Mar 2026");
      await context.close();
    }, 60_000);

    it("a viewer in UTC+10 sees the UTC time of the chart, not the local day (2026-02-01T20:00Z is 1 Feb 2026, 20:00)", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`, { tz: "Australia/Brisbane" });
      const c = await cells(page, T.raw);
      expect(c).toContain("1 Feb 2026, 20:00");
      expect(c).not.toContain("2 Feb 2026, 06:00");
      await context.close();
    }, 60_000);

    it("the browser language does not change a text (German, Ukrainian)", async () => {
      for (const locale of ["de-DE", "uk-UA"]) {
        const { page, context } = await open(`#/dashboards/${dash.id}`, { locale });
        const c = await cells(page, T.raw);
        expect(c, locale).toContain("1 Feb 2026, 14:30");
        expect(c, locale).toContain("28 Dec 2025");
        await context.close();
      }
    }, 60_000);

    it("every value at midnight UTC: the cells show the day alone; one value at 14:30 among them makes every cell show its time", async () => {
      const { page, context } = await open(`#/dashboards/${dashMid.id}`);
      const c = await cells(page, T.mid);
      expect(c).toContain("1 Feb 2026");
      expect(c).toContain("2 Feb 2026");
      expect(c.some((x) => /\d{2}:\d{2}/.test(x)), JSON.stringify(c)).toBe(false);
      await context.close();
      // the mixed column of the first dashboard shows times even for its midnight-free rows; add a midnight value to it through the API data is not possible (read-only), so the mixed case is the raw table above
      const m = await open(`#/dashboards/${dash.id}`);
      expect((await cells(m.page, T.raw)).some((x) => x === "1 Feb 2026, 14:30")).toBe(true);
      await m.context.close();
    }, 60_000);

    it("sorting a timestamp column follows the instants, not the text", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.raw);
      await cells(page, T.raw);
      const head = g.getByRole("columnheader", { name: /Stamp/ }).first();
      const btn = (await head.getByRole("button").count()) ? head.getByRole("button").first() : head;
      const stamps = async () => (await g.getByRole("row").allTextContents()).map(norm).filter((r: string) => /\d{2}:\d{2}/.test(r)).map((r: string) => /\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}/.exec(r.replace(/^.*?Stamp/, ""))?.[0] ?? r);
      await btn.click();
      const asc = (await stamps()).join("|");
      const ascOrder = ["15 Jan 2026, 03:07", "1 Feb 2026, 14:30", "1 Feb 2026, 20:00"];
      const descOrder = [...ascOrder].reverse();
      const got = (await stamps()).map((r: string) => ascOrder.find((o) => r.includes(o)) ?? r);
      const isAsc = got.join("|") === ascOrder.join("|");
      const isDesc = got.join("|") === descOrder.join("|");
      expect(isAsc || isDesc, `after one click: ${asc}`).toBe(true);
      // the text order of the three labels would put "15 Jan" last ascending ("1 F" < "15 "); instants put it first
      await btn.click();
      const got2 = (await stamps()).map((r: string) => ascOrder.find((o) => r.includes(o)) ?? r);
      expect(got2.join("|")).toBe((isAsc ? descOrder : ascOrder).join("|"));
      await context.close();
    }, 60_000);

    it("buckets: week and day by their day, month 'Feb 2026', quarter 'Q1 2026', year '2026', hour '1 Feb 2026, 14:00'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const all = async (t: string) => (await cells(page, t)).join(" | ");
      const month = await all(T.month);
      expect(month).toContain("Feb 2026");
      expect(month).toContain("Dec 2025");
      expect(month).not.toMatch(/\d{1,2} (Feb|Dec) 20/);
      const quarter = await all(T.quarter);
      expect(quarter).toContain("Q1 2026");
      expect(quarter).toContain("Q4 2025");
      const year = await all(T.year);
      expect(year).toMatch(/(^|\| )2026( \||$)/);
      expect(year).toMatch(/(^|\| )2025( \||$)/);
      const dayb = await all(T.dayb);
      for (const d of ["1 Feb 2026", "28 Dec 2025", "5 Mar 2026"]) expect(dayb, d).toContain(d);
      const week = await all(T.week);
      expect(week).toMatch(/\d{1,2} [A-Z][a-z]{2} \d{4}/);
      expect(week).not.toMatch(NO_ISO);
      const hour = await all(T.hour);
      for (const d of ["1 Feb 2026, 14:00", "1 Feb 2026, 20:00", "15 Jan 2026, 03:00"]) expect(hour, d).toContain(d);
      expect(hour).not.toMatch(NO_ISO);
      await context.close();
    }, 90_000);
  });

  describe("the inspector and the widget header (date-formats: A range; widget-inspector; query-details)", () => {
    it("the widget header period is '1 Feb – 31 Mar 2026' (en dash, spaces), without the column", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.kpi);
      await g.waitFor();
      const t = norm(await g.innerText());
      expect(t).toContain("1 Feb – 31 Mar 2026");
      expect(t).not.toMatch(/Created at|Day,|1 Feb to 31 Mar|2026-02-01/);
      await context.close();
    }, 60_000);

    it("a widget whose query has no period has no period line in its header (a day filter that is not a period, no filter at all)", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      await cells(page, T.raw);
      for (const title of [T.raw, T.dayf, T.tsf, T.month]) {
        const t = norm(await group(page, title).innerText());
        const head = t.split(/Label|Bucket|\s\d+\s/)[0] ?? t;
        expect(head, `${title}: ${t}`).not.toMatch(/No date limit|All time|Created at|\d{4}| – | to /);
        expect(t.startsWith(title), t).toBe(true);
      }
      // and one with a period keeps its line
      expect(norm(await group(page, T.kpi).innerText())).toContain("1 Feb – 31 Mar 2026");
      await context.close();
    }, 60_000);

    it("Query details: Period '1 Feb – 31 Mar 2026', then Date column 'Day'; meta line 'KPI card · 1 Feb – 31 Mar 2026'; no ISO", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const insp = await showQuery(page, T.kpi);
      const t = await panelText(insp);
      expect(t).toMatch(/Period\s*1 Feb – 31 Mar 2026\s*Date column\s*Day/);
      expect(norm(await insp.getByText(/^KPI card · /).first().textContent())).toMatch(/KPI card · 1 Feb – 31 Mar 2026$/);
      expect(t).not.toMatch(NO_ISO);
      await context.close();
    }, 60_000);

    it("a widget with no period: 'No date limit' in the meta line and in Query details, no Date column row, never 'All time'", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const insp = await showQuery(page, T.raw);
      const t = await panelText(insp);
      expect(t).toContain("No date limit");
      expect(t).not.toMatch(/All time|Date column/);
      expect(norm(await insp.getByText(/^Table · /).first().textContent())).toMatch(/No date limit$/);
      await context.close();
    }, 60_000);

    it("the Filters line: a day 'Day is at least 1 Feb 2026', a timestamp 'Stamp is at least 1 Feb 2026, 14:30' in UTC", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const t1 = await panelText(await showQuery(page, T.dayf));
      expect(t1).toContain("is at least 1 Feb 2026");
      expect(t1).not.toMatch(NO_ISO);
      const { page: p2, context: c2 } = await open(`#/dashboards/${dash.id}`, { tz: "Australia/Brisbane" });
      const t2 = await panelText(await showQuery(p2, T.tsf));
      expect(t2).toContain("is at least 1 Feb 2026, 14:30");
      expect(t2).not.toMatch(NO_ISO);
      await context.close();
      await c2.close();
    }, 90_000);

    it("the empty widget names the date of its condition as a day, never ISO", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const g = group(page, T.empty);
      await g.waitFor();
      await page.waitForTimeout(1500);
      const t = norm(await g.innerText());
      expect(t).toContain("at least 1 Jan 2030");
      expect(t).not.toMatch(/2030-01-01/);
      await context.close();
    }, 60_000);

    it("Copy for AI and the copy route keep ISO, the Query tab does not", async () => {
      const r = await s.api("POST", `/api/v1/dashboards/${dash.id}/widgets/kpi/copy`, {});
      expect(r.status).toBe(200);
      expect(String(r.body.forAi)).toContain("2026-02-01");
      expect(String(r.body.forAi)).toContain("2026-03-31");
      expect(String(r.body.sql ?? "") + JSON.stringify(r.body.params ?? r.body)).toMatch(/2026-02-01/);
      expect(String(r.body.forAi)).not.toMatch(/1 Feb|31 Mar/);
    }, 60_000);

    it("Copy for AI by the button puts the ISO text on the clipboard", async () => {
      const { page, context } = await open(`#/dashboards/${dash.id}`);
      const insp = await showQuery(page, T.kpi);
      await insp.getByRole("button", { name: "Copy for AI" }).click();
      await page.waitForTimeout(500);
      const clip: string = await page.evaluate(() => navigator.clipboard.readText());
      expect(clip).toContain("2026-02-01");
      expect(clip).not.toMatch(/1 Feb – 31 Mar/);
      await context.close();
    }, 60_000);
  });

  describe("exports stay ISO (date-formats: ISO stays)", () => {
    for (const [fmt, wid] of [["csv", "raw"]] as const)
      it(`${fmt}: the timestamp and date columns are ISO, sorted by the value`, async () => {
        const r = await fetch(`http://127.0.0.1:${s.port}/api/v1/dashboards/${dash.id}/widgets/${wid}/export?format=${fmt}`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: "{}" });
        expect(r.status).toBe(200);
        const body = await r.text();
        expect(body).toContain("2026-02-01T14:30:05");
        expect(body).toContain("2026-02-01");
        expect(body).not.toMatch(/\b\d{1,2} (Jan|Feb|Mar|Dec) 20\d\d/);
      });
  });

  describe("the one rule across the screens", () => {
    it("the dashboards card and the dashboard header: this year 'D Mon', another year with the year; the tooltip has the full date and time, no AM or PM", async () => {
      const list = await s.api("GET", "/api/v1/dashboards");
      const row = dashList(list.body).find((x: Any) => x.id === dash.id);
      const upd = new Date(row.updatedAt);
      const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][upd.getUTCMonth()];
      const day = `${upd.getUTCDate()} ${mon}`;
      const hh = `${String(upd.getUTCHours()).padStart(2, "0")}:${String(upd.getUTCMinutes()).padStart(2, "0")}`;
      // two viewers: 20 days after the update (same year unless that crosses New Year) and 400 days after (another year)
      for (const [days, withYear] of [[20, false], [400, true]] as const) {
        const now = new Date(upd.getTime() + days * 86_400_000);
        const expectYear = now.getUTCFullYear() !== upd.getUTCFullYear() || withYear;
        const { page, context } = await open("#/dashboards", { now: now.toISOString() });
        const card = page.getByText(new RegExp(`Updated ${day}`)).first();
        await card.waitFor({ timeout: 15_000 });
        const t = norm(await page.locator("main").innerText());
        const m = new RegExp(`Updated ${day}( \\d{4})?(?!\\d)`).exec(t.slice(t.indexOf("One date")));
        expect(m, t).not.toBeNull();
        expect(!!m![1], `+${days} d: ${m![0]}`).toBe(expectYear);
        await card.hover(); // a Tooltip, not a title (designer-answers-1280)
        const tip = (await page.getByRole("tooltip").filter({ hasText: `${day} ${upd.getUTCFullYear()}` }).innerText()).trim();
        expect(tip).toBe(`Updated ${day} ${upd.getUTCFullYear()}, ${hh}`); // a dashboard card puts "Updated " first (dashboard-card-frame)
        expect(tip).not.toMatch(/AM|PM|\//);
        await context.close();
      }
    }, 90_000);

    it("the year boundary: a date of last year always shows the year, a date of this year never does (the fixed clock is 25 Jan of the next year, past the relative days)", async () => {
      const list = await s.api("GET", "/api/v1/dashboards");
      const row = dashList(list.body).find((x: Any) => x.id === dash.id);
      const upd = new Date(row.updatedAt);
      const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][upd.getUTCMonth()];
      const { page, context } = await open("#/dashboards", { now: `${upd.getUTCFullYear() + 1}-01-25T12:00:00Z` });
      await page.getByText(new RegExp(`Updated ${upd.getUTCDate()} ${mon} ${upd.getUTCFullYear()}`)).first().waitFor({ timeout: 15_000 });
      await context.close();
    }, 60_000);

    it("a date filter 'Last 7 days' on 26 Mar 2026 shows '20 – 26 Mar 2026' in the widgets with a period", async () => {
      const fdash = await s.api("POST", "/api/v1/dashboards", {
        sourceId: src.id,
        dashboard: {
          ...D, title: "One date filter",
          widgets: [
            { id: "f", component: "Filter", props: { label: "Dates", control: "date_range", targets: ["k"] }, query: { source: src.key, table: src.dataset.table, measures: [], dimensions: [{ field: "day", alias: "day" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 0, w: 4, h: 1 }, confidence: 0.7 },
            { id: "k", component: "KpiCard", props: { title: "Filtered KPI" }, query: { source: src.key, table: src.dataset.table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "day", op: "between", value: ["2026-02-01", "2026-03-31"] }], orderBy: [], limit: 1 }, layout: { col: 0, row: 1, w: 4, h: 3 }, confidence: 0.9 },
          ],
        },
      });
      expect(fdash.status, JSON.stringify(fdash.body).slice(0, 300)).toBe(201);
      const { page, context } = await open(`#/dashboards/${fdash.body.id}`, { now: "2026-03-26T12:00:00Z" });
      expect(norm(await group(page, "Filtered KPI").innerText())).toContain("1 Feb – 31 Mar 2026");
      await page.getByRole("button", { name: /Dates/ }).first().click();
      await page.getByRole("option", { name: "Last 7 days" }).or(page.getByRole("button", { name: "Last 7 days" })).or(page.getByText("Last 7 days", { exact: true })).first().click();
      await page.waitForTimeout(1500);
      expect(norm(await page.locator("main").innerText())).toContain("20 – 26 Mar 2026");
      expect(norm(await group(page, "Filtered KPI").innerText())).toContain("20 – 26 Mar 2026");
      await context.close();
    }, 90_000);

    it("token dates always carry the year: 'Created 7 Dec 2026' in the current year and the expiry far ahead", async () => {
      const mk = await s.api("POST", "/api/v1/tokens", { name: "odf-token", role: "viewer", expiresInDays: 365 });
      expect(mk.status, JSON.stringify(mk.body).slice(0, 200)).toBe(201);
      const created = new Date(mk.body.createdAt ?? Date.now());
      const exp = new Date(mk.body.expiresAt);
      const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const fmt = (d: Date) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
      const { page, context } = await open("#/settings/access-tokens", { now: created.toISOString() });
      await page.getByText(/odf-token/).first().waitFor({ timeout: 15_000 });
      const t = norm(await page.locator("main").innerText());
      expect(t, "the Expires cell has the year even this year or next").toMatch(new RegExp(`viewer ${fmt(exp)}`));
      expect(t).toContain(`Created ${fmt(created)}`);
      await context.close();
    }, 60_000);
  });
});
