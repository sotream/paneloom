/**
 * Layout check of the hover line (nav-hover-line): the Storybook build (`storybook-static`) is served from 127.0.0.1 and the forced-hover stories (`forced.tsx`) are opened
 * in Chromium in the light and the dark theme. What must hold: a hovered link and a hovered page tab take the `surface-hover` fill over their full box, with no radius; their
 * 2 px `border-strong` line sits on the bottom edge (1 px below a tab's box, 0 px below 640 px) and is as wide as the box; a hovered box is as wide as an unhovered one; the
 * accent line of the current link and of the selected tab is above the hover line; no item or tab has a negative margin. #1205: the first page tab's hover fill and line stick
 * out `space-3` left of the inset line at 640 px and wider (none below 640 px), the selected tab has no hover line, and no other tab has an outset. Offline: any other origin fails the run.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Page } from "playwright-core";

const root = resolve(import.meta.dirname, "../storybook-static");
if (!existsSync(join(root, "iframe.html"))) throw new Error("packages/storybook/storybook-static is missing: run `pnpm build-storybook` first");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".ico": "image/x-icon" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = resolve(root, path === "" ? "iframe.html" : path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const address = server.address();
const origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;

/** The tokens as the stylesheet resolves them (the designer's hexes, as rgb()). */
const THEMES = {
  light: { fill: "rgb(240, 231, 220)", line: "rgb(190, 176, 162)", accent: "rgb(212, 64, 26)" },
  dark: { fill: "rgb(45, 46, 50)", line: "rgb(74, 75, 80)", accent: "rgb(255, 106, 61)" },
} as const;
type Theme = keyof typeof THEMES;

/** Everything measured in the page, as plain numbers and strings; the expectations are written below, not read from the app. */
type Measure = {
  items: { kind: "nav" | "tab"; first: boolean; text: string; hovered: boolean; selected: boolean; box: { left: number; width: number; top: number; bottom: number; height: number }; radius: string; fill: string; after: { height: string; bottom: string; left: string; width: string; bg: string }; before: { content: string; left: string; bg: string }; negativeMargin: boolean }[];
  cover: Record<string, string>;
  listLeft: number;
};

async function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const items: Measure["items"] = [];
    const isNav = (el: Element) => el.matches(".pl-nav-item");
    const all = [...document.querySelectorAll(".pl-nav-item, .pl-tabs__tab")];
    for (const el of all) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const after = getComputedStyle(el, "::after");
      const before = getComputedStyle(el, "::before");
      const margins = [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft].map(parseFloat);
      items.push({
        kind: isNav(el) ? "nav" : "tab",
        first: el.matches(".pl-tabs--page .pl-tabs__tab:first-of-type"),
        text: el.textContent?.trim() ?? "",
        hovered: el.matches(".force-hover .pl-nav-item, .force-tab-first .pl-tabs__tab:first-of-type, .force-tab-second .pl-tabs__tab:nth-of-type(2), :hover"),
        selected: el.matches('[aria-current="page"], [aria-selected="true"]'),
        box: { left: r.left, width: r.width, top: r.top, bottom: r.bottom, height: r.height },
        radius: cs.borderTopLeftRadius,
        fill: cs.backgroundColor,
        after: { height: after.height, bottom: after.bottom, left: after.left, width: after.width, bg: after.backgroundColor },
        before: { content: before.content, left: before.left, bg: before.backgroundColor },
        negativeMargin: margins.some((m) => m < 0),
      });
    }
    // Pointer events on the lines are switched on for the probe only: elementFromPoint skips pointer-events: none.
    const probe = document.createElement("style");
    probe.textContent = ".pl-appnav__line, .pl-tabs__indicator { pointer-events: auto !important; }";
    document.head.append(probe);
    const cover: Record<string, string> = {};
    for (const sel of [".pl-appnav__line", ".pl-tabs__indicator"]) {
      document.querySelectorAll<HTMLElement>(sel).forEach((line, n) => {
        const r = line.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        cover[`${sel} ${n}`] = hit === line ? "line" : `${hit?.tagName}.${hit?.className}`;
      });
    }
    probe.remove();
    const list = document.querySelector(".pl-tabs__list");
    return { items, cover, listLeft: list ? list.getBoundingClientRect().left : -1 };
  });
}

const problems: string[] = [];
let checked = 0;
const browser = await chromium.launch({ headless: true, ...(process.env["A11Y_BROWSER"] && { executablePath: process.env["A11Y_BROWSER"] }) });
try {
  const cases: { id: string; width: number }[] = [
    { id: "navitem--states", width: 1440 },
    { id: "appnav--hover", width: 1440 },
    { id: "tabs--hover-page-tabs", width: 1440 },
    { id: "tabs--hover-page-tabs", width: 800 },
    { id: "tabs--hover-page-tabs", width: 390 },
  ];
  for (const theme of Object.keys(THEMES) as Theme[]) {
    const t = THEMES[theme];
    for (const c of cases) {
      const where = `[${theme}, ${c.id}, ${c.width} px]`;
      const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", viewport: { width: c.width, height: 900 }, colorScheme: theme });
      const page = await context.newPage();
      page.on("request", (req) => {
        if (!req.url().startsWith(origin)) problems.push(`${where} request outside the local origin: ${req.url()}`);
      });
      await page.addInitScript((th) => document.documentElement.setAttribute("data-theme", th), theme);
      await page.goto(`${origin}/iframe.html?id=${c.id}&viewMode=story`, { waitUntil: "load" });
      await page.waitForSelector(".pl-nav-item, .pl-tabs__tab", { timeout: 20_000 });
      await page.evaluate(() => document.fonts.ready);
      // the selected first page tab of the third bar is hovered for real (no forced class)
      if (c.id === "tabs--hover-page-tabs") await page.locator(".pl-tabs--page").nth(2).locator(".pl-tabs__tab").first().hover();
      await page.waitForTimeout(400); // the colour transition of hover (reduced motion keeps the colour fade)
      const m = await measure(page);
      checked++;
      const hovered = m.items.filter((i) => i.hovered);
      if (!hovered.length) problems.push(`${where} no forced-hover item found`);
      for (const i of m.items) {
        if (i.negativeMargin) problems.push(`${where} "${i.text}" has a negative margin`);
        // #1205: only the first page tab's hover sticks out, by space-3, and only at 640 px and wider
        const outset = i.kind === "tab" && i.first && c.width >= 640 ? 12 : 0;
        if (i.kind === "tab" && i.first && i.before.content === "none") problems.push(`${where} the first tab has no hover layer`);
        if (i.kind === "tab" && !i.first && i.before.content !== "none") problems.push(`${where} "${i.text}" has a ::before (an outset) it should not have`);
        if (i.kind === "tab" && i.first && i.box.left !== m.listLeft) problems.push(`${where} the first tab's box starts at ${i.box.left}, the row at ${m.listLeft}`);
        if (i.kind === "tab" && i.first && parseFloat(i.before.left) !== -outset && i.before.content !== "none") problems.push(`${where} the first tab's hover layer starts at ${i.before.left}, it should be -${outset}px`);
        if (i.kind === "tab" && i.first && (i.after.left !== `-${outset}px` && !(outset === 0 && i.after.left === "0px"))) problems.push(`${where} the first tab's line starts at ${i.after.left}, it should be -${outset}px`);
        if (!i.hovered) {
          if (i.kind === "tab" && i.after.bg !== "rgba(0, 0, 0, 0)") problems.push(`${where} "${i.text}" shows a hover line without hover`);
          continue;
        }
        const fillOn = i.kind === "tab" && i.first ? i.before.bg : i.fill;
        if (fillOn !== t.fill) problems.push(`${where} "${i.text}" fill is ${fillOn}, it should be ${t.fill}`);
        if (i.kind === "tab" && i.first && i.fill !== "rgba(0, 0, 0, 0)") problems.push(`${where} "${i.text}" has its own hover fill; the outset is its ::before`);
        if (i.radius !== "0px") problems.push(`${where} "${i.text}" radius is ${i.radius}`);
        // a selected tab keeps its indicator and shows no hover line; every other hovered item has the 2 px line
        if (i.selected && i.kind === "tab") {
          if (i.after.bg !== "rgba(0, 0, 0, 0)") problems.push(`${where} selected "${i.text}" shows a hover line`);
          continue;
        }
        if (i.after.height !== "2px") problems.push(`${where} "${i.text}" line is ${i.after.height} high, it should be 2px`);
        if (i.after.bg !== t.line) problems.push(`${where} "${i.text}" line is ${i.after.bg}, it should be ${t.line}`);
        // the tab's line is 1 px below its box (the row's line is under it), 0 px below 640 px; the link's sits on its bottom edge
        const expectBottom = i.kind === "nav" ? "0px" : c.width < 640 ? "0px" : "-1px";
        if (i.after.bottom !== expectBottom) problems.push(`${where} "${i.text}" line bottom is ${i.after.bottom}, it should be ${expectBottom}`);
        if (Math.abs(parseFloat(i.after.width) - (i.box.width + outset)) > 0.5) problems.push(`${where} "${i.text}" line is ${i.after.width} wide, the box is ${i.box.width}`);
      }
      // a hovered box is as wide as the same item unhovered (the same text, the same weight)
      for (const h of hovered) {
        const same = m.items.find((i) => !i.hovered && i.text === h.text && i.kind === h.kind);
        if (same && Math.abs(same.box.width - h.box.width) > 0.5) problems.push(`${where} "${h.text}" is ${h.box.width} px wide hovered and ${same.box.width} px unhovered`);
      }
      for (const [sel, who] of Object.entries(m.cover)) {
        if (who !== "line") problems.push(`${where} ${sel} is not above the hover line (the hit is ${who})`);
      }
      if (c.id === "appnav--hover" && !m.cover[".pl-appnav__line 0"]) problems.push(`${where} no accent line under the current link`);
      if (c.id === "tabs--hover-page-tabs" && !m.cover[".pl-tabs__indicator 0"]) problems.push(`${where} no indicator`);
      if (c.id === "tabs--hover-page-tabs") for (const sel of [".pl-tabs__indicator 0", ".pl-tabs__indicator 1", ".pl-tabs__indicator 2"]) if (m.cover[sel] === undefined) problems.push(`${where} ${sel} missing`);
      if (c.id === "tabs--hover-page-tabs" && c.width === 1440) {
        // #1205 review: a focused first tab, also hovered, keeps its focus ring whole. The ring is a box-shadow 2-4 px outside the tab; sample it in a screenshot.
        await page.evaluate(() => document.querySelectorAll(".pl-tabs--page")[2]!.querySelector(".pl-tabs__tab")!.setAttribute("data-probe", "1"));
        let focused = false;
        for (let n = 0; n < 10 && !focused; n++) {
          await page.keyboard.press("Tab");
          focused = await page.evaluate(() => document.activeElement?.getAttribute("data-probe") === "1" && document.activeElement.matches(":focus-visible"));
        }
        if (!focused) problems.push(`${where} the first tab cannot take keyboard focus`);
        const probe = page.locator('[data-probe="1"]');
        await probe.hover();
        await page.waitForTimeout(400);
        const box = await probe.boundingBox();
        const want = await probe.evaluate((el) => getComputedStyle(el).color);
        if (box) {
          const x0 = Math.floor(box.x) - 6;
          const shot = await page.screenshot({ clip: { x: x0, y: box.y, width: 12, height: box.height } });
          const px = await page.evaluate(async (b64) => {
            const img = new Image();
            img.src = `data:image/png;base64,${b64}`;
            await img.decode();
            const cv = document.createElement("canvas");
            cv.width = img.width;
            cv.height = img.height;
            const g = cv.getContext("2d")!;
            g.drawImage(img, 0, 0);
            const d = g.getImageData(3, Math.floor(img.height / 2), 1, 1).data;
            return [d[0], d[1], d[2]];
          }, shot.toString("base64"));
          const rgb = want.match(/\d+/g)!.slice(0, 3).map(Number);
          if (px.some((v, k) => Math.abs(v - rgb[k]!) > 8)) problems.push(`${where} the focus ring of the hovered first tab is ${px}, it should be ${rgb} (text-default): the hover layer covers it`);
        }
        await page.evaluate(() => document.querySelector("[data-probe]")?.removeAttribute("data-probe"));
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`nav-hover layout: ${checked} pages checked, ${problems.length} problem(s)`);
for (const p of problems) console.log(`  ${p}`);
if (problems.length) process.exitCode = 1;
