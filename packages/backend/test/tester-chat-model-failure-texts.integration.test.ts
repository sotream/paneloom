import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createFixtures,
  D,
  SRC_URL,
  startService,
  TOKEN,
  type Service,
} from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of change chat-model-failure-texts (#1109), from its chat-panel and generation-api deltas only.
 * API part: the real backend with the harness's scripted fake model (HTTP statuses). Browser part: the same backend, the fake
 * answers the provider statuses; codes the fake cannot produce (model_not_found, invalid_config, provider_bad_response) are
 * answered by a routed /chat. 
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let sourceId = "";
let ready = false;
let n = 0;

const KEY = "The model refused its API key. It may have expired or been revoked. An admin needs to set a new key on the server. Nothing was changed.";
const LIMIT = "The model provider is limiting requests right now. Wait a minute and try again. Nothing was changed.";
const DOWN = "The model provider is having trouble. Try again in a few minutes. Nothing was changed.";
const NOT_FOUND = "The model set on the server isn't available. An admin needs to check the model name. Nothing was changed.";
const BAD_CONFIG = "The model isn't set up correctly on the server. An admin needs to check its settings. Nothing was changed.";
const refused = (st: number) =>
  `The model provider refused the request (HTTP ${st}). An admin can check the provider account and key. Nothing was changed.`;
const CHAT_FAILED = "The model could not give a valid answer. Nothing was changed. Try again, or say it another way.";

const httpReply = (status: number) => ({ status, body: { error: "provider says no" } }) as Any;
const newDash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId,
    dashboard: { ...D, title: `Texts #${++n}#` },
  });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};

beforeAll(async () => {
  await createFixtures();
  s = await startService({ STATIC_DIR: existsSync(resolve(dist, "index.html")) ? dist : undefined } as Any);
  const src = await s.api("POST", "/api/v1/sources", {
    name: "CRM",
    key: "crm",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  sourceId = src.body.id;
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-chat-model-failure-texts: browser tests skipped, frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
    ready = true;
  } catch (e) {
    console.warn(`tester-chat-model-failure-texts: browser tests skipped (${String(e).split("\n")[0]})`);
  }
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

describe("API: the failed chat answer carries error.status", () => {
  it.each([401, 402, 403, 429, 500, 529])("a provider %i gives error.status %i and no body", async (status) => {
    const d = await newDash();
    s.script([httpReply(status)], `#${n}#`);
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
      message: "Add a count",
      baseVersion: d.version,
    });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 300)).toBe("failed");
    expect(r.body.error).toMatchObject({ code: "provider_http_error", status });
    expect(typeof r.body.error.status).toBe("number");
    expect(JSON.stringify(r.body)).not.toContain("provider says no");
  });

  it("an invalid answer (not JSON) is not a provider_http_error: no status key", async () => {
    const d = await newDash();
    s.script([{ content: "nope" }, { content: "nope" }, { content: "nope" }], `#${n}#`);
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, {
      message: "Add a count",
      baseVersion: d.version,
    });
    expect(r.body.status).toBe("failed");
    expect(r.body.error.code).not.toBe("provider_http_error");
    expect("status" in r.body.error).toBe(false);
  });
});

const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const retryBtn = (page: Any) => panel(page).getByRole("button", { name: "Retry" });
async function open(hash: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
async function send(page: Any, text: string) {
  await box(page).fill(text);
  await page.waitForFunction(() => {
    const b = document.querySelector(".pl-msgbox button");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  });
  const left = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), {
    timeout: 10_000,
  });
  await box(page).press("Enter");
  await left;
}
const routed = (code: string, status?: number) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify({
    status: "failed",
    error: { code, message: "x", ...(status === undefined ? {} : { status }) },
    trace: [],
  }),
});
async function route(page: Any, reply: Any) {
  await page.route("**/api/v1/dashboards/*/chat", (r: Any) =>
    r.request().method() !== "POST" ? r.fallback() : r.fulfill(reply),
  );
}

type Case = { name: string; text: string; retry: boolean; fake?: number; routed?: Any };
const cases: Case[] = [
  { name: "401 refused key", text: KEY, retry: false, fake: 401 },
  { name: "403 refused key", text: KEY, retry: false, fake: 403 },
  { name: "429 limit", text: LIMIT, retry: true, fake: 429 },
  { name: "500 outage", text: DOWN, retry: true, fake: 500 },
  { name: "529 outage", text: DOWN, retry: true, fake: 529 },
  { name: "402 other status", text: refused(402), retry: false, fake: 402 },
  { name: "400 other status", text: refused(400), retry: false, fake: 400 },
  { name: "model_not_found", text: NOT_FOUND, retry: false, routed: routed("model_not_found") },
  { name: "invalid_config", text: BAD_CONFIG, retry: false, routed: routed("invalid_config") },
  { name: "provider_bad_response", text: DOWN, retry: true, routed: routed("provider_bad_response") },
];

describe("browser: model failure texts by cause", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const c of cases)
    it(`${c.name}: exact text, red icon, Retry ${c.retry ? "shown" : "absent"}, request back in the field`, async () => {
      const d = await newDash();
      if (c.fake) s.script([httpReply(c.fake)], `#${n}#`);
      const { page, context } = await open(`#/dashboards/${d.id}`);
      if (c.routed) await route(page, c.routed);
      await send(page, "make it so");
      await page.locator(".lucide-circle-alert").first().waitFor({ timeout: 15_000 });
      const txt = ((await panel(page).locator(".pl-msg--assistant").last().textContent()) ?? "").trim();
      expect(txt).toContain(c.text);
      expect(txt.toLowerCase()).not.toContain("say it another way");
      expect(txt).not.toMatch(/\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/); // no environment variable name
      expect(await retryBtn(page).count()).toBe(c.retry ? 1 : 0);
      expect(await box(page).inputValue()).toBe("make it so");
      await context.close();
    });

  it("an invalid answer keeps CHAT_FAILED with Retry", async () => {
    const d = await newDash();
    s.script([{ content: "not json" }], `#${n}#`);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "break it");
    await retryBtn(page).waitFor({ timeout: 15_000 });
    const txt = (await panel(page).locator(".pl-msg--assistant").last().textContent()) ?? "";
    expect(txt).toContain(CHAT_FAILED);
    expect(await panel(page).locator(".lucide-circle-alert").count()).toBe(1);
    await context.close();
  });

  it("a code without a text of its own keeps CHAT_FAILED", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await route(page, routed("some_code_without_a_text"));
    await send(page, "big");
    await retryBtn(page).waitFor({ timeout: 15_000 });
    expect(await panel(page).locator(".pl-msg--assistant").last().textContent()).toContain(CHAT_FAILED);
    await context.close();
  });

  it("prompt_too_large has its own text and no Retry", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await route(page, routed("prompt_too_large"));
    await send(page, "big");
    await page.locator(".lucide-circle-alert").first().waitFor({ timeout: 15_000 });
    expect(await panel(page).locator(".pl-msg--assistant").last().textContent()).toContain(
      "This dashboard is too big for that request. Select one widget and ask again, or add fewer widgets at a time.",
    );
    expect(await retryBtn(page).count()).toBe(0);
    expect(await box(page).inputValue()).toBe("big");
    await context.close();
  });

  it("provider_http_error without error.status keeps CHAT_FAILED with Retry", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await route(page, routed("provider_http_error"));
    await send(page, "no status");
    await retryBtn(page).waitFor({ timeout: 15_000 });
    expect(await panel(page).locator(".pl-msg--assistant").last().textContent()).toContain(CHAT_FAILED);
    await context.close();
  });

  it("a 3xx provider status takes the refused text with its number, no Retry", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await route(page, routed("provider_http_error", 302));
    await send(page, "redirect");
    await page.locator(".lucide-circle-alert").first().waitFor({ timeout: 15_000 });
    expect(await panel(page).locator(".pl-msg--assistant").last().textContent()).toContain(refused(302));
    expect(await retryBtn(page).count()).toBe(0);
    await context.close();
  });
});
