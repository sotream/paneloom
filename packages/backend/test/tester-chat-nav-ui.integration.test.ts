import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of the Ask AI panel and the app navigation, written by the tester from the living chat-panel and
 * app-navigation specs and docs/ui.md only. The real backend serves the built app; the model is the harness's scripted fake
 * (no billed call). Skipped without a build or a browser (the CI integration job).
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
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-chat-nav-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-chat-nav-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

let n = 0;
const newDash = async (title = `Board ${++n}`, widgets: Any[] = D.widgets) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title, widgets } });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const KPI = (id: string, title: string) => ({ id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row: 20, w: 3, h: 2 }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } });

type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { width?: number; dark?: boolean; role?: string; storage?: "blocked" } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: 900 }, colorScheme: opts.dark ? "dark" : "light" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  if (opts.storage === "blocked")
    await page.addInitScript(() => {
      const deny = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "localStorage", { get: deny });
    });
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      const raw = r.postData();
      const parse = () => {
        try {
          return JSON.parse(raw ?? "null");
        } catch {
          return raw;
        }
      };
      requests.push({ method: r.method(), url: r.url(), body: parse() });
    }
  });
  const session = page.waitForResponse((r: Any) => r.url().includes("/api/v1/session"));
  session.catch(() => undefined);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests, session };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const chatPosts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
const isFocused = (loc: Any) => loc.evaluate((el: HTMLElement) => el === document.activeElement);
const settle = (page: Any, ms = 450) => page.waitForTimeout(ms);
async function send(page: Any, text: string) {
  await box(page).fill(text);
  await box(page).press("Enter");
}

describe("the Ask AI panel", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("a 340 px complementary region with a polite log named Conversation and a labelled box", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await settle(page);
    expect(Math.round((await panel(page).boundingBox()).width)).toBe(340);
    const log = panel(page).getByRole("log", { name: "Conversation" });
    expect(await log.count()).toBe(1);
    expect(await log.getAttribute("aria-live")).toBe("polite");
    expect(await box(page).count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: "Collapse Ask AI" }).getAttribute("aria-expanded")).toBe("true");
    expect(await panel(page).getByText("Visible to everyone with access to this dashboard.").count()).toBe(1);
    await context.close();
  });

  it("Enter sends, Shift+Enter adds a line; the answer arrives without moving focus; steps, summary and Undo; a reload keeps the thread", async () => {
    const d = await newDash();
    s.script([json({ outcome: "changes", text: "Added a lead count.", widgets: [KPI("ui-count", "UI count")] })]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await box(page).fill("first line");
    await box(page).press("Shift+Enter");
    await box(page).type("second line");
    expect(chatPosts(requests)).toHaveLength(0);
    expect(await box(page).inputValue()).toBe("first line\nsecond line");
    await box(page).press("Enter");
    await panel(page).getByText("Added a lead count.").waitFor();
    const post = chatPosts(requests)[0]!;
    expect(post.body).toMatchObject({ message: "first line\nsecond line", baseVersion: d.version });
    expect(post.body).not.toHaveProperty("widgetId");
    expect(await isFocused(box(page))).toBe(true);
    const ptext = ((await panel(page).textContent()) ?? "").replace(/\s+/g, " ");
    expect(ptext).toContain("Read your request");
    expect(ptext).toMatch(/Saved version \d+/);
    expect(ptext).toContain("UI count");
    await page.getByRole("group", { name: "UI count" }).first().waitFor();
    await page.reload();
    await panel(page).getByText("Added a lead count.").waitFor();
    expect(await panel(page).getByText("first line", { exact: false }).count()).toBeGreaterThan(0);
    await panel(page).getByRole("button", { name: /Undo/ }).click();
    await page.waitForTimeout(800);
    const rev = requests.find((r) => r.url.endsWith("/revert"));
    expect(rev?.body).toEqual({ toVersion: d.version });
    expect(await page.getByRole("group", { name: "UI count" }).count()).toBe(0);
    expect(((await panel(page).textContent()) ?? "")).toContain("Undone");
    await context.close();
  });

  it("the box grows to 160 px and then scrolls, with the send button inside the field", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await box(page).fill(Array.from({ length: 10 }, (_, i) => `line ${i}`).join("\n"));
    await settle(page, 200);
    const b = await box(page).boundingBox();
    expect(Math.round(b.height)).toBe(160);
    expect(await box(page).evaluate((el: HTMLElement) => el.scrollHeight > el.clientHeight)).toBe(true);
    const sendBtn = await panel(page).getByRole("button", { name: /Send/ }).boundingBox();
    const field = await box(page).evaluate((el: HTMLElement) => (el.parentElement as HTMLElement).getBoundingClientRect().toJSON());
    expect(sendBtn.x).toBeGreaterThanOrEqual(field.x - 1);
    expect(sendBtn.x + sendBtn.width).toBeLessThanOrEqual(field.x + field.width + 1);
    expect(sendBtn.y + sendBtn.height).toBeLessThanOrEqual(field.y + field.height + 1);
    await context.close();
  });

  it("collapse to a 48 px strip with Open Ask AI (aria-expanded false), the canvas widens, the New answer dot, remembered", async () => {
    const d = await newDash();
    s.script([{ content: JSON.stringify({ outcome: "message", text: "Late answer." }), delayMs: 1500 }]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await settle(page);
    const canvasBefore = (await page.locator("main").boundingBox()).width;
    await send(page, "Tell me something");
    await panel(page).getByRole("button", { name: "Collapse Ask AI" }).click();
    await settle(page, 700);
    const openBtn = page.getByRole("button", { name: /Open Ask AI/ });
    expect(await openBtn.getAttribute("aria-expanded")).toBe("false");
    const strip = await panel(page).boundingBox();
    expect(Math.round(strip.width)).toBe(48);
    expect((await page.locator("main").boundingBox()).width).toBeGreaterThan(canvasBefore);
    await page.getByText("New answer").or(page.getByLabel(/New answer/)).first().waitFor({ timeout: 5000 });
    await page.reload();
    await page.getByRole("button", { name: /Open Ask AI/ }).waitFor();
    await page.getByRole("button", { name: /Open Ask AI/ }).click();
    await settle(page, 700);
    expect(await page.getByText("New answer").count()).toBe(0);
    expect(Math.round((await panel(page).boundingBox()).width)).toBe(340);
    await context.close();
  });

  it("the page works when storage is blocked", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { storage: "blocked" });
    await panel(page).getByRole("button", { name: "Collapse Ask AI" }).click();
    await page.getByRole("button", { name: /Open Ask AI/ }).waitFor();
    await page.getByRole("button", { name: /Switch to dark theme/ }).click();
    await page.getByRole("button", { name: /Switch to light theme/ }).waitFor();
    await context.close();
  });

  it("the scope chip: Show query selects a widget, the message carries widgetId, the restored pins are listed, × clears it", async () => {
    const d = await newDash();
    const target = D.widgets[0] as Any;
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: [{ ...target, pinned: ["/props/title"] }, ...cur.dashboard.widgets.slice(1)] } });
    s.script([json({ outcome: "changes", text: "Done.", widget: { ...target, props: { ...target.props, title: "Other title" } } })]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("button", { name: `Show query for ${target.props.title}`, exact: true }).click();
    const clear = panel(page).getByRole("button", { name: `Clear selected widget ${target.props.title}` });
    await clear.waitFor();
    await send(page, "Use the average");
    await panel(page).getByText("Done.").waitFor();
    expect(chatPosts(requests)[0]!.body.widgetId).toBe(target.id);
    const t = ((await panel(page).textContent()) ?? "").replace(/\s+/g, " ");
    expect(t).toMatch(/title/i); // the restored path is listed
    await clear.click();
    s.script([json({ outcome: "message", text: "No scope." })]);
    await send(page, "Anything");
    await panel(page).getByText("No scope.").waitFor();
    expect(chatPosts(requests)[1]!.body).not.toHaveProperty("widgetId");
    await context.close();
  });

  it("a clarifying question shows its options as buttons; one is posted as a normal message", async () => {
    const d = await newDash();
    s.script([json({ clarification: { question: "There is no region column. Which one did you mean?", options: ["stage", "name"] } }), json({ outcome: "message", text: "Using stage." })]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await send(page, "Leads by region");
    await panel(page).getByText("There is no region column. Which one did you mean?").waitFor();
    expect(await panel(page).getByRole("button", { name: "stage", exact: true }).count()).toBe(1);
    expect(await panel(page).getByRole("button", { name: "name", exact: true }).count()).toBe(1);
    await panel(page).getByRole("button", { name: "stage", exact: true }).click();
    await panel(page).getByText("Using stage.").waitFor();
    expect(chatPosts(requests)[1]!.body.message).toBe("stage");
    expect(await panel(page).getByRole("button", { name: "stage", exact: true }).count()).toBe(0); // only on the last message
    await context.close();
  });

  it("a removal: listed with Apply, nothing removed until Apply, then a PUT without them and Removed", async () => {
    const d = await newDash();
    const [a, b] = D.widgets as Any[];
    s.script([json({ outcome: "propose_remove", widgetIds: [a.id, b.id], text: "These two can go." })]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await send(page, "Remove two");
    await panel(page).getByText("These two can go.").waitFor();
    expect(await page.getByRole("group", { name: a.props.title }).count()).toBeGreaterThan(0);
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(0);
    await panel(page).getByRole("button", { name: /Apply/ }).click();
    await panel(page).getByText(/Removed/).first().waitFor();
    const put = requests.find((r) => r.method === "PUT")!;
    expect(put.body.baseVersion).toBe(d.version);
    expect(put.body.dashboard.widgets.map((w: Any) => w.id)).not.toEqual(expect.arrayContaining([a.id]));
    expect(await page.getByRole("group", { name: a.props.title, exact: true }).count()).toBe(0);
    await context.close();
  });

  it("a stale turn says the dashboard changed and offers Send again; a failed answer offers Retry", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, title: "Changed elsewhere" } });
    s.script([json({ outcome: "message", text: "Now on the new version." })]);
    await send(page, "Do it");
    await panel(page).getByText("The dashboard changed").waitFor();
    await panel(page).getByRole("button", { name: "Send again" }).click();
    await panel(page).getByText("Now on the new version.").waitFor();
    expect(chatPosts(requests).at(-1)!.body).toMatchObject({ message: "Do it", baseVersion: d.version + 1 });
    s.script([{ content: "not json" }]);
    await send(page, "Break it");
    await panel(page).getByRole("button", { name: "Retry" }).waitFor();
    await context.close();
  });

  it("at 1280 px with the panel open the inspector floats over the canvas, which keeps its width", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { width: 1280 });
    await settle(page);
    const before = await page.locator(".canvas").boundingBox();
    await page.getByRole("button", { name: `Show query for ${(D.widgets[0] as Any).props.title}`, exact: true }).click();
    const insp = page.getByRole("complementary", { name: (D.widgets[0] as Any).props.title });
    await insp.waitFor();
    await settle(page);
    const after = await page.locator(".canvas").boundingBox();
    const ib = await insp.boundingBox();
    expect(Math.round(after.width)).toBe(Math.round(before.width));
    expect(ib.x).toBeLessThan(after.x + after.width); // over the canvas
    expect(await insp.evaluate((el: HTMLElement) => getComputedStyle(el).boxShadow !== "none")).toBe(true);
    await context.close();
  });

  it("a viewer reads the conversation and has no box", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await panel(page).getByText("You can view this conversation but can’t send messages.").waitFor();
    expect(await box(page).count()).toBe(0);
    await context.close();
  });

  it("New dashboard: a draft is opened (nothing stored), with one source it is chosen and the box focused, the source picker and up to four suggestions; a suggestion fills the box only", async () => {
    const { page, context, requests } = await open("#/dashboards");
    const before = (await s.api("GET", "/api/v1/dashboards")).body;
    await page.getByRole("link", { name: "New dashboard" }).or(page.getByRole("button", { name: "New dashboard" })).first().click();
    await page.waitForURL(/#\/dashboards\/new$/);
    await box(page).waitFor();
    await settle(page);
    expect(await isFocused(box(page))).toBe(true);
    expect(await panel(page).getByRole("button", { name: /^Data source/ }).count()).toBe(1); // the searchable source picker
    expect(requests.filter((r) => r.method === "POST" && r.url.endsWith("/api/v1/dashboards"))).toHaveLength(0);
    const sugg = panel(page).getByRole("group", { name: "Suggestions" }).getByRole("button");
    await sugg.first().waitFor({ timeout: 10_000 });
    const count = await sugg.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(4);
    const first = sugg.first();
    const label = ((await first.textContent()) ?? "").trim();
    await first.click();
    expect(await box(page).inputValue()).toBe(label);
    expect(chatPosts(requests)).toHaveLength(0);
    // left unsent, it is not listed
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
    await page.getByRole("heading", { name: "Dashboards" }).first().waitFor();
    await settle(page);
    expect((await s.api("GET", "/api/v1/dashboards")).body).toEqual(before);
    await context.close();
  });
});

describe("navigation", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("the top bar: links, New dashboard for an editor, the active line with aria-current, none on Settings; a viewer has no New dashboard", async () => {
    const { page, context } = await open("#/sources");
    const nav = page.getByRole("navigation", { name: "Main" });
    expect(await nav.getByRole("link", { name: "Sources" }).getAttribute("aria-current")).toBe("page");
    expect(await nav.getByRole("link", { name: "Dashboards" }).getAttribute("aria-current")).toBeNull();
    for (const missing of ["Build", "Settings", "Access"]) expect(await nav.getByRole("link", { name: missing }).count(), missing).toBe(0);
    expect(await page.getByRole("link", { name: "New dashboard" }).count()).toBe(1);
    await page.goto(`http://127.0.0.1:${s.port}/#/settings/general`);
    await page.getByRole("tab", { name: "General" }).waitFor();
    expect(await nav.locator('[aria-current="page"]').count()).toBe(0);
    await context.close();
    const v = await open("#/dashboards", { role: "viewer" });
    await v.session; // docs/ui.md: nothing is hidden until the role is known
    await settle(v.page, 300);
    expect(await v.page.getByRole("link", { name: "New dashboard" }).count()).toBe(0);
    await v.page.goto(`http://127.0.0.1:${s.port}/#/settings/access-tokens`);
    await v.page.getByText("Page not found").first().waitFor();
    await v.context.close();
  });

  it("the theme toggle: names its action, stores the choice, System clears it; a dark first visit offers light", async () => {
    const { page, context } = await open("#/dashboards");
    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "dark");
    expect(await page.evaluate(() => localStorage.getItem("paneloom.theme"))).toMatch(/dark/i);
    expect(await page.getByRole("button", { name: "Switch to light theme" }).count()).toBe(1);
    await page.goto(`http://127.0.0.1:${s.port}/#/settings/general`);
    await page.getByRole("radio", { name: "System" }).check();
    await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === null);
    expect(await page.evaluate(() => localStorage.getItem("paneloom.theme"))).toBeNull();
    expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBeNull();
    await context.close();
    const dk = await open("#/dashboards", { dark: true });
    expect(await dk.page.getByRole("button", { name: "Switch to light theme" }).count()).toBe(1);
    await dk.context.close();
  });

  // app-shell (app-navigation, "Account menu"): a menu button named "Account menu" showing the initial, with the name as its tooltip
  it("the account menu: the initial and the name as tooltip; name, role, the token line, Settings and Sign out as items, keyboard and Escape", async () => {
    const { page, context } = await open("#/dashboards");
    const btn = page.getByRole("button", { name: "Account menu", exact: true });
    expect(await btn.getAttribute("aria-haspopup")).toBe("menu");
    expect(((await btn.textContent()) ?? "").trim()).toBe("A");
    await btn.hover();
    await page.getByRole("tooltip").filter({ hasText: "Admin" }).first().waitFor();
    await btn.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu");
    await menu.waitFor();
    expect(await menu.getByRole("menuitem").allTextContents()).toEqual(["Settings", "Sign out"]);
    const around = ((await page.locator("body").textContent()) ?? "").replace(/\s+/g, " ");
    expect(around).toContain("Signed in with an access token");
    expect(around).not.toMatch(/static token/i);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("End");
    expect((await page.evaluate(() => document.activeElement?.textContent ?? "")).trim()).toBe("Sign out");
    await page.keyboard.press("Home");
    expect((await page.evaluate(() => document.activeElement?.textContent ?? "")).trim()).toBe("Settings");
    await page.keyboard.press("Escape");
    await settle(page, 200);
    expect(await menu.count()).toBe(0);
    expect(await isFocused(btn)).toBe(true);
    await page.keyboard.press("Space");
    await menu.waitFor();
    await page.keyboard.press("Escape");
    await page.keyboard.press("ArrowDown");
    await menu.waitFor();
    await context.close();
  });

  it("Settings tabs: one tab stop, arrow keys, the tab in the hash, kept on reload", async () => {
    const { page, context } = await open("#/settings/general");
    await page.getByRole("tab", { name: "General" }).focus();
    await page.keyboard.press("ArrowRight");
    expect(await isFocused(page.getByRole("tab", { name: "Data & privacy" }))).toBe(true);
    const stops = await page.getByRole("tab").evaluateAll((els: HTMLElement[]) => els.filter((e) => e.tabIndex >= 0).length);
    expect(stops).toBe(1);
    await page.getByRole("tab", { name: "Access tokens" }).click();
    expect(new URL(page.url()).hash).toBe("#/settings/access-tokens");
    await page.reload();
    expect(await page.getByRole("tab", { name: "Access tokens" }).getAttribute("aria-selected")).toBe("true");
    await page.getByRole("tab", { name: "Data & privacy" }).click();
    expect(new URL(page.url()).hash).toBe("#/settings/data-privacy");
    await context.close();
  });

  it("old addresses are replaced, not pushed: Back does not return to them", async () => {
    const d = await newDash("Old link board");
    for (const [from, to] of [[`#/build/${d.id}`, `#/dashboards/${d.id}`], ["#/access", "#/settings/access-tokens"], ["#/settings", "#/settings/general"], ["#/build", "#/dashboards/new"]] as const) {
      const { page, context } = await open("#/sources");
      await page.evaluate((h: string) => (location.hash = h), from);
      await page.waitForFunction((h: string) => location.hash === h, to);
      await page.goBack();
      await page.waitForFunction(() => location.hash === "#/sources", undefined, { timeout: 5000 }).catch(() => undefined);
      expect(new URL(page.url()).hash, from).toBe("#/sources");
      await context.close();
    }
  });

  it("the first request of a draft replaces its address: Back leaves for the page before the draft", async () => {
    s.script([json({ outcome: "message", text: "Noted." })]);
    const { page, context } = await open("#/sources");
    await page.evaluate(() => (location.hash = "#/build"));
    await page.waitForFunction(() => location.hash === "#/dashboards/new");
    await box(page).waitFor();
    await settle(page);
    await send(page, "hello");
    await page.waitForFunction(() => /^#\/dashboards\/[0-9a-f-]{36}$/.test(location.hash));
    await page.goBack();
    await page.waitForFunction(() => location.hash === "#/sources", undefined, { timeout: 5000 }).catch(() => undefined);
    expect(new URL(page.url()).hash).toBe("#/sources");
    await context.close();
  });

  it("a dashboard card: the ⋯ button is a sibling of the link and shows on focus", async () => {
    await newDash("Card board");
    const { page, context } = await open("#/dashboards");
    const btn = page.getByRole("button", { name: "Actions for Card board" });
    expect(await btn.evaluate((el: HTMLElement) => !!el.closest("a"))).toBe(false);
    await btn.focus();
    expect(await btn.isVisible()).toBe(true);
    expect(await btn.evaluate((el: HTMLElement) => getComputedStyle(el).opacity !== "0" && getComputedStyle(el).visibility !== "hidden")).toBe(true);
    const thumb = page.getByRole("listitem").filter({ hasText: "Card board" }).locator('[aria-hidden="true"]').first();
    expect(await thumb.count()).toBe(1);
    await context.close();
  });

  it("Dashboard actions: the editor's three groups in order; a viewer's Copy link, Copy for AI, divider, Version history; Duplicate opens a copy", async () => {
    const d = await newDash("Shop sales");
    const items = async (role?: string) => {
      const { page, context } = await open(`#/dashboards/${d.id}`, role ? { role } : {});
      await page.getByRole("button", { name: "Dashboard actions" }).click();
      const menu = page.getByRole("menu");
      await menu.waitFor();
      const out = await menu.locator(":scope > *").evaluateAll((els: Element[]) => els.map((e) => (e.getAttribute("role") === "separator" || e.tagName === "HR" ? "---" : (e.textContent ?? "").trim())).filter(Boolean));
      await context.close();
      return out;
    };
    // alerts-ui-corrections app-navigation "Dashboard page header": three groups
    expect(await items()).toEqual(["Copy link", "Copy for AI", "Email report…", "---", "Rename", "Duplicate", "Version history", "---", "Delete dashboard"]);
    expect(await items("viewer")).toEqual(["Copy link", "Copy for AI", "---", "Version history"]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await page.getByRole("heading", { name: "Shop sales (copy)", level: 1 }).waitFor();
    expect(new URL(page.url()).hash).not.toBe(`#/dashboards/${d.id}`);
    await context.close();
  });

  it("widget header order: Show as table, a divider, Show query, Edit; a KPI has no divider", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const line = D.widgets.find((w: Any) => w.component === "LineChart") as Any;
    await page.getByRole("group", { name: line.props.title }).first().getByRole("button", { name: "Show as table" }).waitFor({ timeout: 10_000 });
    const kpi = D.widgets.find((w: Any) => w.component === "KpiCard") as Any;
    const order = (title: string) =>
      page.getByRole("group", { name: title }).first().locator('button, [role="separator"], hr').evaluateAll((els: HTMLElement[]) => els.map((e) => (e.getAttribute("role") === "separator" || e.tagName === "HR" ? "---" : (e.getAttribute("aria-label") ?? e.textContent ?? "").trim())));
    expect((await order(line.props.title)).slice(0, 4)).toEqual(["Show as table", "---", `Show query for ${line.props.title}`, `Edit ${line.props.title}`]);
    const k = await order(kpi.props.title);
    expect(k.slice(0, 2)).toEqual([`Show query for ${kpi.props.title}`, `Edit ${kpi.props.title}`]);
    expect(k).not.toContain("---");
    await context.close();
  });

  for (const dark of [false, true]) {
    it(`axe: a dashboard with the panel, and Settings (${dark ? "dark" : "light"})`, async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`, { dark });
      const scan = async (label: string) => {
        await settle(page, 800);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`), label).toEqual([]);
      };
      await scan("dashboard");
      await page.goto(`http://127.0.0.1:${s.port}/#/settings/general`);
      await page.getByRole("tab", { name: "General" }).waitFor();
      await scan("settings");
      await context.close();
    });
  }

  it("390 px: no sideways scroll; the Ask AI button at the bottom left opens a full-width sheet", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { width: 390 });
    await settle(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const btn = page.getByRole("button", { name: /^Ask AI/ });
    const b = await btn.boundingBox();
    expect(b.x).toBeLessThan(100);
    expect(b.y).toBeGreaterThan(600);
    await btn.click();
    await panel(page).waitFor();
    await settle(page);
    expect(Math.round((await panel(page).boundingBox()).width)).toBe(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
  });
});
