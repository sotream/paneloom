import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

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
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, role === "static" ? TOKEN : tok[role]);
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
      it(`A${role === "editor" ? "n" : ""} ${role}: only What goes to the model, Sent / Not sent, Hidden columns 2 columns without names; no switch, textarea or Save (${dark ? "dark" : "light"}, axe)`, async () => {
        const { page, context, panel } = await open(role, dark);
        await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
        const headings = (await panel.getByRole("heading", { level: 2 }).allTextContents()).map((h: string) => h.trim());
        expect(headings).toEqual(["What goes to the model"]);
        const t = await text(panel);
        expect(t).toContain("Not sent Sample values");
        expect(t).toContain("Sent Category values");
        expect(t).toContain("2 columns Hidden columns");
        expect(t).toContain("Their values are never sent. Hide a column in View data of its source. Columns whose names look like passwords, tokens or card numbers are always hidden too.");
        expect(t).toContain("Only an admin can change what is sent.");
        expect(t).not.toContain("Where your data goes");
        expect(t).not.toContain("Your settings");
        for (const leak of ["email", "leads.name"]) expect(await text(page.locator("body")), leak).not.toContain(leak);
        expect(await panel.getByRole("switch").count(), "no switch").toBe(0);
        expect(await panel.locator("textarea").count(), "no textarea").toBe(0);
        expect(await page.getByRole("button", { name: "Save hidden columns" }).count()).toBe(0);
        const r = await new AxeBuilder({ page }).include('[role="tabpanel"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`)).toEqual([]);
        await context.close();
      });

  it("An admin: the three switches show, no Columns to hide textarea, no note, Hidden columns reads 2 columns", async () => {
    const { context, panel } = await open("admin");
    await panel.getByRole("heading", { name: "What goes to the model" }).waitFor();
    expect(await panel.getByRole("textbox", { name: "Columns to hide" }).count()).toBe(0);
    expect(await panel.locator("textarea").count()).toBe(0);
    expect(await panel.getByRole("button", { name: "Save hidden columns" }).count()).toBe(0);
    expect(await panel.getByRole("switch").count()).toBe(3);
    const t = await text(panel);
    expect(t).toContain("2 columns Hidden columns");
    expect(t).not.toContain("Only an admin can change what is sent.");
    await context.close();
  });

  it("the API: the count only for every role, names only for an admin", async () => {
    const get = async (role: string) => (await fetch(`http://127.0.0.1:${s.port}/api/v1/settings`, { headers: { authorization: `Bearer ${tok[role]}` } }).then(async (r) => ({ status: r.status, raw: await r.text() })));
    for (const role of ["viewer", "editor"]) {
      const r = await get(role);
      expect(r.status).toBe(200);
      expect(JSON.parse(r.raw).redactColumnsCount).toBe(2);
      expect(JSON.parse(r.raw)).not.toHaveProperty("redactColumns");
      const { jobs, ...rest } = JSON.parse(r.raw); // jobs.email is the email channel, not a column
      void jobs;
      for (const leak of ["email", "leads.name", "leads"]) expect(JSON.stringify(rest), `${role} ${leak}`).not.toContain(leak);
    }
    const a = JSON.parse((await get("admin")).raw);
    expect(a.redactColumns).toEqual(["email", "leads.name"]);
    expect(a.redactColumnsCount).toBe(2);
  });
});
