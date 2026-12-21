import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of dashboard-name-once (#943), written by the tester from the chat-panel delta ("The chat's Undo sends undoTurn")
 * only. The real backend serves the built app; the model is the harness's scripted fake (no billed call). Skipped without a build of the
 * app or a browser (A11Y_BROWSER).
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
  if (!existsSync(resolve(dist, "index.html"))) return void console.warn("tester-dashboard-name-once-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return void console.warn(`tester-dashboard-name-once-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const KPI = (id: string, title: string, row = 20) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
  query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
const mk = async (title: string, empty = false) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title, widgets: empty ? [] : D.widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body.id as string;
};
const titleOf = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.title as string;

type Req = { method: string; url: string; body: Any };
async function open(target: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      let body: Any = r.postData();
      try {
        body = JSON.parse(body ?? "null");
      } catch {
        /* raw */
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${target.startsWith("#") ? target : `#/dashboards/${target}`}`);
  await page.getByRole("heading").first().waitFor();
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const reverts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && /\/revert$/.test(r.url));
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
async function turn(page: Any, reply: Any, text: string, wait: string) {
  s.script([json(reply)]);
  await box(page).fill(text);
  await box(page).press("Enter");
  await panel(page).getByText(wait).waitFor();
}
const header = (page: Any) => page.getByRole("heading", { level: 1 });

describe("dashboard-name-once: the chat's Undo sends undoTurn", () => {
  it("Undo after a chat rename: { toVersion: 1, undoTurn: true } and the header shows the earlier name", async () => {
    const id = await mk("Revenue overview");
    const { page, context, requests } = await open(id);
    await turn(page, { outcome: "changes", text: "Renamed the dashboard to Sales.", title: "Sales", widgets: [D.widgets[0]] }, "Rename this to Sales", "Renamed the dashboard to Sales.");
    await page.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("Sales"));
    expect(await titleOf(id)).toBe("Sales");
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    expect(reverts(requests).map((r) => r.body)).toEqual([{ toVersion: 1, undoTurn: true }]);
    await page.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("Revenue overview"));
    expect(((await header(page).textContent()) ?? "").trim()).toContain("Revenue overview");
    expect(await titleOf(id)).toBe("Revenue overview");
    await context.close();
  });

  it("Undo of a turn that only added a widget: the request carries undoTurn, the name stays", async () => {
    const id = await mk("Sales");
    const { page, context, requests } = await open(id);
    await turn(page, { outcome: "changes", text: "Added a count.", widgets: [...D.widgets, KPI("n1", "Leads")] }, "add a count", "Added a count.");
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    expect(reverts(requests).map((r) => r.body)).toEqual([{ toVersion: 1, undoTurn: true }]);
    expect(((await header(page).textContent()) ?? "").trim()).toContain("Sales");
    expect(await titleOf(id)).toBe("Sales");
    await context.close();
  });

  it("Undo of the first widget of a draft keeps the name AI gave (start screen, no name typed)", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    s.script([json({ outcome: "changes", text: "Added a chart.", title: "Revenue overview", widgets: [KPI("rev", "Revenue")] })]);
    const field = page.getByPlaceholder(/^(e\.g\. revenue by month and the latest orders|Describe the dashboard you want, or type \/ for ideas)$/);
    await field.fill("Revenue per month");
    await field.press("Enter");
    await panel(page).getByText("Added a chart.").waitFor();
    await page.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("Revenue overview"));
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await panel(page).getByText(/Undone/).waitFor();
    const r = reverts(requests);
    expect(r.length).toBe(1);
    expect(r[0]!.body).toMatchObject({ undoTurn: true });
    expect(((await header(page).textContent()) ?? "").trim()).toContain("Revenue overview");
    const id = r[0]!.url.match(/dashboards\/([^/]+)\/revert/)![1]!;
    expect(await titleOf(id)).toBe("Revenue overview");
    expect((await s.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard.widgets).toEqual([]);
    await context.close();
  });
});
