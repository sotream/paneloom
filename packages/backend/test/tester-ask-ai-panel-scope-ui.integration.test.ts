import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of change ask-ai-panel-scope (#867, part 3), written by the tester from the change's chat-panel delta,
 * design.md and docs/api.md only. The backend is the real one with the harness's scripted fake model (delays, no billed call);
 * a model failure is a routed /chat. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-ask-ai-panel-scope-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-ask-ai-panel-scope-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const Q = (o: Any = {}) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const KPI = (id: string, title: string, row = 20) => ({ id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }) });
const W = D.widgets as Any[];
const GLYPH: Record<string, string> = { KpiCard: "hash", LineChart: "chart-line", BarChart: "chart-bar", DataTable: "table-2" };
const later = (reply: Any, delayMs: number) => ({ content: JSON.stringify(reply), delayMs });

let n = 0;
const newDash = async (widgets: Any[] = W) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Scope UI ${++n}`, widgets } });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const curVersion = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body.version as number;
/** A turn sent through the API (as an editor), to give a viewer a thread to read. */
async function apiTurn(id: string, reply: Any, message: string, widgetId?: string, token?: string) {
  s.script([json(reply)]);
  const r = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: await curVersion(id), ...(widgetId ? { widgetId } : {}) }, token ? { token } : {});
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  expect(r.body.status).toBe("ok");
  return r.body;
}

type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { role?: string; width?: number; reduced?: boolean; height?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 }, reducedMotion: opts.reduced ? "reduce" : "no-preference" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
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
      let body: Any = raw;
      try {
        body = JSON.parse(raw ?? "null");
      } catch {
        /* raw */
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const card = (page: Any, title: string) => page.getByRole("group", { name: title, exact: true });
const chip = (page: Any) => panel(page).locator(".pl-chip");
const chatPosts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
const settle = (page: Any, ms = 450) => page.waitForTimeout(ms);
const select = (page: Any, title: string) => page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
async function send(page: Any, text: string) {
  // While the conversation loads the send button is aria-disabled and Enter sends nothing (chat-panel spec, "Message box"): wait until it is ready, then send once.
  await box(page).fill(text);
  await page.waitForFunction(() => {
    const b = document.querySelector(".pl-msgbox button");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  });
  const left = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), { timeout: 10_000 });
  await box(page).press("Enter");
  await left;
}
const cs = (loc: Any, p: string) => loc.evaluate((el: HTMLElement, prop: string) => (getComputedStyle(el) as Any)[prop], p);
const tokenVal = (page: Any, v: string, prop: "color" | "backgroundColor" | "borderTopColor" = "color") =>
  page.evaluate(([name, p]: string[]) => {
    const d = document.createElement("div");
    (d.style as Any)[p!] = `var(${name})`;
    document.body.append(d);
    const c = (getComputedStyle(d) as Any)[p!];
    d.remove();
    return c;
  }, [v, prop]);
const toTop = (page: Any) => page.evaluate(() => { document.querySelectorAll("*").forEach((e) => { if ((e as HTMLElement).scrollTop > 0) (e as HTMLElement).scrollTop = 0; }); window.scrollTo(0, 0); });
const inView = async (loc: Any, h = 900) => {
  const b = await loc.boundingBox();
  return !!b && b.y >= -1 && b.y + b.height <= h + 1;
};
const modelFail = (code = "model_unavailable") => ({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "failed", error: { code, message: "x" }, trace: [] }) });
const failLater = async (page: Any, ms: number) =>
  page.route("**/api/v1/dashboards/*/chat", async (route: Any) => {
    if (route.request().method() !== "POST") return route.continue();
    await new Promise((r) => setTimeout(r, ms));
    await route.fulfill(modelFail()).catch(() => undefined);
  });
const collapse = async (page: Any) => {
  await panel(page).getByRole("button", { name: "Collapse Ask AI" }).click();
  await page.getByRole("button", { name: "Open Ask AI" }).waitFor();
  await settle(page, 700);
};
/** The sheet may close by itself when a message is sent; close it if it did not. */
const closeSheet = async (page: Any) => {
  await page.waitForTimeout(600);
  const close = page.getByRole("button", { name: "Close Ask AI" });
  if (await close.count()) await close.click();
};
const strip = (page: Any) => panel(page).locator(".pl-chat__strip");

describe("ask-ai-panel-scope: the scope chip", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("the chip: type glyph 16 per type, the title, one open button and ×; the placeholder; the card is drawn selected", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    expect(await chip(page).count()).toBe(0);
    for (const w of W) {
      await select(page, w.props.title);
      await chip(page).waitFor();
      expect(await chip(page).count()).toBe(1);
      const svg = chip(page).locator(".pl-chip__open svg").first();
      expect(await svg.getAttribute("class"), w.component).toContain(`lucide-${GLYPH[w.component]}`);
      const b = await svg.boundingBox();
      expect([b.width, b.height]).toEqual([16, 16]);
      expect(((await chip(page).locator(".pl-chip__title").textContent()) ?? "").trim()).toBe(w.props.title);
      expect(await chip(page).getByRole("button").count(), "one open button and one clear button").toBe(2);
      expect(await chip(page).getByRole("button", { name: `Clear selected widget ${w.props.title}` }).count()).toBe(1);
      expect(await box(page).getAttribute("placeholder")).toBe("Describe a change to this widget");
      expect(await card(page, w.props.title).getAttribute("data-selected")).toBe("true");
      // the chip sits above the message box
      expect((await chip(page).boundingBox()).y).toBeLessThan((await box(page).boundingBox()).y);
    }
    await context.close();
  });

  it("hover: the chip's border becomes text-muted", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await select(page, W[0].props.title);
    await chip(page).waitFor();
    await page.mouse.move(5, 5);
    await settle(page, 300);
    const before = await cs(chip(page), "borderTopColor");
    await chip(page).hover();
    await settle(page, 300);
    expect(await cs(chip(page), "borderTopColor")).toBe(await tokenVal(page, "--color-text-muted", "borderTopColor"));
    expect(before).not.toBe(await tokenVal(page, "--color-text-muted", "borderTopColor"));
    await context.close();
  });

  for (const how of ["glyph", "title"] as const)
    for (const reduced of [false, true])
      it(`a click on the ${how} scrolls the canvas to a widget out of view and keeps the selection and the chip${reduced ? " (reduced motion: at once)" : ""}`, async () => {
        const far = KPI("far-kpi", "Far away KPI", 60);
        const d = await newDash([...W, far]);
        const { page, context, requests } = await open(`#/dashboards/${d.id}`, { reduced });
        await select(page, far.props.title);
        await chip(page).waitFor();
        await settle(page, 1200);
        await toTop(page);
        await settle(page, 300);
        expect(await inView(card(page, far.props.title)), "the widget starts out of view").toBe(false);
        const target = how === "glyph" ? chip(page).locator(".pl-chip__open svg").first() : chip(page).locator(".pl-chip__title");
        await target.click();
        await page.waitForTimeout(reduced ? 60 : 900);
        expect(await inView(card(page, far.props.title)), "scrolled into view").toBe(true);
        expect(await card(page, far.props.title).getAttribute("data-selected")).toBe("true");
        expect(await chip(page).count()).toBe(1);
        expect(await chip(page).locator(".pl-chip__title").textContent()).toBe(far.props.title);
        // selection unchanged after the peek time too, and no request was made
        await page.waitForTimeout(1500);
        expect(await card(page, far.props.title).getAttribute("data-selected")).toBe("true");
        expect(await chip(page).count()).toBe(1);
        expect(chatPosts(requests)).toHaveLength(0);
        expect(requests.filter((r) => !r.url.endsWith("/run"))).toHaveLength(0);
        await context.close();
      });

  it("× clears the scope, the card is not selected and the next message has no widgetId", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await select(page, W[0].props.title);
    await chip(page).getByRole("button", { name: /Clear selected widget/ }).click();
    expect(await chip(page).count()).toBe(0);
    await settle(page, 500);
    expect(await card(page, W[0].props.title).getAttribute("data-selected")).toBe("false");
    expect(await page.locator("#pl-inspector").count(), "the inspector closed").toBe(0);
    s.script([json({ outcome: "message", text: "No scope." })]);
    await send(page, "anything");
    await panel(page).getByText("No scope.").waitFor();
    expect(chatPosts(requests)[0]!.body).not.toHaveProperty("widgetId");
    await context.close();
  });

  it("the chip goes with no message when Undo takes the selected widget off the dashboard", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    s.script([json({ outcome: "changes", text: "Added it.", widgets: [...W, KPI("fresh", "Fresh KPI", 10)] })]);
    await send(page, "add a KPI");
    await panel(page).getByText("Added it.").waitFor();
    await select(page, "Fresh KPI");
    await chip(page).waitFor();
    const before = (await panel(page).locator(".pl-msg").count());
    await panel(page).getByRole("button", { name: "Undo", exact: true }).click();
    await chip(page).waitFor({ state: "detached" });
    expect(await card(page, "Fresh KPI").count()).toBe(0);
    expect(await panel(page).locator(".pl-msg").count(), "no message is added").toBe(before);
    expect(await panel(page).getByRole("alert").count()).toBe(0);
    await context.close();
  });

  it("the chip goes with no message when a removal takes the selected widget off the dashboard", async () => {
    const d = await newDash([...W, KPI("gone-kpi", "Gone KPI", 10)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    s.script([json({ outcome: "propose_remove", widgetIds: ["gone-kpi"], text: "This one can go." })]);
    await send(page, "remove the gone one");
    await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).waitFor();
    await select(page, "Gone KPI");
    await chip(page).waitFor();
    const before = await panel(page).locator(".pl-msg").count();
    await panel(page).getByRole("button", { name: "Remove 1 widget", exact: true }).click();
    await chip(page).waitFor({ state: "detached" });
    expect(await card(page, "Gone KPI").count()).toBe(0);
    expect(await panel(page).locator(".pl-msg").count()).toBe(before);
    await context.close();
  });

  it("the chip goes when a version restored from History takes the selected widget off the dashboard", async () => {
    const d = await newDash();
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: [...cur.dashboard.widgets, KPI("late-kpi", "Late KPI", 10)] } });
    expect(put.status).toBe(200);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await select(page, "Late KPI");
    await chip(page).waitFor();
    // the canvas scrolls the selected widget into view after motion-duration-slow + 50 ms; on a slow runner that scroll would move the menu mid-click
    await settle(page, 1000);
    await page.getByRole("button", { name: "Dashboard actions" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("menuitem", { name: "Version history" }).click();
    await page.getByText(/Version history/i).first().waitFor();
    const restore = page.getByRole("button", { name: /Restore/ }).first();
    await restore.waitFor({ timeout: 5000 });
    await restore.click();
    const confirm = page.getByRole("dialog").getByRole("button", { name: /Restore/ });
    if (await confirm.count()) await confirm.last().click();
    await chip(page).waitFor({ state: "detached", timeout: 8000 });
    expect(await card(page, "Late KPI").count()).toBe(0);
    await context.close();
  });

  it("a request already sent keeps its widget when the selection changes or is cleared", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Slow answer." }, 2500)]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await select(page, W[0].props.title);
    await send(page, "about the first");
    await panel(page).getByText("Working on your request").waitFor();
    await select(page, W[1].props.title);
    await chip(page).filter({ hasText: W[1].props.title }).waitFor();
    await chip(page).getByRole("button", { name: /Clear selected widget/ }).click();
    await panel(page).getByText("Slow answer.").waitFor();
    expect(chatPosts(requests)[0]!.body.widgetId).toBe(W[0].id);
    const user = panel(page).locator(".pl-msg--user").first();
    expect(await user.textContent()).toContain(W[0].props.title);
    expect(await user.textContent()).not.toContain(W[1].props.title);
    await context.close();
  });

  it("adding a widget while one is selected: the model's text and no extra button", async () => {
    const d = await newDash();
    s.script([json({ outcome: "message", text: "I can only change the selected widget here." })]); // a refusal: shown as the fixed sentence of remove-widget
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await select(page, W[0].props.title);
    await send(page, "add a new chart of revenue");
    await panel(page).getByText("I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit.", { exact: true }).waitFor();
    const assistant = panel(page).locator(".pl-msg--assistant").last();
    expect(await assistant.getByRole("button").count()).toBe(0);
    expect(await panel(page).locator(".pl-turn").last().getByRole("button").count()).toBe(0);
    await context.close();
  });
});

describe("ask-ai-panel-scope: the bubble", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  const caption = (page: Any, text: string) => panel(page).locator(".pl-msg--user").filter({ hasText: text }).locator(".pl-msg__caption");
  const flat = async (loc: Any) => (((await loc.innerText()) ?? "") as string).replace(/\s+/g, " ").trim();

  it("own scoped message: one caption line, 12 px glyph and the title in caption / text-subtle, no name, no separator; text below", async () => {
    const d = await newDash();
    const w = W[2];
    s.script([json({ outcome: "message", text: "ok" })]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await select(page, w.props.title);
    await send(page, "Use the average");
    await panel(page).getByText("ok", { exact: true }).waitFor();
    const cap = caption(page, "Use the average");
    expect(await cap.count()).toBe(1);
    expect(await flat(cap)).toBe(w.props.title);
    expect(await flat(cap)).not.toContain("·");
    const svg = cap.locator("svg");
    expect(await svg.count()).toBe(1);
    expect(await svg.getAttribute("class")).toContain("lucide-chart-bar");
    const b = await svg.boundingBox();
    expect([b.width, b.height]).toEqual([12, 12]);
    expect(await cap.evaluate((e: Element) => e.classList.contains("pl-t-caption"))).toBe(true);
    expect(await cs(cap.locator(".pl-msg__widget"), "color")).toBe(await tokenVal(page, "--color-text-subtle"));
    // above the text
    const text = panel(page).locator(".pl-msg--user").filter({ hasText: "Use the average" });
    expect((await cap.boundingBox()).y).toBeLessThan((await text.boundingBox()).y + (await text.boundingBox()).height);
    expect(((await text.textContent()) ?? "").endsWith("Use the average")).toBe(true);
    // a reload reads it from the server
    await page.reload();
    await panel(page).getByText("Use the average").waitFor();
    expect(await flat(caption(page, "Use the average"))).toBe(w.props.title);
    await context.close();
  });

  it("own message with no widget: no caption line", async () => {
    const d = await newDash();
    await apiTurn(d.id, { outcome: "message", text: "plain" }, "no scope here");
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await panel(page).getByText("no scope here").waitFor();
    expect(await panel(page).locator(".pl-msg--user .pl-msg__caption").count()).toBe(0);
    await context.close();
  });

  it("another person's message: 'Name · glyph title' as one caption line (name from an access token, own messages excepted)", async () => {
    const d = await newDash();
    const t = await s.api("POST", "/api/v1/tokens", { name: "Olena", role: "editor" });
    const g = await s.api("POST", "/api/v1/tokens", { name: "Grafana sync", role: "editor" });
    await apiTurn(d.id, { outcome: "message", text: "a1" }, "from Olena scoped", W[1].id, t.body.token);
    await apiTurn(d.id, { outcome: "message", text: "a2" }, "from Olena plain", undefined, t.body.token);
    await apiTurn(d.id, { outcome: "message", text: "a3" }, "from Grafana scoped", W[0].id, g.body.token);
    await apiTurn(d.id, { outcome: "message", text: "a4" }, "from me scoped", W[3].id);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await panel(page).getByText("from me scoped").waitFor();
    for (const [text, want] of [
      ["from Olena scoped", `Olena · ${W[1].props.title}`],
      ["from Olena plain", "Olena"],
      ["from Grafana scoped", `Grafana sync · ${W[0].props.title}`],
      ["from me scoped", W[3].props.title],
    ] as const) {
      const cap = caption(page, text);
      expect(await cap.count(), text).toBe(1);
      expect(await flat(cap), text).toBe(want);
      expect(await cap.evaluate((e: Element) => e.classList.contains("pl-t-caption")), text).toBe(true);
    }
    // the person's own message is not named, and there is no separate author line anywhere
    const o = caption(page, "from Olena scoped");
    expect(await o.locator("svg").count()).toBe(1);
    expect(await cs(o, "color")).toBe(await tokenVal(page, "--color-text-subtle"));
    expect(await panel(page).locator(".pl-msg--user").filter({ hasText: "from Olena scoped" }).locator(".pl-msg__caption, .pl-msg__author, .pl-msg__name").count()).toBe(1);
    expect(await panel(page).locator(".pl-msg--user").filter({ hasText: "from Olena plain" }).locator("svg").count()).toBe(0);
    await context.close();
  });

  it("a removed widget keeps its line (from the version sent on); with no version to read there is only the text", async () => {
    const extra = KPI("short-lived", "Short lived KPI", 10);
    const d = await newDash([...W, extra]);
    await apiTurn(d.id, { outcome: "message", text: "seen" }, "about the short one", extra.id);
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: W } });
    expect(put.status).toBe(200);
    let { page, context } = await open(`#/dashboards/${d.id}`);
    await panel(page).getByText("about the short one").waitFor();
    expect(await flat(caption(page, "about the short one"))).toBe(extra.props.title);
    await context.close();
    await withClient((c) => c.query("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [d.id, d.version]));
    ({ page, context } = await open(`#/dashboards/${d.id}`));
    await panel(page).getByText("about the short one").waitFor();
    expect(await panel(page).locator(".pl-msg--user .pl-msg__caption").count()).toBe(0);
    await context.close();
  });
});

describe("ask-ai-panel-scope: the marks on the collapsed strip and the sheet button", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  const dotsOf = (loc: Any) =>
    loc.locator("i").evaluateAll((els: Element[]) => els.map((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x, bg: c.backgroundColor, animated: e.getAnimations().length > 0, anim: c.animationName }; }));
  const corner = (r: Any, b: Any) => ({ right: r.x + r.width / 2 > b.x + b.width / 2, top: r.y + r.height / 2 < b.y + b.height / 2 });

  it("collapsed and working: three 4 px accent-fill dots, 2 px apart, fading in turn, on a surface-default plate (radius 5, padding 3) at the button's top right", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Late." }, 3500)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "work");
    await panel(page).getByText("Working on your request").waitFor();
    await collapse(page);
    const plate = strip(page).locator(".pl-chat__working");
    await plate.waitFor();
    expect(await plate.getAttribute("role")).toBe("img");
    const dots = await dotsOf(plate);
    expect(dots).toHaveLength(3);
    const accent = await tokenVal(page, "--color-accent-fill", "backgroundColor");
    for (const x of dots) {
      expect([x.w, x.h]).toEqual([4, 4]);
      expect(x.bg).toBe(accent);
      expect(x.animated || x.anim !== "none").toBe(true);
    }
    expect(dots[1]!.x - (dots[0]!.x + 4)).toBeCloseTo(2, 0);
    expect(dots[2]!.x - (dots[1]!.x + 4)).toBeCloseTo(2, 0);
    expect(await cs(plate, "backgroundColor")).toBe(await tokenVal(page, "--color-surface-default", "backgroundColor"));
    expect(parseFloat(await cs(plate, "borderTopLeftRadius"))).toBe(5);
    for (const side of ["Top", "Right", "Bottom", "Left"]) expect(parseFloat(await cs(plate, `padding${side}`)), side).toBe(3);
    const pb = await plate.boundingBox();
    const bb = await page.getByRole("button", { name: "Open Ask AI" }).boundingBox();
    expect(corner(pb, bb)).toEqual({ right: true, top: true });
    // the strip's other states are absent
    expect(await strip(page).locator(".pl-chat__unread").count()).toBe(0);
    await context.close();
  });

  it("reduced motion: the three dots are drawn and do not animate", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Late." }, 3000)]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { reduced: true });
    await send(page, "work");
    await panel(page).getByText("Working on your request").waitFor();
    await collapse(page);
    const dots = await dotsOf(strip(page).locator(".pl-chat__working"));
    expect(dots).toHaveLength(3);
    for (const x of dots) {
      expect([x.w, x.h]).toEqual([4, 4]);
      expect(x.animated).toBe(false);
    }
    await context.close();
  });

  it("an answer while collapsed: working goes, one still 8 px accent-fill dot in the same corner; it goes when the panel is opened", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Late." }, 2500)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "work");
    await panel(page).getByText("Working on your request").waitFor();
    await collapse(page);
    const plate = strip(page).locator(".pl-chat__working");
    await plate.waitFor();
    const pb = await plate.boundingBox();
    const dot = strip(page).locator(".pl-chat__unread");
    await dot.waitFor({ timeout: 8000 });
    expect(await plate.count()).toBe(0);
    expect(await strip(page).locator(".pl-dots").count()).toBe(0);
    expect(await dot.locator("i").count()).toBe(0);
    const b = await dot.boundingBox();
    expect([b.width, b.height]).toEqual([8, 8]);
    expect(await cs(dot, "backgroundColor")).toBe(await tokenVal(page, "--color-accent-fill", "backgroundColor"));
    expect(await dot.evaluate((e: Element) => e.getAnimations().length)).toBe(0);
    const bb = await page.getByRole("button", { name: "Open Ask AI" }).boundingBox();
    expect(corner(b, bb)).toEqual({ right: true, top: true });
    // the same corner as the plate was in
    expect(Math.abs(b.x + b.width / 2 - (pb.x + pb.width / 2))).toBeLessThan(8);
    expect(Math.abs(b.y + b.height / 2 - (pb.y + pb.height / 2))).toBeLessThan(8);
    await page.getByRole("button", { name: "Open Ask AI" }).click();
    await settle(page, 700);
    expect(await page.locator(".pl-chat__unread").count()).toBe(0);
    await collapse(page);
    expect(await strip(page).locator(".pl-chat__unread").count(), "the dot does not come back").toBe(0);
    await context.close();
  });

  it("an error while collapsed sets the unread dot (still, one 8 px dot), and it goes when the panel is opened", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await failLater(page, 2000);
    await send(page, "will fail");
    await panel(page).getByText("Working on your request").waitFor();
    await collapse(page);
    await strip(page).locator(".pl-chat__unread").waitFor({ timeout: 8000 });
    expect(await strip(page).locator(".pl-chat__working").count()).toBe(0);
    const b = await strip(page).locator(".pl-chat__unread").boundingBox();
    expect([b.width, b.height]).toEqual([8, 8]);
    await page.getByRole("button", { name: "Open Ask AI" }).click();
    await settle(page, 700);
    expect(await page.locator(".pl-chat__unread").count()).toBe(0);
    await panel(page).getByRole("button", { name: "Retry" }).waitFor();
    await context.close();
  });

  it("Stop (then collapse) shows no unread dot, nor when the stopped answer would have arrived", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Never shown." }, 2500)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "work then stop");
    await panel(page).getByRole("button", { name: "Stop" }).click();
    await collapse(page);
    expect(await strip(page).locator(".pl-chat__working").count()).toBe(0);
    await page.waitForTimeout(3500);
    expect(await strip(page).locator(".pl-chat__unread").count()).toBe(0);
    expect(await strip(page).locator(".pl-chat__working").count()).toBe(0);
    await context.close();
  });

  it("an error while collapsed after Stop on another request: only the failed request sets the dot", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Never shown." }, 1500)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "stop me");
    await panel(page).getByRole("button", { name: "Stop" }).click();
    await page.waitForTimeout(300);
    await failLater(page, 1500);
    await send(page, "fail me");
    await panel(page).getByText("Working on your request").waitFor();
    await collapse(page);
    await strip(page).locator(".pl-chat__unread").waitFor({ timeout: 8000 });
    await context.close();
  });

  it("under 1024 px the sheet button 'Ask AI' shows the same marks: working dots on a plate, then the unread dot after an answer, gone when the sheet opens; Stop in the sheet leaves none", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Late." }, 2500)]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { width: 900, height: 800 });
    const openBtn = page.locator("button.chat-open");
    await openBtn.click();
    await send(page, "work");
    await closeSheet(page);
    await openBtn.waitFor();
    const mark = openBtn.locator("[role=img]").first();
    await mark.waitFor();
    const dots = await dotsOf(mark);
    expect(dots).toHaveLength(3);
    for (const x of dots) expect([x.w, x.h]).toEqual([4, 4]);
    const plate = (await mark.evaluate((e: Element) => e.classList.contains("pl-chat__working"))) ? mark : mark.locator("xpath=ancestor-or-self::*[contains(@class,'chat-open__')][1]");
    expect(await cs(plate, "backgroundColor")).toBe(await tokenVal(page, "--color-surface-default", "backgroundColor"));
    expect(parseFloat(await cs(plate, "borderTopLeftRadius"))).toBe(5);
    expect(parseFloat(await cs(plate, "paddingTop"))).toBe(3);
    const bb = await openBtn.boundingBox();
    const dot = openBtn.locator(".pl-chat__unread");
    await dot.waitFor({ timeout: 8000 });
    expect(await openBtn.locator(".pl-dots").count()).toBe(0);
    const b = await dot.boundingBox();
    expect([b.width, b.height]).toEqual([8, 8]);
    expect(corner(b, bb).right).toBe(true); // the spec names no corner for the sheet button; the two marks must share a place
    await openBtn.click();
    await page.getByRole("button", { name: "Close Ask AI" }).waitFor();
    await page.getByRole("button", { name: "Close Ask AI" }).click();
    await openBtn.waitFor();
    expect(await openBtn.locator(".pl-chat__unread").count()).toBe(0);
    // Stop in the sheet, close it: no dot
    s.script([later({ outcome: "message", text: "Never." }, 2500)]);
    await openBtn.click();
    await send(page, "work again");
    await page.getByRole("button", { name: "Stop" }).click({ timeout: 3000 }).catch(async () => {
      // the sheet left on send: open it again and press Stop there
      await openBtn.click();
      await page.getByRole("button", { name: "Stop" }).click();
    });
    await closeSheet(page);
    await openBtn.waitFor();
    await page.waitForTimeout(3500);
    expect(await openBtn.locator(".pl-chat__unread").count()).toBe(0);
    expect(await openBtn.locator(".pl-dots").count()).toBe(0);
    await context.close();
  });

  // design.md: "the same two marks show" and the unread corner: the working plate and the unread dot should share a place on the sheet button
  it("under 1024 px the working plate and the unread dot share a place on the sheet button", async () => {
    const d = await newDash();
    s.script([later({ outcome: "message", text: "Late." }, 2500)]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { width: 900, height: 800 });
    const openBtn = page.locator("button.chat-open");
    await openBtn.click();
    await send(page, "work");
    await closeSheet(page);
    const plate = openBtn.locator(".pl-chat__working, [role=img]").first();
    await plate.waitFor();
    const pbox = await plate.boundingBox();
    const bbox = await openBtn.boundingBox();
    const dot = openBtn.locator(".pl-chat__unread");
    await dot.waitFor({ timeout: 8000 });
    const b = await dot.boundingBox();
    await context.close();
    expect(Math.abs(b.x + b.width - (pbox.x + pbox.width)), `right edges (plate ${JSON.stringify(pbox)}, dot ${JSON.stringify(b)}, button ${JSON.stringify(bbox)})`).toBeLessThan(8);
    expect(Math.abs(b.y + b.height / 2 - (pbox.y + pbox.height / 2)), "centres, y").toBeLessThan(8);
  });

  it("under 1024 px an error while the sheet is closed sets the unread dot; reduced motion keeps the sheet's working dots still", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { width: 900, height: 800, reduced: true });
    await failLater(page, 2500);
    const openBtn = page.locator("button.chat-open");
    await openBtn.click();
    await send(page, "will fail");
    await closeSheet(page);
    await openBtn.waitFor();
    for (const x of await dotsOf(openBtn)) expect(x.animated).toBe(false);
    await openBtn.locator(".pl-chat__unread").waitFor({ timeout: 8000 });
    await context.close();
  });
});

describe("ask-ai-panel-scope: view only", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  const noActions = async (page: Any) => {
    for (const name of [/^Undo$/, /^Remove \d+ widgets?$/, /^Retry$/, /^Send again$/, /^Apply/])
      expect(await panel(page).getByRole("button", { name }).count(), String(name)).toBe(0);
    expect(await box(page).count()).toBe(0);
    expect(await chip(page).count()).toBe(0);
  };
  const line = "You can view this conversation but can’t send messages.";

  it("a latest answer with changes: the line replaces the field; rows hover, peek and scroll; Version N opens History; no Undo, no chip", async () => {
    const far = KPI("far-new", "Far new KPI", 60);
    const d = await newDash();
    await apiTurn(d.id, { outcome: "changes", text: "Added a far KPI.", widgets: [...W, far] }, "add a far one");
    const { page, context, requests } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await panel(page).getByText(line).waitFor();
    await panel(page).getByText("Added a far KPI.").waitFor();
    await noActions(page);
    await toTop(page);
    await settle(page, 300);
    const w = card(page, far.props.title);
    expect(await inView(w)).toBe(false);
    const rowBtn = panel(page).locator("ul[aria-label='Changes'] > li").filter({ hasText: far.props.title }).getByRole("button").first();
    await rowBtn.hover();
    await settle(page, 300);
    await rowBtn.click();
    await settle(page, 900);
    expect(await inView(w), "the row scrolls the canvas").toBe(true);
    expect(await w.getAttribute("data-selected")).toBe("false");
    expect(await chip(page).count()).toBe(0);
    await panel(page).getByRole("button", { name: `Version ${d.version + 1}`, exact: true }).click();
    await page.getByText(/Version history/i).first().waitFor({ timeout: 5000 });
    expect(requests.filter((r) => !r.url.endsWith("/run"))).toHaveLength(0);
    await context.close();
  });

  it("a removal proposal: the rows show, no 'Remove N widgets' button", async () => {
    const d = await newDash();
    await apiTurn(d.id, { outcome: "propose_remove", widgetIds: [W[0].id, W[1].id], text: "These two can go." }, "remove two");
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await panel(page).locator("ul[aria-label='Changes'] > li").first().waitFor();
    await panel(page).getByText(line).waitFor();
    expect(await panel(page).locator("ul[aria-label='Changes'] > li").count()).toBeGreaterThanOrEqual(2);
    await noActions(page);
    await context.close();
  });

  it("a question with options: the question shows, no option buttons", async () => {
    const d = await newDash();
    await apiTurn(d.id, { clarification: { question: "Which stage did you mean?", options: ["won", "lost"] } }, "show stage");
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await panel(page).getByText("Which stage did you mean?").waitFor();
    await panel(page).getByText(line).waitFor();
    expect(await panel(page).getByRole("button", { name: "won", exact: true }).count()).toBe(0);
    expect(await panel(page).getByRole("button", { name: "lost", exact: true }).count()).toBe(0);
    await noActions(page);
    await context.close();
  });

  it("a viewer selecting a widget gets no chip; scoped messages of others still show their widget line", async () => {
    const d = await newDash();
    await apiTurn(d.id, { outcome: "message", text: "fine" }, "scoped by editor", W[1].id);
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await panel(page).getByText("scoped by editor").waitFor();
    expect(((await panel(page).locator(".pl-msg--user .pl-msg__caption").first().textContent()) ?? "").trim()).toBe(W[1].props.title);
    const showQuery = page.getByRole("button", { name: `Show query for ${W[0].props.title}`, exact: true });
    if (await showQuery.count()) await showQuery.click();
    await settle(page, 400);
    expect(await chip(page).count()).toBe(0);
    expect(await box(page).count()).toBe(0);
    await context.close();
  });
});
