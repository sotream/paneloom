import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Browser checks of empty-state-illustrations. Skipped without a built storybook-static and a browser (set A11Y_BROWSER).
const root = resolve(import.meta.dirname, "../storybook-static");
const hasBrowser = Boolean(process.env["A11Y_BROWSER"]) || existsSync(chromium.executablePath());
const built = existsSync(join(root, "index.json")) && hasBrowser;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff" };

let server: Server;
let origin = "";
let browser: Browser;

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

async function open(id: string, theme: "light" | "dark", width = 1280): Promise<Page> {
  const context = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 900 }, colorScheme: theme });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  return page;
}

describe.skipIf(!built)("empty-state-illustrations in a browser", () => {
  it("the computed fill of an accent element follows the theme (var() in a presentation attribute)", async () => {
    const colour = async (theme: "light" | "dark") => {
      const p = await open("emptystate--sources", theme);
      const c = await p.evaluate(() => getComputedStyle(document.querySelector('.pl-illustration [data-token="accent-illustration"]')!).fill);
      await p.context().close();
      return c;
    };
    const [light, dark] = [await colour("light"), await colour("dark")];
    expect(light).not.toBe(dark);
    expect(light).not.toMatch(/var\(|none/);
  }, 30_000);

  it("centred anatomy: 24 px from the illustration to the heading, 24 px between the buttons, centred", async () => {
    const p = await open("emptystate--sources", "light");
    const m = await p.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const btns = [...document.querySelectorAll(".pl-empty__actions button")].map((b) => b.getBoundingClientRect());
      return { ill: r(".pl-illustration"), h: r(".pl-empty__heading"), empty: r(".pl-empty"), gap: btns[1]!.left - btns[0]!.right, w: window.innerWidth };
    });
    expect(Math.round(m.h.top - m.ill.bottom)).toBe(24);
    expect(Math.round(m.gap)).toBe(24);
    expect(Math.round(m.ill.width)).toBe(440);
    expect(m.empty.width).toBeLessThanOrEqual(440);
    expect(Math.abs(m.ill.left + m.ill.width / 2 - (m.empty.left + m.empty.width / 2))).toBeLessThan(1);
    await p.context().close();
  }, 30_000);

  it("at 320 px the illustration scales down with its ratio and the page does not scroll sideways", async () => {
    for (const theme of ["light", "dark"] as const) {
      const p = await open("emptystate--dashboards-first", theme, 320);
      const m = await p.evaluate(() => {
        const s = document.querySelector(".pl-illustration svg")!.getBoundingClientRect();
        return { w: s.width, h: s.height, scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth };
      });
      expect(m.w).toBeLessThan(440);
      expect(Math.abs(m.w / m.h - 440 / 240)).toBeLessThan(0.02);
      expect(m.scroll).toBeLessThanOrEqual(m.client);
      await p.context().close();
    }
  }, 30_000);

  it("an illustration is centred in a box wider than itself (07 in a 1000 px canvas)", async () => {
    const p = await open("emptystate--illustrations", "light", 1400);
    const m = await p.evaluate(() => {
      const box = document.createElement("div");
      box.style.width = "1000px";
      const ill = document.querySelectorAll(".pl-illustration")[6]!.cloneNode(true) as HTMLElement;
      box.append(ill);
      document.body.append(box);
      const b = box.getBoundingClientRect();
      const r = ill.getBoundingClientRect();
      return { off: Math.abs(r.x + r.width / 2 - (b.x + b.width / 2)), w: r.width };
    });
    expect(m.w).toBe(720);
    expect(m.off).toBeLessThan(1);
    await p.context().close();
  }, 30_000);
});
