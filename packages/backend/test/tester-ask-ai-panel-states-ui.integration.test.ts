import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createFixtures,
  D,
  json,
  SRC_URL,
  startService,
  TOKEN,
  type Service,
} from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of change ask-ai-panel-states (#867), written by the tester from the change's chat-panel spec and
 * design.md only. The backend is the real one with the harness's scripted fake model (delays, no billed call); failures that
 * the fake cannot produce are answered by a routed /chat. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-ask-ai-panel-states-ui: skipped, packages/frontend/dist is not built",
    );
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-ask-ai-panel-states-ui: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", {
    name: "CRM",
    key: "crm",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  sourceId = src.body.id;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

let n = 0;
// the replies go to the requests of the latest dashboard only (its title is in the prompt): a request of the test before that reaches the fake late, under load, must not take them
const script = (replies: Any[]) => s.script(replies, `#${n}#`);
const newDash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId,
    dashboard: { ...D, title: `States #${++n}#` },
  });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const KPI = (id: string, title: string) => ({
  id,
  component: "KpiCard",
  props: { title },
  confidence: 0.9,
  layout: { col: 0, row: 20, w: 3, h: 2 },
  query: {
    source: "crm",
    table: "leads",
    measures: [{ agg: "count", alias: "n" }],
    dimensions: [],
    filters: [],
    orderBy: [],
    limit: 1,
  },
});
const later = (reply: Any, delayMs: number) => ({ content: JSON.stringify(reply), delayMs });

type Req = { method: string; url: string; body: Any };
async function open(
  hash: string,
  opts: {
    role?: string;
    provider?: string;
    clock?: boolean;
    reduced?: boolean;
    dark?: boolean;
  } = {},
) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: opts.reduced ? "reduce" : "no-preference",
    colorScheme: opts.dark ? "dark" : "light",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  if (opts.provider)
    await page.route("**/api/v1/settings", async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      body.model = { ...(body.model ?? {}), provider: opts.provider };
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
  if (opts.clock) await page.clock.install();
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const stopBtn = (page: Any) => panel(page).getByRole("button", { name: "Stop" });
const retryBtn = (page: Any) => panel(page).getByRole("button", { name: "Retry" });
const working = (page: Any) => panel(page).getByText("Working on your request");
const chatPosts = (reqs: Req[]) =>
  reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
async function send(page: Any, text: string) {
  // While the conversation loads the send button is aria-disabled and Enter sends nothing (chat-panel spec, "Message box"): wait until it is ready, then send once.
  await box(page).fill(text);
  await page.waitForFunction(() => {
    const b = document.querySelector(".pl-msgbox button");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  });
  const left = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), {
    timeout: 10_000,
  });
  await box(page).press("Enter");
  await left;
}
const style = (loc: Any) =>
  loc.evaluate((e: Element) => {
    const c = getComputedStyle(e);
    return {
      color: c.color,
      fontSize: c.fontSize,
      lineHeight: c.lineHeight,
      bg: c.backgroundColor,
      width: c.width,
      height: c.height,
    };
  });
async function token(page: Any, name: string) {
  return page.evaluate((n: string) => {
    const p = document.createElement("div");
    document.body.appendChild(p);
    p.style.color = `var(--${n})`;
    const c = getComputedStyle(p).color;
    p.remove();
    return c;
  }, name);
}
// HTTP errors are `{ error: "<code>" }` (docs/api.md); a model failure is `200 { status: "failed", error: { code, message }, trace }`
const chatError = (status: number, code: string, message = "x") => ({
  status,
  contentType: "application/json",
  body: JSON.stringify({ error: code, message }),
});
const modelFail = (code: string) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify({ status: "failed", error: { code, message: "x" }, trace: [] }),
});
async function failWith(page: Any, reply: Any) {
  // POST only: the panel's GET of the conversation uses the same URL and may still be in flight (a fulfilled GET without `messages` blanks the page)
  await page.route("**/api/v1/dashboards/*/chat", (route: Any) => {
    if (route.request().method() !== "POST") return route.fallback();
    return reply === "abort" ? route.abort("connectionreset") : route.fulfill(reply);
  });
}

describe("ask-ai-panel-states", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("the working line: three dots, 'Working on your request' in label and text-muted, no counter at first, no steps", async () => {
    const d = await newDash();
    script([later({ outcome: "message", text: "Done." }, 3000)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "hello");
    await working(page).waitFor();
    const line = panel(page).locator(".pl-working__line");
    expect(await line.count()).toBe(1);
    const w = await style(working(page));
    expect(w.fontSize).toBe("12px");
    expect(Math.round(parseFloat(w.lineHeight))).toBe(16);
    expect(w.color).toBe(await token(page, "color-text-muted"));
    const dots = await line.locator("i").evaluateAll((els: Element[]) =>
      els.map((e) => {
        const c = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return { w: r.width, h: r.height, bg: c.backgroundColor, x: r.x, anim: c.animationName };
      }),
    );
    expect(dots).toHaveLength(3);
    for (const x of dots) {
      expect([x.w, x.h]).toEqual([4, 4]);
      expect(x.bg).toBe(await token(page, "color-accent-fill"));
      expect(x.anim).not.toBe("none");
    }
    expect(dots[1]!.x - (dots[0]!.x + 4)).toBeCloseTo(2, 0);
    expect(dots[2]!.x - (dots[1]!.x + 4)).toBeCloseTo(2, 0);
    expect((await line.textContent()) ?? "").not.toMatch(/\d+ s/);
    expect(await panel(page).getByText("Read your request").count()).toBe(0);
    expect(await panel(page).locator("ol, ul").count()).toBe(0);
    await context.close();
  });

  it("reduced motion: the three dots are drawn and do not animate", async () => {
    const d = await newDash();
    script([later({ outcome: "message", text: "Done." }, 2500)]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { reduced: true });
    await send(page, "hello");
    await working(page).waitFor();
    const dots = await panel(page)
      .locator(".pl-working__line i")
      .evaluateAll((els: Element[]) =>
        els.map((e) => ({
          anim: getComputedStyle(e).animationName,
          w: e.getBoundingClientRect().width,
        })),
      );
    expect(dots).toHaveLength(3);
    for (const x of dots) {
      expect(x.w).toBe(4);
      expect(x.anim).toBe("none");
    }
    await context.close();
  });

  it("the counter: none before 5 s, '· 5 s' from 5 s in text-subtle and aria-hidden, '· 1 min 5 s' from a minute", async () => {
    const d = await newDash();
    script([later({ outcome: "message", text: "Done." }, 20_000)]);
    const { page, context } = await open(`#/dashboards/${d.id}`, { clock: true });
    await send(page, "slow one");
    await working(page).waitFor();
    const line = panel(page).locator(".pl-working__line");
    await page.clock.runFor(3500);
    expect(await line.textContent()).not.toMatch(/\d s/);
    await page.clock.runFor(1500); // 5.0 s
    await page.waitForTimeout(100);
    expect((await line.textContent())?.replace(/\s+/g, " ")).toMatch(
      /Working on your request\s*· 5 s$/,
    );
    const count = panel(page).getByText(/^· \d+ s$/);
    expect(await count.getAttribute("aria-hidden")).toBe("true");
    expect((await style(count)).color).toBe(await token(page, "color-text-subtle"));
    expect((await style(count)).fontSize).toBe("12px");
    expect((await style(working(page))).color).toBe(await token(page, "color-text-muted"));
    await page.clock.runFor(7000);
    await page.waitForTimeout(100);
    expect((await line.textContent())?.replace(/\s+/g, " ")).toMatch(/· 12 s$/);
    await page.clock.runFor(53_000);
    await page.waitForTimeout(100);
    expect((await line.textContent())?.replace(/\s+/g, " ")).toMatch(/· 1 min 5 s$/);
    await context.close();
  });

  it("the local model line: only with provider ollama, only from about 10 s, caption and text-subtle", async () => {
    const d = await newDash();
    script([later({ outcome: "message", text: "Done." }, 30_000)]);
    const local = await open(`#/dashboards/${d.id}`, { clock: true, provider: "ollama" });
    await send(local.page, "slow one");
    await working(local.page).waitFor();
    const text = local.page.getByText("Using a free local model, so answers can take a while.");
    await local.page.clock.runFor(8000);
    expect(await text.count(), "not before 10 s").toBe(0);
    await local.page.clock.runFor(3000);
    await text.waitFor({ timeout: 3000 });
    const st = await style(text);
    expect(st.color).toBe(await token(local.page, "color-text-subtle"));
    expect(st.fontSize).not.toBe("14px"); // caption, smaller than body
    const body = await style(local.page.locator(".pl-msg--user .pl-msg__text"));
    expect(parseFloat(st.fontSize)).toBeLessThan(parseFloat(body.fontSize));
    await local.context.close();

    script([later({ outcome: "message", text: "Done." }, 30_000)]);
    const api = await open(`#/dashboards/${d.id}`, { clock: true, provider: "anthropic" });
    await send(api.page, "slow one");
    await working(api.page).waitFor();
    await api.page.clock.runFor(31_000);
    await api.page.waitForTimeout(200);
    expect(await api.page.getByText("Using a free local model").count()).toBe(0);
    await api.context.close();
  });

  it("Stop: aria-label and tooltip, the 8 px square, shown with an empty field; Enter does nothing, Shift+Enter adds a line; the field is one draft", async () => {
    const d = await newDash();
    script([later({ outcome: "message", text: "Done." }, 3000)]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await send(page, "revenue by plan");
    await stopBtn(page).waitFor();
    expect(await box(page).inputValue(), "the field is cleared on send").toBe("");
    expect(await stopBtn(page).getAttribute("aria-label")).toBe("Stop"); // shown with an empty field
    await stopBtn(page).hover();
    await page
      .getByRole("tooltip")
      .filter({ hasText: "Stop" })
      .waitFor({ timeout: 3000 })
      .catch(async () =>
        page.getByText("Stop", { exact: true }).first().waitFor({ timeout: 3000 }),
      );
    // the square is the one visible 8 x 8 box inside the button, whatever element draws it (svg, span, i)
    const sq = await stopBtn(page).evaluate((btn: Element) => {
      const hits = [btn, ...btn.querySelectorAll("*")]
        .map((e) => ({ e, r: e.getBoundingClientRect() }))
        .filter(
          (x) =>
            (x.e !== btn && Math.abs(x.r.width - 8) < 0.6 && Math.abs(x.r.height - 8) < 0.6) ||
            false,
        );
      const el = hits.at(-1)?.e;
      if (!el) return null;
      const c = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const paint =
        el.tagName.toLowerCase() === "svg"
          ? c.color
          : c.backgroundColor !== "rgba(0, 0, 0, 0)"
            ? c.backgroundColor
            : c.color;
      const rx = el.querySelector("rect")?.getAttribute("rx") ?? null;
      return {
        w: r.width,
        h: r.height,
        color: paint,
        radius: parseFloat(c.borderTopLeftRadius) || 0,
        rx,
        count: hits.length,
      };
    });
    expect(sq, "an 8 x 8 square inside the Stop button").not.toBeNull();
    expect(
      sq!.radius > 0 ? sq!.radius : Number(sq!.rx ?? 0) / 3,
      "radius about 1.5",
    ).toBeGreaterThan(1);
    expect([Math.round(sq!.w), Math.round(sq!.h)]).toEqual([8, 8]);
    expect(sq!.color).toBe(await token(page, "color-icon-default"));
    expect((await style(stopBtn(page))).bg).toBe(
      await token(page, "color-surface-action-soft-hover"),
    );
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    expect((await style(stopBtn(page))).bg).toBe(await token(page, "color-surface-action-soft"));
    await box(page).fill("also by month");
    await box(page).press("Enter");
    await box(page).press("Shift+Enter");
    await box(page).type("and plan");
    expect(await box(page).inputValue()).toBe("also by month\nand plan");
    expect(chatPosts(requests)).toHaveLength(1);
    await context.close();
  });

  it("Stop aborts the request: nothing is stored, 'Stopped. Nothing changed.' with Retry, the request is back in the field with the cursor at its end", async () => {
    const d = await newDash();
    script([
      later(
        { outcome: "changes", text: "Added.", widgets: [KPI("stopped-kpi", "Stopped KPI")] },
        2500,
      ),
    ]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await send(page, "revenue by plan");
    await stopBtn(page).click();
    const stopped = panel(page).getByText("Stopped. Nothing changed.");
    await stopped.waitFor();
    expect(await working(page).count()).toBe(0);
    expect(await panel(page).locator(".pl-msg--user", { hasText: "revenue by plan" }).count()).toBe(
      1,
    );
    const st = await style(stopped);
    expect(st.color).toBe(await token(page, "color-text-muted"));
    expect(st.fontSize).toBe(
      (await style(panel(page).locator(".pl-msg--user .pl-msg__text"))).fontSize,
    );
    expect(await panel(page).locator(".lucide-circle-alert").count(), "no icon").toBe(0);
    const retry = retryBtn(page);
    expect(await retry.count()).toBe(1);
    expect(await retry.locator("svg.lucide-rotate-ccw").count()).toBe(1);
    expect(await box(page).inputValue()).toBe("revenue by plan");
    const cursor = await box(page).evaluate((e: HTMLTextAreaElement) => [
      e.selectionStart,
      e.selectionEnd,
      e.value.length,
    ]);
    expect(cursor).toEqual([15, 15, 15]);
    await page.waitForTimeout(3500); // past the model's delay: the server had been told to stop
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    expect(cur.version, "no version stored").toBe(d.version);
    expect(JSON.stringify(cur.dashboard.widgets)).not.toContain("stopped-kpi");
    expect(chatPosts(requests)).toHaveLength(1);
    await context.close();
  });

  it("Stop with text typed meanwhile: the field keeps it", async () => {
    const d = await newDash();
    script([later({ outcome: "message", text: "Done." }, 3000)]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "revenue by plan");
    await stopBtn(page).waitFor();
    await box(page).fill("and by month");
    await stopBtn(page).click();
    await panel(page).getByText("Stopped. Nothing changed.").waitFor();
    expect(await box(page).inputValue()).toBe("and by month");
    await context.close();
  });

  it("Retry after Stop sends the bubble's request even when the field was edited; the field stays as it is", async () => {
    const d = await newDash();
    script([
      later({ outcome: "message", text: "Done." }, 3000),
      later({ outcome: "message", text: "Second answer." }, 1500),
    ]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await send(page, "revenue by plan");
    await stopBtn(page).click();
    await retryBtn(page).waitFor();
    await box(page).fill("revenue by month");
    await retryBtn(page).click();
    await working(page).waitFor();
    expect(chatPosts(requests)).toHaveLength(2);
    expect(chatPosts(requests)[1]!.body.message).toBe("revenue by plan");
    expect(await box(page).inputValue()).toBe("revenue by month");
    await context.close();
  });

  it("Retry when the field still holds the request: sent from the bubble and the field is cleared", async () => {
    const d = await newDash();
    script([
      later({ outcome: "message", text: "Done." }, 3000),
      later({ outcome: "message", text: "Second answer." }, 1500),
    ]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await send(page, "revenue by plan");
    await stopBtn(page).click();
    await retryBtn(page).waitFor();
    expect(await box(page).inputValue()).toBe("revenue by plan");
    await retryBtn(page).click();
    await working(page).waitFor();
    expect(chatPosts(requests)[1]!.body.message).toBe("revenue by plan");
    expect(await box(page).inputValue()).toBe("");
    await context.close();
  });

  it("Undo is disabled with the tooltip 'Wait for the answer' while the AI works", async () => {
    const d = await newDash();
    script([
      json({ outcome: "changes", text: "Added a count.", widgets: [KPI("undo-kpi", "Undo KPI")] }),
      later({ outcome: "message", text: "Later." }, 3000),
    ]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "add a count");
    await panel(page).getByText("Added a count.").waitFor();
    const undo = panel(page).getByRole("button", { name: "Undo", exact: true }); // exact: the row "Undo KPI" is a button too
    await undo.waitFor();
    expect(await undo.isDisabled(), "enabled when idle").toBe(false);
    await send(page, "something slow");
    await working(page).waitFor();
    const disabled =
      (await undo.isDisabled()) || (await undo.getAttribute("aria-disabled")) === "true";
    expect(disabled).toBe(true);
    await undo.hover({ force: true });
    await page.getByText("Wait for the answer").first().waitFor({ timeout: 3000 });
    await context.close();
  });

  const retryCases: [string, Any, boolean][] = [
    ["provider_unreachable", modelFail("provider_unreachable"), true],
    ["provider_timeout", modelFail("provider_timeout"), true],
    ["a network failure", "abort", true],
    ["a server error", chatError(500, "internal", "boom"), true],
    ["source_unreachable", chatError(502, "source_unreachable"), true],
    ["answer_cut_off", modelFail("answer_cut_off"), false],
    ["widget_not_found", chatError(404, "widget_not_found"), false],
    ["remote_not_allowed", modelFail("remote_not_allowed"), false],
    ["column_hidden", chatError(422, "column_hidden"), false],
    ["query_rejected", chatError(422, "query_rejected"), false],
    ["query_too_expensive", chatError(422, "query_too_expensive"), false],
  ];
  for (const [name, reply, retry] of retryCases)
    it(`failure ${name}: red circle-alert, message in body and text-default, the bubble stays, request back in the field, Retry ${retry ? "shown" : "absent"}`, async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await failWith(page, reply);
      await send(page, "make it so");
      await page.locator(".lucide-circle-alert").first().waitFor({ timeout: 8000 });
      expect(await panel(page).locator(".pl-msg--user", { hasText: "make it so" }).count()).toBe(1);
      expect(await working(page).count()).toBe(0);
      const icon = panel(page).locator(".lucide-circle-alert").first();
      expect((await style(icon)).color).toBe(await token(page, "color-status-error"));
      const msg = icon.locator("xpath=..").locator("xpath=..");
      const body = panel(page).locator(".pl-msg--assistant").last();
      const txt = ((await body.textContent()) ?? "").trim();
      expect(txt.length).toBeGreaterThan(5);
      const textEl = body.locator("*:not(svg):not(svg *)").filter({ hasText: /\S/ }).last();
      const ts = await style(textEl);
      expect(ts.color).toBe(await token(page, "color-text-default"));
      void msg;
      expect(await retryBtn(page).count()).toBe(retry ? 1 : 0);
      expect(await box(page).inputValue(), "back in the field").toBe("make it so");
      if (name === "answer_cut_off")
        expect(txt).toContain(
          "The answer was too long for the model and was cut off. Ask for less, or one thing at a time.",
        );
      if (name === "widget_not_found") expect(txt).toContain("That widget no longer exists.");
      await context.close();
    });

  it("an invalid answer: the red icon, Retry, the request back in the field", async () => {
    const d = await newDash();
    script([{ content: "not json" }]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await send(page, "break it");
    await retryBtn(page).waitFor({ timeout: 15_000 });
    expect(await panel(page).locator(".lucide-circle-alert").count()).toBe(1);
    expect(await box(page).inputValue()).toBe("break it");
    await context.close();
  });

  it("remote_not_allowed: an admin sees 'Settings' as a link to Settings, an editor the same text with no link", async () => {
    const d = await newDash();
    const admin = await open(`#/dashboards/${d.id}`);
    await failWith(admin.page, modelFail("remote_not_allowed"));
    await send(admin.page, "go remote");
    await admin.page.locator(".lucide-circle-alert").first().waitFor();
    const link = panel(admin.page).getByRole("link", { name: "Settings" });
    expect(await link.count()).toBe(1);
    expect(await link.getAttribute("href")).toMatch(/#\/settings/);
    expect(await retryBtn(admin.page).count()).toBe(0);
    await admin.context.close();
    const ed = await open(`#/dashboards/${d.id}`, { role: "editor" });
    await failWith(ed.page, modelFail("remote_not_allowed"));
    await send(ed.page, "go remote");
    await ed.page.locator(".lucide-circle-alert").first().waitFor();
    expect(await panel(ed.page).getByRole("link").count()).toBe(0);
    expect(await panel(ed.page).textContent()).toContain("Ask an admin to allow remote models");
    expect(await retryBtn(ed.page).count()).toBe(0);
    await ed.context.close();
  });

  it("Retry after a failure sends the bubble's request, not the edited field", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await failWith(page, modelFail("provider_timeout"));
    await send(page, "original request");
    await retryBtn(page).waitFor();
    await box(page).fill("edited text");
    await page.unroute("**/api/v1/dashboards/*/chat");
    script([json({ outcome: "message", text: "Fine now." })]);
    await retryBtn(page).click();
    await panel(page).getByText("Fine now.").waitFor();
    const posts = chatPosts(requests);
    expect(posts.at(-1)!.body.message).toBe("original request");
    expect(await box(page).inputValue()).toBe("edited text");
    await context.close();
  });

  it("version_changed: the canvas shows the new version at once, the request is back in the field, 'Send again' sends only on click, from the bubble", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    await s.api("PUT", `/api/v1/dashboards/${d.id}`, {
      baseVersion: cur.version,
      dashboard: { ...cur.dashboard, title: `Changed elsewhere #${n}#` },
    });
    script([json({ outcome: "message", text: "Now on the new version." })]);
    await send(page, "Do it");
    await panel(page)
      .getByText(
        "The dashboard changed meanwhile, so your message was not sent. It’s back in the field.",
      )
      .waitFor();
    expect(await page.locator("main h1").first().textContent()).toContain("Changed elsewhere");
    expect(await box(page).inputValue()).toBe("Do it");
    expect(await panel(page).locator(".pl-msg--user", { hasText: "Do it" }).count()).toBe(1);
    const again = panel(page).getByRole("button", { name: "Send again" });
    expect(await again.count()).toBe(1);
    await page.waitForTimeout(1200);
    expect(chatPosts(requests), "nothing is sent by itself").toHaveLength(1);
    await box(page).fill("edited meanwhile");
    await again.click();
    await panel(page).getByText("Now on the new version.").waitFor();
    const last = chatPosts(requests).at(-1)!.body;
    expect(last).toMatchObject({ message: "Do it", baseVersion: d.version + 1 });
    expect(await box(page).inputValue()).toBe("edited meanwhile");
    await context.close();
  });

  it("Send again with the field still holding the request clears the field and shows the working line", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    await s.api("PUT", `/api/v1/dashboards/${d.id}`, {
      baseVersion: cur.version,
      dashboard: { ...cur.dashboard, title: `Changed again #${n}#` },
    });
    script([later({ outcome: "message", text: "Done." }, 2000)]);
    await send(page, "Do it");
    await panel(page).getByRole("button", { name: "Send again" }).click();
    await working(page).waitFor();
    expect(await box(page).inputValue()).toBe("");
    await context.close();
  });
});
