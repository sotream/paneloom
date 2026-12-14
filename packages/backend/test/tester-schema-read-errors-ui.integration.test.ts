import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { DATABASE_URL } from "./helpers.js";
import { DRIVER_CANARY, startFailingFake, type FailingFake } from "./tester-pg-failing.js";

/*
 * Black-box browser tests of openspec/changes/schema-read-errors (frontend-components "Widget error codes" and "Source read failure texts",
 * chat-panel "Retry only where trying again can help"), written by the tester from the deltas only. The real backend serves the built app; the
 * source is reached through a wire fake (tester-pg-failing.ts) that fails every catalog read with a chosen SQLSTATE, so the real
 * answers (502 source_error, 504 query_timeout, 502 source_unreachable) reach the page. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const DB = new URL(DATABASE_URL);
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard") as Any;

const SOURCE_ERROR = "The data source returned an error. Ask an admin to check that its database user can read the tables.";
const SLOW = "The data source took too long to answer. Try again.";
const UNREACHABLE = "The data source could not be reached.";
const QUERY_SLOW = "The query took too long.";
/** The three failures: how the fake fails, the sentence of the source screens, the widget code and sentence. */
const KINDS = [
  { name: "source_error", fail: ["fail", "42501"] as const, sentence: SOURCE_ERROR, widgetCode: "E_SOURCE_ERROR", widgetSentence: SOURCE_ERROR, retry: false },
  { name: "query_timeout", fail: ["fail", "57014"] as const, sentence: SLOW, widgetCode: "E_QUERY_TIMEOUT", widgetSentence: QUERY_SLOW, retry: true },
  { name: "source_unreachable", fail: ["drop"] as ["drop", undefined?], sentence: UNREACHABLE, widgetCode: "E_SOURCE_UNREACHABLE", widgetSentence: UNREACHABLE, retry: true },
] as const;

let pw: Any;
let browser: Any;
let s: Service;
let fake: FailingFake;
let ready = false;
let n = 0;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return void console.warn("tester-schema-read-errors-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return void console.warn(`tester-schema-read-errors-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  fake = await startFailingFake({ host: DB.hostname, port: Number(DB.port || 5432) });
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await fake?.close();
});

/** A source and a dashboard made while the fake forwards. */
async function setup() {
  fake.mode("forward");
  const k = `sreui${++n}`;
  const src = await s.api("POST", "/api/v1/sources", { name: `UI errors ${n}`, key: k, type: "postgres", host: "127.0.0.1", port: fake.port, database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm", sslmode: "disable" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  // a tall widget: the code shows beside the sentence from the third row of height on
  const widget = { ...KPI, query: { ...KPI.query, source: k }, layout: { col: 0, row: 0, w: 4, h: 4 } };
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { ...D, title: `UI errors ${n}`, widgets: [widget] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return { name: `UI errors ${n}`, sourceId: src.body.id as string, dashboardId: d.body.id as string };
}
async function open(hash: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const retryBtn = (page: Any) => panel(page).getByRole("button", { name: "Retry" });
async function send(page: Any, text: string) {
  await box(page).fill(text);
  await page.waitForFunction(() => {
    const b = document.querySelector(".pl-msgbox button");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  });
  const left = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), { timeout: 10_000 });
  await box(page).press("Enter");
  await left;
}
const pageText = async (page: Any) => (await page.locator("body").innerText()) as string;
/** Waits for a text; when it never shows, the failure carries what the page said instead. */
async function seen(page: Any, text: string, exact = false) {
  try {
    await page.getByText(text, { exact }).first().waitFor({ timeout: 15_000 });
  } catch {
    throw new Error(`"${text}" never showed; the page said: ${((await pageText(page)) ?? "").replace(/\s+/g, " ").slice(0, 600)}`);
  }
}
const noDriver = (t: string, label: string) => {
  expect(t, `${label}: no driver text`).not.toContain("CANARY");
  expect(t, `${label}: no driver text`).not.toContain(DRIVER_CANARY);
};

describe.each(KINDS)("$name", (k) => {
  it("a widget that failed to run shows its code and sentence, never the raw text", async (ctx) => {
    if (!ready) return ctx.skip();
    const c = await setup();
    fake.mode(k.fail[0], k.fail[1]);
    const { page, context } = await open(`#/dashboards/${c.dashboardId}`);
    await seen(page, k.widgetCode, true);
    const t = await pageText(page);
    expect(t).toContain(k.widgetSentence);
    for (const other of KINDS) if (other.widgetCode !== k.widgetCode) expect(t, `not ${other.widgetCode}`).not.toContain(other.widgetCode);
    if (k.name !== "source_unreachable") expect(t, "not the unreachable sentence").not.toContain(UNREACHABLE);
    noDriver(t, "dashboard");
    await context.close();
  });

  it(`the Ask AI panel shows the sentence with the red icon, Retry ${k.retry ? "shown" : "absent"}, and the request back in the field`, async (ctx) => {
    if (!ready) return ctx.skip();
    const c = await setup();
    const { page, context } = await open(`#/dashboards/${c.dashboardId}`);
    fake.mode(k.fail[0], k.fail[1]);
    await send(page, "add a count by stage");
    await panel(page).locator(".lucide-circle-alert").first().waitFor({ timeout: 15_000 });
    const t = await panel(page).innerText();
    // the panel's own sentence for source_unreachable is not part of this change: only the Retry is
    if (k.name !== "source_unreachable") expect(t.replace(/\s+/g, " ")).toContain(k.sentence);
    else expect(t).not.toContain("returned an error");
    if (k.name !== "source_unreachable") expect(t, "never says the source could not be reached").not.toContain("could not be reached");
    noDriver(t, "panel");
    expect(await retryBtn(page).count(), "Retry").toBe(k.retry ? 1 : 0);
    expect(await box(page).inputValue(), "the request is back in the field").toBe("add a count by stage");
    await context.close();
  });

  // BUG (implementation fails the spec "Source read failure texts"): the sources screen shows "The data source could not be reached." for source_error and "Something went wrong. Try again." for query_timeout
  const onSourceScreen = k.name === "source_unreachable" ? it : it.fails;
  onSourceScreen(`${k.name === "source_unreachable" ? "" : "BUG: "}the source screen shows the sentence where its schema read fails`, async (ctx) => {
    if (!ready) return ctx.skip();
    const c = await setup();
    fake.mode(k.fail[0], k.fail[1]);
    const { page, context } = await open(`#/sources/${c.sourceId}`);
    await seen(page, k.sentence);
    const t = await pageText(page);
    if (k.name !== "source_unreachable") expect(t, "never says the source could not be reached").not.toContain("could not be reached");
    noDriver(t, "source screen");
    await context.close();
  });

  it("the start screen: a request for a new dashboard on the failing source shows the sentence", async (ctx) => {
    if (!ready) return ctx.skip();
    const c = await setup();
    fake.mode(k.fail[0], k.fail[1]);
    const { page, context } = await open("#/dashboards/new");
    const field = page.getByRole("textbox", { name: "Describe the dashboard you want" });
    await field.waitFor({ timeout: 15_000 });
    await page.getByRole("button", { name: /^Data source/ }).click();
    await page.getByRole("listbox").locator(`[role=option][title="${c.name}"]`).click();
    await field.fill("leads by stage");
    await field.press("Enter");
    await seen(page, k.sentence);
    const t = await pageText(page);
    if (k.name !== "source_unreachable") expect(t).not.toContain("could not be reached");
    noDriver(t, "start screen");
    await context.close();
  });
});
