import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of the change security-hardening, delta specs settings-screen ("Words without a target") and
 * api-tokens ("The form sends never as neverExpires"), written from the delta specs only. it.fails until security-hardening is
 * merged. Skipped without a build or a browser (set A11Y_BROWSER to a Chrome binary).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let remote: Service;
let ready = false;
const tok: Record<string, string> = {};
const text = async (loc: Any) => ((await loc.evaluate((e: HTMLElement) => e.innerText)) ?? "").replace(/\s+/g, " ").trim();

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-security-hardening-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-security-hardening-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  remote = await startService({ STATIC_DIR: dist, MODEL_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "test-key-not-real", ANTHROPIC_MODEL: "claude-sonnet-5-5" }, { reset: false });
  for (const [svc, k] of [[s, "viewer"], [remote, "remoteViewer"]] as const) {
    const t = await svc.api("POST", "/api/v1/tokens", { name: k, role: "viewer", expiresInDays: 1 });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    tok[k] = t.body.token;
  }
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await remote?.stop();
  await s?.stop();
});

async function open(token: string, hash: string, port: number) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), token);
  const writes: { method: string; url: string; body: string | null }[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") writes.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  await page.goto(`http://127.0.0.1:${port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  await page.waitForLoadState("networkidle").catch(() => undefined);
  return { page, context, writes };
}

describe("a viewer reads What goes to the model without a target", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it.fails("remote model: 'Claude Sonnet 5.5 by Anthropic, a remote service. Everything marked Sent goes there.'", async () => {
    const { page, context } = await open(tok.remoteViewer!, "#/settings/data-privacy", remote.port);
    const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
    await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
    const t = await text(panel);
    expect(t).toContain("Claude Sonnet 5.5 by Anthropic, a remote service. Everything marked Sent goes there.");
    const intro = await text(panel.getByText(/Everything marked Sent goes there/).first());
    expect(intro).not.toMatch(/ at [a-z]/);
    await context.close();
  });

  it.fails("local model: 'through <provider>, on this server. Everything marked Sent stays on this server.', no 'at <target>'", async () => {
    const { page, context } = await open(tok.viewer!, "#/settings/data-privacy", s.port);
    const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
    await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
    const t = await text(panel);
    expect(t).toMatch(/ through .+, on this server\. Everything marked Sent stays on this server\./);
    expect(t).not.toContain("127.0.0.1");
    expect(t).not.toMatch(/, on this server at /);
    await context.close();
  });
});

describe("the create token dialog", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  const create = async (option: string | null, name: string) => {
    const { page, context, writes } = await open(TOKEN, "#/settings/access-tokens", s.port);
    await page.getByRole("button", { name: "Create token", exact: true }).click();
    const d = page.getByRole("dialog", { name: "Create token", exact: true });
    await d.waitFor();
    if (option) {
      await d.getByRole("button", { name: /^Expires/ }).click();
      await d.getByRole("option", { name: option }).click();
    }
    await d.getByRole("textbox", { name: "Token name" }).fill(name);
    await d.getByRole("radio", { name: /^Viewer/ }).check();
    await d.getByRole("button", { name: "Create token", exact: true }).click();
    await page.getByRole("dialog", { name: "Access token created" }).waitFor();
    const post = writes.find((w) => w.url.endsWith("/api/v1/tokens"))!;
    await context.close();
    return JSON.parse(post.body!) as Any;
  };

  it.fails("No expiration sends neverExpires: true and no expiresInDays", async () => {
    const body = await create("No expiration", "ui-never");
    expect(body.neverExpires).toBe(true);
    expect(body).not.toHaveProperty("expiresInDays");
  });

  it("1 year sends expiresInDays 365 and no neverExpires; 30 days sends 30", async () => {
    for (const [opt, days] of [["1 year", 365], ["30 days", 30]] as const) {
      const body = await create(opt, `ui-${days}`);
      expect(body.expiresInDays).toBe(days);
      expect(body.neverExpires).toBeUndefined();
    }
  });

  it("the default option stays '90 days' and sends expiresInDays 90 (or none, but never neverExpires)", async () => {
    const body = await create(null, "ui-default");
    expect(body.neverExpires).toBeUndefined();
    expect([90, undefined]).toContain(body.expiresInDays);
  });
});
