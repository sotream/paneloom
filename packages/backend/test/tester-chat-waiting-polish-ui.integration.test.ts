import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/chat-waiting-and-page-polish (#1271), written by the tester from the delta specs
 * only: dashboard-start-screen (the waiting canvas), form-components (where a two-line label breaks) and frontend-theme
 * (color-scheme, thin scrollbars). "Change source" alone and View data widths are in the suites of those screens. The model is
 * the harness's scripted fake (no billed call). Skipped without a build or a browser (A11Y_BROWSER).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const WAIT = "Answer in Ask AI, and your first widget will appear here.";
const DATE_NAME = "Importer monthly sales net gross 27-12-2026";
const WRAP_NAME = "monthly_sales_by_region_and_store-2024.final.csv";
const CUT_NAME = "quarterly_revenue_export_all_regions_final_reviewed_by_finance_2024-Q3_v12.csv";
let browser: Any;
let s: Service;
let ready = false;
let crm = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-chat-waiting-polish-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-chat-waiting-polish-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  for (const [i, name] of ["CRM", DATE_NAME, WRAP_NAME, CUT_NAME].entries()) {
    const r = await s.api("POST", "/api/v1/sources", { name, key: `p${i}`, type: "postgres", url: SRC_URL, schema: "crm" });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
    if (!i) crm = r.body.id;
  }
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const ask = () => json({ clarification: { question: "Which column do you mean?", options: ["region", "revenue"] } });
const text = (t: string) => json({ outcome: "message", text: t });
const later = (x: unknown, ms: number) => ({ content: JSON.stringify(x), delayMs: ms });

let n = 0;
/** A stored dashboard with no widget and one answered turn. */
async function seed(reply: Any) {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: crm, dashboard: { version: 2, title: `wait ${++n}`, widgets: [] } });
  expect(r.status).toBe(201);
  s.script([reply]);
  const c = await s.api("POST", `/api/v1/dashboards/${r.body.id}/chat`, { message: "Sales by region", baseVersion: r.body.version });
  expect(c.body.status, JSON.stringify(c.body).slice(0, 300)).toBe("ok");
  return r.body.id as string;
}
async function turn(id: string, reply: Any, message: string) {
  s.script([reply]);
  const v = (await s.api("GET", `/api/v1/dashboards/${id}/chat`)).body.version;
  const c = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: v });
  expect(c.body.status, JSON.stringify(c.body).slice(0, 300)).toBe("ok");
}
async function open(hash: string, opts: { role?: string; scheme?: "light" | "dark"; theme?: string; width?: number } = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1440, height: 900 },
    reducedMotion: "reduce",
    colorScheme: opts.scheme ?? "light",
  });
  if (opts.theme) await context.addInitScript((t: string) => localStorage.setItem("paneloom.theme", t), opts.theme);
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main").first().waitFor();
  page.setDefaultTimeout(8000);
  return { page, context };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const ideas = (page: Any) => page.getByRole("group", { name: "Ideas" });
const idea = (page: Any) => page.getByRole("heading", { name: "Start from an idea" });
const line = (page: Any) => page.locator("main").getByText(WAIT, { exact: true });
/** The illustration of the canvas: the largest svg or img of the page's main area. */
const art = (page: Any): Promise<{ x: number; y: number; w: number; h: number }> =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll("main svg, main img")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 100 && r.height > 50);
    const r = all.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : { x: 0, y: 0, w: 0, h: 0 };
  });
async function expectWaiting(page: Any) {
  await line(page).waitFor();
  expect(await idea(page).count(), "no heading").toBe(0);
  expect(await ideas(page).count(), "no idea cards").toBe(0);
  expect((await art(page)).w, "the illustration").toBeGreaterThan(100);
}
async function expectIdeas(page: Any) {
  await idea(page).waitFor();
  await ideas(page).getByRole("button").first().waitFor();
  expect(await line(page).count()).toBe(0);
}
/** Sends from the panel and, while the turn runs, checks every frame for idea cards. */
async function sendWatching(page: Any, message: string) {
  await page.evaluate(() => {
    const w = window as Any;
    w.__cards = 0;
    const tick = () => {
      if (document.querySelector("main [aria-label=Ideas]") || /Start from an idea/.test(document.body.innerText)) w.__cards++;
      requestAnimationFrame(tick);
    };
    tick();
  });
  await box(page).fill(message);
  await box(page).press("Enter");
}
const cards = (page: Any) => page.evaluate(() => (window as Any).__cards as number);

describe("dashboard-start-screen: the canvas while the AI waits for an answer", () => {
  it("a question: the illustration and one line in body text-muted, no heading, no card; the Ideas button stays (designer-answers-1280), '/' keeps its ideas", async () => {
    const { page, context } = await open(`#/dashboards/${await seed(ask())}`);
    await expectWaiting(page);
    const st = await line(page).evaluate((e: Element) => {
      const p = document.createElement("p");
      p.style.cssText = "color:var(--color-text-muted)";
      document.body.append(p);
      const got = { color: getComputedStyle(e).color, want: getComputedStyle(p).color, size: getComputedStyle(e).fontSize };
      p.remove();
      return got;
    });
    expect(st.color).toBe(st.want);
    expect(st.size).toBe("13px");
    expect((await art(page)).y, "the line is under the illustration").toBeLessThan((await line(page).boundingBox())!.y);
    expect(await panel(page).getByRole("button", { name: "Ideas", exact: true }).count()).toBe(1);
    const menu = page.getByRole("listbox", { name: "Ideas" });
    await box(page).focus();
    await page.keyboard.type("/"); // typed, not pasted
    await menu.getByRole("option").first().waitFor();
    await context.close();
  }, 60_000);

  it("answered with a question, the answer a text: no card while the turn runs, then the heading, its line and the cards are back; the illustration stays where it is", async () => {
    const { page, context } = await open(`#/dashboards/${await seed(ask())}`);
    await expectWaiting(page);
    const before = await art(page);
    s.script([later({ outcome: "message", text: "No such data." }, 1500)]);
    await sendWatching(page, "revenue");
    await page.getByText("Working on your request").waitFor();
    expect(await line(page).count(), "stays while the answer is worked on").toBe(1);
    expect(await cards(page), "no flash").toBe(0);
    await panel(page).getByText("No such data.").waitFor();
    await expectIdeas(page);
    await page.getByText("Pick one to put it in the Ask AI field, then change it as you like.").waitFor();
    const after = await art(page);
    // waiting and idle ideas canvas are both 432 x 192 (figma-alignment "The idle ideas canvas illustration")
    expect([Math.round(before.w), Math.round(before.h), Math.round(after.w), Math.round(after.h)]).toEqual([432, 192, 432, 192]);
    expect(Math.abs(after.x + after.w / 2 - (before.x + before.w / 2)), "the illustration, same place across").toBeLessThanOrEqual(1);
    await context.close();
  }, 60_000);

  it("the answer fails: the waiting state stays", async () => {
    const { page, context } = await open(`#/dashboards/${await seed(ask())}`);
    await expectWaiting(page);
    await page.route("**/api/v1/dashboards/*/chat", (r: Any) => (r.request().method() === "POST" ? r.abort("connectionreset") : r.continue()));
    await sendWatching(page, "revenue");
    await page.waitForTimeout(1500);
    await expectWaiting(page);
    expect(await cards(page)).toBe(0);
    await context.close();
  }, 60_000);

  it("the turn is stopped: the waiting state stays", async () => {
    const { page, context } = await open(`#/dashboards/${await seed(ask())}`);
    await expectWaiting(page);
    s.script([later({ outcome: "message", text: "Too late." }, 8000)]);
    await sendWatching(page, "revenue");
    await page.getByRole("button", { name: /^Stop/ }).click();
    await page.waitForTimeout(1500);
    await expectWaiting(page);
    expect(await cards(page)).toBe(0);
    await context.close();
  }, 60_000);

  it("a source change removes the options and keeps the waiting state, also after a reload", async () => {
    const { page, context } = await open(`#/dashboards/${await seed(ask())}`);
    await expectWaiting(page);
    await panel(page).getByRole("button", { name: "Change source", exact: true }).click();
    const changed = page.waitForResponse((r: Any) => r.request().method() === "POST" && /\/source$/.test(r.url()));
    await page.locator(`[role=option][title="${DATE_NAME}"]`).click();
    expect((await changed).ok()).toBe(true);
    await page.waitForTimeout(800);
    await expectWaiting(page);
    await page.reload();
    await expectWaiting(page);
    await context.close();
  }, 60_000);

  it("an answer that is not a question keeps the cards; a viewer's empty canvas is unchanged under a question", async () => {
    const a = await open(`#/dashboards/${await seed(text("Nothing to add."))}`);
    await expectIdeas(a.page);
    await a.context.close();
    const v = await open(`#/dashboards/${await seed(ask())}`, { role: "viewer" });
    await v.page.getByText("This dashboard is empty.").waitFor();
    expect(await line(v.page).count()).toBe(0);
    expect(await ideas(v.page).count()).toBe(0);
    await v.context.close();
  }, 60_000);
});

describe("chat-panel: one focus ring in the message field (designer-answers-1280)", () => {
  it("the field has its ring only while the text input has focus, not while Ideas or the source trigger has it", async () => {
    const { page, context } = await open(`#/dashboards/${await seed(ask())}`);
    await box(page).focus();
    const ring = () => page.evaluate(() => getComputedStyle(document.querySelector(".pl-msgbox__field")!).boxShadow);
    const focused = await ring();
    expect(focused).not.toBe("none");
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      const at = await page.evaluate(() => ({ inField: !!document.activeElement?.closest(".pl-msgbox__field"), button: document.activeElement?.tagName === "BUTTON" }));
      if (!at.inField || !at.button) continue;
      await expect.poll(ring).not.toBe(focused);
    }
    await context.close();
  }, 60_000);
});

describe("frontend-theme: color-scheme and scrollbars", () => {
  it.each([
    ["dark", "light", "dark"],
    ["light", "dark", "light"],
    ["system", "dark", "light dark"],
    ["system", "light", "light dark"],
  ] as const)("theme %s on a %s system: color-scheme is %s", async (theme, scheme, want) => {
    const { page, context } = await open("#/dashboards", { theme, scheme });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(want);
    await context.close();
  }, 60_000);

  it.each(["light", "dark"] as const)("%s: the chat and a menu scroll with a thin border-strong thumb on a transparent track; nothing that scrolls hides its bar, save the tab strip", async (theme) => {
    const long = text("A long answer that makes the log scroll. ".repeat(20));
    const id = await seed(long);
    for (const m of ["two", "three", "four"]) await turn(id, long, m);
    const { page, context } = await open(`#/dashboards/${id}`, { theme });
    await panel(page).getByText(/A long answer/).first().waitFor();
    const read = () =>
      page.evaluate(() => {
        const p = document.createElement("p");
        p.style.cssText = "color:var(--color-border-strong)";
        document.body.append(p);
        const want = getComputedStyle(p).color;
        p.remove();
        const scrollers = [...document.querySelectorAll<HTMLElement>("*")].filter((e) => {
          const c = getComputedStyle(e);
          return (/(auto|scroll)/.test(c.overflowY) && e.scrollHeight > e.clientHeight) || (/(auto|scroll)/.test(c.overflowX) && e.scrollWidth > e.clientWidth);
        });
        return {
          want,
          list: scrollers
            .filter((e) => !e.closest("[role=tablist]"))
            .map((e) => ({ who: e.className, width: getComputedStyle(e).scrollbarWidth, color: getComputedStyle(e).scrollbarColor })),
        };
      });
    const check = async (where: string) => {
      const r = await read();
      expect(r.list.length, `${where}: something scrolls`).toBeGreaterThan(0);
      for (const x of r.list) {
        expect.soft(x.width, `${where} ${x.who}`).toBe("thin");
        expect.soft(x.color, `${where} ${x.who}`).toBe(`${r.want} rgba(0, 0, 0, 0)`);
      }
    };
    await check("chat");
    await page.setViewportSize({ width: 1440, height: 360 });
    await panel(page).getByRole("button", { name: "Change source", exact: true }).click();
    await page.getByRole("option").first().waitFor();
    await check("menu");
    await context.close();
  }, 60_000);
});

describe("form-components: where a two-line label breaks", () => {
  /** The visible lines of the label of the row with this title, in the 307 px source menu of the chat. */
  async function rows() {
    const { page, context } = await open(`#/dashboards/${await seed(text("No such data."))}`);
    await panel(page).getByRole("button", { name: "Change source", exact: true }).click();
    await page.locator(`[role=option][title="${DATE_NAME}"]`).waitFor();
    await page.waitForTimeout(500);
    const lines = (name: string): Promise<string[]> =>
      page.locator(`[role=option][title="${name}"]`).evaluate((row: HTMLElement) => {
        const out: { top: number; s: string }[] = [];
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        const size = parseFloat(getComputedStyle(row).fontSize);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          const el = t.parentElement!;
          const st = getComputedStyle(el);
          // the description (caption) and visually hidden copies are not the label's lines
          if (el.closest(".pl-option__desc") || st.visibility === "hidden" || el.getBoundingClientRect().width <= 1 || parseFloat(st.fontSize) < size) continue;
          const d = t.textContent!;
          for (let i = 0; i < d.length; i++) {
            const r = document.createRange();
            r.setStart(t, i);
            r.setEnd(t, i + 1);
            const rect = r.getClientRects()[0];
            if (!rect || !rect.width) continue;
            const l = out.find((o) => Math.abs(o.top - rect.top) < 6);
            if (l) l.s += d[i];
            else out.push({ top: rect.top, s: d[i]! });
          }
        }
        return out.sort((a, b) => a.top - b.top).map((o) => o.s.replace(/\u200b/g, ""));
      });
    return { page, context, lines };
  }

  it("a name with a date breaks at a space and the date stays whole", async () => {
    const { context, lines } = await rows();
    const l = await lines(DATE_NAME);
    expect(l.length, JSON.stringify(l)).toBe(2);
    expect(l[1], JSON.stringify(l)).toContain("27-12-2026");
    expect(l.join(" ").replace(/\s+/g, " ").trim()).toBe(DATE_NAME);
    await context.close();
  }, 60_000);

  it("a long part without spaces wraps after _ - or .; a label past two lines is cut in the middle and ends with v12.csv; title and accessible name are whole", async () => {
    const { page, context, lines } = await rows();
    const w = await lines(WRAP_NAME);
    expect(w.length, JSON.stringify(w)).toBe(2);
    expect(w.join("")).toBe(WRAP_NAME);
    expect(w[0]!.at(-1), JSON.stringify(w)).toMatch(/[_.-]/);
    const c = await lines(CUT_NAME);
    expect(c.length, JSON.stringify(c)).toBe(2);
    expect(c.join(""), JSON.stringify(c)).toContain("…");
    expect(c.join("").endsWith("v12.csv"), JSON.stringify(c)).toBe(true);
    expect(await page.getByRole("option", { name: new RegExp(`^${CUT_NAME.replace(/\./g, "\\.")} `) }).count()).toBe(1);
    await context.close();
  }, 60_000);
});
