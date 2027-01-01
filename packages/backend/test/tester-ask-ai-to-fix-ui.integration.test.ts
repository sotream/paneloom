import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/ask-ai-to-fix (#947), written by the tester from the change's delta specs
 * (canvas, chat-panel, widget-shell, frontend-components, source-replace), design.md and docs/api.md. Real broken widgets come
 * from a replaced CSV (missing column, changed column); a timeout and a heavy query are routed run answers. No message is ever
 * sent: nothing here calls a model. Skipped (and says so) with no build or no browser (`A11Y_BROWSER`).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let viewerToken = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-ask-ai-to-fix-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-ask-ai-to-fix-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const t = await s.api("POST", "/api/v1/tokens", { name: "pt-askfix-viewer", role: "viewer", expiresInDays: 1 });
  viewerToken = t.body.token;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const CSV = { "content-type": "text/csv" };
let n = 0;
const uniq = (b: string) => `${b}_${++n}`;
const BASE = "id,region,amount,delivery_days\n1,north,10,3\n2,south,20,4\n";
const upload = async (name: string, body = BASE) => {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: CSV });
  expect(r.status).toBe(201);
  return r.body as Any;
};
const replaceApi = async (src: Any, body: string, affected: number) => {
  const r = await s.api("PUT", `/api/v1/sources/${src.id}/csv?affected=${affected}`, undefined, { raw: body, headers: CSV });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
};
const widget = (src: Any, id: string, title: string, o: Record<string, unknown>, w = 3, h = 2) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row: 0, w, h },
  query: { source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o },
});
const SUM = (field: string) => ({ measures: [{ agg: "sum", field, alias: "t" }], limit: 1 });
const COUNT = { measures: [{ agg: "count", alias: "n" }], limit: 1 };
const dash = async (src: Any, title: string, widgets: Any[]) => {
  let row = 0;
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title, widgets: widgets.map((w) => ({ ...w, layout: { ...w.layout, row: (row += 4) } })) } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body as Any;
};

type Req = { method: string; url: string };
type Route = Record<string, { status: number; json: Any; delayMs?: number }>;
async function open(hash: string, opts: { width?: number; height?: number; token?: string; runs?: Route } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, opts.token ?? TOKEN);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") requests.push({ method: r.method(), url: r.url() });
  });
  for (const [id, a] of Object.entries(opts.runs ?? {}))
    await page.route(`**/widgets/${id}/run`, async (route: Any) => {
      if (a.delayMs) await new Promise((r) => setTimeout(r, a.delayMs));
      await route.fulfill({ status: a.status, json: a.json }).catch(() => undefined);
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const chip = (page: Any) => panel(page).locator(".pl-chip");
const fixBtn = (page: Any, id: string) => page.locator(`[data-widget-id=${id}]`).getByRole("button", { name: "Ask AI to fix", exact: true });
const val = (page: Any) => box(page).inputValue();
const flat = (t: string | null) => (t ?? "").replace(/\s+/g, " ");
const chatPosts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
const inspectorOpen = (page: Any) => page.locator("aside, [role=complementary]").filter({ has: page.getByRole("tab", { name: "Edit", exact: true }) }).count();
const TIMEOUT = { status: 504, json: { error: "query_timeout", message: "x" } };
const HEAVY = { status: 422, json: { error: "query_too_expensive", reason: "cost", estimated: 1200000, limit: 1000000, message: "raw" } };
const ROWS = { status: 422, json: { error: "query_too_expensive", reason: "rows", estimated: 12000000, limit: 5000000, message: "raw" } };

let dashId = "";
let boolDashId = "";
beforeAll(async () => {
  if (!ready) return;
  const src = await upload(uniq("askfix"));
  const d = await dash(src, "Broken board", [
    widget(src, "miss", "Days sum", SUM("delivery_days")),
    widget(src, "chg", "Amount sum", SUM("amount")),
    widget(src, "ok", "Orders", COUNT),
    widget(src, "to2", "Timeout two", COUNT, 3, 2),
    widget(src, "to4", "Timeout three rows", COUNT, 12, 3),
    widget(src, "heavy", "Heavy card", COUNT, 3, 2),
    widget(src, "wide", "Wide amount", SUM("amount"), 4, 3),
  ]);
  dashId = d.id;
  await replaceApi(src, "id,region,amount\n1,n,n/a\n2,s,x\n", 3);
  const src2 = await upload(uniq("askfixbool"), "id,amount\n1,10\n");
  boolDashId = (await dash(src2, "Bool board", [widget(src2, "w", "Amount sum", SUM("amount"))])).id;
  await replaceApi(src2, "id,amount\n1,true\n2,false\n", 1);
}, 120_000);

const RUNS: Route = { to2: TIMEOUT, to4: TIMEOUT, heavy: HEAVY };

describe("ask-ai-to-fix in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("the changed-column text is short and the same everywhere; yes/no value for a boolean; no code line on column errors", async () => {
    const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
    const chg = page.locator("[data-widget-id=chg]");
    await chg.getByText("This column changed").waitFor();
    expect(flat(await chg.textContent())).toContain("“amount” is now text, not a number.");
    expect(flat(await chg.textContent())).not.toMatch(/in the new file|This widget needs/);
    const miss = page.locator("[data-widget-id=miss]");
    await miss.getByText("This column is missing").waitFor();
    expect(flat(await miss.textContent())).toContain("The source has no “delivery_days” column.");
    for (const w of [miss, chg, page.locator("[data-widget-id=wide]")]) expect(flat(await w.textContent())).not.toContain("E_QUERY_REJECTED");
    await context.close();
    const b = await open(`#/dashboards/${boolDashId}`);
    const w = b.page.locator("[data-widget-id=w]");
    await w.getByText("This column changed").waitFor();
    expect(flat(await w.textContent())).toContain("“amount” is now a yes/no value, not a number.");
    await b.context.close();
  });

  it("the button: ghost, size s, sparkles icon, replaces Edit widget; Retry is ghost s with rotate-cw; Cancel query and others stay", async () => {
    const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
    await page.locator("[data-widget-id=to2]").getByText("Retry").waitFor();
    for (const id of ["miss", "chg", "heavy"]) {
      const w = page.locator(`[data-widget-id=${id}]`);
      await w.getByRole("button", { name: "Ask AI to fix", exact: true }).waitFor();
      expect(await w.getByRole("button", { name: "Edit widget" }).count(), id).toBe(0);
      expect(await w.getByRole("button", { name: "Retry", exact: true }).count(), id).toBe(0);
      const b = w.getByRole("button", { name: "Ask AI to fix", exact: true });
      expect(await b.locator("svg.lucide-sparkles").count(), id).toBe(1);
      expect(await b.evaluate((e: HTMLElement) => e.className), id).toMatch(/ghost/);
    }
    const retry = page.locator("[data-widget-id=to2]").getByRole("button", { name: "Retry", exact: true });
    expect(await retry.locator("svg.lucide-rotate-cw").count()).toBe(1);
    expect(await retry.evaluate((e: HTMLElement) => e.className)).toMatch(/ghost/);
    // the same size as the fix button (size s)
    const hh = async (l: Any) => Math.round((await l.boundingBox()).height);
    expect(await hh(retry)).toBe(await hh(fixBtn(page, "miss")));
    // a button of another variant and size, for the comparison: the "Retry" of the Ask AI panel is not one; use the header's New-style secondary if any
    expect(await page.locator("[data-widget-id=ok]").getByRole("button", { name: /Ask AI to fix|Retry/ }).count()).toBe(0);
    await context.close();
  });

  it("Cancel query stays a secondary button (slow state)", async () => {
    const { page, context } = await open(`#/dashboards/${dashId}`, { runs: { ok: { status: 200, json: {}, delayMs: 60_000 } } });
    const cancel = page.locator("[data-widget-id=ok]").getByRole("button", { name: "Cancel query", exact: true });
    await cancel.waitFor({ timeout: 40_000 });
    expect(await cancel.evaluate((e: HTMLElement) => e.className)).toMatch(/secondary/);
    expect(await cancel.locator("svg").count()).toBe(0);
    await context.close();
  }, 60_000);

  describe("the request in the field", () => {
    const cases: [string, string, string][] = [
      ["miss", "missing column", "The source has no “delivery_days” column. Use another column."],
      ["chg", "changed column", "The “amount” column is now text. Use another column."],
      ["heavy", "too heavy", "This query is too heavy. Use a shorter period."],
    ];
    for (const [id, name, text] of cases)
      it(`${name}: selects the widget, opens Ask AI with the request, sends nothing, no inspector`, async () => {
        const { page, context, requests } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
        await fixBtn(page, id).click();
        await box(page).waitFor();
        await expect.poll(() => val(page)).toBe(text);
        expect(await box(page).evaluate((e: HTMLTextAreaElement) => [document.activeElement === e, e.selectionStart, e.selectionEnd])).toEqual([true, text.length, text.length]);
        await chip(page).waitFor();
        expect(flat(await chip(page).textContent())).toContain(await page.locator(`[data-widget-id=${id}]`).evaluate((e: Any) => e.getAttribute("aria-label") || ""));
        expect(await page.locator(`[data-widget-id=${id}]`).getAttribute("data-selected") ?? (await page.locator(`[data-widget-id=${id}] [data-selected=true]`).count() ? "true" : "")).toBe("true");
        expect(await inspectorOpen(page), "the inspector stays closed").toBe(0);
        await page.waitForTimeout(600);
        expect(chatPosts(requests), "nothing is sent").toHaveLength(0);
        // the header icons of the widget stay
        expect(await page.locator(`[data-widget-id=${id}]`).getByRole("button").count()).toBeGreaterThan(0);
        await context.close();
      });

    it("the changed-column request names a yes/no value for a boolean column", async () => {
      const { page, context } = await open(`#/dashboards/${boolDashId}`);
      await fixBtn(page, "w").click();
      await box(page).waitFor();
      await expect.poll(() => val(page)).toBe("The “amount” column is now a yes/no value. Use another column.");
      await context.close();
    });

    it("a collapsed panel opens with the request in its field", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
      await panel(page).getByRole("button", { name: "Collapse Ask AI" }).click();
      await page.getByRole("button", { name: "Open Ask AI" }).waitFor();
      await page.waitForTimeout(700);
      await fixBtn(page, "miss").click();
      await box(page).waitFor();
      await expect.poll(() => val(page)).toBe("The source has no “delivery_days” column. Use another column.");
      expect(await inspectorOpen(page)).toBe(0);
      await context.close();
    });

    it("under 1024 px the sheet opens with the request in its field", async () => {
      const { page, context, requests } = await open(`#/dashboards/${dashId}`, { width: 800, runs: RUNS });
      await fixBtn(page, "heavy").click();
      await box(page).waitFor();
      await expect.poll(() => val(page)).toBe("This query is too heavy. Use a shorter period.");
      expect(await box(page).evaluate((e: Any) => document.activeElement === e)).toBe(true);
      expect(chatPosts(requests)).toHaveLength(0);
      await context.close();
    });

    it("a field with text keeps it: the panel is open, the widget is the scope, focus is in the field", async () => {
      const { page, context, requests } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
      await box(page).fill("Show it as a bar chart");
      await fixBtn(page, "miss").click();
      await chip(page).waitFor();
      await expect.poll(() => val(page)).toBe("Show it as a bar chart");
      await page.waitForTimeout(500);
      expect(await box(page).evaluate((e: Any) => document.activeElement === e), "focus goes to the field (chat-panel: A field with text)").toBe(true);
      expect(await chip(page).count()).toBe(1);
      await page.waitForTimeout(500);
      expect(chatPosts(requests)).toHaveLength(0);
      await context.close();
    });

    it("a text left in the field while the panel is collapsed stays too", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
      await box(page).fill("Keep me");
      await panel(page).getByRole("button", { name: "Collapse Ask AI" }).click();
      await page.getByRole("button", { name: "Open Ask AI" }).waitFor();
      await page.waitForTimeout(700);
      await fixBtn(page, "chg").click();
      await box(page).waitFor();
      await expect.poll(() => val(page)).toBe("Keep me");
      await context.close();
    });

    it("another scope is replaced: the chip names the broken widget", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
      await page.getByRole("button", { name: "Show query for Orders", exact: true }).click();
      await chip(page).filter({ hasText: "Orders" }).waitFor();
      await fixBtn(page, "chg").click();
      await chip(page).filter({ hasText: "Amount sum" }).waitFor();
      expect(await chip(page).count()).toBe(1);
      expect(await chip(page).filter({ hasText: "Orders" }).count()).toBe(0);
      await context.close();
    });

    it("the request is put again for a second widget when the field was empty", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
      await fixBtn(page, "heavy").click();
      await box(page).waitFor();
      await expect.poll(() => val(page)).toBe("This query is too heavy. Use a shorter period.");
      await box(page).fill("");
      await fixBtn(page, "miss").click();
      await page.waitForFunction(() => (document.querySelector("textarea") as HTMLTextAreaElement)?.value.includes("delivery_days"));
      await context.close();
    });
  });

  it("a viewer sees the reason and no Ask AI to fix, no Retry", async () => {
    const { page, context } = await open(`#/dashboards/${dashId}`, { token: viewerToken, runs: RUNS });
    for (const id of ["miss", "chg", "heavy"]) {
      const w = page.locator(`[data-widget-id=${id}]`);
      await w.getByRole("alert").or(w.getByText(/column|heavy/i)).first().waitFor();
      expect(await w.getByRole("button", { name: /Ask AI to fix|Retry|Edit widget/ }).count(), id).toBe(0);
    }
    expect(flat(await page.locator("[data-widget-id=chg]").textContent())).toContain("“amount” is now text, not a number.");
    await context.close();
  });

  it("Ask AI to fix is also not an Edit widget for an explicit viewer role on the first widget run", async () => {
    const { page, context } = await open(`#/dashboards/${dashId}`, { token: viewerToken, runs: RUNS });
    await page.locator("[data-widget-id=heavy]").getByText(/too heavy|expected to be very heavy/i).waitFor();
    expect(await page.getByRole("button", { name: "Edit widget" }).count()).toBe(0);
    await context.close();
  });

  describe("the error code by rows", () => {
    it("h 2 shows no E_QUERY_TIMEOUT, only the reason and Retry; h 3 shows the code", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
      const two = page.locator("[data-widget-id=to2]");
      const four = page.locator("[data-widget-id=to4]");
      await two.getByRole("button", { name: "Retry", exact: true }).waitFor();
      await four.getByRole("button", { name: "Retry", exact: true }).waitFor();
      expect(await two.getByText("E_QUERY_TIMEOUT").count()).toBe(0);
      expect(await four.getByText("E_QUERY_TIMEOUT").count()).toBe(1);
      const hh = Math.round((await two.boundingBox()).height);
      expect(hh, "an h 2 card is as tall as two rows").toBeLessThanOrEqual(200);
      // a heavy query at h 2 shows no code either
      const heavy = page.locator("[data-widget-id=heavy]");
      await heavy.getByRole("button", { name: "Ask AI to fix", exact: true }).waitFor();
      expect(await heavy.getByText("E_QUERY_TOO_EXPENSIVE").count()).toBe(0);
      await context.close();
    });
  });

  describe("the reason is always visible, two lines at most", () => {
    // widget-rows (layout-rules "Row rules", canvas "Grid placement"): a widget alone in its row fills the canvas, so the card is small only on a narrow one (320 px, one column)
    it("a long reason in a small card: two lines with an ellipsis, the whole text in the DOM and a tooltip on hover and focus", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { runs: { ...RUNS, heavy: ROWS }, width: 320 });
      const w = page.locator("[data-widget-id=heavy]");
      const full = "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.";
      const reason = w.getByText(full, { exact: true });
      await reason.waitFor();
      const m = await reason.evaluate((e: HTMLElement) => {
        const cs = getComputedStyle(e);
        const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
        return { h: e.getBoundingClientRect().height, lh, clamp: (cs as Any).webkitLineClamp, overflow: e.scrollHeight > e.clientHeight + 1, tabindex: e.getAttribute("tabindex") };
      });
      expect(m.h, "at most two lines").toBeLessThanOrEqual(m.lh * 2 + 2);
      expect(m.overflow, "the text is cut").toBe(true);
      expect(m.tabindex, "focusable only when cut").not.toBeNull();
      await reason.hover();
      const tip = page.getByRole("tooltip").filter({ hasText: full });
      await tip.waitFor();
      await page.mouse.move(0, 0);
      await tip.waitFor({ state: "detached" });
      await reason.focus();
      await page.getByRole("tooltip").filter({ hasText: full }).waitFor();
      await context.close();
    });

    it("a short reason shows whole, with no focus stop and no tooltip", async () => {
      const { page, context } = await open(`#/dashboards/${dashId}`, { runs: RUNS });
      const w = page.locator("[data-widget-id=wide]");
      const reason = w.getByText("“amount” is now text, not a number.", { exact: true });
      await reason.waitFor();
      expect(await reason.evaluate((e: HTMLElement) => e.scrollHeight > e.clientHeight + 1)).toBe(false);
      expect(await reason.getAttribute("tabindex")).toBeNull();
      await reason.hover();
      await page.waitForTimeout(700);
      expect(await page.getByRole("tooltip").count()).toBe(0);
      await context.close();
    });
  });
});
