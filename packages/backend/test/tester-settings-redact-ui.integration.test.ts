import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of settings-redact-role (settings-screen "Data & privacy for a non-admin"), written by the
 * tester from openspec/changes/settings-redact-role only. The real backend serves the built app; a viewer, an editor and
 * an admin sign in with API tokens. Both themes, axe-core (WCAG 2.2 AA). Skipped without a build or a browser.
 *
 * Assumed: "the only section heading" is the only h2 of the Data & privacy tab panel.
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
const tok: Record<string, string> = {};

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-settings-redact-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-settings-redact-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  expect((await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).status).toBe(201);
  for (const role of ["viewer", "editor", "admin"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${role}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[role] = t.body.token;
  }
  const put = await s.api("PUT", "/api/v1/settings", { includeSamples: false, categoryValues: true, redactColumns: ["email", "leads.name"] });
  expect(put.status, JSON.stringify(put.body)).toBe(200);
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(role: string, dark = false) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: dark ? "dark" : "light", reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), role === "static" ? TOKEN : tok[role]);
  await page.goto(`http://127.0.0.1:${s.port}/#/settings/data-privacy`);
  const panel = page.getByRole("tabpanel", { name: "Data & privacy" });
  await panel.waitFor();
  await page.waitForLoadState("networkidle").catch(() => undefined);
  return { page, context, panel };
}
const text = async (loc: Any) => ((await loc.evaluate((e: HTMLElement) => e.innerText)) ?? "").replace(/\s+/g, " ").trim();

describe("Data & privacy by role", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const role of ["viewer", "editor"])
    for (const dark of [false, true])
      it(`A${role === "editor" ? "n" : ""} ${role}: only Where your data goes, Sample values: not sent and Category values: sent; no hidden columns, switch, textarea or Save (${dark ? "dark" : "light"}, axe)`, async () => {
        const { page, context, panel } = await open(role, dark);
        await panel.getByRole("heading", { name: "Where your data goes" }).waitFor();
        const headings = (await panel.getByRole("heading", { level: 2 }).allTextContents()).map((h: string) => h.trim());
        expect(headings).toEqual(["Where your data goes"]);
        const t = await text(panel);
        expect(t).toContain("Sample values: not sent");
        expect(t).toContain("Category values: sent");
        expect(t).not.toContain("Hidden columns");
        expect(t).not.toContain("Your settings");
        for (const leak of ["email", "leads.name"]) expect(await text(page.locator("body")), leak).not.toContain(leak);
        expect(await panel.getByRole("switch").count(), "no switch").toBe(0);
        expect(await panel.locator("textarea").count(), "no textarea").toBe(0);
        expect(await page.getByRole("button", { name: "Save hidden columns" }).count()).toBe(0);
        const r = await new AxeBuilder({ page }).include('[role="tabpanel"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`)).toEqual([]);
        await context.close();
      });

  it("An admin: the three switches show and Columns to hide holds email and leads.name on two lines", async () => {
    const { context, panel } = await open("admin");
    const area = panel.getByRole("textbox", { name: "Columns to hide" });
    await area.waitFor();
    expect(await area.inputValue()).toBe("email\nleads.name");
    expect(await panel.getByRole("switch").count()).toBe(3);
    await context.close();
  });
});
