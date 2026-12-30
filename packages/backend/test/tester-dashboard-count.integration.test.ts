import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of dashboardCount, written by the tester from openspec/changes/app-shell-corrections-2 (sources-api:
 * "A source lists how many dashboards use it"; source-screens: "A source card") only.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let s: Service;
let big = "";
let one = "";
let idle = "";
const sources = async () => (await s.api("GET", "/api/v1/sources")).body.sources as Any[];
const countOf = async (id: string) => (await sources()).find((x) => x.id === id)?.dashboardCount;
const widgetsOn = (key: string) => (D.widgets as Any[]).map((w) => ({ ...w, query: w.query ? { ...w.query, source: key } : w.query }));
const pg = (name: string, key: string) => s.api("POST", "/api/v1/sources", { name, key, type: "postgres", url: SRC_URL, schema: "crm" });

beforeAll(async () => {
  await createFixtures();
  s = await startService(existsSync(resolve(dist, "index.html")) ? { STATIC_DIR: dist } : {});
  big = (await pg("Big CRM", "big_crm")).body.id;
  one = (await pg("One CRM", "one_crm")).body.id;
  idle = (await pg("Idle CRM", "idle_crm")).body.id;
  for (let i = 0; i < 201; i++) {
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId: big, dashboard: { ...D, title: `Big ${i}`, widgets: i % 2 ? widgetsOn("big_crm") : [] } });
    expect(r.status, `${i}: ${JSON.stringify(r.body).slice(0, 300)}`).toBe(201);
  }
  expect((await s.api("POST", "/api/v1/dashboards", { sourceId: one, dashboard: { ...D, title: "Only one", widgets: widgetsOn("one_crm") } })).status).toBe(201);
}, 300_000);
afterAll(async () => {
  await s?.stop();
});

describe("dashboardCount on GET /api/v1/sources", () => {
  it("201 dashboards count 201, past the 200 of a dashboards page; one counts 1; an idle source counts 0, as an integer", async () => {
    const list = await sources();
    const by = (id: string) => list.find((x) => x.id === id);
    expect(by(big).dashboardCount).toBe(201);
    expect(by(one).dashboardCount).toBe(1);
    expect(by(idle).dashboardCount).toBe(0);
    for (const x of list) expect(Number.isInteger(x.dashboardCount), x.name).toBe(true);
  });

  it("the same count for every role (no per-actor filter)", async () => {
    for (const role of ["viewer", "editor"]) {
      const t = (await s.api("POST", "/api/v1/tokens", { name: `dc-${role}`, role, expiresInDays: 1 })).body.token;
      const list = (await s.api("GET", "/api/v1/sources", undefined, { token: t })).body.sources as Any[];
      expect(list.find((x) => x.id === big).dashboardCount, role).toBe(201);
      expect(list.find((x) => x.id === idle).dashboardCount, role).toBe(0);
    }
  });

  it("a just-added source counts 0; it follows a create, a source change of an empty dashboard and a delete", async () => {
    const fresh = (await pg("Fresh CRM", "fresh_crm")).body;
    expect(fresh).not.toHaveProperty("dashboardCount");
    expect(await countOf(fresh.id)).toBe(0);
    const d = (await s.api("POST", "/api/v1/dashboards", { sourceId: fresh.id, dashboard: { ...D, title: "Fresh empty", widgets: [] } })).body;
    expect(await countOf(fresh.id)).toBe(1);
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    expect((await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: cur.dashboard, sourceId: idle })).status).toBe(200);
    expect(await countOf(fresh.id)).toBe(0);
    expect(await countOf(idle)).toBe(1);
    expect((await s.api("DELETE", `/api/v1/dashboards/${d.id}`)).status).toBe(204);
    expect(await countOf(idle)).toBe(0);
  });

  it("only the list carries it: not GET /sources/{id}, not the create or the PATCH answer", async () => {
    expect((await s.api("GET", `/api/v1/sources/${big}`)).body).not.toHaveProperty("dashboardCount");
    const p = await s.api("PATCH", `/api/v1/sources/${one}`, { currency: "EUR" });
    expect(p.status).toBe(200);
    expect(p.body).not.toHaveProperty("dashboardCount");
  });
});

describe("the Sources page", () => {
  let pw: Any;
  let browser: Any;
  beforeAll(async () => {
    if (!existsSync(resolve(dist, "index.html"))) return;
    try {
      pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
      browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
    } catch {
      browser = undefined;
    }
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  it("201 dashboards, 1 dashboard, Not used yet, and a just-uploaded source without it; no dashboards-list request", async (ctx) => {
    if (!browser) return ctx.skip();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
    const listCalls: string[] = [];
    page.on("request", (r: Any) => {
      const u = new URL(r.url());
      if (r.method() === "GET" && u.pathname === "/api/v1/dashboards") listCalls.push(u.search);
    });
    await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
    await page.locator("main h1").first().waitFor();
    const card = (name: string) => page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("link", { name: `View data of ${name}`, exact: true }) }).first();
    const line = async (name: string) => ((await card(name).textContent()) ?? "").replace(/\s+/g, " ");
    await card("Big CRM").waitFor();
    expect(await line("Big CRM")).toMatch(/Connected just now · Used in 201 dashboards/);
    expect(await line("One CRM")).toMatch(/Connected just now · Used in 1 dashboard(?!s)/);
    expect(await line("Idle CRM")).toMatch(/Connected just now · Not used yet/);
    await page.getByRole("button", { name: "Add source" }).click();
    await page.getByRole("menuitem", { name: "CSV file", exact: true }).click();
    const d = page.getByRole("dialog", { name: "Upload CSV" });
    await d.locator("input[type=file]").setInputFiles({ name: "counted_now.csv", mimeType: "text/csv", buffer: Buffer.from("id,a\n1,2\n") });
    await d.getByRole("button", { name: "Upload" }).click();
    await card("Counted now").waitFor();
    expect(await line("Counted now")).toMatch(/Uploaded just now/);
    expect(await line("Counted now")).not.toContain("Not used yet"); // figma-alignment: a just-added card leaves it out
    await page.waitForTimeout(500);
    expect(listCalls).toEqual([]);
    await context.close();
  }, 60_000);
});
