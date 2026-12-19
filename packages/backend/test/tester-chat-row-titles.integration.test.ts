import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of chat-row-titles-and-copy, written by the tester from the delta specs (chat-panel "A row title names the
 * widget", settings-screen "The heading is not drawn twice"). The real backend serves the built app; the model is the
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
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-chat-row-titles: skipped, frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-chat-row-titles: skipped, no browser (${String(e).split("\n")[0]})`);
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
const FILTER = (id: string, label: string, row = 0) => ({
  id, component: "Filter", props: { label, control: "select" }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 1 },
  query: Q({ dimensions: [{ field: "stage", alias: "stage" }] }),
});
const KPI = (id: string, title: string, row = 30) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
  query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }),
});
let n = 0;
const newDash = async (extra: Any[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Titles ${++n}`, widgets: [KPI("base_kpi", "Base count", 2), ...extra] } });
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(201);
  return r.body as { id: string; version: number };
};
const chat = (id: string, version: number, message: string) => s.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: version });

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
const ptext = async (page: Any) => ((await panel(page).textContent()) ?? "").replace(/\s+/g, " ");

describe("chat route: a row title names the widget, never the id", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("a Filter added by chat: title is its label, type Filter; same in the stored thread", async () => {
    const d = await newDash([]);
    s.script([json({ outcome: "changes", text: "Added a filter.", widgets: [FILTER("filter_channel", "Channel")] })]);
    const r = await chat(d.id, d.version, "add a channel filter");
    expect(r.body.status).toBe("ok");
    expect(r.body.changes).toEqual([{ id: "filter_channel", action: "added", title: "Channel", type: "Filter" }]);
    expect(r.body.assistant.detail.changes).toEqual([{ id: "filter_channel", action: "added", title: "Channel", type: "Filter" }]);
    const t = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body;
    expect(t.messages.at(-1).detail.changes[0]).toMatchObject({ title: "Channel", type: "Filter" });
  });

  it("a KpiCard added by chat: title is its title prop", async () => {
    const d = await newDash([]);
    s.script([json({ outcome: "changes", text: "Added.", widgets: [KPI("kpi_x", "Lead count")] })]);
    const r = await chat(d.id, d.version, "add a lead count");
    expect(r.body.changes).toEqual([{ id: "kpi_x", action: "added", title: "Lead count", type: "KpiCard" }]);
  });

  it("a Filter removal: detail.widgets title is the label", async () => {
    const d = await newDash([FILTER("filter_category", "Category")]);
    s.script([json({ outcome: "propose_remove", widgetIds: ["filter_category"], text: "Remove it?" })]);
    const r = await chat(d.id, d.version, "remove the category filter");
    expect(r.body.assistant.detail.widgets).toEqual([{ id: "filter_category", title: "Category", type: "Filter" }]);
  });

  it("the panel shows the label for a live filter turn and no id", async () => {
    const d = await newDash([]);
    s.script([json({ outcome: "changes", text: "Added a filter.", widgets: [FILTER("filter_channel", "Channel")] })]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("textbox", { name: "Message to Ask AI" }).fill("add filter");
    await page.getByRole("textbox", { name: "Message to Ask AI" }).press("Enter");
    await panel(page).getByText("Added a filter.").waitFor();
    const t = await ptext(page);
    expect(t).toContain("Channel");
    expect(t).not.toContain("filter_channel");
    await context.close();
  });
});

describe("the panel never shows an id as a title (rows stored before the change)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  const user = (id: string) => ({ id: `u${id}`, role: "user", text: "do it", at: "2026-12-01T10:00:00.000Z", actor: { you: true, label: "Me" } });
  const asst = (id: string, outcome: string, detail: Any, version?: number) => ({ id: `a${id}`, role: "assistant", text: `answer ${id}`, at: "2026-12-01T10:00:05.000Z", outcome, detail, ...(version ? { version } : {}) });

  it("widget on the dashboard: the live label; gone with a stored type: the type name; neither: the stored text", async () => {
    const d = await newDash([FILTER("filter_channel", "Channel")]);
    const thread = [
      user("1"), asst("1", "changes", { changes: [{ id: "filter_channel", action: "added", title: "filter_channel", type: "Filter" }] }, d.version),
      user("2"), asst("2", "propose_remove", { widgets: [{ id: "filter_category", title: "filter_category", type: "Filter" }] }),
      user("3"), asst("3", "changes", { changes: [{ id: "w_1", action: "added", title: "w_1" }] }, d.version),
    ];
    const { page, context } = await open(`#/dashboards/${d.id}`, thread);
    await panel(page).getByText("answer 3").waitFor();
    
    const t = await ptext(page);
    expect(t, "live widget label").toContain("Channel");
    expect(t, "filter_channel id not shown").not.toContain("filter_channel");
    expect(t, "gone widget: type name").not.toContain("filter_category");
    expect(t).toMatch(/Filter/);
    expect(t, "no type, no widget: stored text").toContain("w_1");
    await context.close();
  });
});

describe("Webhooks tab heading", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  it("is in the DOM, visually hidden, focusable (tabIndex -1), names the region; the description is visible", async () => {
    const { page, context } = await open("#/settings");
    await page.getByRole("tab", { name: "Webhooks" }).click();
    const region = page.getByRole("region", { name: "Webhooks" });
    await region.waitFor();
    const h = region.getByRole("heading", { name: "Webhooks", exact: true, includeHidden: true });
    expect(await h.count()).toBe(1);
    expect(await h.getAttribute("tabindex")).toBe("-1");
    const box = await h.boundingBox();
    expect(!box || (box.width <= 2 && box.height <= 2), `visually hidden (box ${JSON.stringify(box)})`).toBe(true);
    // a focus target: it can take focus (tabIndex -1); the app does not move focus on a tab click (a tab keeps it)
    await h.focus();
    expect(await h.evaluate((el: HTMLElement) => el === document.activeElement), "the heading takes focus").toBe(true);
    const line = region.getByText(/^Alerts and reports can post to these addresses\./);
    expect(await line.isVisible()).toBe(true);
    expect(await line.textContent()).toContain("Only these hosts are allowed on this server: hooks.example.test.");
    await context.close();
  });
});
