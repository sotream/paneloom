import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30_000 });

/*
 * Black-box Storybook browser checks of version-history-two-lines (dialog-notice "Version row" and "The list dialog",
 * tooltip, chat-panel "The collapse button has no fill at rest"), written by the tester from openspec/changes/version-history-two-lines
 * only and read off the rendered stories (found in index.json by title and name). The cut of the text is measured with
 * scrollHeight against clientHeight. Skipped without a storybook build or a browser.
 */

const root = resolve(import.meta.dirname, "../storybook-static");
const hasBrowser = Boolean(process.env["A11Y_BROWSER"]) || existsSync(chromium.executablePath());
const built = existsSync(join(root, "index.json")) && hasBrowser;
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

async function open(id: string, theme: Theme = "light", o: { reduced?: boolean; width?: number; height?: number } = {}): Promise<Page> {
  const context: BrowserContext = await browser.newContext({ reducedMotion: o.reduced ? "reduce" : "no-preference", serviceWorkers: "block", viewport: { width: o.width ?? 1280, height: o.height ?? 900 }, colorScheme: theme });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme}`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "*{caret-color:transparent!important}" });
  return page;
}
const close = (p: Page) => p.context().close();
type IndexEntry = { id: string; title: string; name: string; type: string };
function findStory(title: string, name: RegExp): string {
  const idx = JSON.parse(readFileSync(join(root, "index.json"), "utf8")) as { entries: Record<string, IndexEntry> };
  const all = Object.values(idx.entries).filter((e) => e.type === "story" && e.title === title);
  const hit = all.find((e) => name.test(e.name));
  if (!hit) throw new Error(`no story ${title} / ${name}; found: ${all.map((e) => e.name).join(", ")}`);
  return hit.id;
}

/** The rows of a story: for each VersionRow the text box, the row box, the meta and the Restore button. */
const measureRows = (p: Page) =>
  p.evaluate(() => {
    const buttonsOrCurrent = [...document.querySelectorAll<HTMLElement>("#storybook-root button, #storybook-root *")].filter((e) => (e.tagName === "BUTTON" && /Restor/.test(e.textContent ?? "")) || (e.children.length === 0 && e.textContent === "Current"));
    return buttonsOrCurrent.map((b) => {
      let row: HTMLElement = b;
      while (row.parentElement && row.getBoundingClientRect().height < 40) row = row.parentElement;
      const rr = row.getBoundingClientRect();
      const leaves = [...row.querySelectorAll<HTMLElement>("*")].filter((e) => e.children.length === 0 && (e.textContent ?? "").trim() !== "");
      const text = leaves.find((e) => !/·/.test(e.textContent ?? "") && e.textContent !== "Current" && !/Restor/.test(e.textContent ?? ""))!;
      const meta = leaves.find((e) => /·|^\d\d:\d\d$/.test(e.textContent ?? ""))!;
      const tr = text.getBoundingClientRect();
      const cs = getComputedStyle(text);
      return {
        label: (b.textContent ?? "").trim(), rowH: rr.height - parseFloat(getComputedStyle(row).borderTopWidth), text: text.textContent, textH: tr.height, lineH: parseFloat(cs.lineHeight), scrollH: text.scrollHeight, clientH: text.clientHeight,
        padTop: tr.top - rr.top - parseFloat(getComputedStyle(row).borderTopWidth), padBottom: rr.bottom - tr.bottom,
        metaTop: meta ? meta.getBoundingClientRect().top - tr.top : null, metaWhole: meta ? meta.scrollWidth <= meta.clientWidth : null,
      };
    });
  });

describe.skipIf(!built)("version-history-two-lines: VersionRow", () => {
  for (const theme of THEMES) {
    it(`a long name is cut at two lines: scrollHeight above clientHeight, 40 px box, row 64 px; a short one is 44 px (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", /long/i), theme, { reduced: true });
      const rows = await measureRows(p);
      expect(rows.length).toBeGreaterThanOrEqual(2);
      const long = rows[0]!;
      expect(long.clientH, "two lines of body text").toBeCloseTo(2 * long.lineH, 0);
      expect(long.scrollH, "the text needs more than two lines").toBeGreaterThan(long.clientH);
      expect(long.rowH).toBe(64);
      expect([long.padTop, long.padBottom]).toEqual([12, 12]);
      const short = rows[1]!;
      expect(short.clientH).toBeCloseTo(short.lineH, 0);
      expect(short.scrollH).toBeLessThanOrEqual(short.clientH);
      expect(short.rowH).toBe(44);
      expect([short.padTop, short.padBottom]).toEqual([12, 12]);
      await close(p);
    });

    it(`the two-lines story: a text that fits in two lines is whole (not cut), the row 64 px or 44 px by its lines, no tooltip (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", /two/i), theme, { reduced: true });
      const rows = await measureRows(p);
      for (const r of rows) {
        const lines = Math.round(r.clientH / r.lineH);
        expect([1, 2], r.text ?? "").toContain(lines);
        expect(r.rowH, r.text ?? "").toBe(lines === 2 ? 64 : 44);
        if (lines === 2 && r.scrollH <= r.clientH) {
          await p.getByText(r.text!, { exact: true }).first().hover();
          await p.waitForTimeout(800);
          expect(await p.getByRole("tooltip").count(), "a text that fits has no tooltip").toBe(0);
          await p.mouse.move(2, 2);
        }
      }
      await close(p);
    });

    it(`the meta is whole and on the first line, the 84 px area is on the first line, Restore is 28 px high and not clipped (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", /long/i), theme, { reduced: true });
      const rows = await measureRows(p);
      const long = rows[0]!;
      expect(long.metaWhole).toBe(true);
      expect(long.metaTop!, "the meta starts on the first line").toBeLessThan(long.lineH);
      const b = p.getByRole("button", { name: "Restore", exact: true }).first();
      const m = await b.evaluate((e) => {
        const r = e.getBoundingClientRect();
        let row = e as HTMLElement;
        while (row.parentElement && row.getBoundingClientRect().height < 40) row = row.parentElement;
        const rr = row.getBoundingClientRect();
        const area = e.parentElement!.getBoundingClientRect();
        // every ancestor up to the row either lets the button overflow or contains it
        const clipped: string[] = [];
        for (let a = e.parentElement as HTMLElement | null; a && a !== row.parentElement; a = a.parentElement) {
          const ov = getComputedStyle(a);
          if (/(hidden|clip|auto|scroll)/.test(ov.overflowX + ov.overflowY)) {
            const ar = a.getBoundingClientRect();
            if (r.top < ar.top - 0.5 || r.bottom > ar.bottom + 0.5 || r.left < ar.left - 0.5 || r.right > ar.right + 0.5) clipped.push(a.className);
          }
        }
        // the four corners (5 px in, inside the radius) hit the button or a child of it
        const pts: [number, number][] = [[r.left + 5, r.top + 5], [r.right - 5, r.top + 5], [r.left + 5, r.bottom - 5], [r.right - 5, r.bottom - 5]];
        const hits = pts.map(([x, y]) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); });
        return { h: r.height, w: r.width, area: area.width, top: r.top - rr.top, bottom: rr.bottom - r.bottom, left: r.left - rr.left, right: rr.right - r.right, clipped, hits };
      });
      expect(m.h).toBe(28);
      expect(m.area).toBe(84);
      expect(m.w).toBeLessThanOrEqual(84);
      expect(m.top, "inside the row, top").toBeGreaterThanOrEqual(0);
      expect(m.bottom, "inside the row, bottom").toBeGreaterThanOrEqual(0);
      expect(m.top, "on the first line of the text, not centred on the row").toBeLessThan(20);
      expect(m.clipped, "no overflow-hidden ancestor clips it").toEqual([]);
      expect(m.hits, "its corners are on top").toEqual([true, true, true, true]);
      await close(p);
    });
  }

  it("every row of the long-name story has its right area at the same x, whatever the line count", async () => {
    const p = await open(findStory("Product/VersionRow", /long/i), "light", { reduced: true });
    const xs = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>("#storybook-root button")].filter((b) => /Restor/.test(b.textContent ?? "")).map((b) => b.parentElement!.getBoundingClientRect().left));
    expect(xs.length).toBeGreaterThanOrEqual(2);
    expect(new Set(xs.map((x) => Math.round(x))).size).toBe(1);
    await close(p);
  });
});

describe.skipIf(!built)("version-history-two-lines: Version history dialog", () => {
  for (const theme of THEMES)
    it(`the list at 375 px: the box is 343 px, every row is 44 or 64 px, the cut text is two lines, nothing scrolls sideways (${theme})`, async () => {
      const p = await open(findStory("Product/Version history", /list.*phone/i), theme, { reduced: true });
      const d = p.getByRole("dialog", { name: "Version history" });
      await d.waitFor();
      expect(Math.round((await d.boundingBox())!.width)).toBe(343);
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const rows = await d.evaluate((e) =>
        [...e.querySelectorAll<HTMLElement>("button")].filter((b) => /Restore/.test(b.textContent ?? "")).map((b) => {
          let n = b as HTMLElement;
          while (n.parentElement && n.getBoundingClientRect().height < 40) n = n.parentElement;
          const leaves = [...n.querySelectorAll<HTMLElement>("*")].filter((x) => x.children.length === 0 && (x.textContent ?? "").trim() !== "" && !/·|Restor|Current/.test(x.textContent ?? ""));
          const t = leaves[0];
          return { h: n.getBoundingClientRect().height - parseFloat(getComputedStyle(n).borderTopWidth), lines: t ? Math.round(t.clientHeight / parseFloat(getComputedStyle(t).lineHeight)) : 0, over: t ? t.scrollWidth > t.clientWidth + 1 : false };
        }),
      );
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        expect([44, 64]).toContain(r.h);
        expect(r.h).toBe(r.lines === 2 ? 64 : 44);
        expect(r.over, "the text wraps, it is not cut sideways").toBe(false);
      }
      await close(p);
    });

  it("no tooltip opens when the dialog opens and focus goes to Close; hover and Tab away and back still open it", async () => {
    const p = await open(findStory("Product/Version history", /list.*many/i), "light", { reduced: true });
    const d = p.getByRole("dialog", { name: "Version history" });
    await d.waitFor();
    const close_ = d.getByRole("button", { name: "Close", exact: true });
    expect(await close_.evaluate((e) => e === document.activeElement), "initial focus is on Close").toBe(true);
    await p.waitForTimeout(1000);
    expect(await p.getByRole("tooltip").count(), "no tooltip because a script moved the focus").toBe(0);
    await close_.hover();
    await p.getByRole("tooltip").first().waitFor({ timeout: 3000 });
    await p.mouse.move(2, 2);
    await p.waitForTimeout(300);
    expect(await p.getByRole("tooltip").count()).toBe(0);
    // keyboard: leave the button and come back
    await p.keyboard.press("Tab");
    await p.keyboard.press("Shift+Tab");
    await p.getByRole("tooltip").first().waitFor({ timeout: 3000 });
    await close(p);
  });
});

describe.skipIf(!built)("version-history-two-lines: Tooltip wraps", () => {
  for (const width of [320, 375, 768, 1280])
    for (const theme of THEMES)
      it(`a long text wraps: at most 240 px wide, taller than 24 px, nothing cut, inside the viewport (${width} px, ${theme})`, async () => {
        const p = await open(findStory("Feedback/Tooltip", /long/i), theme, { reduced: true, width, height: 700 });
        const trigger = p.locator("#storybook-root button").first();
        await trigger.hover();
        const tip = p.getByRole("tooltip").first();
        await tip.waitFor({ timeout: 3000 });
        await p.waitForTimeout(250);
        const m = await tip.evaluate((e) => {
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          return { w: r.width, h: r.height, minH: cs.minHeight, left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight, ellipsis: cs.textOverflow === "ellipsis", cut: e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1, text: e.textContent };
        });
        expect(m.w).toBeLessThanOrEqual(240);
        expect(m.h).toBeGreaterThan(24);
        expect(m.minH).toBe("24px");
        expect(m.ellipsis).toBe(false);
        expect(m.cut, "the whole text is readable").toBe(false);
        expect(m.left).toBeGreaterThanOrEqual(0);
        expect(m.right).toBeLessThanOrEqual(m.vw);
        expect(m.top).toBeGreaterThanOrEqual(0);
        expect(m.bottom).toBeLessThanOrEqual(m.vh);
        await close(p);
      });

  it("a short text keeps the 24 px bubble", async () => {
    const p = await open(findStory("Feedback/Tooltip", /default/i), "light", { reduced: true });
    await p.locator("#storybook-root button").first().hover();
    const tip = p.getByRole("tooltip").first();
    await tip.waitFor({ timeout: 3000 });
    expect(Math.round((await tip.boundingBox())!.height)).toBe(24);
    await close(p);
  });
});

describe.skipIf(!built)("version-history-two-lines: Collapse Ask AI", () => {
  for (const theme of THEMES)
    it(`at rest it has aria-expanded true and no fill; hover has a fill that goes with the pointer (${theme})`, async () => {
      const p = await open(findStory("Product/Chat", /^expanded$/i), theme, { reduced: true });
      const b = p.getByRole("button", { name: /^(Collapse|Close) Ask AI$/ }).first();
      await b.waitFor();
      expect(await b.getAttribute("aria-expanded")).toBe("true");
      await p.mouse.move(2, 2);
      await p.waitForTimeout(300);
      const bg = () => b.evaluate((e) => getComputedStyle(e).backgroundColor);
      expect(await bg()).toMatch(/^rgba\(0, 0, 0, 0\)$|^transparent$/);
      await b.hover();
      await p.waitForTimeout(300);
      const hovered = await bg();
      expect(hovered).not.toMatch(/^rgba\(0, 0, 0, 0\)$|^transparent$/);
      await p.mouse.move(2, 2);
      await p.waitForTimeout(300);
      expect(await bg()).toMatch(/^rgba\(0, 0, 0, 0\)$|^transparent$/);
      await close(p);
    });

  it("the strip's Open Ask AI keeps aria-expanded false", async () => {
    const p = await open(findStory("Product/Chat", /^collapsed$/i), "light", { reduced: true });
    const b = p.getByRole("button", { name: "Open Ask AI" }).first();
    await b.waitFor();
    expect(await b.getAttribute("aria-expanded")).toBe("false");
    await close(p);
  });
});
