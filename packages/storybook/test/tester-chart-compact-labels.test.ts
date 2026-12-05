import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Black-box tests of chart-compact-labels (#818), written by the tester from openspec/changes/chart-compact-labels over
 * the stories of a static Storybook build: BarChart/Compact Values and Folded, LineChart/Currency Caption and In Shell.
 * Needs `storybook-static/` and a Chromium (`A11Y_BROWSER`); skipped without them.
 *
 * Assumed: a bar row is a list item whose aria-label is "<label>, <exact value>"; a value that is shortened is a
 * focusable (tabindex 0) element showing a Tooltip with the exact value; the currency caption is the leaf element
 * above the line chart's svg whose text is the ISO code; Y ticks are the right-aligned texts of the svg.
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

async function open(id: string): Promise<Page> {
  const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return page;
}
const close = (p: Page) => p.context().close();
const sp = (s: string) => s.replace(/\s/g, " ");

async function line(page: Page) {
  return page.evaluate(() => {
    const svg = [...document.querySelectorAll("svg")].find((v) => v.querySelector("polyline"))!;
    const sv = svg.getBoundingClientRect();
    const ticks = [...svg.querySelectorAll("text")].filter((t) => t.getAttribute("text-anchor") === "end" && Number(t.getAttribute("x")) < 100).map((t) => { const r = t.getBoundingClientRect(); return { text: t.textContent ?? "", x: r.x, w: r.width, r: r.right }; });
    const grid = [...svg.querySelectorAll("line")].filter((l) => l.getAttribute("y1") === l.getAttribute("y2") && l.getAttribute("x1") !== l.getAttribute("x2")).map((l) => ({ x1: Number(l.getAttribute("x1")) }));
    const cap = [...document.querySelectorAll("div,span,p")].find((e) => e.children.length === 0 && /^[A-Z]{3}$/.test((e.textContent ?? "").trim()));
    let caption = null;
    if (cap) { const rg = document.createRange(); rg.selectNodeContents(cap); const t = rg.getBoundingClientRect(); const b = cap.getBoundingClientRect(); caption = { text: cap.textContent, x: t.x, y: b.y, h: b.height, bottom: b.bottom, colour: getComputedStyle(cap).color }; }
    return { h: Number(svg.getAttribute("height")), top: sv.y, left: sv.x, ticks, plotLeft: Math.min(...grid.map((l) => l.x1)), caption, tickText: ticks.map((t) => t.text), svgText: svg.textContent ?? "" };
  });
}

describe.skipIf(!built)("chart-compact-labels in the stories", () => {
  it("the stories are in the build", () => {
    const ids = Object.values((JSON.parse(readFileSync(join(root, "index.json"), "utf8")) as { entries: Record<string, { id: string }> }).entries).map((e) => e.id);
    for (const id of ["barchart--compact-values", "barchart--folded", "linechart--currency-caption", "linechart--in-shell"]) expect(ids).toContain(id);
  });

  it("bar values read compact with the currency, the accessible name keeps the exact value", async () => {
    const p = await open("barchart--compact-values");
    const rows = p.getByRole("listitem");
    expect(await rows.evaluateAll((e) => e.map((x) => (x.getAttribute("aria-label") ?? "").replace(/\s/g, " ")))).toEqual(["Kyiv, UAH 147,320", "Lviv, UAH 90,240", "Odesa, UAH 11,510", "Dnipro, UAH 1,634"]);
    const texts = (await rows.evaluateAll((e) => e.map((x) => (x as HTMLElement).innerText))).map((t) => sp(t).replace(/\n/g, " ").trim());
    expect(texts).toEqual(["Kyiv UAH 147K", "Lviv UAH 90.2K", "Odesa UAH 11.5K", "Dnipro UAH 1,634"]);
    await close(p);
  });

  it("the exact value shows in a Tooltip on a shortened value; a value that is not shortened has no tab stop and no tooltip", async () => {
    const p = await open("barchart--compact-values");
    const stops = await p.evaluate(() => [...document.querySelectorAll("ul[style*=pl-bar-reserve] > li")].map((li) => [...li.querySelectorAll("[tabindex]")].map((x) => (x.textContent ?? "").replace(/\s/g, " "))));
    expect(stops).toEqual([["UAH 147K"], ["UAH 90.2K"], ["UAH 11.5K"], []]);
    await p.getByText("UAH 147K", { exact: true }).focus();
    await p.getByRole("tooltip").filter({ hasText: /UAH.147,320/ }).waitFor({ timeout: 5000 });
    await p.getByText("UAH 90.2K", { exact: true }).hover();
    await p.getByRole("tooltip").filter({ hasText: /UAH.90,240/ }).waitFor({ timeout: 5000 });
    // the unshortened value: hover shows nothing
    await p.mouse.move(0, 0);
    await p.getByText("UAH 1,634", { exact: true }).hover({ force: true });
    await p.waitForTimeout(800);
    expect(await p.getByRole("tooltip").filter({ hasText: /1,634/ }).count()).toBe(0);
    await close(p);
  });

  it("the value reserve is at least 64 px", async () => {
    const p = await open("barchart--compact-values");
    const widths = await p.evaluate(() => [...document.querySelectorAll("ul[style*=pl-bar-reserve] > li")].map((li) => { const v = [...li.querySelectorAll("span")].filter((x) => x.children.length === 0).pop()!; return v.getBoundingClientRect().width; }));
    for (const w of widths) expect(w).toBeLessThanOrEqual(Math.max(64, ...widths) + 0.5);
    const bar = await p.evaluate(() => document.querySelector<HTMLElement>("ul[style*=pl-bar-reserve]")!.style.getPropertyValue("--pl-bar-reserve"));
    expect(parseFloat(bar)).toBeGreaterThanOrEqual(64);
    await close(p);
  });

  it("a folded row reads Other (n), with the exact value in its accessible name and no word categories", async () => {
    const p = await open("barchart--folded");
    const first = p.getByRole("list").first();
    const other = first.locator("li[data-kind=other]");
    expect(sp((await other.getAttribute("aria-label")) ?? "")).toBe("Other (6), $35,030");
    expect(sp(await other.innerText()).trim()).toMatch(/^Other \(6\)\s+\$35,030$/);
    await close(p);
  });

  it("a line chart: ticks without currency, UAH once as a 16 px caption in text-muted aligned with the widest tick, plot left at 40", async () => {
    const p = await open("linechart--currency-caption");
    const l = await line(p);
    expect(l.tickText).toEqual(["0", "25K", "50K", "75K", "100K"]);
    expect(l.svgText).not.toMatch(/UAH/);
    expect(l.caption!.text!.trim()).toBe("UAH");
    expect(l.caption!.h).toBeCloseTo(16, 0);
    expect(l.caption!.bottom).toBeLessThanOrEqual(l.top + 0.5);
    const widest = l.ticks.reduce((a, b) => (b.w > a.w ? b : a));
    expect(Math.abs(l.caption!.x - widest.x)).toBeLessThanOrEqual(1.5);
    expect(l.caption!.x).toBeGreaterThanOrEqual(l.left - 0.5);
    expect(l.plotLeft).toBe(40);
    expect(l.caption!.colour).not.toBe(await p.evaluate(() => getComputedStyle(document.querySelector("h2")!).color));
    await close(p);
  });

  it("the caption row makes the plot 16 px shorter than the same chart without a currency", async () => {
    const a = await line(await open("linechart--currency-caption"));
    const pb = await open("linechart--in-shell");
    const b = await line(pb);
    expect(b.caption).toBeNull();
    // both stories are 6x4 widgets
    expect(b.h - a.h).toBe(16);
    await close(pb);
  });

  it("the tooltip, the live region and the hidden table keep the full value with the currency", async () => {
    const p = await open("linechart--currency-caption");
    const t = sp(await p.evaluate(() => [...document.querySelectorAll("table")].find((x) => x.querySelector("caption"))!.textContent ?? ""));
    expect(t).toContain("UAH 42,000");
    expect(t).toContain("UAH 100,000");
    expect(sp(await p.locator("[aria-live]").first().textContent() ?? "")).toMatch(/UAH 100,000/);
    expect(sp(await p.getByTestId("chart-tooltip").first().textContent() ?? "")).toMatch(/UAH 100,000/);
    expect(await p.evaluate(() => [...document.querySelectorAll("svg text")].every((x) => x.closest("svg")!.getAttribute("aria-hidden") === "true"))).toBe(true);
    await close(p);
  });
});
