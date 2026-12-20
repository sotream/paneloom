import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of privacy-activity (activity-log "The Activity filters" / "The event column" /
 * "A settings entry", settings-screen "Where data goes"), written by the tester from openspec/changes/privacy-activity
 * only. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let ready = false;
let shopId = "";
const AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-privacy-activity-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-privacy-activity-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { ...D, title: "Shop sales" } });
  expect(d.status).toBe(201);
  shopId = d.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(hash: string, dark = false) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: dark ? "dark" : "light", reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US" });
  const page = await context.newPage();
  const reqs: string[] = [];
  page.on("request", (r: Any) => {
    if (/\/api\/v1\/runs(\?|$)/.test(r.url())) reqs.push(r.url());
  });
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, "integration-token-0123456789abcdef");
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  return { page, context, reqs };
}
const norm = (t: string) => t.replace(/\s+/g, " ").trim();
const seed = async () =>
  withClient(async (c) => {
    await c.query("DELETE FROM audit");
    await c.query(
      `INSERT INTO audit (at, kind, status, duration_ms, dashboard_id, text, actor_kind, actor_label, actor_id) VALUES
       (now() - interval '1 hour', 'settings', 'ok', 0, NULL, 'Sample values: on', 'user', 'Ariel', 'ACTOR-ID-CANARY'),
       (now() - interval '2 hours', 'settings', 'ok', 0, NULL, 'Column email hidden', 'user', 'Ariel', 'ACTOR-ID-CANARY'),
       (now() - interval '3 hours', 'access', 'ok', 0, NULL, 'Created token Grafana sync (editor)', 'user', 'Ariel', 'ACTOR-ID-CANARY'),
       (now() - interval '4 hours', 'edit', 'ok', 0, $1, 'Moved a widget', 'user', 'Bo', 'ACTOR-ID-CANARY')`,
      [shopId],
    );
  });

describe("Activity: Settings changed", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    else await seed();
  });

  for (const dark of [false, true])
    it(`a settings entry reads Settings changed over its text, By, Dashboard "—", Status OK, axe (${dark ? "dark" : "light"})`, async () => {
      const { page, context } = await open("#/settings/activity", dark);
      await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 });
      const row = page.getByRole("row").filter({ hasText: "Sample values: on" }).first();
      const t = norm(await row.innerText());
      expect(t).toMatch(/Settings changed Sample values: on/);
      expect(t).toContain("Ariel");
      expect(t).toMatch(/\s—\s/);
      expect(t).toContain("OK");
      expect(t).not.toContain("ACTOR-ID-CANARY");
      expect(norm(await page.getByRole("row").filter({ hasText: "Created token Grafana sync (editor)" }).first().innerText())).toMatch(/Access Created token Grafana sync \(editor\)/);
      const r = await new AxeBuilder({ page }).withTags(AXE).analyze();
      expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      await context.close();
    });

  it("the Event filter ends with Settings changed; choosing it sends kind=settings and lists only those", async () => {
    const { page, context, reqs } = await open("#/settings/activity");
    await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 });
    await page.getByLabel("Event", { exact: true }).first().click();
    const opts = (await page.getByRole("option").allTextContents()).map(norm);
    const kinds = opts.indexOf("All dashboards") < 0 ? opts : opts.slice(0, opts.indexOf("All dashboards"));
    expect(kinds.at(-1)).toBe("Settings changed");
    expect(kinds.at(-2)).toBe("Access");
    await page.getByRole("option", { name: "Settings changed", exact: true }).click();
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.getByRole("row").filter({ hasText: "Column email hidden" }).first().waitFor();
    expect(reqs.some((u) => new URL(u).searchParams.get("kind") === "settings")).toBe(true);
    const text = norm(await page.getByRole("table").innerText());
    expect(text).toContain("Sample values: on");
    for (const x of ["Moved a widget", "Created token"]) expect(text, x).not.toContain(x);
    await context.close();
  });

  it("a switch changed in Data & privacy shows up in Activity", async () => {
    const { page, context } = await open("#/settings/data-privacy");
    const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
    await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
    const sw = panel.getByRole("switch", { name: /Category values/ });
    const put = page.waitForResponse((r: Any) => r.url().includes("/api/v1/settings") && r.request().method() === "PUT");
    await sw.click();
    await put;
    await page.goto(`http://127.0.0.1:${s.port}/#/settings/activity`);
    const now = ((await s.api("GET", "/api/v1/settings")).body as Any).categoryValues as boolean;
    await page.getByRole("row").filter({ hasText: `Category values: ${now ? "on" : "off"}` }).first().waitFor({ timeout: 15_000 });
    await context.close();
  });
});

describe("Data & privacy: this server", () => {
  it("the local-model intro and every text say 'this server', and 'machine' is gone", async () => {
    if (!ready) return;
    const { page, context } = await open("#/settings/data-privacy");
    const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
    await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
    const t = norm((await panel.textContent()) ?? "");
    expect(t).toMatch(/through Ollama, on this server at 127\.0\.0\.1:\d+\. Everything marked Sent stays on this server\./);
    expect(t).toContain("Up to 5 example values per column help the model, and they leave this server if the model is remote.");
    expect(t.toLowerCase()).not.toContain("machine");
    await page.goto(`http://127.0.0.1:${s.port}/#/settings/general`);
    await page.getByRole("tabpanel", { name: "General settings" }).waitFor();
    expect(norm(await page.locator("main").first().innerText()).toLowerCase()).not.toContain("this machine");
    await context.close();
  });
});
