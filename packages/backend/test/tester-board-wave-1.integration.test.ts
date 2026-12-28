import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of the board wave 1 changes (bar-label-decimals, canvas-reveal-and-kpi-fixes, activity-in-monitoring,
 * partial-current-period, rename-refuses-existing-value, upload-csv-copy-hint), written by the tester from their delta
 * specs only. The model is the harness's scripted fake. The browser tests are skipped without a build or a browser.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let sourceId = "";

// dates relative to today (UTC): the current month is partial, and there are rows dated after today
const now = new Date();
const iso = (d: Date) => d.toISOString().slice(0, 10);
const month = (back: number, day = 1) => iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, day)));
const TODAY = iso(now);

beforeAll(async () => {
  await createFixtures();
  await admin(
    `DROP SCHEMA IF EXISTS pt_bw1 CASCADE; CREATE SCHEMA pt_bw1;
     CREATE TABLE pt_bw1.bars (id serial PRIMARY KEY, label text, v numeric);
     INSERT INTO pt_bw1.bars (label, v) VALUES ('a',424),('b',413),('c',331),('d',225),('e',105),('f',29.9);
     CREATE TABLE pt_bw1.near (id serial PRIMARY KEY, label text, v numeric);
     INSERT INTO pt_bw1.near (label, v) VALUES ('a',424),('b',30),('c',29.9);
     CREATE TABLE pt_bw1.ev (id serial PRIMARY KEY, day date, v numeric);
     INSERT INTO pt_bw1.ev (day, v) VALUES ('${month(3)}',32),('${month(2)}',38),('${month(1)}',44),('${TODAY}',5),('${month(-1, 5)}',1),('${month(-1, 7)}',1);
     CREATE TABLE pt_bw1.ch (id serial PRIMARY KEY, channel text);
     INSERT INTO pt_bw1.ch (channel) VALUES ('email'),('email'),('in_app'),('In_App'),('in app'),('phone');
     GRANT USAGE ON SCHEMA pt_bw1 TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_bw1 TO pa_reader;`,
    "pa_src",
  );
  const built = existsSync(resolve(dist, "index.html"));
  s = await startService(built ? { STATIC_DIR: dist } : {});
  const src = await s.api("POST", "/api/v1/sources", { name: "Wave", key: "wave", type: "postgres", url: SRC_URL, schema: "pt_bw1" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  try {
    pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    if (built) browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    console.warn(`tester-board-wave-1: browser tests skipped (${String(e).split("\n")[0]})`);
  }
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS pt_bw1 CASCADE", "pa_src");
});

const q = (table: string, o: Any) => ({ source: "wave", table, measures: [{ agg: "sum", field: "v", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const bars = (id: string, table: string, row: number) => ({ id, component: "BarChart", props: { title: `Bars ${id}` }, confidence: 0.9, layout: { col: 0, row, w: 6, h: 3 }, query: q(table, { dimensions: [{ field: "label", alias: "label" }], orderBy: [{ by: "n", dir: "desc" }] }) });
const byMonth = { dimensions: [{ field: "day", alias: "month", bucket: "month" }], orderBy: [{ by: "month", dir: "asc" }] };
const kpi = (id: string, w: number, o: Any = {}) => ({ id, component: "KpiCard", props: { title: `Kpi ${id}` }, confidence: 0.9, layout: { col: 0, row: 0, w, h: 2 }, query: q("ev", byMonth), ...o });
const line = (id: string, row: number) => ({ id, component: "LineChart", props: { title: `Line ${id}` }, confidence: 0.9, layout: { col: 0, row, w: 12, h: 3 }, query: q("ev", byMonth) });
const byChannel = { id: "by-channel", component: "BarChart", props: { title: "By channel" }, confidence: 0.9, layout: { col: 0, row: 0, w: 6, h: 3 }, query: q("ch", { measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "channel", alias: "channel" }] }) };

let n = 0;
async function dash(widgets: Any[], title = `Wave ${++n}`) {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return { id: r.body.id as string, version: r.body.version as number, title };
}
const changes = (widgets: Any[]) => json({ outcome: "changes", text: "Done.", widgets });
const run = async (d: { id: string }, widget: string) => (await s.api("POST", `/api/v1/dashboards/${d.id}/widgets/${widget}/run`, {})).body;

async function open(hash: string, o: { width?: number; height?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: o.height ?? 900 }, reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US" });
  const page = await context.newPage();
  const requests: string[] = [];
  page.on("request", (r: Any) => requests.push(r.url()));
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const widget = (page: Any, title: string) => page.getByRole("group", { name: title, exact: true });
const flat = (t: string) => t.replace(/\s+/g, " ").trim();
const ui = () => {
  beforeEach((ctx) => {
    if (!browser) ctx.skip();
  });
};

describe("partial-current-period: the run result", () => {
  it("rows dated after today: last, lastCount 2 and until is the latest date not after today", async () => {
    const d = await dash([line("l", 2), kpi("k", 3)]);
    for (const id of ["l", "k"]) expect((await run(d, id)).partialBuckets, id).toMatchObject({ last: true, lastCount: 2, until: TODAY });
  });
});

describe("canvas-reveal-and-kpi-fixes: a new KPI card shares its row", () => {
  it("one card 12 wide, a second asked 12 wide: [6, 6]; a third asked 6: [4, 4, 4]", async () => {
    const d = await dash([kpi("k1", 12)]);
    let version = d.version;
    for (const [id, w, want] of [["k2", 12, [6, 6]], ["k3", 6, [4, 4, 4]]] as const) {
      s.script([changes([kpi(id, w)])]);
      const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, { message: "add a card", baseVersion: version });
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
      const got = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
      version = got.version;
      const widgets = (got.dashboard ?? got.document).widgets as Any[];
      expect(widgets.map((x) => x.layout.w), id).toEqual(want);
      expect(new Set(widgets.map((x) => x.layout.row)).size, "one row").toBe(1);
    }
  });
});

describe("activity-in-monitoring: GET /api/v1/runs?sourceId=", () => {
  it("answers only that source's entries; an unknown id is empty; a bad value is 400 at /sourceId", async () => {
    const d = await dash([bars("b", "bars", 0)]);
    await run(d, "b");
    const all = (await s.api("GET", `/api/v1/runs?limit=200&sourceId=${sourceId}`)).body.runs as Any[];
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((r) => r.sourceId === sourceId)).toBe(true);
    expect(all.some((r) => r.kind === "run" && r.dashboardId === d.id)).toBe(true);
    const none = await s.api("GET", "/api/v1/runs?sourceId=00000000-0000-4000-8000-000000000000");
    expect([none.status, none.body.runs]).toEqual([200, []]);
    const bad = await s.api("GET", "/api/v1/runs?sourceId=abc");
    expect([bad.status, bad.body.error, bad.body.issues?.[0]?.path]).toEqual([400, "invalid_request", "/sourceId"]);
  });
});

/** A rule made by code from a by-hand merge, then confirmed. */
async function merge(d: { id: string }, message: string) {
  const version = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body.version;
  const t = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, { message, baseVersion: version });
  expect(t.status, JSON.stringify(t.body).slice(0, 300)).toBe(200);
  const messages = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages as Any[];
  const card = messages.filter((m) => m.outcome === "propose_merge").at(-1);
  return { card, pick: (body: Any = {}) => s.api("POST", `/api/v1/dashboards/${d.id}/chat/finding`, { messageId: card.id, action: "merge", ...body }) };
}
const rules = async () => (await s.api("GET", `/api/v1/sources/${sourceId}/value-rules`)).body.rules as Any[];

describe("rename-refuses-existing-value", () => {
  it("Edit name on the card: another rule's name is 409 at /names/0; a merge into an existing rule's name joins it", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    const d = await dash([byChannel]);
    const a = await merge(d, 'treat "in_app" and "In_App" as in_app');
    expect((await a.pick()).status).toBe(200);
    const b = await merge(d, 'treat "in app" and "phone" as mobile');
    const refused = await b.pick({ names: { "0": " Email " } });
    expect([refused.status, refused.body.error], JSON.stringify(refused.body)).toEqual([409, "name_taken"]);
    expect(refused.body.issues[0].path).toBe("/names/0");
    expect((await rules()).map((r) => r.name)).toEqual(["in_app"]);
    const c = await merge(d, 'treat "in app" and "phone" as in_app');
    const joined = await c.pick();
    expect(joined.status, JSON.stringify(joined.body)).toBe(200);
    expect(joined.body.assistant.text).toBe("Added 2 spellings to “in_app”.");
    const after = await rules();
    expect(after).toHaveLength(1);
    expect(after[0].values.map((v: Any) => v.value).sort()).toEqual(["In_App", "in app", "in_app", "phone"].sort());
  });

  describe("the Value rules list", () => {
    ui();
    it("a refused name keeps the field and shows the line until the text changes; rules that share a name are marked", async () => {
      await withClient((c) => c.query("DELETE FROM value_rules"));
      const d = await dash([byChannel]);
      expect((await (await merge(d, 'treat "in_app" and "In_App" as in_app')).pick()).status).toBe(200);
      const first = await open(`#/sources/${sourceId}`);
      const section = first.page.locator("section[aria-labelledby=value-rules]");
      const row = section.locator(".value-rule").first();
      await row.getByRole("button", { name: /^Edit name/ }).click();
      const field = row.getByRole("textbox", { name: "Name shown on charts" });
      await field.fill("email");
      await row.getByRole("button", { name: "Save", exact: true }).click();
      await row.getByText("“email” is already a value here. Choose another name.").waitFor();
      expect(await field.inputValue()).toBe("email");
      await field.fill("emails");
      expect(await row.getByText("is already a value here").count()).toBe(0);
      expect((await rules())[0].name).toBe("in_app");
      expect(await section.getByText("Same name as another rule").count()).toBe(0);
      await first.context.close();
      // two rules of one name, as stored before this change
      expect((await (await merge(d, 'treat "in app" and "phone" as mobile')).pick()).status).toBe(200);
      await withClient((c) => c.query("UPDATE value_rules SET name = 'in_app'"));
      const second = await open(`#/sources/${sourceId}`);
      await second.page.getByText("Same name as another rule").nth(1).waitFor();
      expect(await second.page.getByText("Same name as another rule").count()).toBe(2);
      await second.context.close();
      await withClient((c) => c.query("DELETE FROM value_rules"));
    });
  });
});

describe("bar-label-decimals", () => {
  ui();
  it("no decimals by default; one decimal on the whole chart when neighbours would read equal; the tooltip keeps the value", async () => {
    const d = await dash([bars("plain", "bars", 0), bars("near", "near", 3)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const labels = async (title: string) => {
      const rows = widget(page, title).locator(".pl-bar-row");
      await rows.first().waitFor();
      return (await rows.allInnerTexts()).map((t: string) => flat(t).split(" ").at(-1));
    };
    expect(await labels("Bars plain")).toEqual(["424", "413", "331", "225", "105", "30"]);
    expect(await labels("Bars near")).toEqual(["424.0", "30.0", "29.9"]);
    await widget(page, "Bars plain").getByText("30", { exact: true }).hover();
    await page.getByRole("tooltip").filter({ hasText: "29.9" }).first().waitFor({ timeout: 10_000 });
    await context.close();
  });
});

describe("partial-current-period: on the page", () => {
  ui();
  it("the line chart says the last 2 months are partial; the KPI shows the last complete month against the one before", async () => {
    const d = await dash([kpi("k", 3), line("l", 2)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await widget(page, "Line l").getByText(/Last 2 months are partial · data until \d{1,2} [A-Z][a-z]{2}/).waitFor();
    const card = widget(page, "Kpi k");
    await card.getByText("44", { exact: true }).waitFor();
    expect(flat(await card.innerText())).toContain("+15.8%");
    await context.close();
  });
});

describe("canvas-reveal-and-kpi-fixes: the scroll after an answer", () => {
  ui();
  it("a widget added below the screen is scrolled into view and focus stays; a change already in view does not scroll", async () => {
    const d = await dash([bars("a", "bars", 0), bars("b", "bars", 3), bars("c", "bars", 6)]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { height: 700 });
    const box = page.getByRole("textbox", { name: "Message to Ask AI" });
    if (!(await box.isVisible())) await page.getByRole("button", { name: "Ask AI" }).first().click();
    const send = async (w: Any) => {
      s.script([changes([w])]);
      await box.fill("change it");
      await box.press("Enter");
    };
    const scrolled = () => page.evaluate(() => [window.scrollY, ...Array.from(document.querySelectorAll("*"), (e) => e.scrollTop).filter((t) => t > 0)].join());
    await widget(page, "Bars a").locator(".pl-bar-row").first().waitFor();
    const before = await scrolled();
    const renamed = bars("a", "bars", 0);
    renamed.props.title = "Bars renamed";
    await send(renamed);
    await widget(page, "Bars renamed").waitFor();
    await page.waitForTimeout(1500);
    expect(await scrolled(), "a change already in view").toBe(before);
    await send(bars("added", "bars", 9));
    const added = widget(page, "Bars added");
    await added.waitFor();
    await expect
      .poll(() => added.evaluate((e: HTMLElement) => e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().bottom <= window.innerHeight + 1), { timeout: 10_000 })
      .toBe(true);
    expect(await box.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
    expect(await page.locator("[data-selected='true']").count()).toBe(0);
    await context.close();
  });
});

describe("activity-in-monitoring: on the page", () => {
  ui();
  it("the source card menu opens the log filtered to the source; the old address redirects; a source event and a deleted dashboard read by name", async () => {
    await withClient((c) => c.query("DELETE FROM value_rules"));
    const d = await dash([byChannel], "Gone board");
    expect((await (await merge(d, 'treat "in_app" and "In_App" as in_app')).pick()).status).toBe(200);
    const rule = (await rules())[0];
    expect((await s.api("DELETE", `/api/v1/sources/${sourceId}/value-rules/${rule.id}`)).status).toBe(204);
    expect((await s.api("DELETE", `/api/v1/dashboards/${d.id}`)).status).toBe(204);
    const { page, context, requests } = await open("#/sources");
    await page.getByRole("button", { name: "Actions for Wave" }).click();
    await page.getByRole("menuitem", { name: "Activity", exact: true }).click();
    await page.getByRole("row").nth(1).waitFor();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/alerts/activity");
    expect(flat((await page.getByRole("button", { name: /^Where/ }).textContent()) ?? "")).toContain("Wave");
    const last = new URL(requests.filter((u) => u.includes("/api/v1/runs")).at(-1)!);
    expect([last.searchParams.get("sourceId"), last.searchParams.get("dashboardId")]).toEqual([sourceId, null]);
    const removed = flat(await page.getByRole("row").filter({ hasText: "Value rule removed" }).first().innerText());
    expect(removed).toMatch(/Source changed Value rule removed \(2 spellings\) in “channel”/);
    expect(removed).not.toContain("(Wave)");
    const gone = flat(await page.getByRole("row").filter({ hasText: "Dashboard deleted" }).first().innerText());
    expect(gone).toContain("Gone board");
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
    await page.goto(`http://127.0.0.1:${s.port}/#/settings/activity`);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/alerts/activity");
    await page.goBack();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/dashboards");
    await context.close();
  });
});

describe("upload-csv-copy-hint: Replace file", () => {
  ui();
  it("the hint under the file field has the limits only", async () => {
    const up = await s.api("POST", "/api/v1/sources/csv?name=Copy%20hint", undefined, { raw: "a\n1\n", headers: { "content-type": "text/csv", "x-paneloom-filename": "copy.csv" } });
    expect(up.status, JSON.stringify(up.body)).toBe(201);
    const { page, context } = await open("#/sources");
    await page.getByRole("button", { name: "Actions for Copy hint" }).click();
    await page.getByRole("menuitem", { name: "Replace file" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.", { exact: true }).waitFor();
    expect(await dialog.getByText("keeps a copy").count()).toBe(0);
    await context.close();
  });
});
