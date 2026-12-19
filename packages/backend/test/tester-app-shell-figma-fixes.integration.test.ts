import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/* Black-box browser tests of app-shell-figma-fixes (source-screens: First-run logo, The empty Sources page; app-navigation: Empty pages), from the spec only. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
const SHOP = "Shop orders";
const csv = (() => {
  const cols = Array.from({ length: 15 }, (_, i) => (i === 0 ? "id" : `c${i}`));
  const rows = Array.from({ length: 3808 }, (_, r) => cols.map((_, i) => (i === 0 ? r + 1 : r % 7)).join(","));
  return [cols.join(","), ...rows].join("\n") + "\n";
})();

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-app-shell-figma-fixes: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-app-shell-figma-fixes: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  const up = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(SHOP)}&currency=UAH`, undefined, { raw: csv, headers: { "content-type": "text/csv", "x-paneloom-filename": "shop_orders.csv" } });
  expect(up.status, JSON.stringify(up.body).slice(0, 200)).toBe(201);
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Req = { method: string; url: string; body: Any };
async function open(hash: string, o: { role?: string; width?: number; empty?: ("sources" | "dashboards")[]; failSources?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: o.role };
      await route.fulfill({ response: res, json: body });
    });
  for (const what of o.empty ?? [])
    await page.route(new RegExp(`/api/v1/${what}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(what === "sources" ? { sources: [] } : { dashboards: [], next: null }) });
    });
  let sourceCalls = 0;
  if (o.failSources)
    await page.route(/\/api\/v1\/sources(\?.*)?$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      sourceCalls++;
      await route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"internal"}' });
    });
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      let body: Any;
      try {
        body = JSON.parse(r.postData() ?? "null");
      } catch {
        body = r.postData();
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  await page.waitForTimeout(500);
  return { page, context, requests, sourceCalls: () => sourceCalls };
}

const text = (loc: Any) => loc.textContent().then((t: string | null) => (t ?? "").replace(/\s+/g, " ").trim());
const COPY = "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.";
const nodes = (loc: Any) => loc.evaluate((el: HTMLElement) => ({ tiles: [el, ...el.querySelectorAll("*")].filter((e) => { const r = e.getBoundingClientRect(); return Math.round(r.width) === 48 && Math.round(r.height) === 48; }).length }));

describe.skipIf(false)("app-shell-figma-fixes", () => {
  it("admin first run (empty-state-illustrations): illustration 24 px above the heading, no P, no 48 px tile, new copy, button order and 24 px gap", async () => {
    if (!ready) return;
    const o = await open("#/sources", { empty: ["sources"] });
    const heading = o.page.getByRole("main").getByText("Add your data", { exact: true });
    await heading.waitFor();
    expect(await o.page.locator("#paneloom-p").count()).toBe(0);
    const r = await heading.evaluate((h: HTMLElement) => {
      const box = h.parentElement!.parentElement!;
      const tiles = [...box.querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return Math.round(b.width) === 48 && Math.round(b.height) === 48; }).length;
      const ill = [...box.querySelectorAll("svg")].find((v) => v.getAttribute("aria-hidden") === "true" && v.getBoundingClientRect().width >= 200)!.getBoundingClientRect();
      return { tiles, gap: Math.round(h.getBoundingClientRect().top - ill.bottom), w: Math.round(ill.width), db: box.querySelectorAll("svg[class*=lucide-database]").length };
    });
    expect(r.tiles).toBe(0);
    expect(r.db).toBe(0);
    expect(r.gap).toBe(24);
    expect(r.w).toBe(440);
    const main = o.page.getByRole("main");
    expect(await text(main)).toContain(COPY);
    const names = await main.getByRole("button").evaluateAll((b: Element[]) => b.map((x) => (x.textContent ?? "").trim()).filter((t) => t === "Connect Postgres" || t === "Upload CSV"));
    expect(names).toEqual(["Connect Postgres", "Upload CSV"]);
    const gap = await main.evaluate((m: HTMLElement) => {
      const [a, b] = [...m.querySelectorAll("button")].filter((x) => ["Connect Postgres", "Upload CSV"].includes((x.textContent ?? "").trim())).map((x) => x.getBoundingClientRect());
      return Math.round(b!.left - a!.right);
    });
    expect(gap).toBe(24);
    await o.context.close();
  });

  it("the two buttons open the dialogs Connect PostgreSQL and Upload CSV, no menu, and the illustration stays one", async () => {
    if (!ready) return;
    const o = await open("#/sources", { empty: ["sources"] });
    await o.page.getByRole("main").getByText("Add your data", { exact: true }).waitFor();
    const count = () => o.page.locator("main svg[aria-hidden='true']").evaluateAll((l: Element[]) => l.filter((v) => v.getBoundingClientRect().width >= 200).length);
    expect(await count()).toBe(1);
    await o.page.getByRole("button", { name: "Connect Postgres", exact: true }).click();
    expect(await o.page.getByRole("menu").count()).toBe(0);
    await o.page.getByRole("dialog", { name: "Connect PostgreSQL" }).waitFor();
    await o.page.keyboard.press("Escape");
    await o.page.getByRole("dialog").waitFor({ state: "detached" });
    await o.page.getByRole("button", { name: "Upload CSV", exact: true }).click();
    await o.page.getByRole("dialog", { name: "Upload CSV" }).waitFor();
    await o.context.close();
  });

  it("non-admin: the illustration (24 px above the heading), no database tile, no P", async () => {
    if (!ready) return;
    const o = await open("#/sources", { role: "editor", empty: ["sources"] });
    const h = o.page.getByRole("main").getByText("No sources yet", { exact: true });
    await h.waitFor();
    expect(await o.page.locator("#paneloom-p").count()).toBe(0);
    expect((await nodes(h.locator("../.."))).tiles).toBe(0);
    expect(await h.locator("../..").locator("svg[class*=lucide-database]").count()).toBe(0);
    const gap = await h.evaluate((e: HTMLElement) => {
      const ill = [...e.parentElement!.parentElement!.querySelectorAll("svg")].find((v) => v.getAttribute("aria-hidden") === "true" && v.getBoundingClientRect().width >= 200)!.getBoundingClientRect();
      return Math.round(e.getBoundingClientRect().top - ill.bottom);
    });
    expect(gap).toBe(24);
    await o.context.close();
  });

  it("Dashboards, admin, no source: the new line", async () => {
    if (!ready) return;
    const o = await open("#/dashboards", { empty: ["dashboards", "sources"] });
    const main = o.page.getByRole("main");
    await main.getByText("Add your data", { exact: true }).first().waitFor();
    expect(await text(main)).toContain(COPY);
    expect(await text(main)).not.toContain("Upload a CSV or connect");
    await o.context.close();
  });
});
