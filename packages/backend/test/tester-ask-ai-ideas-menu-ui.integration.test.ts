import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/ask-ai-ideas-menu (#1194), from its delta specs (chat-panel, dashboard-start-screen,
 * form-components, controls, icon-catalogue), design.md and the black-box tasks of tasks.md only. The real backend serves the built app
 * (packages/frontend/dist) with the harness's scripted fake model (no billed call). The ideas come from a route mock of
 * `GET /sources/{id}/suggestions` (the `?all=true` list and the default four), so rows, order and texts are known; one test reads the real route.
 * Chromium comes from `A11Y_BROWSER`; without a build or a browser the suite is skipped, and says so.
 * it.fails until ask-ai-ideas-menu implementation merges: what the change adds. Plain `it`: what already holds on main and must keep holding
 * (no menu for a "/" inside a word or a paste, Enter sends, the placeholders that do not change, a viewer has no field).
 *
 * Assumed (the spec does not fix it):
 * - The menu is `role="listbox"` named "Ideas"; its sections are `role="group"` named by their label; rows are `role="option"` (all from the spec).
 * - "The field" box is the nearest `.pl-msgbox` around the textarea (the class the other suites read); the menu is as wide as it, within 2 px.
 * - The send button is `button[aria-label="Send"]` inside `.pl-msgbox`; its tooltip is a `role="tooltip"` shown on hover.
 * - An Escape that is not handled by the menu reaches the panel as before: on a narrow window it closes the sheet (read from main).
 * - Pasting is a real paste of the system clipboard (Control/Meta+V); typing is the keyboard.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";
let source2Id = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-ask-ai-ideas-menu-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-ask-ai-ideas-menu-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const a = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = a.body.id;
  await new Promise((ok) => setTimeout(ok, 30));
  const b = await s.api("POST", "/api/v1/sources", { name: "Shop", key: "shop", type: "postgres", url: SRC_URL, schema: "crm" });
  source2Id = b.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

// ---------------------------------------------------------------- fixtures
type Idea = { text: string; type: string };
const I = (text: string, type: string): Idea => ({ text, type });
// The `?all=true` answer, in a scrambled order of types on purpose: the sections order is the menu's, within a type the order of the list.
const ALL: Idea[] = [
  I("Latest orders", "DataTable"),
  I("Amount by status", "BarChart"),
  I("Revenue by region", "BarChart"),
  I("Total amount", "KpiCard"),
  I("Amount per month", "LineChart"),
  I("Total revenue", "KpiCard"),
  I("Revenue per month", "LineChart"),
  I("Quantity by status", "BarChart"),
  I("Total quantity", "KpiCard"),
];
const BY_TYPE = (t: string) => ALL.filter((i) => i.type === t).map((i) => i.text);
const SECTIONS: [string, string[]][] = [
  ["Numbers", BY_TYPE("KpiCard")],
  ["Trends", BY_TYPE("LineChart")],
  ["Breakdowns", BY_TYPE("BarChart")],
  ["Tables", BY_TYPE("DataTable")],
];
const FLAT = SECTIONS.flatMap(([, t]) => t);
const DEFAULT4: Idea[] = [I("Total amount", "KpiCard"), I("Amount per month", "LineChart"), I("Amount by status", "BarChart"), I("Latest orders", "DataTable")];
const LONG = "Revenue per month by customer segment for every region over the last twenty four months";
const BARS14: Idea[] = [...ALL.filter((i) => i.type !== "BarChart"), ...Array.from({ length: 14 }, (_, i) => I(`Bar idea ${String(i + 1).padStart(2, "0")} by group`, "BarChart"))];
const MSG_NONE = (q: string) => `No ideas match \u201C${q}\u201D. Enter sends it as typed.`;
const MSG_EMPTY = "No ideas for this source. Enter sends it as typed.";

const Q = (o: Any = {}) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const KPI = (id: string, title: string, row = 20) => ({ id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }) });
const W = D.widgets as Any[];
let n = 0;
const newDash = async (widgets: Any[] = W, src = sourceId) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...D, title: `Ideas menu ${++n}`, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body as { id: string; version: number };
};
async function apiTurn(id: string, reply: Any, message: string) {
  s.script([json(reply)]);
  const cur = (await s.api("GET", `/api/v1/dashboards/${id}`)).body.version as number;
  const r = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: cur });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
}

type Req = { method: string; url: string; body: Any };
type Mode = Idea[] | "fail" | "real" | { slowMs: number; list: Idea[] };
type Opts = { role?: string; width?: number; height?: number; dark?: boolean; reduced?: boolean; ideas?: Mode; clipboard?: boolean; noOptions?: boolean; anyBox?: boolean };
async function open(hash: string, o: Opts = {}) {
  const context = await browser.newContext({
    viewport: { width: o.width ?? 1440, height: o.height ?? 900 },
    colorScheme: o.dark ? "dark" : "light",
    reducedMotion: o.reduced ? "reduce" : "no-preference",
    ...(o.clipboard ? { permissions: ["clipboard-read", "clipboard-write"] } : {}),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: o.role };
      await route.fulfill({ response: res, json: body });
    });
  // the scripted model must give 2 to 4 options, so a question with none is made by dropping them from the stored thread
  if (o.noOptions)
    await page.route(/\/api\/v1\/dashboards\/[^/]+\/chat$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      for (const m of body.messages ?? []) if (m.outcome === "clarify") m.detail = { ...m.detail, options: [] };
      await route.fulfill({ response: res, json: body });
    });
  const calls = { all: [] as string[], dflt: [] as string[] };
  const mode: Mode = o.ideas ?? ALL;
  await page.route(/\/api\/v1\/sources\/[^/]+\/suggestions(\?.*)?$/, async (route: Any) => {
    const url: string = route.request().url();
    const wantsAll = /[?&]all=true\b/.test(url);
    (wantsAll ? calls.all : calls.dflt).push(url);
    if (mode === "real") return route.continue();
    if (mode === "fail") return route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "source_unreachable" }) });
    const list = Array.isArray(mode) ? mode : mode.list;
    if (!Array.isArray(mode)) await new Promise((ok) => setTimeout(ok, mode.slowMs));
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ suggestions: wantsAll ? list : DEFAULT4 }) }).catch(() => undefined);
  });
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
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  const start = hash.includes("/new");
  const box = o.anyBox ? page.locator("textarea").first() : start ? page.getByRole("textbox", { name: "Describe the dashboard you want" }) : page.getByRole("textbox", { name: "Message to Ask AI" });
  if (o.role === "viewer") await page.locator("main").first().waitFor();
  else {
    // below 1024 px the panel is a sheet: it opens from the "Open Ask AI" button
    if (!start && (o.width ?? 1440) < 1024) await page.getByRole("button", { name: /^(Open )?Ask AI/ }).first().click();
    await box.waitFor();
  }
  await page.waitForTimeout(400);
  return { page, context, requests, calls, box };
}
type Ctx = Awaited<ReturnType<typeof open>>;
const chatPosts = (r: Req[]) => r.filter((x) => x.method === "POST" && x.url.endsWith("/chat"));
const menu = (p: Any) => p.getByRole("listbox", { name: "Ideas" });
const options = (p: Any) => menu(p).getByRole("option");
const texts = async (loc: Any): Promise<string[]> => (await loc.allTextContents()).map((t: string) => t.replace(/\s+/g, " ").trim());
const rows = (p: Any) => texts(options(p));
const activeRow = async (p: Any): Promise<string[]> => texts(menu(p).locator('[role="option"][aria-selected="true"]'));
const noMatch = (p: Any, q: string) => p.getByText(MSG_NONE(q), { exact: true });
const val = (c: Ctx): Promise<string> => c.box.inputValue();
const caret = (c: Ctx): Promise<[number, number]> => c.box.evaluate((e: Any) => [e.selectionStart, e.selectionEnd]);
const focused = (c: Ctx): Promise<boolean> => c.box.evaluate((e: Element) => e === document.activeElement);
const field = (c: Ctx) => c.box.locator("xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' pl-msgbox ')][1]");
const rect = (loc: Any): Promise<{ x: number; y: number; width: number; height: number }> => loc.evaluate((e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
const sendBtn = (c: Ctx) => field(c).locator('button[aria-label="Send"]');
const ideasBtn = (c: Ctx) => field(c).getByRole("button", { name: "Ideas", exact: true });
/** A chat POST has left the page (read from the recorded requests, so it cannot be missed by a late listener). */
const sent = (c: Ctx) => expect.poll(() => chatPosts(c.requests).length, { timeout: 6000 }).toBeGreaterThan(0);
const say = (text: string) => s.script([json({ outcome: "message", text })]);
/** Types into the field with the keyboard, after focusing it (a click would move the caret to the start of a long text only when it is clicked at the start). */
const type = async (c: Ctx, text: string) => {
  await c.box.focus();
  await c.page.keyboard.type(text);
};
const openMenu = async (c: Ctx, q = "/") => {
  await type(c, q);
  await menu(c.page).waitFor();
};
const key = (c: Ctx, k: string) => c.page.keyboard.press(k);
const settle = (c: Ctx, ms = 250) => c.page.waitForTimeout(ms);
const closed = async (c: Ctx) => expect(await menu(c.page).count(), "menu closed").toBe(0);

const panelDash = async (o: Opts = {}) => open(`#/dashboards/${(await newDash()).id}`, o);
const startScreen = (o: Opts = {}) => open("#/dashboards/new", o);

// ---------------------------------------------------------------- 3.1 trigger
describe("trigger: when '/' opens the menu", () => {
  it.fails("'/' in an empty field opens the menu above the field, as wide as the field, left edges aligned, first row of the first section active (panel)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c);
    expect(await val(c)).toBe("/");
    const m = await rect(menu(c.page));
    const f = await rect(field(c));
    expect(m.y + m.height, "above the field").toBeLessThanOrEqual(f.y + 2);
    expect(Math.abs(m.x - f.x), "left edge").toBeLessThanOrEqual(2);
    expect(Math.abs(m.width - f.width), "as wide as the field").toBeLessThanOrEqual(2);
    expect(await activeRow(c.page)).toEqual(["Total amount"]);
    expect(await focused(c), "focus stays in the field").toBe(true);
    await c.context.close();
  });

  it.fails("'/' in the start screen's field opens it too", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await startScreen();
    await openMenu(c);
    const m = await rect(menu(c.page));
    const f = await rect(field(c));
    expect(m.y + m.height).toBeLessThanOrEqual(f.y + 2);
    expect(await activeRow(c.page)).toEqual(["Total amount"]);
    await c.context.close();
  });

  it.fails("'/' after a space, and after a line break, opens it", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "Show /");
    expect(await val(c)).toBe("Show /");
    await c.box.fill("");
    await closedAfter(c);
    await type(c, "Show orders");
    await c.page.keyboard.press("Shift+Enter");
    await c.page.keyboard.type("/");
    await menu(c.page).waitFor();
    expect(await val(c)).toBe("Show orders\n/");
    await c.context.close();
  });

  it("'/' inside a word does not open it: revenue/cost, and/or, http://x", async () => {
    const c = await panelDash();
    for (const t of ["revenue/cost", "and/or", "http://x"]) {
      await c.box.fill("");
      await type(c, t);
      await settle(c, 150);
      expect(await val(c)).toBe(t);
      await closed(c);
    }
    await c.context.close();
  });

  it("a pasted '/rev' does not open the menu, in the panel and on the start screen", async () => {
    for (const mk of [panelDash, startScreen]) {
      const c = await mk({ clipboard: true });
      await c.page.evaluate(() => navigator.clipboard.writeText("/rev"));
      await c.box.focus();
      await c.page.keyboard.press("ControlOrMeta+V");
      await c.page.waitForFunction(() => document.querySelector("textarea")?.value === "/rev");
      await settle(c, 200);
      expect(await val(c)).toBe("/rev");
      await closed(c);
      await c.context.close();
    }
  });

  it.fails("a space after the query closes the menu; the field holds '/rev ' and Enter sends it as typed", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    await key(c, "Space");
    await closedAfter(c);
    expect(await val(c)).toBe("/rev ");
    say("ok");
    await key(c, "Enter");
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message.trim()).toBe("/rev");
    await c.context.close();
  });

  it.fails("the caret moved back into '/rev' reopens it; deleting the '/' closes it", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    await key(c, "Space");
    await closedAfter(c);
    await key(c, "ArrowLeft");
    await menu(c.page).waitFor();
    expect(await rows(c.page)).toEqual(["Total revenue", "Revenue per month", "Revenue by region"]);
    await key(c, "Home");
    await closedAfter(c);
    await key(c, "ArrowRight");
    await menu(c.page).waitFor();
    await key(c, "Delete"); // caret after "/": the next character is "r"; go back and delete the slash
    await key(c, "Home");
    await key(c, "Delete");
    await closedAfter(c);
    expect(await val(c)).toBe("rev ");
    await c.context.close();
  });

  it.fails("Escape, then more typing, keeps it closed (and so does Tab); a new '/' after a space opens it again", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/re");
    await key(c, "Escape");
    await closedAfter(c);
    await c.page.keyboard.type("v");
    await settle(c, 200);
    expect(await val(c)).toBe("/rev");
    await closed(c);
    await c.page.keyboard.type(" /");
    await menu(c.page).waitFor();
    expect(await val(c)).toBe("/rev /");
    // Tab: closes, focus leaves; back in the field, typing in that token keeps it closed
    await c.box.fill("");
    await openMenu(c, "/re");
    await key(c, "Tab");
    await closedAfter(c);
    await c.box.focus();
    await c.page.keyboard.type("v");
    await settle(c, 200);
    expect(await val(c)).toBe("/rev");
    await closed(c);
    await c.context.close();
  });

  it.fails("the Ideas button inserts '/' and opens the menu: empty field, and after a word with a space first; focus and caret in the field", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await ideasBtn(c).click();
    await menu(c.page).waitFor();
    expect(await val(c)).toBe("/");
    expect(await focused(c)).toBe(true);
    expect(await caret(c)).toEqual([1, 1]);
    expect(await rows(c.page)).toEqual(FLAT);
    await c.box.fill("");
    await closedAfter(c);
    await type(c, "Show");
    await ideasBtn(c).click();
    await menu(c.page).waitFor();
    expect(await val(c)).toBe("Show /");
    expect(await caret(c)).toEqual([6, 6]);
    expect(await focused(c)).toBe(true);
    // with the menu already open it stays open and focus returns to the field
    await ideasBtn(c).click();
    await settle(c, 200);
    expect(await menu(c.page).count()).toBe(1);
    expect(await focused(c)).toBe(true);
    expect(await val(c)).toBe("Show /");
    await c.context.close();
  });

  it.fails("the Ideas button: tooltip 'Ideas' with the key hint '/'; accessible name 'Ideas'; the start screen has it beside the source trigger", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await ideasBtn(c).hover();
    const tip = c.page.getByRole("tooltip");
    await tip.waitFor();
    const t = ((await tip.textContent()) ?? "").replace(/\s+/g, " ").trim();
    expect(t).toMatch(/^Ideas\s*\/$/);
    await c.context.close();
    const st = await startScreen();
    const b = await rect(ideasBtn(st));
    const tr = await rect(field(st).getByRole("button", { name: /^Data source/ }));
    expect(Math.abs(b.y + b.height / 2 - (tr.y + tr.height / 2)), "same row").toBeLessThanOrEqual(6);
    expect(b.x, "the source trigger keeps the left edge").toBeGreaterThan(tr.x);
    await st.context.close();
  });

  it("a viewer has no field and no Ideas button", async () => {
    const d = await newDash();
    const c = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    expect(await c.page.getByRole("textbox", { name: "Message to Ask AI" }).count()).toBe(0);
    expect(await c.page.getByRole("button", { name: "Ideas", exact: true }).count()).toBe(0);
    await c.context.close();
  });

  it.fails("under a scoped widget the menu opens with the same rows and the scope chip is unchanged", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash([...W, KPI("mrr", "Total mrr")]);
    const c = await open(`#/dashboards/${d.id}`);
    await c.page.getByRole("button", { name: "Show query for Total mrr", exact: true }).click();
    const chip = c.page.getByRole("complementary", { name: "Ask AI" }).locator(".pl-chip");
    await chip.waitFor();
    const before = (await chip.textContent()) ?? "";
    await openMenu(c);
    expect(await rows(c.page)).toEqual(FLAT);
    expect((await chip.textContent()) ?? "").toBe(before);
    await c.context.close();
  });

  it.fails("under an open question the menu opens too", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash();
    await apiTurn(d.id, { clarification: { question: "Which stage did you mean?", options: ["won", "lost"] } }, "show stage");
    const c = await open(`#/dashboards/${d.id}`);
    await c.page.getByText("Which stage did you mean?").waitFor();
    await openMenu(c);
    expect(await rows(c.page)).toEqual(FLAT);
    await c.context.close();
  });

  it.fails("while a turn runs the menu still opens (the field takes text) and Enter does not send", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash();
    s.script([{ content: JSON.stringify({ outcome: "message", text: "Slow." }), delayMs: 3000 }]);
    const c = await open(`#/dashboards/${d.id}`);
    await c.box.fill("hello");
    await key(c, "Enter");
    await sent(c);
    await c.box.focus();
    await c.page.keyboard.type(" /");
    await menu(c.page).waitFor();
    expect(chatPosts(c.requests)).toHaveLength(1);
    await c.page.getByText("Slow.").waitFor({ timeout: 8000 });
    await c.context.close();
  });
});
async function closedAfter(c: Ctx) {
  await menu(c.page).waitFor({ state: "detached" });
}

// ---------------------------------------------------------------- 3.2 keyboard
describe("keyboard", () => {
  it.fails("ArrowDown and ArrowUp move the active row and wrap at both ends; the caret does not move", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/am");
    expect(await rows(c.page)).toEqual(["Total amount", "Amount per month", "Amount by status"]);
    expect(await activeRow(c.page)).toEqual(["Total amount"]);
    await key(c, "ArrowDown");
    await key(c, "ArrowDown");
    expect(await activeRow(c.page)).toEqual(["Amount by status"]);
    await key(c, "ArrowDown");
    expect(await activeRow(c.page), "wrapped to the first").toEqual(["Total amount"]);
    await key(c, "ArrowUp");
    expect(await activeRow(c.page), "wrapped to the last").toEqual(["Amount by status"]);
    expect(await caret(c), "the caret has not moved").toEqual([3, 3]);
    await c.context.close();
  });

  it.fails("with sections, ArrowDown skips the section labels (the next row of the next section is active)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c);
    const order: string[] = [];
    for (let i = 0; i < FLAT.length; i++) {
      order.push((await activeRow(c.page))[0]!);
      await key(c, "ArrowDown");
    }
    expect(order).toEqual(FLAT);
    expect(await activeRow(c.page)).toEqual([FLAT[0]]);
    await c.context.close();
  });

  it.fails("Enter picks the active row: the field holds it, the caret at its end, the menu closed, focus in the field, nothing sent", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    await key(c, "ArrowDown");
    await key(c, "Enter");
    await closedAfter(c);
    expect(await val(c)).toBe("Revenue per month");
    expect(await caret(c)).toEqual([17, 17]);
    expect(await focused(c)).toBe(true);
    await settle(c, 400);
    expect(chatPosts(c.requests)).toHaveLength(0);
    await c.context.close();
  });

  it("Enter with the menu closed sends as it always did", async () => {
    const c = await panelDash();
    say("Hello back.");
    await type(c, "Show the leads");
    await key(c, "Enter");
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("Show the leads");
    await c.context.close();
  });

  it.fails("Shift+Enter does not pick: it adds a line break, which ends the token; nothing is sent", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    await key(c, "Shift+Enter");
    await closedAfter(c);
    expect(await val(c)).toBe("/rev\n");
    await settle(c, 300);
    expect(chatPosts(c.requests)).toHaveLength(0);
    await c.context.close();
  });

  it.fails("Enter that confirms an IME composition does not pick", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    const picked = await c.box.evaluate((el: Any) => {
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      const ev = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 229, isComposing: true, bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(picked, "the composition's Enter is left alone").toBe(false);
    expect(await val(c)).toBe("/rev");
    expect(await menu(c.page).count(), "still open").toBe(1);
    await c.context.close();
  });

  it.fails("Escape closes the menu, keeps the text and focus, and the panel stays open (desktop)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/re");
    await key(c, "Escape");
    await closedAfter(c);
    expect(await val(c)).toBe("/re");
    expect(await focused(c)).toBe(true);
    const panel = c.page.getByRole("complementary", { name: "Ask AI" });
    expect(await panel.count()).toBe(1);
    expect(await panel.getByRole("button", { name: "Collapse Ask AI" }).count(), "not collapsed").toBe(1);
    await c.context.close();
  });

  it.fails("Escape with the menu open does not reach the sheet: the sheet is as it was, the text stays, focus stays", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash();
    const nc = await openSheet(`#/dashboards/${d.id}`, 700);
    const close = nc.page.getByRole("button", { name: "Close Ask AI" });
    const before = await close.count();
    expect(before).toBe(1);
    await openMenu(nc, "/re");
    await key(nc, "Escape");
    await closedAfter(nc);
    expect(await close.count(), "the sheet is still open").toBe(1);
    expect(await val(nc)).toBe("/re");
    expect(await focused(nc)).toBe(true);
    await nc.context.close();
  });

  it("Escape with the menu closed reacts as it did before the change (the sheet is not closed by it on main; it must stay so)", async () => {
    const d = await newDash();
    const c = await openSheet(`#/dashboards/${d.id}`, 700);
    const close = c.page.getByRole("button", { name: "Close Ask AI" });
    expect(await close.count()).toBe(1);
    await c.box.focus();
    await key(c, "Escape");
    await settle(c, 500);
    expect(await close.count()).toBe(1);
    await c.context.close();
  });

  it.fails("Tab closes the menu, keeps the text and moves focus to the next control (the Ideas or the send button)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    await key(c, "Tab");
    await closedAfter(c);
    expect(await val(c)).toBe("/rev");
    expect(await focused(c)).toBe(false);
    const name = await c.page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "");
    expect(["Ideas", "Send"]).toContain(name.trim());
    await c.context.close();
  });

  it.fails("a click outside closes it (blur); the menu does not take focus and its rows are not tab stops", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/");
    expect(await c.page.evaluate(() => document.querySelectorAll('[role="listbox"] [tabindex="0"], [role="listbox"][tabindex="0"]').length)).toBe(0);
    expect(await focused(c)).toBe(true);
    await c.page.mouse.click(5, 5);
    await closedAfter(c);
    expect(await val(c)).toBe("/");
    await c.context.close();
  });

  it.fails("a click on a row picks it, focus stays in the field, nothing is sent; the pointer makes the row under it active without moving focus", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c);
    await options(c.page).filter({ hasText: "Amount per month" }).hover();
    expect(await activeRow(c.page)).toEqual(["Amount per month"]);
    expect(await focused(c)).toBe(true);
    await options(c.page).filter({ hasText: "Latest orders" }).click();
    await closedAfter(c);
    expect(await val(c)).toBe("Latest orders");
    expect(await focused(c)).toBe(true);
    await settle(c, 400);
    expect(chatPosts(c.requests)).toHaveLength(0);
    await c.context.close();
  });

  it.fails("start screen: Enter picks and does not send, a click picks (the same keys)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await startScreen();
    await openMenu(c, "/am");
    await key(c, "Enter");
    await closedAfter(c);
    expect(await val(c)).toBe("Total amount");
    await settle(c, 400);
    expect(chatPosts(c.requests)).toHaveLength(0);
    expect(c.requests.filter((r) => r.method === "POST" && /\/dashboards$/.test(r.url))).toHaveLength(0);
    await c.context.close();
  });
});
const openSheet = (hash: string, width: number) => open(hash, { width, height: 800, reduced: true });

// ---------------------------------------------------------------- 3.3 matching and order
describe("matching, sections and order", () => {
  it.fails("an empty query: sections Numbers, Trends, Breakdowns, Tables in that order, each row with its icon; the first row of the first section active", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c);
    const groups = menu(c.page).getByRole("group");
    expect(await groups.count()).toBe(4);
    for (let i = 0; i < SECTIONS.length; i++) {
      const [label, list] = SECTIONS[i]!;
      const g = menu(c.page).getByRole("group", { name: label, exact: true });
      expect(await g.count(), label).toBe(1);
      expect(await texts(g.getByRole("option")), label).toEqual(list);
      expect(await g.locator("svg").count(), `${label} rows have an icon`).toBeGreaterThanOrEqual(list.length);
    }
    // the group order is the DOM order
    const names = await groups.evaluateAll((els: Element[]) => els.map((e) => e.getAttribute("aria-label") ?? e.getAttribute("aria-labelledby")));
    expect(names.length).toBe(4);
    const y = [];
    for (const [label] of SECTIONS) y.push((await rect(menu(c.page).getByRole("group", { name: label, exact: true }))).y);
    expect([...y].sort((a, b) => a - b)).toEqual(y);
    expect(await activeRow(c.page)).toEqual(["Total amount"]);
    await c.context.close();
  });

  it.fails("rows show their type's icon: hash, chart-line, chart-bar, table-2 (lucide)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c);
    for (const [label, cls] of [["Numbers", "hash"], ["Trends", "chart-line"], ["Breakdowns", "chart-bar"], ["Tables", "table-2"]] as const) {
      const g = menu(c.page).getByRole("group", { name: label, exact: true });
      const classes = await g.getByRole("option").first().locator("svg").first().getAttribute("class");
      expect(classes ?? "", label).toContain(cls);
    }
    await c.context.close();
  });

  it.fails("a section with no row is not shown (no time column, so no 'Trends')", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ ideas: ALL.filter((i) => i.type !== "LineChart") });
    await openMenu(c);
    expect(await menu(c.page).getByRole("group").count()).toBe(3);
    expect(await menu(c.page).getByText("Trends").count()).toBe(0);
    await c.context.close();
  });

  for (const [q, want] of [
    ["am", ["Total amount", "Amount per month", "Amount by status"]],
    ["rev", ["Total revenue", "Revenue per month", "Revenue by region"]],
    ["month", ["Amount per month", "Revenue per month"]],
    ["per", ["Amount per month", "Revenue per month"]],
    ["REV", ["Total revenue", "Revenue per month", "Revenue by region"]],
    ["rév", ["Total revenue", "Revenue per month", "Revenue by region"]],
  ] as [string, string[]][])
    it.fails(`"/${q}": one flat list with no section label, in the order of the sections; the first active`, async () => {
      // it.fails until ask-ai-ideas-menu implementation merges
      const c = await panelDash();
      await openMenu(c, `/${q}`);
      expect(await rows(c.page)).toEqual(want);
      expect(await menu(c.page).getByRole("group").count(), "no sections").toBe(0);
      for (const label of ["Numbers", "Trends", "Breakdowns", "Tables"]) expect(await menu(c.page).getByText(label, { exact: true }).count(), label).toBe(0);
      expect(await activeRow(c.page)).toEqual([want[0]]);
      await c.context.close();
    });

  for (const q of ["mount", "xyz", "evenue", "numbers", "trends"])
    it.fails(`"/${q}": no match: only the message, no listbox, no option; ArrowDown changes nothing`, async () => {
      // it.fails until ask-ai-ideas-menu implementation merges
      const c = await panelDash();
      await type(c, `/${q}`);
      await noMatch(c.page, q).waitFor();
      expect(await c.page.getByRole("listbox").filter({ hasText: "No ideas" }).count()).toBe(0);
      expect(await menu(c.page).count(), "no listbox").toBe(0);
      expect(await c.page.getByRole("option").count()).toBe(0);
      await key(c, "ArrowDown");
      expect(await val(c)).toBe(`/${q}`);
      expect(await caret(c)).toEqual([q.length + 1, q.length + 1]);
      await c.context.close();
    });

  it.fails("the order is stable while typing: each narrower list is the earlier list filtered", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/");
    let prev = await rows(c.page);
    expect(prev).toEqual(FLAT);
    for (const ch of ["r", "e", "v"]) {
      await c.page.keyboard.type(ch);
      await settle(c, 120);
      const now = await rows(c.page);
      expect(now.length).toBeGreaterThan(0);
      expect(now, `after ${ch}`).toEqual(prev.filter((t) => now.includes(t)));
      prev = now;
    }
    // Backspace brings the earlier rows back in the same order
    await key(c, "Backspace");
    await settle(c, 120);
    const back = await rows(c.page);
    expect(back).toEqual(FLAT.filter((t) => back.includes(t)));
    await c.context.close();
  });

  it.fails("14 BarChart ideas show all of them in 'Breakdowns' and the list scrolls at 256 px; the active row stays in view while arrowing", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ ideas: BARS14 });
    await openMenu(c);
    const g = menu(c.page).getByRole("group", { name: "Breakdowns", exact: true });
    expect(await g.getByRole("option").count()).toBe(14);
    const info = await menu(c.page).evaluate((el: HTMLElement) => {
      // the scrolling element is the listbox or an ancestor/descendant of it that has overflow
      const cand = [el, ...Array.from(el.querySelectorAll("*")), ...(function* () { let p = el.parentElement; while (p) { yield p; p = p.parentElement; } })()] as HTMLElement[];
      const sc = cand.find((e) => e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      return sc ? { h: sc.getBoundingClientRect().height, sh: sc.scrollHeight, ch: sc.clientHeight } : null;
    });
    expect(info, "something scrolls").not.toBeNull();
    expect(info!.h).toBeLessThanOrEqual(257);
    // arrow up from the first row wraps to the last row ("Tables"): it must be inside the viewport of the list
    await key(c, "ArrowUp");
    const last = options(c.page).last();
    const lr = await rect(last);
    const mr = await rect(menu(c.page));
    expect(lr.y + lr.height, "last row in view").toBeLessThanOrEqual(mr.y + mr.height + 1);
    expect(lr.y).toBeGreaterThanOrEqual(mr.y - 1);
    await c.context.close();
  });

  it.fails("rows keep one line with an ellipsis, and the whole text is the row's title", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ ideas: [...ALL, I(LONG, "LineChart")], width: 1440 });
    await openMenu(c, "/revenue");
    const row = options(c.page).filter({ hasText: "Revenue per month by customer" });
    await row.waitFor();
    const t = (await row.getAttribute("title")) ?? (await row.locator("[title]").first().getAttribute("title"));
    expect(t).toBe(LONG);
    const r = await rect(row);
    const short = await rect(options(c.page).first());
    expect(r.height, "one line: as high as a short row").toBeLessThanOrEqual(short.height + 1);
    const over = await row.evaluate((el: HTMLElement) => [el, ...Array.from(el.querySelectorAll("*"))].some((e) => getComputedStyle(e).textOverflow === "ellipsis" && (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth));
    expect(over, "a clipped element with text-overflow: ellipsis").toBe(true);
    await c.context.close();
  });
});

// ---------------------------------------------------------------- 3.4 pick
describe("pick", () => {
  it.fails("text before and after the token stays, the caret goes right after the inserted text, nothing is sent", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await c.box.fill("Add /rev and sort it");
    await c.box.focus();
    await key(c, "Home");
    for (let i = 0; i < 8; i++) await key(c, "ArrowRight");
    await menu(c.page).waitFor();
    expect(await rows(c.page)).toEqual(["Total revenue", "Revenue per month", "Revenue by region"]);
    await key(c, "ArrowDown");
    await key(c, "Enter");
    await closedAfter(c);
    expect(await val(c)).toBe("Add Revenue per month and sort it");
    expect(await caret(c)).toEqual([25, 25]);
    await settle(c, 300);
    expect(chatPosts(c.requests)).toHaveLength(0);
    await c.context.close();
  });

  it.fails("a pick in the middle of text does not reopen the menu for the inserted text", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/am");
    await key(c, "Enter");
    await closedAfter(c);
    await settle(c, 300);
    await closed(c);
    expect(await val(c)).toBe("Total amount");
    await c.context.close();
  });

  it.fails("a pick near the limit cuts the inserted text so that the field holds at most 2000 characters (start screen)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await startScreen();
    await c.box.fill("a".repeat(1990) + " ");
    await c.box.focus();
    await c.page.keyboard.press("End");
    await c.page.keyboard.type("/");
    await menu(c.page).waitFor();
    await options(c.page).filter({ hasText: "Latest orders" }).click();
    await closedAfter(c);
    const v = await val(c);
    expect(v.length).toBe(2000);
    expect(v.startsWith("a".repeat(1990) + " Latest")).toBe(true);
    await c.context.close();
  });

  it.fails("start screen: a pick into an empty field then a source change clears the field; a pick into other text does not", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await startScreen();
    const trig = field(c).getByRole("button", { name: /^Data source/ });
    await openMenu(c);
    await options(c.page).filter({ hasText: "Total amount" }).click();
    await closedAfter(c);
    expect(await val(c)).toBe("Total amount");
    await trig.click();
    await c.page.getByRole("listbox").locator('[role=option][title="Shop"]').click();
    await c.page.waitForFunction(() => document.querySelector("textarea")?.value === "");
    // other text: kept
    await c.box.focus();
    await c.page.keyboard.type("My own words /");
    await menu(c.page).waitFor();
    await options(c.page).filter({ hasText: "Total amount" }).click();
    await closedAfter(c);
    expect(await val(c)).toBe("My own words Total amount");
    await trig.click();
    await c.page.getByRole("listbox").locator('[role=option][title="CRM"]').click();
    await settle(c, 300);
    expect(await val(c)).toBe("My own words Total amount");
    await c.context.close();
  });
});

// ---------------------------------------------------------------- 3.5 send
describe("send", () => {
  it.fails("with rows shown the send button is aria-disabled with the tooltip 'Pick an idea'; a click does nothing and the menu stays open (empty query and '/rev')", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    for (const q of ["/", "/rev"]) {
      await c.box.fill("");
      await openMenu(c, q);
      expect(await sendBtn(c).getAttribute("aria-disabled"), q).toBe("true");
      await sendBtn(c).hover();
      const tip = c.page.getByRole("tooltip");
      await tip.waitFor();
      expect(((await tip.textContent()) ?? "").trim()).toBe("Pick an idea");
      await sendBtn(c).click({ force: true });
      await settle(c, 300);
      expect(await menu(c.page).count(), "the menu stays open").toBe(1);
      expect(await val(c)).toBe(q);
      expect(chatPosts(c.requests)).toHaveLength(0);
      await c.page.mouse.move(5, 5);
    }
    await c.context.close();
  });

  it.fails("no match: the send button is active, tooltip 'Send'; a click sends '/xyz' as typed", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await type(c, "/xyz");
    await noMatch(c.page, "xyz").waitFor();
    expect(await sendBtn(c).getAttribute("aria-disabled")).not.toBe("true");
    await sendBtn(c).hover();
    const tip = c.page.getByRole("tooltip");
    await tip.waitFor();
    expect(((await tip.textContent()) ?? "").trim()).toBe("Send");
    say("ok");
    await sendBtn(c).click();
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("/xyz");
    await c.context.close();
  });

  it.fails("no match: Enter sends '/xyz' as typed", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await type(c, "/xyz");
    await noMatch(c.page, "xyz").waitFor();
    say("ok");
    await key(c, "Enter");
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("/xyz");
    await c.context.close();
  });

  it.fails("after Escape the send button is active, and a click (and Enter) sends '/rev' as typed", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    expect(await sendBtn(c).getAttribute("aria-disabled")).toBe("true");
    await key(c, "Escape");
    await closedAfter(c);
    expect(await sendBtn(c).getAttribute("aria-disabled")).not.toBe("true");
    say("ok");
    await sendBtn(c).click();
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("/rev");
    await c.context.close();
  });

  it.fails("Escape, then Enter, sends '/rev' as typed", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    await key(c, "Escape");
    await closedAfter(c);
    say("ok");
    await key(c, "Enter");
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("/rev");
    await c.context.close();
  });

  it.fails("after a pick the menu is closed, the send button is active, and a click sends the picked text", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    await key(c, "Enter");
    await closedAfter(c);
    expect(await sendBtn(c).getAttribute("aria-disabled")).not.toBe("true");
    say("ok");
    await sendBtn(c).click();
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("Total revenue");
    await c.context.close();
  });

  it("an empty field still has an inactive send button with its old tooltip (not 'Pick an idea')", async () => {
    const c = await panelDash();
    await c.box.focus();
    expect(await sendBtn(c).getAttribute("aria-disabled")).toBe("true");
    await sendBtn(c).hover();
    const tip = c.page.getByRole("tooltip");
    await tip.waitFor();
    expect(((await tip.textContent()) ?? "").trim()).not.toBe("Pick an idea");
    await c.context.close();
  });
});

// ---------------------------------------------------------------- 3.6 a11y
describe("accessibility, themes, motion, widths", () => {
  it.fails("the field keeps role textbox and carries aria-autocomplete=list, aria-controls = the listbox id, aria-haspopup=listbox, aria-activedescendant = the active option's id", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c);
    await key(c, "ArrowDown");
    const a = await c.box.evaluate((e: Element) => ({ role: e.getAttribute("role"), tag: e.tagName, ac: e.getAttribute("aria-autocomplete"), ctl: e.getAttribute("aria-controls"), pop: e.getAttribute("aria-haspopup"), ad: e.getAttribute("aria-activedescendant") }));
    expect(a.tag).toBe("TEXTAREA");
    expect(a.role === null || a.role === "textbox").toBe(true);
    expect(a.ac).toBe("list");
    expect(a.pop).toBe("listbox");
    expect(a.ctl).toBe(await menu(c.page).getAttribute("id"));
    const second = options(c.page).nth(1);
    expect(a.ad).toBe(await second.getAttribute("id"));
    expect(await menu(c.page).locator('[aria-selected="true"]').count(), "exactly one selected").toBe(1);
    expect(await second.getAttribute("aria-selected")).toBe("true");
    // the options are named by their text, the groups by their labels
    expect(await rows(c.page)).toEqual(FLAT);
    for (const [label] of SECTIONS) expect(await menu(c.page).getByRole("group", { name: label, exact: true }).count()).toBe(1);
    // the active descendant follows the active row
    await key(c, "ArrowDown");
    expect(await c.box.getAttribute("aria-activedescendant")).toBe(await options(c.page).nth(2).getAttribute("id"));
    await c.context.close();
  });

  it("the attributes are absent with the menu closed or on a message (here: the closed field)", async () => {
    const c = await panelDash();
    await c.box.focus();
    for (const a of ["aria-activedescendant", "aria-controls", "aria-haspopup", "aria-autocomplete"]) expect(await c.box.getAttribute(a), a).toBeNull();
    await c.context.close();
  });

  it.fails("the attributes are absent while the menu shows only a message, and after Escape", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c, "/rev");
    expect(await c.box.getAttribute("aria-activedescendant")).not.toBeNull();
    await key(c, "Escape");
    await closedAfter(c);
    for (const a of ["aria-activedescendant", "aria-controls", "aria-haspopup"]) expect(await c.box.getAttribute(a), `closed ${a}`).toBeNull();
    await c.box.fill("");
    await type(c, "/xyz");
    await noMatch(c.page, "xyz").waitFor();
    for (const a of ["aria-activedescendant", "aria-controls", "aria-haspopup"]) expect(await c.box.getAttribute(a), `message ${a}`).toBeNull();
    await c.context.close();
  });

  it.fails("the no-match, loading and empty messages are in a polite live region", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const live = (c: Ctx, text: string) => c.page.getByText(text, { exact: true }).evaluate((e: Element) => !!e.closest('[aria-live="polite"], [role="status"]'));
    const c = await panelDash();
    await type(c, "/xyz");
    await noMatch(c.page, "xyz").waitFor();
    expect(await live(c, MSG_NONE("xyz"))).toBe(true);
    await c.context.close();
    const e = await panelDash({ ideas: [] });
    await openMenu(e).catch(() => undefined);
    await e.page.getByText(MSG_EMPTY, { exact: true }).waitFor();
    expect(await live(e, MSG_EMPTY)).toBe(true);
    await e.context.close();
    const l = await panelDash({ ideas: { slowMs: 2500, list: ALL } });
    await type(l, "/");
    await l.page.getByText("Loading ideas…", { exact: true }).waitFor();
    expect(await live(l, "Loading ideas…")).toBe(true);
    await l.context.close();
  });

  for (const dark of [false, true])
    it.fails(`axe passes with the menu open: rows, and a message (${dark ? "dark" : "light"}); the active row text reaches 4.5:1`, async () => {
      // it.fails until ask-ai-ideas-menu implementation merges
      const c = await panelDash({ dark, reduced: true });
      await openMenu(c, "/");
      await settle(c, 400);
      const run = async (label: string) => {
        const r = await new AxeBuilder({ page: c.page }).withTags(TAGS).include('[role="listbox"]').include(".pl-msgbox").analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`), label).toEqual([]);
      };
      await run("rows");
      // hover row: surface-hover
      await options(c.page).nth(3).hover();
      await run("hovered row");
      await c.box.fill("");
      await type(c, "/xyz");
      await noMatch(c.page, "xyz").waitFor();
      await settle(c, 400);
      const r = await new AxeBuilder({ page: c.page }).withTags(TAGS).include(".pl-msgbox").analyze();
      expect(r.violations.map((v: Any) => v.id), "message").toEqual([]);
      await c.context.close();
    });

  it.fails("reduced motion: the menu opening and closing runs no transform animation, and the Ideas button's bulb does not animate on hover", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ reduced: true });
    await c.page.evaluate(() => {
      const w = window as Any;
      w.__anim = [];
      const tick = () => {
        for (const a of document.getAnimations()) {
          const t = (a.effect as Any)?.target as Element | null;
          const props = new Set<string>();
          for (const k of (a.effect as Any)?.getKeyframes?.() ?? []) for (const p of Object.keys(k)) props.add(p);
          const lb = document.querySelector('[role="listbox"]');
          const inMenu = !!t && !!lb && (lb.contains(t) || t.contains(lb) || !!t.closest('[role="listbox"]'));
          const inBtn = !!t && !!t.closest('button[aria-label="Ideas"]');
          w.__anim.push({ inMenu, inBtn, props: [...props], name: (a as Any).animationName ?? (a as Any).transitionProperty ?? "" });
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    await openMenu(c);
    await settle(c, 300);
    await key(c, "Escape");
    await closedAfter(c);
    await ideasBtn(c).hover();
    await settle(c, 500);
    const log: { inMenu: boolean; inBtn: boolean; props: string[]; name: string }[] = await c.page.evaluate(() => (window as Any).__anim);
    const moving = (x: { props: string[]; name: string }) => x.props.some((p) => /^(transform|translate|scale|rotate)$/.test(p));
    expect(log.filter((x) => x.inMenu && moving(x)), "menu").toEqual([]);
    expect(log.filter((x) => x.inBtn && moving(x)), "bulb").toEqual([]);
    expect(await menu(c.page).count()).toBe(0);
    await c.context.close();
  });

  it.fails("a hover on the Ideas button plays the bulb gesture once (normal motion)", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ reduced: false });
    await c.page.mouse.move(5, 5);
    await ideasBtn(c).hover();
    const n = await ideasBtn(c).evaluate(async (b: Element) => {
      await new Promise((r) => setTimeout(r, 120));
      return b.getAnimations({ subtree: true }).length;
    });
    expect(n, "an animation runs inside the button").toBeGreaterThan(0);
    await c.context.close();
  });

  for (const w of [340, 320])
    it.fails(`${w === 340 ? "the 340 px panel" : "a 320 px window with the sheet"}: the menu is as wide as the field, inside the viewport, no horizontal scroll, a long row ends with an ellipsis`, async () => {
      // it.fails until ask-ai-ideas-menu implementation merges
      const d = await newDash();
      const c = await open(`#/dashboards/${d.id}`, { width: w === 340 ? 1440 : 320, height: 700, ideas: [...ALL, I(LONG, "LineChart")] });
      await openMenu(c, "/revenue");
      await settle(c, 400);
      const m = await rect(menu(c.page));
      const f = await rect(field(c));
      const vp = await c.page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.x).toBeGreaterThanOrEqual(-1);
      expect(m.x + m.width).toBeLessThanOrEqual(vp.w + 1);
      expect(m.y).toBeGreaterThanOrEqual(-1);
      expect(m.y + m.height).toBeLessThanOrEqual(vp.h + 1);
      expect(Math.abs(m.width - f.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(m.x - f.x)).toBeLessThanOrEqual(2);
      expect(vp.sw, "no horizontal scroll").toBeLessThanOrEqual(vp.cw);
      if (w === 340) expect(Math.round(f.width)).toBeLessThanOrEqual(340);
      const row = options(c.page).filter({ hasText: "Revenue per month by customer" });
      const clipped = await row.evaluate((el: HTMLElement) => [el, ...Array.from(el.querySelectorAll("*"))].some((e) => getComputedStyle(e).textOverflow === "ellipsis" && (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth));
      expect(clipped).toBe(true);
      await c.context.close();
    });

  it.fails("the sheet at 320 px, start-screen-style long list: the menu never makes the page scroll sideways with 30 rows", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const many = Array.from({ length: 30 }, (_, i) => I(`Total column ${i + 1}`, "KpiCard"));
    const d = await newDash();
    const c = await open(`#/dashboards/${d.id}`, { width: 320, height: 600, ideas: many });
    await openMenu(c);
    expect(await options(c.page).count()).toBe(30);
    const m = await rect(menu(c.page));
    expect(m.height).toBeLessThanOrEqual(257);
    expect(await c.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await c.context.close();
  });
});

// ---------------------------------------------------------------- 3.7 network
describe("network", () => {
  it.fails("open, type, pick, send nothing: the only request is GET suggestions?all=true, once; no chat request, no model call; again after a source change", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await startScreen();
    const model0 = s.fake.requests.length;
    await openMenu(c);
    await c.page.keyboard.type("re");
    await key(c, "Enter");
    await closedAfter(c);
    await c.page.keyboard.type(" /");
    await menu(c.page).waitFor();
    await key(c, "Escape");
    await closedAfter(c);
    await settle(c, 300);
    expect(c.calls.all, "all=true once for the source").toHaveLength(1);
    expect(c.calls.all[0]).toContain(`/sources/${sourceId}/suggestions`);
    expect(c.requests, "no write, no chat").toEqual([]);
    expect(s.fake.requests.length, "no model call").toBe(model0);
    const trig = field(c).getByRole("button", { name: /^Data source/ });
    await trig.click();
    await c.page.getByRole("listbox").locator('[role=option][title="Shop"]').click();
    await c.box.focus();
    await c.box.fill("");
    await openMenu(c);
    expect(c.calls.all, "again after the source changed").toHaveLength(2);
    expect(c.calls.all[1]).toContain(`/sources/${source2Id}/suggestions`);
    expect(c.requests.filter((r) => r.method === "POST" && r.url.endsWith("/chat"))).toEqual([]);
    expect(s.fake.requests.length).toBe(model0);
    await c.context.close();
  });

  it.fails("the real route: the first row of each section is the default answer's idea of that type, the same as the start-screen cards; one request, no model call", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await s.api("GET", `/api/v1/sources/${sourceId}/suggestions`);
    const dflt: Idea[] = d.body.suggestions;
    const model0 = s.fake.requests.length;
    const c = await startScreen({ ideas: "real" });
    await openMenu(c);
    const label: Record<string, string> = { KpiCard: "Numbers", LineChart: "Trends", BarChart: "Breakdowns", DataTable: "Tables" };
    for (const i of dflt) {
      const g = menu(c.page).getByRole("group", { name: label[i.type]!, exact: true });
      expect((await texts(g.getByRole("option")))[0], i.type).toBe(i.text);
    }
    expect(c.calls.all).toHaveLength(1);
    expect(s.fake.requests.length).toBe(model0);
    expect(c.requests).toEqual([]);
    await c.context.close();
  });

  it("the default suggestions request still answers at most four with one per type (what the idea cards read)", async () => {
    const r = await s.api("GET", `/api/v1/sources/${sourceId}/suggestions`);
    expect(r.status).toBe(200);
    const x: Idea[] = r.body.suggestions;
    expect(x.length).toBeLessThanOrEqual(4);
    expect(new Set(x.map((i) => i.type)).size).toBe(x.length);
  });

  it.fails("the panel keeps the list while the page stays on the source: a second opening does not request again", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash();
    await openMenu(c);
    await key(c, "Escape");
    await closedAfter(c);
    await c.box.fill("");
    await openMenu(c);
    await settle(c, 300);
    expect(c.calls.all).toHaveLength(1);
    await c.context.close();
  });
});

// ---------------------------------------------------------------- 3.8 empty and failure
describe("empty and failure cases", () => {
  it.fails("a source with no idea: 'No ideas for this source. Enter sends it as typed.', no error; Enter sends '/' as typed", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ ideas: [] });
    await type(c, "/");
    await c.page.getByText(MSG_EMPTY, { exact: true }).waitFor();
    expect(await c.page.getByRole("alert").count(), "no error").toBe(0);
    expect(await menu(c.page).count()).toBe(0);
    expect(await sendBtn(c).getAttribute("aria-disabled")).not.toBe("true");
    say("ok");
    await key(c, "Enter");
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("/");
    await c.context.close();
  });

  it.fails("a failed request looks the same: the message, no error notice; with a query it is 'No ideas match'", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ ideas: "fail" });
    await type(c, "/");
    await c.page.getByText(MSG_EMPTY, { exact: true }).waitFor();
    expect(await c.page.getByRole("alert").count()).toBe(0);
    expect(await c.page.getByText(/unreachable|failed|error/i).count(), "no error text").toBe(0);
    await c.page.keyboard.type("rev");
    await noMatch(c.page, "rev").waitFor();
    await c.context.close();
  });

  it.fails("while the list loads 'Loading ideas…' shows, Enter sends the text as typed, and the rows replace it when the list arrives", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const c = await panelDash({ ideas: { slowMs: 2500, list: ALL } });
    await type(c, "/");
    await c.page.getByText("Loading ideas…", { exact: true }).waitFor();
    expect(await menu(c.page).count()).toBe(0);
    expect(await sendBtn(c).getAttribute("aria-disabled")).not.toBe("true");
    await menu(c.page).waitFor({ timeout: 6000 });
    expect(await rows(c.page)).toEqual(FLAT);
    await c.context.close();
    const e = await panelDash({ ideas: { slowMs: 2500, list: ALL } });
    await type(e, "/");
    await e.page.getByText("Loading ideas…", { exact: true }).waitFor();
    say("ok");
    await key(e, "Enter");
    await sent(e);
    expect(chatPosts(e.requests)[0]!.body.message).toBe("/");
    await e.context.close();
  });
});

// ---------------------------------------------------------------- 3.9 clarifying question, placeholders
describe("clarifying question with no options, placeholders", () => {
  const ASK = { clarification: { question: "Which numbers do you mean?", options: ["a", "b"] } };
  const NO_OPT = { noOptions: true };
  const btn = (c: Ctx, name: string) => c.page.getByRole("complementary", { name: "Ask AI" }).getByRole("button", { name, exact: true });

  it.fails("three source ideas as secondary buttons and the ghost 'More ideas' with a lightbulb under the question; a click on an idea sends it", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash();
    await apiTurn(d.id, ASK, "show numbers");
    const c = await open(`#/dashboards/${d.id}`, NO_OPT);
    await c.page.getByText("Which numbers do you mean?").waitFor();
    for (const t of ["Total amount", "Amount per month", "Amount by status"]) {
      await btn(c, t).waitFor();
      expect((await btn(c, t).getAttribute("class")) ?? "", t).toMatch(/secondary/);
    }
    expect(await btn(c, "Latest orders").count(), "at most three").toBe(0);
    const more = btn(c, "More ideas");
    await more.waitFor();
    expect((await more.getAttribute("class")) ?? "").toMatch(/ghost/);
    expect(await more.locator("svg").first().getAttribute("class")).toContain("lightbulb");
    say("Done.");
    await btn(c, "Amount per month").click();
    await sent(c);
    expect(chatPosts(c.requests)[0]!.body.message).toBe("Amount per month");
    await btn(c, "Total amount").waitFor({ state: "detached" });
    await c.context.close();
  });

  it.fails("ideas that a widget already carries as its title are left out; with no idea left only 'More ideas' shows", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash([...W, ...DEFAULT4.map((i, k) => KPI(`w${k}`, i.text, 20 + k * 3))]);
    await apiTurn(d.id, ASK, "show numbers");
    const c = await open(`#/dashboards/${d.id}`, NO_OPT);
    await c.page.getByText("Which numbers do you mean?").waitFor();
    await btn(c, "More ideas").waitFor();
    for (const i of DEFAULT4) expect(await btn(c, i.text).count(), i.text).toBe(0);
    await c.context.close();
  });

  it.fails("'More ideas' types '/' with focus in the field and opens the menu; nothing is sent", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash();
    await apiTurn(d.id, ASK, "show numbers");
    const c = await open(`#/dashboards/${d.id}`, NO_OPT);
    await btn(c, "More ideas").click();
    await menu(c.page).waitFor();
    expect(await val(c)).toBe("/");
    expect(await focused(c)).toBe(true);
    await settle(c, 300);
    expect(chatPosts(c.requests)).toHaveLength(0);
    await c.context.close();
  });

  it("when the model gave options only those show: no idea and no 'More ideas'", async () => {
    const d = await newDash();
    await apiTurn(d.id, { clarification: { question: "Which stage did you mean?", options: ["won", "lost"] } }, "show stage");
    const c = await open(`#/dashboards/${d.id}`);
    await btn(c, "won").waitFor();
    await btn(c, "lost").waitFor();
    await settle(c, 400);
    expect(await btn(c, "More ideas").count()).toBe(0);
    for (const i of DEFAULT4) expect(await btn(c, i.text).count(), i.text).toBe(0);
    await c.context.close();
  });

  it.fails("a viewer sees no idea buttons and no 'More ideas' under a question with no options", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    // (passes on main for the wrong reason unless the ideas are asserted present for an editor first)
    const d = await newDash();
    await apiTurn(d.id, ASK, "show numbers");
    const ed = await open(`#/dashboards/${d.id}`, NO_OPT);
    await btn(ed, "More ideas").waitFor();
    await ed.context.close();
    const c = await open(`#/dashboards/${d.id}`, { role: "viewer", noOptions: true });
    await c.page.getByText("Which numbers do you mean?").waitFor();
    await settle(c, 400);
    expect(await btn(c, "More ideas").count()).toBe(0);
    expect(await btn(c, "Total amount").count()).toBe(0);
    await c.context.close();
  });

  it.fails("placeholders: panel 'Ask for a change, or type / for ideas', start screen 'Describe the dashboard you want, or type / for ideas'", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const p = await panelDash();
    expect(await p.box.getAttribute("placeholder")).toBe("Ask for a change, or type / for ideas");
    await p.context.close();
    const st = await startScreen();
    expect(await st.box.getAttribute("placeholder")).toBe("Describe the dashboard you want, or type / for ideas");
    await st.context.close();
  });

  it.fails("placeholder on an empty dashboard (no widgets): 'Describe the dashboard you want, or type / for ideas'", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges
    const d = await newDash([]);
    const c = await open(`#/dashboards/${d.id}`, { anyBox: true });
    const ph = await c.box.getAttribute("placeholder");
    expect(ph).toBe("Describe the dashboard you want, or type / for ideas");
    await c.context.close();
  });

  it("the placeholders of a scoped message and of an open question do not change", async () => {
    const d = await newDash([...W, KPI("mrr", "Total mrr")]);
    const c = await open(`#/dashboards/${d.id}`);
    await c.page.getByRole("button", { name: "Show query for Total mrr", exact: true }).click();
    await c.page.getByRole("complementary", { name: "Ask AI" }).locator(".pl-chip").waitFor();
    expect(await c.box.getAttribute("placeholder")).toBe("Describe a change to this widget");
    await c.context.close();
    const q = await newDash();
    await apiTurn(q.id, { clarification: { question: "Which stage did you mean?", options: ["won", "lost"] } }, "show stage");
    const c2 = await open(`#/dashboards/${q.id}`);
    await c2.page.getByText("Which stage did you mean?").waitFor();
    expect(await c2.box.getAttribute("placeholder")).toBe("Or type your answer");
    await c2.context.close();
  });

  it("the change rows of an answer keep their own icons: no lightbulb outside the Ideas button and 'More ideas' (the '6 widgets' row itself could not be provoked with the scripted model, so its layout-grid is not pinned here)", async () => {
    const six = Array.from({ length: 6 }, (_, i) => KPI(`six${i}`, `Six ${i}`, 2 + i * 3));
    const d = await newDash([]);
    await apiTurn(d.id, { outcome: "changes", text: "Added six.", widgets: six }, "add six numbers");
    const c = await open(`#/dashboards/${d.id}`);
    const row = c.page.getByRole("complementary", { name: "Ask AI" }).getByText("Six 0", { exact: true }).first();
    await row.waitFor();
    const cls = await row.locator("xpath=ancestor::li[1]").locator("svg").evaluateAll((els: Element[]) => els.map((e) => e.getAttribute("class") ?? ""));
    expect(cls.some((x: string) => x.includes("hash"))).toBe(true);
    expect(cls.some((x: string) => x.includes("lightbulb"))).toBe(false);
    const stray = await c.page.evaluate(() => [...document.querySelectorAll("svg")].filter((e) => (e.getAttribute("class") ?? "").includes("lightbulb") && !e.closest('button[aria-label="Ideas"], button')).length);
    expect(stray).toBe(0);
    await c.context.close();
  });

});
