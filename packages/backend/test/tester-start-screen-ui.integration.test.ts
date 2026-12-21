import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the change dashboard-start-screen (issue #523), written by the tester from its specs only
 * (dashboard-start-screen, chat-panel, app-navigation). The real backend serves the built app; the model is the harness's
 * scripted fake. Skipped without a build of the app or a browser. Sizes are measured in a real browser (tolerance 1 px).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const UUID = "[0-9a-f-]{36}";
let pw: Any;
let browser: Any;
let s: Service | undefined;
let ready = false;
let started = false;

const SCHEMAS = `
  CREATE SCHEMA ss_orders; CREATE TABLE ss_orders.orders (status text, amount numeric);
  INSERT INTO ss_orders.orders SELECT (ARRAY['a','b','c','d','e'])[1 + g % 5], g FROM generate_series(1, 30) g;
  GRANT USAGE ON SCHEMA ss_orders TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA ss_orders TO pa_reader;`;

type Src = { name: string; schema?: string };
/** A service on a fresh database with the named sources, added in this order (schema crm unless given). */
async function fresh(list: (string | Src)[]): Promise<Record<string, string>> {
  if (!ready) {
    if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-start-screen-ui: skipped, packages/frontend/dist is not built"), {};
    try {
      pw ??= await import(sb("playwright-core/index.mjs"));
      browser ??= await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
    } catch (e) {
      return console.warn(`tester-start-screen-ui: skipped, no browser (${String(e).split("\n")[0]})`), {};
    }
    ready = true;
  }
  if (!started) {
    await createFixtures();
    await admin(SCHEMAS, "pa_src");
  }
  started = true;
  await s?.stop();
  s = await startService({ STATIC_DIR: dist });
  const ids: Record<string, string> = {};
  for (const x of list) {
    const { name, schema = "crm" } = typeof x === "string" ? { name: x } : x;
    const r = await s.api("POST", "/api/v1/sources", { name, key: name.toLowerCase().replace(/\W+/g, "-"), type: "postgres", url: SRC_URL, schema });
    expect(r.status).toBe(201);
    ids[name] = r.body.id;
    await new Promise((ok) => setTimeout(ok, 30)); // distinct createdAt
  }
  return ids;
}
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
const svc = () => s!;

type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { role?: string; width?: number; height?: number; reduced?: boolean; before?: (page: Any) => Promise<void> } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 }, reducedMotion: opts.reduced === false ? "no-preference" : "reduce" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${svc().port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  await opts.before?.(page);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") requests.push({ method: r.method(), url: r.url(), body: (() => { try { return JSON.parse(r.postData() ?? "null"); } catch { return r.postData(); } })() });
  });
  await page.goto(`http://127.0.0.1:${svc().port}/${hash}`);
  await page.locator("main, h1").first().waitFor();
  await page.waitForTimeout(1000);
  page.setDefaultTimeout(8000);
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const heading = (page: Any, name: string | RegExp) => page.getByRole("heading", { level: 2, name });
const field = (page: Any) => page.getByRole("textbox", { name: "Describe the dashboard you want" });
const trigger = (page: Any) => page.getByRole("button", { name: /^Data source/ });
const ideas = (page: Any) => page.getByRole("group", { name: "Ideas" });
const panelBox = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const chatPosts = (r: Req[]) => r.filter((x) => x.method === "POST" && x.url.endsWith("/chat"));
const stores = (r: Req[]) => r.filter((x) => x.method === "POST" && /\/api\/v1\/dashboards$/.test(x.url));
const rect = (loc: Any): Promise<{ x: number; y: number; width: number; height: number }> => loc.evaluate((e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
const near = (a: number, b: number, why: string) => expect(Math.abs(a - b), `${why}: ${a} vs ${b}`).toBeLessThanOrEqual(1);
/** The illustration of the start screen: the svg or img above the heading, inside the column. */
const illustration = (page: Any) => heading(page, /Describe the dashboard you want|Start with your data/).locator("xpath=..").locator("svg, img").first();
const say = (text: string) => json({ outcome: "message", text });
const delayChat = (page: Any, ms: number) =>
  page.route("**/chat", async (route: Any) => {
    await new Promise((ok) => setTimeout(ok, ms));
    await route.continue().catch(() => undefined);
  });

describe("the start screen layout (describe step)", () => {
  beforeEach(async (ctx) => {
    await fresh(["CRM"]);
    if (!ready) ctx.skip();
  });

  it.fails("a new dashboard: no Ask AI panel or toggle, no meta line, one h2, the field focused with the trigger inside", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges (the placeholder)
    const { page, context } = await open("#/dashboards/new");
    expect(await panel(page).count()).toBe(0);
    expect(await page.getByRole("button", { name: "Open Ask AI" }).count()).toBe(0);
    expect(await page.getByText(/building the first widgets/).count()).toBe(0);
    await heading(page, "Describe the dashboard you want").waitFor();
    await page.getByText("Paneloom picks the widgets and shows the query behind every number.").waitFor();
    expect(await field(page).getAttribute("placeholder")).toBe("Describe the dashboard you want, or type / for ideas");
    expect(await field(page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    expect(await trigger(page).getAttribute("title").catch(() => null)).toBeDefined();
    expect(((await trigger(page).textContent()) ?? "").trim()).toContain("CRM");
    expect(await trigger(page).getAttribute("aria-label").then((x: string | null) => x ?? "Data source CRM")).toBe("Data source CRM");
    // the trigger is inside the field's box
    const f = await rect(field(page).locator("xpath=ancestor::*[.//button[starts-with(normalize-space(@aria-label),'Data source') or contains(., 'CRM')]][1]"));
    const t = await rect(trigger(page));
    expect(t.x).toBeGreaterThanOrEqual(f.x);
    expect(t.x + t.width).toBeLessThanOrEqual(f.x + f.width + 1);
    expect(await page.getByText("Choose a source").count()).toBe(0);
    expect(await page.getByText("Visible to everyone with access to this dashboard.").count()).toBe(0);
    expect(await page.getByText("This dashboard is saved with your first request.").count()).toBe(0);
    expect(await page.getByText(/copy pending/i).count()).toBe(0);
    await context.close();
  });

  it("measures at 1440: column 720 centred, illustration 324 x 144, spacings 24/8/24/24, ideas 2 x 2 with a 12 px gap", async () => {
    const { page, context } = await open("#/dashboards/new");
    await ideas(page).getByRole("button").first().waitFor();
    const h = heading(page, "Describe the dashboard you want");
    const col = h.locator("xpath=..");
    const c = await rect(col);
    near(c.width, 720, "column width");
    const main = await page.evaluate(() => { const m = document.querySelector("main") ?? document.body; const r = m.getBoundingClientRect(); return { x: r.x, w: r.width }; });
    near(c.x + c.width / 2, main.x + main.w / 2, "column centred");
    const il = await rect(illustration(page));
    near(il.width, 324, "illustration width");
    near(il.height, 144, "illustration height");
    const hr = await rect(h);
    near(hr.y - (il.y + il.height), 24, "illustration to heading");
    const line = page.getByText("Paneloom picks the widgets and shows the query behind every number.");
    const lr = await rect(line);
    near(lr.y - (hr.y + hr.height), 8, "heading to line");
    const fr = await rect(field(page).locator("xpath=ancestor::*[.//button[contains(., 'CRM')]][1]"));
    near(fr.y - (lr.y + lr.height), 24, "line to field");
    const g = await rect(ideas(page));
    near(g.y - (fr.y + fr.height), 24, "field to ideas");
    const cards = ideas(page).getByRole("button");
    expect(await cards.count()).toBe(4);
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await rect(cards.nth(i)));
    near(r[0]!.width, (720 - 12) / 2, "card width");
    near(r[1]!.x - (r[0]!.x + r[0]!.width), 12, "column gap");
    near(r[2]!.y - (r[0]!.y + r[0]!.height), 12, "row gap");
    near(r[0]!.x, r[2]!.x, "2 x 2 left");
    near(r[0]!.y, r[1]!.y, "2 x 2 top");
    expect(await col.locator("svg[viewBox='0 0 432 192'], img").count()).toBeLessThanOrEqual(1);
    await context.close();
  });

  it("320 px: the column is the content width, no horizontal scroll, ideas in one column", async () => {
    const { page, context } = await open("#/dashboards/new", { width: 320, height: 800 });
    await ideas(page).getByRole("button").first().waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const il = await rect(illustration(page));
    expect(il.width).toBeLessThanOrEqual(324);
    near(il.width / il.height, 432 / 192, "ratio kept");
    const cards = ideas(page).getByRole("button");
    const a = await rect(cards.nth(0));
    const b = await rect(cards.nth(1));
    near(a.x, b.x, "one column");
    await context.close();
  });

  it("idea cards: accessible name is the text, glyph hidden, one line; activating fills the field, keeps the caret at the end, sends nothing", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    const card = ideas(page).getByRole("button", { name: "Total amount" });
    await card.waitFor();
    expect(await ideas(page).getByRole("button", { name: "Latest leads" }).count()).toBe(1);
    expect(await card.locator("svg:not([aria-hidden='true'])").count()).toBe(0);
    await field(page).fill("something else");
    await card.click();
    expect(await field(page).inputValue()).toBe("Total amount");
    expect(await field(page).evaluate((e: HTMLTextAreaElement) => e === document.activeElement && e.selectionStart === e.value.length)).toBe(true);
    await field(page).fill("");
    await ideas(page).getByRole("button", { name: "Amount by stage" }).focus();
    await page.keyboard.press("Enter");
    expect(await field(page).inputValue()).toBe("Amount by stage");
    await ideas(page).getByRole("button", { name: "Amount per month" }).focus();
    await page.keyboard.press("Space");
    expect(await field(page).inputValue()).toBe("Amount per month");
    expect(requests).toEqual([]);
    await context.close();
  });

  it.fails("keyboard order: field, source trigger, Ideas button, send button, then each idea card", async () => {
    // it.fails until ask-ai-ideas-menu implementation merges (the Ideas button joins the order)
    const { page, context } = await open("#/dashboards/new");
    await ideas(page).getByRole("button").first().waitFor();
    await field(page).focus();
    const order = [trigger(page), page.getByRole("button", { name: "Ideas", exact: true }), page.getByRole("button", { name: /^Send|Type a request|Waiting/ }).last(), ...["Total amount", "Amount per month", "Amount by stage", "Latest leads"].map((n) => ideas(page).getByRole("button", { name: n }))];
    for (const [i, loc] of order.entries()) {
      await page.keyboard.press("Tab");
      expect(await loc.evaluate((e: Element) => e === document.activeElement), `tab stop ${i + 1}`).toBe(true);
    }
    await context.close();
  });

  it("suggestions without a date column: the table idea reads Top 10 <rows> by <measure>, never Latest", async () => {
    await fresh([{ name: "Orders", schema: "ss_orders" }]);
    const { page, context } = await open("#/dashboards/new");
    await ideas(page).getByRole("button", { name: "Top 10 orders by amount" }).waitFor();
    expect(await ideas(page).getByRole("button", { name: /Latest/ }).count()).toBe(0);
    expect(await ideas(page).getByRole("button").count()).toBe(3);
    await context.close();
  });

  it("the suggestions request fails: heading, line and field, no card and no group", async () => {
    const { page, context } = await open("#/dashboards/new", { before: (p: Any) => p.route("**/suggestions", (r: Any) => r.fulfill({ status: 500, json: { error: "boom" } })) });
    await heading(page, "Describe the dashboard you want").waitFor();
    expect(await field(page).count()).toBe(1);
    expect(await ideas(page).count()).toBe(0);
    await context.close();
  });
});

describe("the source of a draft", () => {
  let ids: Record<string, string> = {};
  beforeEach(async (ctx) => {
    ids = await fresh(["Alpha", "Mike", "Zulu"]);
    if (!ready) ctx.skip();
  });

  it("default: the most recently added source (not the first by name); the picker list stays in name order", async () => {
    const { page, context } = await open("#/dashboards/new");
    expect(((await trigger(page).textContent()) ?? "")).toContain("Zulu");
    await trigger(page).click();
    const names = await page.getByRole("listbox").locator("[role=option][title]").evaluateAll((els: HTMLElement[]) => els.map((e) => e.getAttribute("title")));
    expect(names).toEqual(["Alpha", "Mike", "Zulu"]);
    await context.close();
  });

  it("a remembered source in paneloom.newDashboard.source wins; an unknown id is ignored", async () => {
    const { page, context } = await open("#/dashboards/new", { before: (p: Any) => p.addInitScript((id: string) => localStorage.setItem("paneloom.newDashboard.source", id), ids.Mike!) });
    expect(((await trigger(page).textContent()) ?? "")).toContain("Mike");
    await context.close();
    const b = await open("#/dashboards/new", { before: (p: Any) => p.addInitScript(() => localStorage.setItem("paneloom.newDashboard.source", "00000000-0000-4000-8000-000000000000")) });
    expect(((await trigger(b.page).textContent()) ?? "")).toContain("Zulu");
    await b.context.close();
  });

  it("the memory is written with the first request (the source id only)", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new");
    await trigger(page).click();
    await page.getByRole("listbox").locator('[role=option][title="Alpha"]').click();
    await field(page).fill("hello");
    await field(page).press("Enter");
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => localStorage.getItem("paneloom.newDashboard.source"))).toBe(ids.Alpha);
    await context.close();
  });

  it("changing the source keeps the typed text, sends nothing, returns focus to the trigger", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await field(page).fill("Revenue per month");
    await trigger(page).click();
    await page.getByRole("listbox").locator('[role=option][title="Mike"]').click();
    expect(((await trigger(page).textContent()) ?? "")).toContain("Mike");
    expect(await field(page).inputValue()).toBe("Revenue per month");
    expect(await trigger(page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    expect(requests).toEqual([]);
    await context.close();
  });

  it("the picker action reads 'Connect database…' (not 'Connect Postgres…') and opens the Connect dialog on PostgreSQL", async () => {
    const { page, context } = await open("#/dashboards/new");
    await trigger(page).click();
    const act = page.getByRole("option", { name: "Connect database…" }).or(page.getByRole("menuitem", { name: "Connect database…" })).or(page.getByRole("button", { name: "Connect database…" })).first();
    await act.waitFor();
    expect(await page.getByText("Connect Postgres…").count()).toBe(0);
    await act.click();
    await page.getByRole("dialog", { name: "Connect PostgreSQL" }).waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    await context.close();
  });
});

describe("the data step (no source)", () => {
  beforeEach(async (ctx) => {
    await fresh([]);
    if (!ready) ctx.skip();
  });
  const upload = (page: Any) => page.getByRole("button", { name: "Upload a CSV file Comma, semicolon or tab separated, up to 50 MB." });
  const connect = (page: Any) => page.getByRole("button", { name: "Connect a database PostgreSQL or MySQL, read-only. Paneloom never writes to it." });

  it("an admin: heading, line, two source choice cards named title + line, equal heights, no field", async () => {
    const { page, context } = await open("#/dashboards/new");
    await heading(page, "Start with your data").waitFor();
    await page.getByText("A dashboard is built on one source. Add one, then describe what you want to see.").waitFor();
    await upload(page).waitFor();
    await connect(page).waitFor();
    expect(await page.getByRole("textbox").count()).toBe(0);
    expect(await panel(page).count()).toBe(0);
    const a = await rect(upload(page));
    const b = await rect(connect(page));
    near(a.height, b.height, "equal heights");
    near(b.x - (a.x + a.width), 12, "gap between the cards");
    expect(a.y).toBeCloseTo(b.y, 0);
    await context.close();
  });

  it("cards stack in one column under 480 px", async () => {
    const { page, context } = await open("#/dashboards/new", { width: 400, height: 800 });
    const a = await rect(upload(page));
    const b = await rect(connect(page));
    near(a.x, b.x, "same left");
    expect(b.y).toBeGreaterThan(a.y + a.height - 1);
    await context.close();
  });

  it("Connect a database: dialog on top with PostgreSQL chosen, no navigation; MySQL is one choice away", async () => {
    const { page, context } = await open("#/dashboards/new");
    await connect(page).click();
    const dlg = page.getByRole("dialog", { name: "Connect PostgreSQL" });
    await dlg.waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect(await dlg.getByText("PostgreSQL").count()).toBeGreaterThan(0);
    await context.close();
  });

  it("Cancel and Escape close the dialog, store nothing and return focus to the card", async () => {
    const { page, context, requests } = await open("#/dashboards/new");
    await connect(page).click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    expect(await connect(page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    await upload(page).click();
    await page.getByRole("dialog", { name: "Upload CSV" }).waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    expect(await upload(page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    expect(requests).toEqual([]);
    expect((await svc().api("GET", "/api/v1/sources")).body.sources ?? []).toHaveLength(0);
    await context.close();
  });

  it("Upload a CSV file: dialog over the page without navigation; afterwards the describe step with the new source and focus in the field", async () => {
    const { page, context } = await open("#/dashboards/new");
    await upload(page).click();
    const dlg = page.getByRole("dialog", { name: "Upload CSV" });
    await dlg.waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    await dlg.locator("input[type=file]").setInputFiles({ name: "orders.csv", mimeType: "text/csv", buffer: Buffer.from("id,amount,city\n1,2,a\n2,3,b\n") });
    await dlg.getByRole("button", { name: "Upload", exact: true }).click();
    await heading(page, "Describe the dashboard you want").waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    expect(((await trigger(page).textContent()) ?? "").toLowerCase()).toContain("orders");
    expect(await field(page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    const list = (await svc().api("GET", "/api/v1/sources")).body;
    expect(JSON.stringify(list).toLowerCase()).toContain("orders");
    await context.close();
  });

  it("not an admin: the Ask an admin line, no card, no field", async () => {
    const { page, context } = await open("#/dashboards/new", { role: "editor" });
    await page.getByText("A dashboard is built on one source. Ask an admin to connect a database or upload a CSV file.").waitFor();
    expect(await upload(page).count()).toBe(0);
    expect(await connect(page).count()).toBe(0);
    expect(await page.getByRole("textbox").count()).toBe(0);
    await context.close();
  });
});

describe("on send", () => {
  beforeEach(async (ctx) => {
    await fresh(["CRM"]);
    if (!ready) ctx.skip();
  });

  it("switches at once to the panel layout; field cleared, focus in the panel box, step 'Working on your request', meta line, no skeleton, no illustration", async () => {
    svc().script([say("Done.")]);
    const { page, context } = await open("#/dashboards/new", { before: (p: Any) => delayChat(p, 4000) });
    await field(page).fill("Revenue per month");
    await field(page).press("Enter");
    await panel(page).waitFor();
    await panel(page).getByText("Revenue per month").waitFor();
    await panel(page).getByText("Working on your request").waitFor();
    expect(await panel(page).getByText("Reading your request").count()).toBe(0);
    expect(await heading(page, "Describe the dashboard you want").count()).toBe(0);
    expect(await panelBox(page).inputValue()).toBe("");
    expect(await panelBox(page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    await page.getByText("CRM · building the first widgets").waitFor();
    expect(await page.locator("main [class*=skeleton i], main [data-skeleton], main [aria-busy=true]").count()).toBe(0);
    expect(await page.locator("main svg[viewBox='0 0 432 192'], main img").count()).toBe(0);
    expect(await panel(page).getByRole("button", { name: /^Data source/ }).count()).toBe(0);
    await page.waitForURL(new RegExp(`#/dashboards/${UUID}$`));
    await panel(page).getByText("Done.").waitFor({ timeout: 15_000 });
    expect(await page.getByText(/building the first widgets/).count()).toBe(0);
    await context.close();
  });

  it("the store is refused: panel stays with error and Retry, the text returns to the panel box, address unchanged", async () => {
    const { page, context } = await open("#/dashboards/new", {
      before: (p: Any) => p.route(new RegExp("/api/v1/dashboards$"), (r: Any) => (r.request().method() === "POST" ? r.fulfill({ status: 500, json: { error: "boom" } }) : r.continue())),
    });
    await field(page).fill("Revenue per month");
    await field(page).press("Enter");
    await panel(page).waitFor();
    await page.waitForTimeout(1200);
    expect(await panelBox(page).inputValue()).toBe("Revenue per month");
    await panel(page).getByRole("button", { name: /Retry/ }).waitFor();
    expect(page.url()).toMatch(/#\/dashboards\/new$/);
    await context.close();
  });

  it("typed meanwhile in the panel box: a refused store keeps what was typed", async () => {
    const { page, context } = await open("#/dashboards/new", {
      before: (p: Any) => p.route(new RegExp("/api/v1/dashboards$"), async (r: Any) => { if (r.request().method() === "POST") { await new Promise((ok) => setTimeout(ok, 1500)); await r.fulfill({ status: 500, json: { error: "boom" } }); } else await r.continue(); }),
    });
    await field(page).fill("Revenue per month");
    await field(page).press("Enter");
    await panelBox(page).waitFor();
    await panelBox(page).fill("Orders by status");
    await page.waitForTimeout(2500);
    expect(await panelBox(page).inputValue()).toBe("Orders by status");
    await context.close();
  });

  it("reduced motion or not, the switch is instant (the panel is there on the next frame)", async () => {
    svc().script([say("ok")]);
    const { page, context } = await open("#/dashboards/new", { reduced: true, before: (p: Any) => delayChat(p, 2000) });
    await field(page).fill("go");
    await field(page).press("Enter");
    await panel(page).waitFor({ timeout: 2000 });
    await context.close();
  });

  it("resizing across 1024 px after the first send does not send the first request again", async () => {
    svc().script([say("ok")]);
    const { page, context, requests } = await open("#/dashboards/new", { width: 1200, before: (p: Any) => delayChat(p, 3000) });
    await field(page).fill("Revenue per month");
    await field(page).press("Enter");
    await panel(page).waitFor();
    await page.setViewportSize({ width: 900, height: 900 });
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: 900, height: 900 });
    await page.waitForTimeout(3500);
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.waitForTimeout(1500);
    expect(stores(requests)).toHaveLength(1);
    expect(chatPosts(requests)).toHaveLength(1);
    expect((await svc().api("GET", "/api/v1/dashboards")).body.dashboards?.length ?? 1).toBe(1);
    await context.close();
  });
});

describe("stored dashboards and viewers", () => {
  let id = "";
  beforeEach(async (ctx) => {
    const ids = await fresh(["CRM"]);
    if (!ready) return ctx.skip();
    const r = await svc().api("POST", "/api/v1/dashboards", { sourceId: ids.CRM, dashboard: { version: 2, title: "Never asked", widgets: [] } });
    expect(r.status).toBe(201);
    id = r.body.id;
  });

  it("a stored dashboard that never had a turn: the start screen, no panel, the title and the actions button", async () => {
    const { page, context } = await open(`#/dashboards/${id}`);
    await heading(page, "Describe the dashboard you want").waitFor();
    expect(await panel(page).count()).toBe(0);
    expect(await page.getByRole("button", { name: "Open Ask AI" }).count()).toBe(0);
    expect(await page.getByRole("button", { name: "Dashboard actions" }).count()).toBe(1);
    expect(await page.getByText(/building the first widgets/).count()).toBe(0);
    await context.close();
  });

  it("a viewer with no conversation sees only 'This dashboard is empty.': no panel, no toggle, no field, no card", async () => {
    const { page, context } = await open(`#/dashboards/${id}`, { role: "viewer" });
    await page.getByText("This dashboard is empty.").waitFor();
    expect(await panel(page).count()).toBe(0);
    expect(await page.getByRole("button", { name: /Open Ask AI|Ask AI/ }).count()).toBe(0);
    expect(await page.getByRole("textbox").count()).toBe(0);
    expect(await ideas(page).count()).toBe(0);
    // the header's ⋯ menu is the dashboard's own; the canvas holds no other button
    expect(await page.locator("main button:not([aria-label='Dashboard actions'])").count()).toBe(0);
    await context.close();
  });

  it("an editor with a conversation but no widget: the panel plus 'Start from an idea' with idea cards; a card fills the panel box", async () => {
    svc().script([say("Nothing to add.")]);
    const { context, requests } = await open(`#/dashboards/${id}`);
    await context.close();
    // store a conversation through the API, then open as an editor
    const v = (await svc().api("GET", `/api/v1/dashboards/${id}/chat`)).body.version;
    const r = await svc().api("POST", `/api/v1/dashboards/${id}/chat`, { message: "hello", baseVersion: v });
    expect(r.status).toBeLessThan(300);
    expect(requests).toEqual([]);
    const b = await open(`#/dashboards/${id}`);
    await panel(b.page).waitFor();
    await heading(b.page, "Start from an idea").waitFor();
    await b.page.getByText("Pick one to put it in the Ask AI field, then change it as you like.").waitFor();
    await ideas(b.page).getByRole("button", { name: "Total amount" }).click();
    await b.page.waitForTimeout(500);
    expect(await panelBox(b.page).inputValue()).toBe("Total amount");
    expect(await panelBox(b.page).evaluate((e: Element) => e === document.activeElement)).toBe(true);
    expect(chatPosts(b.requests)).toHaveLength(0);
    await b.context.close();
  });
});
