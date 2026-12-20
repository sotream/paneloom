import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of no-empty-grid-rows (#836), updated for widget-rows (#922): generation-api "A version saved from a model answer has no empty row", chat-panel "One conversation builds and edits", layout-rules "A layout from the model" and "A widget added or changed later" (rows with default sizes replace closeEmptyRows; the model's w and h are not used for a first dashboard). Real backend, built app, scripted model fake (no billed call). Browser parts skip without a build or a browser.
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
  await createFixtures();
  const built = existsSync(resolve(dist, "index.html"));
  if (built)
    try {
      const pw = await import(sb("playwright-core/index.mjs"));
      browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
      ready = true;
    } catch (e) {
      console.warn(`tester-no-empty-grid-rows: browser parts skipped (${String(e).split("\n")[0]})`);
    }
  else console.warn("tester-no-empty-grid-rows: browser parts skipped, frontend/dist is not built");
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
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
const W = (id: string, row: number, h: number, col = 0, w = 3) =>
  w <= 4 && h <= 3
    ? { id, component: "KpiCard", props: { title: id }, confidence: 0.9, layout: { col, row, w, h }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }) }
    : { ...tableBase, id, props: { ...tableBase.props, title: id }, layout: { col, row, w, h } };
let n = 0;
const doc = (widgets: Any[]) => ({ ...D, title: `NoEmpty ${++n}`, widgets });
const newDash = async (widgets: Any[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc(widgets) });
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(201);
  return r.body as { id: string; version: number };
};
const latest = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const rows = (d: Any) => Object.fromEntries(d.dashboard.widgets.map((w: Any) => [w.id, w.layout.row]));
const lay = (d: Any) => Object.fromEntries(d.dashboard.widgets.map((w: Any) => [w.id, w.layout]));
const chat = (id: string, body: Record<string, unknown>) => s.api("POST", `/api/v1/dashboards/${id}/chat`, body);

describe("API: versions saved from a model answer close every empty row", () => {
  it("generate: widgets at rows 0 and 4 are stored at rows 0 and 2, each alone in a row (default sizes); the response dashboard equals the stored one", async () => {
    s.script([json({ ...doc([W("a", 0, 2), W("b", 4, 2, 3)]) })]);
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: "two cards" });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    const st = await latest(r.body.dashboardId);
    expect(rows(st)).toEqual({ a: 0, b: 2 });
    expect(st.dashboard.widgets.find((w: Any) => w.id === "b").layout).toEqual({ col: 0, row: 2, w: 12, h: 2 });
    expect(r.body.dashboard).toEqual(st.dashboard);
  });

  it("generate: a table at row 0 and widgets at rows 1 and 6: every row index is its own row, laid out by the default heights", async () => {
    s.script([json(doc([W("t", 0, 4, 0, 6), W("a", 1, 2, 6), W("b", 6, 2)]))]);
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: "x" });
    expect(rows(await latest(r.body.dashboardId))).toEqual({ t: 0, a: 5, b: 7 });
  });

  it("generate: a document with no empty row gets the default sizes (two KPI cards in a row share 12, a lone card is 12 wide)", async () => {
    const w = [W("a", 0, 2, 0), W("b", 0, 2, 6), W("c", 2, 2, 6)];
    s.script([json(doc(w))]);
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: "x" });
    const st = await latest(r.body.dashboardId);
    expect(lay(st)).toEqual({ a: { col: 0, row: 0, w: 6, h: 2 }, b: { col: 6, row: 0, w: 6, h: 2 }, c: { col: 0, row: 2, w: 12, h: 2 } });
    expect(r.body.dashboard).toEqual(st.dashboard);
  });

  it("generate: order of the widgets is kept", async () => {
    s.script([json(doc([W("z", 6, 2), W("y", 0, 2), W("x", 3, 2)]))]);
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: "x" });
    const st = await latest(r.body.dashboardId);
    expect(st.dashboard.widgets.map((w: Any) => w.id)).toEqual(["z", "y", "x"]);
    expect(rows(st)).toEqual({ z: 4, y: 0, x: 2 });
  });

  it("chat changes: an old gap (rows 4-5 empty) in untouched widgets closes; response dashboard equals stored; Undo (revert) returns the gap", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 6, 2), W("c", 8, 2)]);
    const a = (await latest(d.id)).dashboard.widgets[0];
    s.script([json({ outcome: "changes", text: "Renamed.", widgets: [{ ...a, props: { ...a.props, title: "A2" } }] })]);
    const r = await chat(d.id, { message: "rename a", baseVersion: d.version });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 300)).toBe("ok");
    const st = await latest(d.id);
    expect(st.version).toBe(d.version + 1);
    expect(rows(st)).toEqual({ a: 0, b: 2, c: 4 });
    expect(r.body.dashboard).toEqual(st.dashboard);
    expect((await s.api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: d.version })).status).toBe(200);
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 6, c: 8 });
  });

  it("chat changes: a replaced widget moved beside top leaves rows 2-3 empty: it joins the row of top at [6, 6] and the table row (default sizes) follows at row 2", async () => {
    const d = await newDash([W("top", 0, 2), W("mid", 2, 2, 0, 4), W("tbl", 4, 4, 2, 8)]);
    const mid = (await latest(d.id)).dashboard.widgets[1];
    // the model moves "mid" up beside "top": rows 2-3 become empty
    s.script([json({ outcome: "changes", text: "Moved.", widgets: [{ ...mid, layout: { col: 3, row: 0, w: 4, h: 2 } }] })]);
    const r = await chat(d.id, { message: "move mid", baseVersion: d.version });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 300)).toBe("ok");
    const st = await latest(d.id);
    expect(lay(st).top).toEqual({ col: 0, row: 0, w: 6, h: 2 });
    expect(lay(st).mid).toEqual({ col: 6, row: 0, w: 6, h: 2 });
    expect(lay(st).tbl).toEqual({ col: 0, row: 2, w: 12, h: 5 });
    expect(r.body.dashboard).toEqual(st.dashboard);
  });

  it("chat changes with a document without gaps: stored equals the answer's layouts", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 2, 2)]);
    const b = (await latest(d.id)).dashboard.widgets[1];
    s.script([json({ outcome: "changes", text: "ok", widgets: [{ ...b, props: { ...b.props, title: "B2" } }] })]);
    await chat(d.id, { message: "rename", baseVersion: d.version });
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 2 });
  });

  it("chat turns that store nothing (question, text, removal proposal) leave the version and layouts alone", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 5, 2)]);
    const before = await latest(d.id);
    for (const reply of [
      { clarification: { question: "Which one?", options: ["a", "b"] } },
      { outcome: "answer", text: "Just text." },
      { outcome: "propose_remove", widgetIds: ["a"], text: "Remove a?" },
    ]) {
      s.script([json(reply)]);
      await chat(d.id, { message: "hm", baseVersion: d.version });
    }
    const after = await latest(d.id);
    expect(after.version).toBe(before.version);
    expect(lay(after)).toEqual(lay(before));
  });

  it("widget edit: an old empty row 2 elsewhere closes in the new version (row 5 widget goes to 4); response dashboard equals stored", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 5, 2), W("c", 7, 2)]);
    const a = (await latest(d.id)).dashboard.widgets[0];
    s.script([json({ ...a, props: { ...a.props, title: "A edited" } })]);
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/widgets/a/edit`, { instruction: "rename" });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const st = await latest(d.id);
    expect(st.version).toBe(d.version + 1);
    expect(rows(st)).toEqual({ a: 0, b: 2, c: 4 });
    if (r.body.dashboard) expect(r.body.dashboard).toEqual(st.dashboard);
  });
});

describe("API: saves that are not from a model answer store the layout as sent", () => {
  it("POST /dashboards and PUT keep the gap; a read does not close", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 5, 2)]);
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 5 });
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: doc([W("a", 0, 2), W("b", 7, 2), W("c", 12, 2)]) });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBeLessThan(300);
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 7, c: 12 });
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 7, c: 12 });
  });

  it("revert stores the old layout with its gap", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 5, 2)]);
    await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: doc([W("a", 0, 2)]) });
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: d.version });
    expect(r.status).toBe(200);
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 5 });
  });
});

async function open(hash: string, w = 1440) {
  const context = await browser.newContext({ viewport: { width: w, height: 1000 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const top = async (page: Any, t: string) => (await page.getByRole("group", { name: t, exact: true }).first().boundingBox()).y;

describe("browser: the canvas closes empty rows at draw time", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("old gaps (rows 2-5 empty) are closed when drawn, equal row pitch, stored layout unchanged by drawing", async () => {
    const d = await newDash([W("a", 0, 2), W("b", 6, 2), W("c", 8, 2)]);
    const before = await latest(d.id);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("group", { name: "c", exact: true }).first().waitFor();
    const [ya, yb, yc] = [await top(page, "a"), await top(page, "b"), await top(page, "c")];
    expect(yb - ya, "b sits directly under a, no band").toBeCloseTo(yc - yb, -1);
    expect(await latest(d.id)).toEqual(before);
    await context.close();
  });

  it("a Filter alone in row 0 and an old gap: both close; stored rows stay", async () => {
    const d = await newDash([FILTER("flt", 0), W("a", 1, 2), W("b", 6, 2)]);
    const before = await latest(d.id);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("group", { name: "b", exact: true }).first().waitFor();
    const [ya, yb] = [await top(page, "a"), await top(page, "b")];
    const pitch = (await page.getByRole("group", { name: "a", exact: true }).first().boundingBox()).height;
    expect(yb - ya, "b is under a, one widget height plus a gap").toBeLessThan(pitch * 1.4);
    expect(await latest(d.id)).toEqual(before);
    await context.close();
  });

  it("a Filter beside a KPI keeps its space and nothing moves", async () => {
    const d = await newDash([FILTER("flt", 0, 1), W("k", 0, 2, 0), W("c", 2, 2)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("group", { name: "c", exact: true }).first().waitFor();
    const [yk, yc] = [await top(page, "k"), await top(page, "c")];
    const kh = (await page.getByRole("group", { name: "k", exact: true }).first().boundingBox()).height;
    expect(yc - yk, "no row empties: c is directly under k").toBeLessThan(kh * 1.4);
    expect(await latest(d.id).then(rows)).toEqual({ flt: 0, k: 0, c: 2 });
    await context.close();
  });

  it("canvas and Dashboards-page thumbnail agree: neither draws a band; stored rows stay", async () => {
    const d = await newDash([W("a", 0, 3, 0, 6), W("b", 6, 3, 6, 6), W("c", 9, 3, 0, 6)]);
    const { page, context } = await open(`#/dashboards`);
    const title = (await latest(d.id)).dashboard.title;
    const card = page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) }).first();
    await card.waitFor();
    const th = await card.evaluate((li: HTMLElement) => {
      const hid = Array.from(li.querySelectorAll("[aria-hidden=true]")).find((x) => x.getBoundingClientRect().width > 200) as HTMLElement;
      const f = hid.getBoundingClientRect();
      // the schematic is an SVG: one rect.pl-thumb__cell per widget
      const cells = Array.from(hid.querySelectorAll("rect.pl-thumb__cell")).map((e) => e.getBoundingClientRect()).map((r) => ({ y: r.top - f.top, h: r.height }));
      return { cells, fh: f.height };
    });
    expect(th.cells.length, JSON.stringify(th)).toBeGreaterThanOrEqual(3);
    expect(th.cells.length).toBe(3);
    const ys = (th.cells as { y: number; h: number }[]).map((c: { y: number }) => c.y).sort((x: number, y: number) => x - y);
    // b (row 6) and c (row 9) close up under a: each cell starts one gap (about 4 px) below the one above
    for (const i of [1, 2]) expect(ys[i]! - ys[i - 1]! - th.cells[0]!.h, `thumbnail band: ${JSON.stringify(th.cells)}`).toBeLessThan(8);
    await context.close();
    const c = await open(`#/dashboards/${d.id}`);
    await c.page.getByRole("group", { name: "c", exact: true }).first().waitFor();
    const [ya, yb, yc] = [await top(c.page, "a"), await top(c.page, "b"), await top(c.page, "c")];
    expect(yb - ya, "canvas: same stacking").toBeCloseTo(yc - yb, -1);
    expect(rows(await latest(d.id))).toEqual({ a: 0, b: 6, c: 9 });
    await c.context.close();
  });
});
