import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Black-box tests of the change start-card-gestures (issue #1108), from its spec deltas (dashboard-start-screen, controls, icon-catalogue),
 * over the stories of a static Storybook build. Skipped without `storybook-static/` and a browser (`A11Y_BROWSER`).
 * Stories: Product/IdeaCard (Types), Product/SourceChoiceCard (DataStep), Chat/Answer. Assertions failing on main are `it.fails`.
 */

const root = resolve(import.meta.dirname, "../storybook-static");
const hasBrowser = Boolean(process.env["A11Y_BROWSER"]) || existsSync(chromium.executablePath());
const built = existsSync(join(root, "index.json")) && hasBrowser;
let server: Server;
let origin = "";
let browser: Browser;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff" };

beforeAll(async () => {
  if (!built) return;
  server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
    const file = resolve(root, path === "" ? "index.html" : path);
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const a = server.address();
  origin = `http://127.0.0.1:${typeof a === "object" && a ? a.port : 0}`;
  browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
}, 60_000);
afterAll(async () => {
  await browser?.close();
  server?.close();
});

async function open(id: string, opts: { reducedMotion?: "reduce" | "no-preference"; hasTouch?: boolean } = {}): Promise<Page> {
  const context = await browser.newContext({ reducedMotion: opts.reducedMotion ?? "no-preference", hasTouch: opts.hasTouch ?? false, isMobile: opts.hasTouch ?? false, serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const close = (p: Page) => p.context().close();
const away = (p: Page) => p.mouse.move(2, 2);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Names of the CSS animations currently running on the element or anything inside it. */
const running = (l: Locator) =>
  l.evaluate((b) => [b, ...b.querySelectorAll("*")].flatMap((e) => e.getAnimations()).filter((a) => a instanceof CSSAnimation && a.playState === "running").map((a) => (a as CSSAnimation).animationName ?? ""));
const settled = async (l: Locator) => {
  for (let i = 0; i < 80; i++) {
    if ((await running(l)).length === 0) return;
    await sleep(100);
  }
  throw new Error("animations did not finish");
};
const ms = (d: string) => parseFloat(d) * (d.endsWith("ms") ? 1 : 1000);
/** Computed animation name and delay of the nth child shape of the card's gesture icon. */
const startOf = (card: Locator, n: number) =>
  card.evaluate((b, k) => {
    const cs = getComputedStyle(b.querySelector(`svg[class*='pl-gesture--'] > :nth-child(${k})`)!);
    return { name: cs.animationName, delay: cs.animationDelay };
  }, n);

const idea = (p: Page, text: RegExp) => p.getByRole("button", { name: text }).first();

describe.skipIf(!built)("start-card-gestures: IdeaCard glyphs", { timeout: 60_000 }, () => {
  const bar = (p: Page) => idea(p, /Top 10 customers/);
  const kpi = (p: Page) => idea(p, /Total revenue/);
  const line = (p: Page) => idea(p, /Orders per day/);
  const table = (p: Page) => idea(p, /Latest 50 orders/);

  it("no glyph moves on load or while no pointer is on the cards", async () => {
    const p = await open("ideacard--types");
    await away(p);
    for (const c of [kpi(p), line(p), bar(p), table(p)]) expect(await running(c)).toEqual([]);
    await sleep(500);
    for (const c of [kpi(p), line(p), bar(p), table(p)]) expect(await running(c)).toEqual([]);
    await close(p);
  });

  it.fails("hovering the BarChart card draws the bars: child 4 first, then 3, then 2; the axis (child 1) does not move", async () => {
    const p = await open("ideacard--types");
    const c = bar(p);
    await c.hover();
    const s = await Promise.all([1, 2, 3, 4].map((n) => startOf(c, n)));
    expect(s[0]!.name, "axis").toBe("none");
    for (const n of [2, 3, 4]) expect(s[n - 1]!.name, `bar ${n}`).not.toBe("none");
    expect(ms(s[3]!.delay)).toBeLessThan(ms(s[2]!.delay));
    expect(ms(s[2]!.delay)).toBeLessThan(ms(s[1]!.delay));
    await expect.poll(() => running(c).then((a) => a.length), { timeout: 2_000 }).toBeGreaterThan(0);
    await close(p);
  });

  it.fails("hovering the KpiCard card writes the hash: strokes 3 and 4 first, then 1 and 2, every one animated", async () => {
    const p = await open("ideacard--types");
    const c = kpi(p);
    await c.hover();
    const s = await Promise.all([1, 2, 3, 4].map((n) => startOf(c, n)));
    for (const n of [1, 2, 3, 4]) expect(s[n - 1]!.name, `stroke ${n}`).not.toBe("none");
    const d = s.map((x) => ms(x.delay));
    expect(d[2]).toBeLessThan(d[3]!);
    expect(d[3]).toBeLessThan(d[0]!);
    expect(d[0]).toBeLessThan(d[1]!);
    await close(p);
  });

  it.fails("hovering the LineChart and DataTable cards plays their existing gestures once", async () => {
    const p = await open("ideacard--types");
    for (const c of [line(p), table(p)]) {
      await away(p);
      await sleep(300);
      await c.hover();
      await expect.poll(() => running(c).then((a) => a.length), { timeout: 2_000 }).toBeGreaterThan(0);
      await settled(c);
      await sleep(600);
      expect(await running(c), "plays once, not again while still hovered").toEqual([]);
    }
    await close(p);
  });

  it.fails("keyboard focus plays the glyph once", async () => {
    const p = await open("ideacard--types");
    const c = bar(p);
    for (let i = 0; i < 8 && !(await c.evaluate((e) => e === document.activeElement)); i++) await p.keyboard.press("Tab");
    expect(await c.evaluate((e) => e === document.activeElement)).toBe(true);
    await expect.poll(() => running(c).then((a) => a.length), { timeout: 2_000 }).toBeGreaterThan(0);
    await settled(c);
    await sleep(500);
    expect(await running(c)).toEqual([]);
    await close(p);
  });

  it("with prefers-reduced-motion, hover and focus move nothing", async () => {
    const p = await open("ideacard--types", { reducedMotion: "reduce" });
    const c = bar(p);
    await c.hover();
    await sleep(500);
    expect(await running(c)).toEqual([]);
    await away(p);
    await c.focus();
    await sleep(500);
    expect(await running(c)).toEqual([]);
    await close(p);
  });

  it("on a touch device (no hover), tapping a card moves no glyph", async () => {
    const p = await open("ideacard--types", { hasTouch: true });
    const c = bar(p);
    await c.tap();
    await sleep(500);
    expect(await running(c)).toEqual([]);
    await close(p);
  });
});

describe.skipIf(!built)("start-card-gestures: SourceChoiceCard icons", { timeout: 60_000 }, () => {
  const db = (p: Page) => p.getByRole("button", { name: /Connect a database/ }).first();
  const csv = (p: Page) => p.getByRole("button", { name: /Upload a CSV file/ }).first();

  it("nothing moves on load", async () => {
    const p = await open("sourcechoicecard--data-step");
    await sleep(500);
    expect(await running(db(p))).toEqual([]);
    expect(await running(csv(p))).toEqual([]);
    await close(p);
  });

  it.fails("hover plays the database and file-text gestures once", async () => {
    const p = await open("sourcechoicecard--data-step");
    for (const c of [db(p), csv(p)]) {
      await away(p);
      await sleep(300);
      await c.hover();
      await expect.poll(() => running(c).then((a) => a.length), { timeout: 2_000 }).toBeGreaterThan(0);
      await settled(c);
      await sleep(500);
      expect(await running(c)).toEqual([]);
    }
    await close(p);
  });

  it.fails("keyboard focus plays the database icon", async () => {
    const p = await open("sourcechoicecard--data-step");
    const c = db(p);
    for (let i = 0; i < 6 && !(await c.evaluate((e) => e === document.activeElement)); i++) await p.keyboard.press("Tab");
    expect(await c.evaluate((e) => e === document.activeElement)).toBe(true);
    await expect.poll(() => running(c).then((a) => a.length), { timeout: 2_000 }).toBeGreaterThan(0);
    await close(p);
  });

  it("reduced motion and touch: nothing moves", async () => {
    let p = await open("sourcechoicecard--data-step", { reducedMotion: "reduce" });
    await db(p).hover();
    await sleep(500);
    expect(await running(db(p))).toEqual([]);
    await close(p);
    p = await open("sourcechoicecard--data-step", { hasTouch: true });
    await db(p).tap();
    await sleep(500);
    expect(await running(db(p))).toEqual([]);
    await close(p);
  });
});

describe.skipIf(!built)("start-card-gestures: chat change rows stay still", { timeout: 60_000 }, () => {
  it("hovering or focusing any row of the Answer story starts no animation on its type icon", async () => {
    const p = await open("chat--answer");
    const rows = p.locator(".pl-summary__row");
    const n = await rows.count();
    expect(n).toBeGreaterThanOrEqual(6);
    for (let i = 0; i < n; i++) {
      await away(p);
      const r = rows.nth(i);
      await r.hover();
      await sleep(300);
      expect(await running(r.locator(".pl-summary__icon")), `row ${i} hover`).toEqual([]);
      const body = r.locator("button").first();
      if (await body.count()) {
        await body.focus();
        await sleep(300);
        expect(await running(r.locator(".pl-summary__icon")), `row ${i} focus`).toEqual([]);
      }
    }
    await close(p);
  });
});
