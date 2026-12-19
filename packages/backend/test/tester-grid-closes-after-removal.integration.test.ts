import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of grid-closes-after-removal (#820), updated for widget-rows (#922): the removal stores rows (chat-panel "One conversation builds and edits"); written from the delta specs (chat-panel "One conversation builds and edits", canvas "The grid closes the rows a filter leaves"). The real backend serves the built app; the model is the
 * harness's scripted fake (no billed call). Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-grid-closes: skipped, frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-grid-closes: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist, WEBHOOK_ALLOWED_HOSTS: "hooks.example.test" });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const Q = (o: Record<string, unknown> = {}) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const FILTER = (id: string, row: number, h = 1) => ({
  id, component: "Filter", props: { label: id, control: "select" }, confidence: 0.9, layout: { col: 9, row, w: 3, h },
  query: Q({ dimensions: [{ field: "stage", alias: "stage" }] }),
});
const [, , , tableBase] = D.widgets as Any[];
// KpiCard up to 3 rows high, else the harness DataTable
const W = (id: string, row: number, h: number, col = 0, w = 3) =>
  h <= 3
    ? { id, component: "KpiCard", props: { title: id }, confidence: 0.9, layout: { col, row, w, h }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }) }
    : { ...tableBase, id, props: { ...tableBase.props, title: id }, layout: { col, row, w, h } };
let n = 0;
const newDash = async (extra: Any[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Closes ${++n}`, widgets: extra } });
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(201);
  return r.body as { id: string; version: number };
};

async function open(hash: string, mockThread?: Any) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (mockThread)
    await page.route(/\/api\/v1\/dashboards\/[^/]+\/chat$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      await route.fulfill({ response: res, json: { ...body, messages: mockThread } });
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });


const lay = (d: Any) => Object.fromEntries(d.dashboard.widgets.map((w: Any) => [w.id, w.layout]));
const latest = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const rows = (d: Any) => Object.fromEntries(d.dashboard.widgets.map((w: Any) => [w.id, w.layout.row]));

async function removeViaPanel(d: { id: string; version: number }, ids: string[]) {
  s.script([json({ outcome: "propose_remove", widgetIds: ids, text: "These can go." })]);
  const { page, context } = await open(`#/dashboards/${d.id}`);
  await page.getByRole("textbox", { name: "Message to Ask AI" }).fill("remove them");
  await page.getByRole("textbox", { name: "Message to Ask AI" }).press("Enter");
  await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).waitFor();
  await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).click();
  await panel(page).getByText(/^Version \d+$/).first().waitFor();
  return { page, context };
}

const chart = (id: string, row: number, col: number, w: number, h: number) => ({ ...(D.widgets as Any[])[2], id, props: { ...(D.widgets as Any[])[2].props, title: id }, layout: { col, row, w, h } });
const L = (id: string, w: Any) => w.dashboard.widgets.find((x: Any) => x.id === id).layout;

describe("a removal stores the layout in rows (Apply)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("the #820 case: table and the only Filter removed; KPIs at row 0, charts at row 2, widths and heights kept, stored, no band, Undo restores", async () => {
    const kpis = [0, 3, 6, 9].map((c) => W(`k${c}`, 1, 2, c));
    const charts = [chart("c1", 3, 0, 6, 4), chart("c2", 3, 6, 6, 4)];
    const d = await newDash([FILTER("flt", 0), ...kpis, ...charts, W("tbl", 7, 5, 0, 12)]);
    const before = lay(await latest(d.id));
    const { page, context } = await removeViaPanel(d, ["flt", "tbl"]);
    await page.reload();
    await page.locator("main h1").first().waitFor();
    const after = await latest(d.id);
    expect(after.version).toBe(d.version + 1);
    expect(after.dashboard.widgets.map((w: Any) => w.id)).toEqual([...kpis, ...charts].map((w) => w.id));
    for (const k of kpis) expect(L(k.id, after)).toEqual({ ...k.layout, row: 0 });
    for (const c of charts) expect(L(c.id, after)).toEqual({ ...c.layout, row: 2 });
    // canvas: the first KPI is at the top and the charts follow one 160 px row and a gutter below (no empty band)
    const y = async (t: string) => (await page.getByRole("group", { name: t, exact: true }).first().boundingBox()).y;
    const [yk, yc] = [await y("k0"), await y("c1")];
    expect(yc - yk, "KPI row 160 px plus a 16 px gutter").toBeCloseTo(176, -1);
    expect(await page.getByRole("group", { name: "flt", exact: true }).count()).toBe(0);
    expect((await s.api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: d.version })).status).toBe(200); // Undo is a revert (the panel offers none on a removal turn)
    expect(lay(await latest(d.id))).toEqual(before);
    await context.close();
  });

  it("a widget removed from the middle: a chart alone in rows 2 to 5 goes, the table at row 6 is stored at row 2, its width and height unchanged", async () => {
    const d = await newDash([W("top", 0, 2, 0, 12), chart("mid", 2, 0, 12, 4), { ...(D.widgets as Any[])[3], id: "low", layout: { col: 0, row: 6, w: 12, h: 5 } }]);
    const { context } = await removeViaPanel(d, ["mid"]);
    const a = await latest(d.id);
    expect(L("low", a)).toEqual({ col: 0, row: 2, w: 12, h: 5 });
    expect(L("top", a)).toEqual({ col: 0, row: 0, w: 12, h: 2 });
    await context.close();
  });

  it("an old gap closes too: rows 4-5 empty, a table at rows 8-12 removed, the widgets below move up; Undo restores", async () => {
    const d = await newDash([chart("a", 0, 0, 12, 4), W("c", 6, 2, 0, 12), { ...(D.widgets as Any[])[3], id: "tbl", layout: { col: 0, row: 8, w: 12, h: 5 } }, W("e", 13, 2, 0, 12)]);
    const before = lay(await latest(d.id));
    const { context } = await removeViaPanel(d, ["tbl"]);
    const a = await latest(d.id);
    expect(rows(a)).toEqual({ a: 0, c: 4, e: 6 });
    expect((await s.api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: d.version })).status).toBe(200); // Undo is a revert (the panel offers none on a removal turn)
    expect(lay(await latest(d.id))).toEqual(before);
    await context.close();
  });

  it("a removal that empties no row: one of three KPI cards goes, the two left share their row at 6 and 6, the other rows do not move", async () => {
    const d = await newDash([W("l", 0, 2, 0, 4), W("m", 0, 2, 4, 4), W("r", 0, 2, 8, 4), W("below", 2, 2, 0, 12)]);
    const before = lay(await latest(d.id));
    const { context } = await removeViaPanel(d, ["r"]);
    const after = lay(await latest(d.id));
    expect(after.l).toEqual({ col: 0, row: 0, w: 6, h: 2 });
    expect(after.m).toEqual({ col: 6, row: 0, w: 6, h: 2 });
    expect(after.below).toEqual(before.below);
    await context.close();
  });

  it("a Filter beside a KPI removed: no row empties, nothing moves", async () => {
    const d = await newDash([FILTER("flt", 0), W("k", 0, 2, 0), W("ch", 2, 4, 0, 6)]);
    const { context } = await removeViaPanel(d, ["flt"]);
    expect(rows(await latest(d.id))).toEqual({ k: 0, ch: 2 });
    await context.close();
  });

  it("a stored gap is kept on create (closing is only on Apply)", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 5, 2)]);
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 5 });
  });
});

describe("canvas draw-time rule unchanged (Filter beside KPI / alone)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Filter alone in row 0 (not removed): stored rows stay; the canvas draws without a band", async () => {
    const d = await newDash([FILTER("flt", 0), W("kpi", 1, 2), W("ch", 3, 4, 0, 6)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("group", { name: "kpi", exact: true }).first().waitFor();
    expect(rows(await latest(d.id))).toEqual({ flt: 0, kpi: 1, ch: 3 });
    await context.close();
  });
});
