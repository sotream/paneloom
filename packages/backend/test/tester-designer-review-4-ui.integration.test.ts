import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of designer-review-4, written by the tester from openspec/changes/designer-review-4 only:
 * frontend-components "A widget too expensive to run" ("Rows", "Cost", "Edit widget and a viewer"), and source-screens
 * "Test connection" ("The cost guard line") and "The list says when the cost guard is not available for a source"
 * ("No note on the card"). The refusals and the test answers are given by rewriting the API answers in the browser.
 * Skipped without a build of the app or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const NOTE = "The query cost guard is not available for this source.";
const COST = "This query is expected to be very heavy for the data source. Narrow the period or add a filter.";
const ROWS = "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.";
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";
let dashId = "";
const KPI = D.widgets.find((w: Any) => w.component === "KpiCard") as Any;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-designer-review-4-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-designer-review-4-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "Refused" } });
  expect(d.status).toBe(201);
  dashId = d.body.id;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

/** Opens the app; `refuse` answers the KPI's run with that 422 body, `role` rewrites the session's role. */
async function open(hash: string, opts: { role?: string; refuse?: Any; sources?: (b: Any) => void } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  let kpiRuns = 0;
  if (opts.refuse)
    await page.route(`**/widgets/${KPI.id}/run`, async (route: Any) => {
      kpiRuns++;
      await route.fulfill({ status: 422, json: opts.refuse });
    });
  if (opts.sources)
    await page.route("**/api/v1/sources", async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      opts.sources!(body);
      await route.fulfill({ response: res, json: body });
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, kpiRuns: () => kpiRuns };
}
const card = (page: Any, title: string) => page.getByRole("main").getByRole("article").filter({ hasText: title }).first().or(page.getByRole("main").getByRole("region", { name: title }).first());

describe("designer-review-4 in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("A widget too expensive to run", () => {
    it("Rows: no code on a card h 2, the sentence with its numbers, an Ask AI to fix button and no Retry", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { refuse: { error: "query_too_expensive", reason: "rows", estimated: 12000000, limit: 5000000, message: "raw" } });
      await page.getByText(ROWS, { exact: true }).waitFor();
      expect(await page.getByText("E_QUERY_TOO_EXPENSIVE").count(), "the KPI card is h 2: no code line (ask-ai-to-fix)").toBe(0);
      const w = card(page, KPI.props.title);
      expect(await w.getByRole("button", { name: "Ask AI to fix", exact: true }).count()).toBe(1);
      expect(await w.getByRole("button", { name: "Retry", exact: true }).count()).toBe(0);
      await context.close();
    });

    it("Cost: the sentence has no number", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { refuse: { error: "query_too_expensive", reason: "cost", estimated: 1200000, limit: 1000000, message: "raw" } });
      await page.getByText(COST, { exact: true }).waitFor();
      expect(COST).not.toMatch(/\d/);
      expect(await page.getByText(/1\.2 million|1,200,000|1 million/).count()).toBe(0);
      await context.close();
    });

    it("Ask AI to fix opens Ask AI with the request, no inspector, sends no run; a viewer gets the text and no button", async () => {
      const refuse = { error: "query_too_expensive", reason: "cost", estimated: 1200000, limit: 1000000 };
      const ed = await open(`#/dashboards/${dashId}`, { refuse });
      await ed.page.getByText(COST, { exact: true }).waitFor();
      await ed.page.waitForTimeout(300);
      const before = ed.kpiRuns();
      const btn = card(ed.page, KPI.props.title).getByRole("button", { name: "Ask AI to fix", exact: true });
      expect(await btn.evaluate((b: HTMLElement) => b.className)).toMatch(/ghost/);
      await btn.click();
      const box = ed.page.getByRole("textbox", { name: "Message to Ask AI" });
      await box.waitFor();
      await expect.poll(() => box.inputValue()).toBe("This query is too heavy. Use a shorter period.");
      expect(await ed.page.getByRole("complementary", { name: KPI.props.title }).count(), "the inspector stays closed").toBe(0);
      await ed.page.waitForTimeout(400);
      expect(ed.kpiRuns(), "no run is sent").toBe(before);
      await ed.context.close();
      const vw = await open(`#/dashboards/${dashId}`, { role: "viewer", refuse });
      await vw.page.getByText(COST, { exact: true }).waitFor();
      const v = card(vw.page, KPI.props.title);
      expect(await v.getByRole("button", { name: "Ask AI to fix", exact: true }).count()).toBe(0);
      expect(await v.getByRole("button", { name: "Retry", exact: true }).count()).toBe(0);
      await vw.context.close();
    });
  });

  describe("the cost guard note", () => {
    it("No note on the card: a source with capabilities.estimate false shows no Notice and the page has no note", async () => {
      const { page, context } = await open("#/sources", { sources: (b) => { for (const x of b.sources as Any[]) x.capabilities = { estimate: false }; } });
      await page.getByRole("link", { name: "View data of CRM", exact: true }).waitFor();
      await page.waitForTimeout(400);
      expect(await page.getByText(NOTE).count()).toBe(0);
      const li = page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("link", { name: "View data of CRM", exact: true }) }).first();
      expect(await li.getByRole("status").count()).toBe(0);
      await context.close();
    });

    it("The cost guard line: a Test connection answer with estimate false gives the note as a second paragraph; without capabilities, one paragraph", async () => {
      for (const [answer, paragraphs] of [
        [{ ok: true, tables: 3, capabilities: { estimate: false } }, ["u can read 3 tables. Nothing was changed in the database.", NOTE]],
        [{ ok: true, tables: 3 }, ["u can read 3 tables. Nothing was changed in the database."]],
      ] as const) {
        const { page, context } = await open("#/sources");
        await page.route("**/api/v1/sources/test", (route: Any) => route.fulfill({ status: 200, json: answer }));
        await page.getByRole("button", { name: "Add source" }).click();
        await page.getByRole("menuitem", { name: "PostgreSQL", exact: true }).click();
        const d = page.getByRole("dialog", { name: "Connect PostgreSQL" });
        await d.waitFor();
        await d.getByRole("textbox", { name: "Host" }).fill("db.internal");
        await d.getByRole("textbox", { name: "Database" }).fill("crm");
        await d.getByRole("textbox", { name: "User" }).fill("u");
        await d.getByLabel("Password", { exact: true }).fill("pw");
        await d.getByRole("button", { name: "Test connection" }).click();
        const notice = d.getByRole("status").filter({ hasText: "Connected" });
        await notice.waitFor();
        const all = ((await notice.textContent()) ?? "").replace(/\s+/g, " ");
        expect(all).toContain(paragraphs[0]);
        const ps = (await notice.locator("p").allTextContents()).map((t: string) => t.trim());
        if (paragraphs.length === 2) {
          // its own paragraph, after the first line
          expect(ps).toContain(NOTE);
          expect(ps.findIndex((t: string) => t.includes(paragraphs[0]))).toBeLessThan(ps.indexOf(NOTE));
        } else expect(all).not.toContain(NOTE);
        await context.close();
      }
    });
  });
});
