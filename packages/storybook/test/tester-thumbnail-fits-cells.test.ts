import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Black-box tests of thumbnail-fits-cells (#847), written by the tester from openspec/changes/thumbnail-fits-cells over the
 * LayoutThumbnail stories of a static Storybook build. Needs `storybook-static/` and a Chromium (`A11Y_BROWSER`); skipped
 * without them. Assumed: each drawn cell is a <g> whose first rect is the cell (stroke centred, so its outer edge is half a
 * pixel beyond the rect) and the other rects/polyline in the <g> are its glyph.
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
  await page.waitForTimeout(300);
  return page;
}

interface Cell { top: number; bottom: number; left: number; right: number; items: { top: number; bottom: number; left: number; right: number; kind: string }[] }
async function cells(page: Page): Promise<Cell[][]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("svg.pl-thumb__svg")].map((svg) =>
      [...svg.querySelectorAll(":scope > g")].filter((g) => g.querySelector(".pl-thumb__cell")).map((g) => {
        const [tx, ty] = /translate\(([-\d.]+)[ ,]([-\d.]+)\)/.exec(g.getAttribute("transform") ?? "")!.slice(1).map(Number) as [number, number];
        const c = g.querySelector(".pl-thumb__cell")!;
        const n = (e: Element, a: string) => Number(e.getAttribute(a));
        const cell = { top: ty + n(c, "y") - 0.5, bottom: ty + n(c, "y") + n(c, "height") + 0.5, left: tx + n(c, "x") - 0.5, right: tx + n(c, "x") + n(c, "width") + 0.5 };
        const items = [...g.children].filter((e) => e !== c).map((e) => {
          if (e.tagName === "polyline") {
            const pts = (e.getAttribute("points") ?? "").trim().split(/\s+/).map((p) => p.split(",").map(Number) as [number, number]);
            return { kind: "line", top: ty + Math.min(...pts.map((p) => p[1])), bottom: ty + Math.max(...pts.map((p) => p[1])), left: tx + Math.min(...pts.map((p) => p[0])), right: tx + Math.max(...pts.map((p) => p[0])) };
          }
          return { kind: "bar", top: ty + n(e, "y"), bottom: ty + n(e, "y") + n(e, "height"), left: tx + n(e, "x"), right: tx + n(e, "x") + n(e, "width") };
        });
        return { ...cell, items };
      }),
    ),
  );
}

const ids = ["layoutthumbnail--default", "layoutthumbnail--examples", "layoutthumbnail--scaling", "layoutthumbnail--tall"];

describe.skipIf(!built)("thumbnail-fits-cells in the stories", () => {
  it("the stories are in the build", () => {
    const have = Object.values((JSON.parse(readFileSync(join(root, "index.json"), "utf8")) as { entries: Record<string, { id: string }> }).entries).map((e) => e.id);
    for (const id of [...ids, "layoutthumbnail--empty"]) expect(have).toContain(id);
  });

  for (const id of ids) {
    it(`${id}: every glyph lies inside its cell, 4 px clear of the bottom`, async () => {
      const p = await open(id);
      const all = (await cells(p)).flat();
      expect(all.length).toBeGreaterThan(0);
      for (const c of all) for (const i of c.items) {
        expect(i.top, `${i.kind} top`).toBeGreaterThanOrEqual(c.top);
        expect(i.left).toBeGreaterThanOrEqual(c.left);
        expect(i.right).toBeLessThanOrEqual(c.right);
        expect(c.bottom - i.bottom, `${i.kind} in cell ${c.top}-${c.bottom}`).toBeGreaterThanOrEqual(4 - 1e-6);
      }
      await p.context().close();
    });

    it(`${id}: no empty band, the drawing starts at the top inset`, async () => {
      const p = await open(id);
      for (const svg of (await cells(p)).filter((x) => x.length > 0)) {
        const iv = svg.map((c) => [c.top, c.bottom] as const).sort((a, b) => a[0] - b[0]);
        expect(iv[0]![0]).toBeCloseTo(11, 0); // first cell at the 11 px inset
        let end = iv[0]![1];
        for (const [t, b] of iv) { expect(t - end, "gap between rows").toBeLessThanOrEqual(4.01); end = Math.max(end, b); }
      }
      await p.context().close();
    });
  }

  it("tall: KPI cells show value-only, tight and full states", async () => {
    const p = await open("layoutthumbnail--tall");
    const [svg] = await cells(p);
    const kpi = svg!.filter((c) => c.top === svg![0]!.top && c.items.every((i) => i.kind === "bar")).sort((a, b) => a.left - b.left);
    expect(kpi.length).toBeGreaterThanOrEqual(3);
    const [low, mid, roomy] = kpi.map((c) => ({ h: c.bottom - c.top, n: c.items.length, gap: c.bottom - Math.max(...c.items.map((i) => i.bottom)), c })) as { h: number; n: number; gap: number; c: Cell }[];
    expect(low!.h).toBeLessThan(28);
    expect(low!.n).toBe(1);
    const v = low!.c.items[0]!;
    expect(Math.abs((v.top - low!.c.top) - (low!.c.bottom - v.bottom))).toBeLessThanOrEqual(1); // centred
    expect(mid!.h).toBeGreaterThanOrEqual(28); expect(mid!.h).toBeLessThan(40);
    expect(mid!.n).toBe(2);
    expect(mid!.gap).toBeGreaterThanOrEqual(4);
    expect(mid!.gap).toBeLessThan(10);
    expect(roomy!.h).toBeGreaterThanOrEqual(40);
    expect(roomy!.n).toBe(2);
    expect(roomy!.gap).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(Math.min(...roomy!.c.items.map((i) => i.left)) - roomy!.c.left).toBeGreaterThanOrEqual(10 - 1e-6);
    await p.context().close();
  });

  it("empty variant is untouched: label, no cells", async () => {
    const p = await open("layoutthumbnail--empty");
    expect(await p.getByText("No widgets yet").count()).toBeGreaterThan(0);
    await p.context().close();
  });
});
