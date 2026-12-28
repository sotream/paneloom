import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of change chat-on-large-dashboards (#1270), written by the tester from its chat-panel delta only.
 * The model is the harness's scripted fake (no billed call).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let sourceId = "";
let n = 0;

const TOO_BIG = "This dashboard is too big for that request. Select one widget and ask again, or add fewer widgets at a time.";
const FULL_REQUEST = "A dashboard can hold up to 24 widgets. Remove one to add another.";

const kpi = (id: string, i: number) => ({
  id, component: "KpiCard", props: { title: id }, confidence: 0.9, layout: { col: (i % 4) * 3, row: Math.floor(i / 4) * 2, w: 3, h: 2 },
  query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
const many = (count: number, prefix = "w", from = 0) => Array.from({ length: count }, (_, i) => kpi(`${prefix}${i}`, from + i));
const adds = (count: number) => json({ outcome: "changes", text: "Added.", widgets: many(count, "new", 40) });
async function newDash(count: number) {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Large #${++n}#`, widgets: many(count) } });
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
  return r.body as { id: string; version: number };
}
async function chat(count: number, reply: Any) {
  const d = await newDash(count);
  s.script([reply], `#${n}#`);
  const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, { message: "Add widgets", baseVersion: d.version });
  expect(r.body.status, JSON.stringify(r.body).slice(0, 400)).toBe("ok");
  return { d, body: r.body as Any };
}

beforeAll(async () => {
  await createFixtures();
  s = await startService({ STATIC_DIR: existsSync(resolve(dist, "index.html")) ? dist : undefined } as Any);
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-chat-large-dashboards: browser tests skipped, frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    console.warn(`tester-chat-large-dashboards: browser tests skipped (${String(e).split("\n")[0]})`);
  }
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

describe("API: detail.room and the limit", () => {
  it.each([
    [18, 2, 4],
    [20, 3, 1],
    [22, 2, 0],
  ])("%i widgets and %i more: detail.room %i, kept in the thread", async (have, more, room) => {
    const { d, body } = await chat(have, adds(more));
    expect(body.assistant.detail.room).toBe(room);
    const t = await s.api("GET", `/api/v1/dashboards/${d.id}/chat`);
    expect((t.body as Any).messages.at(-1).detail.room).toBe(room);
  });

  it("19 widgets after the change, or a replacement only: no room", async () => {
    expect((await chat(17, adds(2))).body.assistant.detail.room).toBeUndefined();
    const replaced = await chat(22, json({ outcome: "changes", text: "Renamed.", widgets: [{ ...kpi("w0", 0), props: { title: "Renamed" } }] }));
    expect(replaced.body.assistant.detail.room).toBeUndefined();
  });

  it("20 widgets and 12 more: the first 4 are stored and the answer says so", async () => {
    const { body } = await chat(20, adds(12));
    expect(body.assistant.text).toBe("Added 4 of 12 widgets. A dashboard can hold up to 24.");
    expect(body.dashboard.widgets).toHaveLength(24);
  });
});

const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const text = async (page: Any) => ((await panel(page).textContent()) ?? "").replace(/\s+/g, " ");
async function open(id: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
  await box(page).waitFor({ timeout: 15_000 });
  return { page, context };
}
async function send(page: Any, message: string) {
  await box(page).fill(message);
  await page.waitForFunction(() => {
    const b = document.querySelector(".pl-msgbox button");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  });
  await box(page).press("Enter");
}

describe("browser: the lines of the panel", () => {
  beforeEach((ctx) => {
    if (!browser) ctx.skip();
  });

  it.each([
    [18, 2, "You can add 4 more widgets to this dashboard."],
    [21, 2, "You can add 1 more widget to this dashboard."],
    [23, 1, "This dashboard is full: 24 widgets."],
  ])("%i widgets and %i more: the line, also after a reload", async (have, more, line) => {
    const d = await newDash(have);
    s.script([adds(more)], `#${n}#`);
    const { page, context } = await open(d.id);
    await send(page, "add");
    await panel(page).getByText(line).waitFor({ timeout: 15_000 });
    await page.reload();
    await panel(page).getByText(line).waitFor({ timeout: 15_000 });
    await context.close();
  });

  it("18 widgets and 1 more: no room line", async () => {
    const d = await newDash(18);
    s.script([adds(1)], `#${n}#`);
    const { page, context } = await open(d.id);
    await send(page, "add");
    await panel(page).getByText("Added.").waitFor({ timeout: 15_000 });
    expect(await text(page)).not.toMatch(/You can add|dashboard is full/);
    await context.close();
  });

  it("a full dashboard: the words, no Retry", async () => {
    const d = await newDash(24);
    s.script([adds(2)], `#${n}#`);
    const { page, context } = await open(d.id);
    await send(page, "add");
    await panel(page).getByText(FULL_REQUEST).waitFor({ timeout: 15_000 });
    expect(await panel(page).getByRole("button", { name: "Retry" }).count()).toBe(0);
    await context.close();
  });

  it("prompt_too_large: its text, the red icon, no Retry, the request back in the field", async () => {
    const d = await newDash(2);
    const { page, context } = await open(d.id);
    await page.route("**/api/v1/dashboards/*/chat", (r: Any) =>
      r.request().method() !== "POST" ? r.fallback() : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "failed", error: { code: "prompt_too_large", message: "x" }, trace: [] }) }),
    );
    await send(page, "add twenty");
    await panel(page).getByText(TOO_BIG).waitFor({ timeout: 15_000 });
    expect(await panel(page).locator(".lucide-circle-alert").count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: "Retry" }).count()).toBe(0);
    expect(await box(page).inputValue()).toBe("add twenty");
    await context.close();
  });

  it.each([
    [1, null],
    [90, "Looked at 1 of 90 tables, matched by name: orders. To use another table, name it in your message."],
  ])("selection with total %i", async (total, line) => {
    const d = await newDash(2);
    const { page, context } = await open(d.id);
    await page.route("**/api/v1/dashboards/*/chat", async (r: Any) => {
      if (r.request().method() !== "GET") return r.fallback();
      await r.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          version: d.version,
          messages: [
            { id: "1", role: "user", text: "hello", at: new Date().toISOString() },
            { id: "2", role: "assistant", text: "Here you are.", outcome: "message", at: new Date().toISOString(), detail: { selection: { via: "filter", tables: ["orders"], total } } },
          ],
        }),
      });
    });
    await page.reload();
    await panel(page).getByText("Here you are.").waitFor({ timeout: 15_000 });
    if (line) await panel(page).getByText(line).waitFor({ timeout: 5000 });
    else expect(await text(page)).not.toContain("Looked at");
    await context.close();
  });
});
