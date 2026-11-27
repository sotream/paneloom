import { createServer, type Server } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../storybook-static");
const hasBrowser = Boolean(process.env["A11Y_BROWSER"]) || existsSync(chromium.executablePath());
const built = existsSync(join(root, "index.json")) && hasBrowser;
const SHOTS = "/private/tmp/claude-501/-Users-andrii-prisniak-projects-paneloom/b4e9988a-4662-4a78-8ed5-10d202a25680/scratchpad/shots";
const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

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

async function open(id: string, theme: Theme = "light", reduced = false): Promise<Page> {
  const context: BrowserContext = await browser.newContext({ reducedMotion: reduced ? "reduce" : "no-preference", serviceWorkers: "block", viewport: { width: 1280, height: 900 }, colorScheme: theme });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "*{caret-color:transparent!important}" });
  return page;
}
const close = (p: Page) => p.context().close();

const sleepFor = (p: Page, ms: number) => p.waitForTimeout(ms);
/** Resolve tokens to computed values: a probe element inside the story's themed wrapper reads the variables. */
async function tokens(p: Page, wanted: { color?: string[]; len?: string[]; ms?: string[]; ease?: string[] }) {
  return p.evaluate((w) => {
    const host = document.querySelector("[data-theme]") ?? document.documentElement;
    const probe = document.createElement("div");
    host.appendChild(probe);
    const out: Record<string, string> = {};
    for (const n of w.color ?? []) { probe.style.color = `var(--${n})`; out[n] = getComputedStyle(probe).color; }
    for (const n of w.len ?? []) { probe.style.width = `var(--${n})`; out[n] = getComputedStyle(probe).width; }
    for (const n of w.ms ?? []) { probe.style.transitionDuration = `var(--${n})`; out[n] = getComputedStyle(probe).transitionDuration; }
    for (const n of w.ease ?? []) { probe.style.transitionTimingFunction = `var(--${n})`; out[n] = getComputedStyle(probe).transitionTimingFunction; }
    probe.remove();
    return out;
  }, wanted);
}

const pseudoRim = (p: Page) => p.evaluate(() => {
  const card = document.querySelector(".pl-scard") as HTMLElement;
  const out: { el: string; pseudo: string; opacity: number; img: string }[] = [];
  for (const el of [card, ...card.querySelectorAll("*")])
    for (const pseudo of ["::before", "::after"]) {
      const cs = getComputedStyle(el, pseudo);
      if (cs.content === "none" || cs.content === "normal") continue;
      out.push({ el: (el as HTMLElement).className, pseudo, opacity: parseFloat(cs.opacity), img: cs.backgroundImage + cs.maskImage + cs.webkitMaskImage });
    }
  const angle = [card, ...card.querySelectorAll("*")].map((e) => getComputedStyle(e).getPropertyValue("--pl-rim-angle").trim()).find(Boolean) ?? "";
  return { out, angle, transform: getComputedStyle(card).transform, kids: [...card.querySelectorAll("*")].filter((e) => getComputedStyle(e).transform !== "none").length, rect: card.getBoundingClientRect().toJSON(), tilt: ["--pl-tilt-x", "--pl-tilt-y"].map((n) => [card, ...card.querySelectorAll("*")].map((e) => getComputedStyle(e).getPropertyValue(n).trim()).join("")).join("") };
});
/** The rim is a pseudo-element with a conic gradient; at rest it is transparent (opacity 0 or only alpha-0 stops), on hover it has painted stops. */
const painted = (img: string) => /conic-gradient/.test(img) && (img.match(/conic-gradient\(.*?\)(?=linear|none|$)/)?.[0] ?? img).replace(/(?:color|rgba?)\([^()]*\/ 0\)/g, "").match(/(?:color|rgba?)\(/) !== null;
const rimVisible = (r: Awaited<ReturnType<typeof pseudoRim>>) => r.out.some((x) => x.opacity > 0.5 && painted(x.img));

describe.skipIf(!built)("app-shell-figma-fixes: SourceCard rim and EmptyState mark", () => {
  it("a mouse over a source card fades a rim in round the card, its angle follows the pointer, no transform or tilt", async () => {
    const p = await open("sourcecard--in-the-grid");
    const card = p.locator(".pl-scard").first();
    await card.scrollIntoViewIfNeeded();
    const box = (await card.boundingBox())!;
    { const z = await pseudoRim(p); expect(rimVisible(z), JSON.stringify(z.out)).toBe(false); }
    await p.mouse.move(box.x + box.width - 5, box.y + 5);
    await p.mouse.move(box.x + box.width - 6, box.y + 6);
    await sleepFor(p, 700);
    const a = await pseudoRim(p);
    expect(rimVisible(a), JSON.stringify(a.out)).toBe(true);
    expect(a.angle).not.toBe("");
    const edge = await card.evaluate((c) => { const cs = getComputedStyle(c, "::after"); const b = c.getBoundingClientRect(); return { pos: cs.position, sides: [cs.top, cs.right, cs.bottom, cs.left], w: parseFloat(cs.width), h: parseFloat(cs.height), bw: b.width, bh: b.height }; });
    // inset -1px: the rim's outer edge is the card's border box (the card's 1px border sits under it)
    expect(edge.pos).toBe("absolute");
    expect(edge.sides).toEqual(["-1px", "-1px", "-1px", "-1px"]);
    expect(a.transform).toBe("none");
    expect(a.kids).toBe(0);
    expect(a.tilt).toBe("");
    expect(a.rect.y).toBeCloseTo(box.y, 1);
    await p.mouse.move(box.x + 5, box.y + box.height - 5);
    await p.mouse.move(box.x + 6, box.y + box.height - 6);
    await sleepFor(p, 400);
    const b = await pseudoRim(p);
    expect(b.angle, "angle changes with the pointer").not.toBe(a.angle);
    expect(b.transform).toBe("none");
    await p.mouse.move(2, 2);
    await sleepFor(p, 700);
    expect(rimVisible(await pseudoRim(p)), "rim fades out on leave").toBe(false);
    await close(p);
  });

  it("reduced motion: no rim, no transform; border and shadow still change", async () => {
    const p = await open("sourcecard--in-the-grid", "light", true);
    const card = p.locator(".pl-scard").first();
    await card.scrollIntoViewIfNeeded();
    const box = (await card.boundingBox())!;
    await p.mouse.move(box.x + box.width - 5, box.y + 5);
    await p.mouse.move(box.x + box.width - 6, box.y + 6);
    await sleepFor(p, 700);
    const r = await pseudoRim(p);
    expect(rimVisible(r)).toBe(false);
    expect(r.transform).toBe("none");
    expect(await card.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe("none");
    await close(p);
  });

  it("touch (no hover): no rim", async () => {
    const browserCtx = await browser.newContext({ hasTouch: true, isMobile: false, viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    const p = await browserCtx.newPage();
    await p.goto(`${origin}/iframe.html?id=sourcecard--in-the-grid&viewMode=story`, { waitUntil: "load" });
    await p.waitForSelector(".pl-scard");
    const card = p.locator(".pl-scard").first();
    await card.tap();
    await sleepFor(p, 700);
    const r = await pseudoRim(p);
    expect(rimVisible(r)).toBe(false);
    expect(r.transform).toBe("none");
    await browserCtx.close();
  });

  for (const theme of THEMES)
    it(`EmptyState mark story (${theme}): no 48 px tile, 16 px from the mark to the heading, mark above the heading`, async () => {
      const p = await open("emptystate--sources-first-run", theme);
      const r = await p.evaluate(() => {
        const h = [...document.querySelectorAll("#storybook-root *")].find((e) => e.children.length === 0 && e.textContent?.trim() === "Add your data") as HTMLElement;
        const box = h.parentElement!.parentElement!;
        const mark = h.parentElement!.previousElementSibling as HTMLElement;
        const hb = h.getBoundingClientRect();
        const tiles = [...box.querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return Math.round(b.width) === 48 && Math.round(b.height) === 48; }).length;
        return { tiles, gap: Math.round(hb.top - mark.getBoundingClientRect().bottom), hasSvg: mark.querySelector("svg") !== null || mark.tagName === "svg", bg: getComputedStyle(mark).backgroundColor, db: box.querySelectorAll("svg[class*=lucide-database]").length };
      });
      expect(r.tiles).toBe(0);
      expect(r.hasSvg).toBe(true);
      expect(r.gap).toBe(16);
      expect(r.db).toBe(0);
      await close(p);
    });

  it("EmptyState with an icon keeps its 48 px tile and 16 px gap (Sources no access)", async () => {
    const p = await open("emptystate--sources-no-access");
    const r = await p.evaluate(() => {
      const h = [...document.querySelectorAll("#storybook-root *")].find((e) => e.children.length === 0 && e.textContent?.trim() === "No sources yet") as HTMLElement;
      const tile = h.parentElement!.previousElementSibling!.getBoundingClientRect();
      return { w: Math.round(tile.width), h: Math.round(tile.height), gap: Math.round(h.getBoundingClientRect().top - tile.bottom) };
    });
    expect(r).toEqual({ w: 48, h: 48, gap: 16 });
    await close(p);
  });
});
