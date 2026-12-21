import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of nav-hover-line (issue #1206; app-navigation "Top bar", widget-inspector "Tabs",
 * theme-tokens "surface-hover"), written by the tester from the delta specs only. The real backend serves the built app
 * at 1440 px; colours are the hex values the spec names; pixels are read from a real screenshot. Skipped without a
 * build or a browser. #1205 is not accepted: the first page tab keeps no left padding and nothing takes a negative margin.
 * Assumed: the page tab bar of #/alerts/reports is the one with 48 px tabs; the main bar is the `banner`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type RGB = [number, number, number];
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let browser: Any;
let decoder: Any;
let s: Service;
let ready = false;
let token = "";

const HOVER: Record<string, RGB> = { light: [240, 231, 220], dark: [45, 46, 50] };
const STRONG: Record<string, RGB> = { light: [190, 176, 162], dark: [74, 75, 80] };
const ACCENT: Record<string, RGB> = { light: [212, 64, 26], dark: [255, 106, 61] };
const css = (c: RGB) => `rgb(${c.join(", ")})`;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-nav-hover-line: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(
      pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href
    );
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-nav-hover-line: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const t = await s.api("POST", "/api/v1/tokens", { name: "pt-nhl-editor", role: "editor", expiresInDays: 1 });
  expect(t.status).toBe(201);
  token = t.body.token;
  decoder = await (await browser.newContext()).newPage();
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Opts = { dark?: boolean; reduced?: boolean; width?: number; hash?: string };
async function open(o: Opts = {}) {
  const context = await browser.newContext({
    viewport: { width: o.width ?? 1440, height: 900 },
    colorScheme: o.dark ? "dark" : "light",
    reducedMotion: o.reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, token);
  await page.goto(`http://127.0.0.1:${s.port}/#${o.hash ?? "/dashboards"}`);
  await page.locator("main h1").first().waitFor();
  await page.waitForLoadState("networkidle").catch(() => undefined);
  return { page, context };
}
const navLink = (page: Any, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });
const tabs = (page: Any) => page.getByRole("tablist").first().getByRole("tab");
const away = (page: Any) => page.mouse.move(700, 600);
const settle = (page: Any) => page.waitForTimeout(450);

/** Colours of the pixels at the given absolute page rows (x = column), from a real screenshot. */
async function pixels(page: Any, x: number, ys: number[]): Promise<RGB[]> {
  const y0 = Math.min(...ys);
  const h = Math.max(...ys) - y0 + 1;
  const png = (await page.screenshot({ clip: { x, y: y0, width: 1, height: h } })).toString("base64");
  const flat: number[] = await decoder.evaluate(async (b64: string) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    return [...g.getImageData(0, 0, img.width, img.height).data];
  }, png);
  return ys.map((y) => {
    const i = (y - y0) * 4;
    return [flat[i]!, flat[i + 1]!, flat[i + 2]!] as RGB;
  });
}
const box = (loc: Any) => loc.evaluate((e: HTMLElement) => {
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom };
});
const pseudo = (loc: Any) => loc.evaluate((e: HTMLElement) => {
  const c = getComputedStyle(e, "::after");
  const r = getComputedStyle(e);
  return {
    content: c.content, bg: c.backgroundColor, width: parseFloat(c.width), height: parseFloat(c.height), bottom: c.bottom,
    transform: c.transform, position: c.position, tDur: c.transitionDuration, tProp: c.transitionProperty,
    hostBg: r.backgroundColor, hostRadius: r.borderRadius, hostColor: r.color, hostTDur: r.transitionDuration, hostTProp: r.transitionProperty,
  };
});
const tok = (page: Any, v: string) => page.evaluate((n: string) => {
  const d = document.createElement("div");
  d.style.color = `var(${n})`;
  document.body.append(d);
  const c = getComputedStyle(d).color;
  d.remove();
  return c;
}, v);

describe("nav-hover-line", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const theme of ["light", "dark"] as const) {
    const dark = theme === "dark";

    describe(`top bar link (${theme})`, () => {
      // it.fails until nav-hover-line implementation merges
      it.fails("3.1 an unselected link: no fill and a transparent line at rest; on hover surface-hover, radius 0, 56 px high, text-default label, same width", async () => {
        const { page, context } = await open({ dark });
        const link = navLink(page, "Sources");
        await away(page);
        await settle(page);
        const before = { b: await box(link), p: await pseudo(link) };
        expect(before.p.hostBg).toBe("rgba(0, 0, 0, 0)");
        expect(before.p.bg === "rgba(0, 0, 0, 0)" || before.p.content === "none", "transparent line at rest").toBe(true);
        expect(before.p.hostColor).toBe(await tok(page, "--color-text-muted"));
        await link.hover();
        await settle(page);
        const on = { b: await box(link), p: await pseudo(link) };
        expect(on.p.hostBg).toBe(css(HOVER[theme]!));
        expect(on.p.hostRadius).toMatch(/^0(px)?$/);
        expect(on.b.h).toBe(56);
        expect(on.b.w, "width unchanged").toBe(before.b.w);
        expect(on.p.hostColor).toBe(await tok(page, "--color-text-default"));
        await context.close();
      });

      // it.fails until nav-hover-line implementation merges
      it.fails("3.2 the hover line: a 2 px border-strong line on the bar's bottom edge, as wide as the link; the row above is the fill (computed and pixels)", async () => {
        const { page, context } = await open({ dark });
        const link = navLink(page, "Sources");
        await link.hover();
        await settle(page);
        const p = await pseudo(link);
        const b = await box(link);
        expect(p.content).not.toBe("none");
        expect(p.bg).toBe(css(STRONG[theme]!));
        expect(p.height).toBe(2);
        expect(p.width).toBeCloseTo(b.w, 0);
        const bottom = Math.round(b.bottom);
        const x = Math.round(b.x + b.w / 2);
        const [r1, r2, above] = await pixels(page, x, [bottom - 1, bottom - 2, bottom - 3]);
        expect(r1).toEqual(STRONG[theme]);
        expect(r2).toEqual(STRONG[theme]);
        expect(above).toEqual(HOVER[theme]);
        // as wide as the link: its first and last columns carry the line too
        for (const xx of [Math.round(b.x) + 1, Math.round(b.x + b.w) - 2]) {
          expect((await pixels(page, xx, [bottom - 1]))[0]).toEqual(STRONG[theme]);
        }
        await context.close();
      });

      // it.fails until nav-hover-line implementation merges
      it.fails("3.3 the current link: hover keeps the 2 px accent-fill line, no border-strong pixel, the fill is surface-hover, aria-current stays; leaving restores", async () => {
        const { page, context } = await open({ dark });
        const link = navLink(page, "Dashboards");
        expect(await link.getAttribute("aria-current")).toBe("page");
        await link.hover();
        await settle(page);
        const b = await box(link);
        const bottom = Math.round(b.bottom);
        const x = Math.round(b.x + b.w / 2);
        const [r1, r2, above] = await pixels(page, x, [bottom - 1, bottom - 2, bottom - 3]);
        expect(r1).toEqual(ACCENT[theme]);
        expect(r2).toEqual(ACCENT[theme]);
        expect(above).toEqual(HOVER[theme]);
        for (const xx of [Math.round(b.x) + 1, Math.round(b.x + b.w) - 2]) {
          for (const px of await pixels(page, xx, [bottom - 1, bottom - 2])) expect(px).not.toEqual(STRONG[theme]);
        }
        expect((await pseudo(link)).hostBg).toBe(css(HOVER[theme]!));
        expect(await link.getAttribute("aria-current")).toBe("page");
        await away(page);
        await settle(page);
        expect((await pseudo(link)).hostBg).toBe("rgba(0, 0, 0, 0)");
        const [a1] = await pixels(page, x, [bottom - 1]);
        expect(a1).toEqual(ACCENT[theme]);
        await context.close();
      });
    });

    describe(`page tabs (${theme})`, () => {
      // it.fails until nav-hover-line implementation merges
      it.fails("3.4 an unselected tab: surface-hover over its full 48 px, radius 0, a 2 px border-strong line over the row's line, label text-default; the other tabs show only the 1 px line", async () => {
        const { page, context } = await open({ dark, hash: "/alerts/reports" });
        await tabs(page).first().waitFor();
        const all = tabs(page);
        const n = await all.count();
        expect(n).toBeGreaterThan(1);
        let idx = -1;
        for (let i = 0; i < n; i++) if ((await all.nth(i).getAttribute("aria-selected")) !== "true") idx = i;
        const tab = all.nth(idx);
        await tab.hover();
        await settle(page);
        const b = await box(tab);
        const p = await pseudo(tab);
        expect(b.h).toBe(48);
        expect(p.hostRadius).toMatch(/^0(px)?$/);
        expect(p.hostColor).toBe(await tok(page, "--color-text-default"));
        expect(p.bg).toBe(css(STRONG[theme]!));
        expect(p.height).toBe(2);
        expect(p.width).toBeCloseTo(b.w + (idx === 0 ? 12 : 0), 0); // the first page tab's line sticks out 12 px (#1205 option D)
        const bottom = Math.round(b.bottom);
        const x = Math.round(b.x + b.w / 2);
        const [r0, rm1, above] = await pixels(page, x, [bottom, bottom - 1, bottom - 2]);
        expect(r0, "line ends 1 px below the tab's box").toEqual(STRONG[theme]);
        expect(rm1).toEqual(STRONG[theme]);
        expect(above).toEqual(HOVER[theme]);
        // an untouched, unselected neighbour keeps only the row's 1 px border-default line
        for (let i = 0; i < n; i++) {
          if (i === idx || (await all.nth(i).getAttribute("aria-selected")) === "true") continue;
          const nb = await box(all.nth(i));
          const [l0, l1] = await pixels(page, Math.round(nb.x + nb.w / 2), [Math.round(nb.bottom), Math.round(nb.bottom) - 1]);
          expect(l0).not.toEqual(STRONG[theme]);
          expect(l1).not.toEqual(STRONG[theme]);
        }
        await context.close();
      });

      it("3.5 the selected tab: the accent indicator covers the hover line, the fill shows, no border-strong pixel under it", async () => {
        const { page, context } = await open({ dark, hash: "/alerts/reports" });
        const tab = page.getByRole("tab", { selected: true }).first();
        await tab.waitFor();
        await tab.hover();
        await settle(page);
        const b = await box(tab);
        const bottom = Math.round(b.bottom);
        for (const x of [Math.round(b.x) + 1, Math.round(b.x + b.w / 2), Math.round(b.x + b.w) - 2]) {
          const [r0, r1, above] = await pixels(page, x, [bottom, bottom - 1, bottom - 3]);
          expect(r0).toEqual(ACCENT[theme]);
          expect(r1).toEqual(ACCENT[theme]);
          expect(above).toEqual(HOVER[theme]);
        }
        await context.close();
      });

      // #1205 option D: the first page tab's fill and line stick out one space-3 (12 px) to the left of the inset line
      for (const [width, inset, out] of [[1440, 40, 12], [800, 24, 12], [400, 16, 0]] as const) {
        // it.fails until nav-hover-line implementation merges
        it.fails(`3.9 the first (unselected) page tab at ${width} px: fill and 2 px line start ${out} px left of the inset line (${inset}), label, row line and other tabs do not move (no negative margin)`, async () => {
          const { page, context } = await open({ dark, width, hash: "/alerts/reports" });
          const all = tabs(page);
          const first = all.first();
          await first.waitFor();
          expect(await first.getAttribute("aria-selected")).not.toBe("true");
          await away(page);
          await settle(page);
          const label = () => first.evaluate((e: HTMLElement) => {
            const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode()!;
            const r = document.createRange();
            r.selectNodeContents(t);
            return r.getBoundingClientRect().x;
          });
          const n = await all.count();
          const boxes = async () => Promise.all(Array.from({ length: n }, (_, i) => box(all.nth(i))));
          const before = { l: await label(), b: await boxes() };
          expect(Math.round(before.b[0]!.x), "the tab's box is on the inset line").toBe(inset);
          expect(Math.round(before.l), "the label is on the inset line").toBe(inset);
          const bottom = Math.round(before.b[0]!.bottom);
          await first.hover();
          await settle(page);
          const on = { l: await label(), b: await boxes(), p: await pseudo(first) };
          expect(on.l, "the label does not move").toBe(before.l);
          expect(on.b, "no tab moves or resizes").toEqual(before.b);
          const x0 = inset - out;
          // below 640 px the tab list is a scroll box: the line is drawn fully inside it, on the box's last 2 rows (bottom - 1, bottom - 2)
          const lineY = width < 640 ? bottom - 1 : bottom;
          expect((await pseudo(first)).height, "2 px tall").toBe(2);
          const [fill, line] = await pixels(page, x0, [bottom - 5, lineY]);
          expect(fill, "fill starts out px before the inset line").toEqual(HOVER[theme]);
          expect(line, "line starts there too").toEqual(STRONG[theme]);
          if (out > 0) {
            const [fillOut, lineOut] = await pixels(page, x0 - 1, [bottom - 5, lineY]);
            expect(fillOut, "nothing before it").not.toEqual(HOVER[theme]);
            expect(lineOut).not.toEqual(STRONG[theme]);
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no horizontal scroll").toBe(true);
          expect(on.p.width).toBeCloseTo(on.b[0]!.w + out, 0);
          // the row's own 1 px line still starts at the inset line (nothing of it before)
          await away(page);
          await settle(page);
          const [pre, post] = await pixels(page, inset - 2, [bottom, bottom - 5]);
          expect(pre, "the row's line does not start before the inset line").toEqual(post);
          await context.close();
        });
      }

      // it.fails until nav-hover-line implementation merges
      it.fails("3.10 the selected first page tab hovered (1440 px): fill from 28 px, no border-strong pixel on it, accent indicator from 40 px, label does not move", async () => {
        const { page, context } = await open({ dark, hash: "/alerts" });
        const first = tabs(page).first();
        await first.waitFor();
        expect(await first.getAttribute("aria-selected")).toBe("true");
        const bottom = Math.round((await box(first)).bottom);
        const b = await box(first);
        await first.hover();
        await settle(page);
        const [fill, out1, out0, in1, in0] = await pixels(page, 28, [bottom - 5, bottom - 1, bottom, bottom - 1, bottom]);
        expect(fill, "fill from 28 px").toEqual(HOVER[theme]);
        for (const px of [out1, out0]) {
          expect(px).not.toEqual(STRONG[theme]);
          expect(px).not.toEqual(ACCENT[theme]);
        }
        void in1; void in0;
        const mid = Math.round(b.x + b.w / 2);
        for (const px of await pixels(page, mid, [bottom - 1, bottom])) expect(px).toEqual(ACCENT[theme]);
        for (const px of await pixels(page, 41, [bottom - 1, bottom])) expect(px, "indicator from 40 px").toEqual(ACCENT[theme]);
        for (const px of await pixels(page, 38, [bottom - 1, bottom])) expect(px, "not before 40 px").not.toEqual(ACCENT[theme]);
        for (const x of [30, mid, Math.round(b.x + b.w) - 2]) for (const px of await pixels(page, x, [bottom - 1, bottom])) expect(px).not.toEqual(STRONG[theme]);
        await context.close();
      });

      // it.fails until nav-hover-line implementation merges
      it.fails("3.10 the second page tab hovers with no outset: the fill starts at its own left edge", async () => {
        const { page, context } = await open({ dark, hash: "/alerts" }); // Alerts (first) is selected, Reports is the unselected second tab
        const all = tabs(page);
        await all.first().waitFor();
        const target = all.nth(1);
        expect(await target.getAttribute("aria-selected")).not.toBe("true");
        const b = await box(target);
        await target.hover();
        await settle(page);
        const bottom = Math.round(b.bottom);
        const x0 = Math.round(b.x);
        const [inFill, inLine] = await pixels(page, x0 + 1, [bottom - 5, bottom]);
        expect(inFill).toEqual(HOVER[theme]);
        expect(inLine).toEqual(STRONG[theme]);
        const [outFill] = await pixels(page, x0 - 3, [bottom - 5]);
        expect(outFill, "no outset").not.toEqual(HOVER[theme]);
        await context.close();
      });

      // it.fails until nav-hover-line implementation merges
      it.fails("3.11 hovering the first tab changes no layout: no horizontal scroll, the boxes of tabs and the page are equal before and after, also with reduced motion", async () => {
        for (const reduced of [false, true]) {
          const { page, context } = await open({ dark, reduced, hash: "/alerts/reports" });
          const first = tabs(page).first();
          await first.waitFor();
          await away(page);
          await settle(page);
          const snap = () => page.evaluate(() => {
            const r = (e: Element) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; };
            return {
              scroll: document.documentElement.scrollWidth <= window.innerWidth,
              main: r(document.querySelector("main")!),
              tabs: [...document.querySelectorAll('[role="tab"]')].map(r),
              tables: [...document.querySelectorAll("main table, main [role=table], main [role=grid]")].map(r),
            };
          });
          const before = await snap();
          await first.hover();
          await settle(page);
          const on = await snap();
          expect(on).toEqual(before);
          expect(on.scroll).toBe(true);
          expect((await pseudo(first)).bg, "the line is drawn").toBe(css(STRONG[theme]!));
          await context.close();
        }
      });
    });
  }

  describe("reduced motion and timing", () => {
    /** Records the host's box and the pseudo's computed transform, width and height every frame while the pointer enters and leaves. */
    async function frames(page: Any, loc: Any) {
      await loc.evaluate((e: HTMLElement) => {
        const w = window as Any;
        w.__f = [];
        const tick = () => {
          const r = e.getBoundingClientRect();
          const c = getComputedStyle(e, "::after");
          w.__f.push([r.x, r.y, r.width, r.height, c.transform, c.width, c.height]);
          w.__raf = requestAnimationFrame(tick);
        };
        tick();
      });
      await loc.hover();
      await page.waitForTimeout(500);
      await away(page);
      await page.waitForTimeout(500);
      return page.evaluate(() => {
        cancelAnimationFrame((window as Any).__raf);
        return (window as Any).__f as unknown[][];
      });
    }
    const steady = (f: unknown[][]) => {
      expect(f.length).toBeGreaterThan(10);
      // the host's box, and the pseudo's transform, width and height, never change between frames
      for (const row of f) expect(row).toEqual(f[0]);
    };

    for (const reduced of [true, false]) {
      for (const kind of ["link", "tab"] as const) {
        it(`${kind}: the line's box never moves or resizes between frames while hovered in and out (${reduced ? "reduced motion" : "motion allowed"})`, async () => {
          const { page, context } = await open({ reduced, hash: kind === "tab" ? "/alerts/reports" : "/dashboards" });
          const loc = kind === "link" ? navLink(page, "Sources") : tabs(page).first();
          await loc.waitFor();
          await away(page);
          steady(await frames(page, loc));
          await context.close();
        });
      }
    }

    for (const kind of ["link", "tab"] as const) {
      // it.fails until nav-hover-line implementation merges
      it.fails(`${kind}: under reduced motion the line is border-strong once the transition ends, and transparent again after leaving`, async () => {
        const { page, context } = await open({ reduced: true, hash: kind === "tab" ? "/alerts/reports" : "/dashboards" });
        const loc = kind === "link" ? navLink(page, "Sources") : tabs(page).first();
        await loc.waitFor();
        await loc.hover();
        await settle(page);
        expect((await pseudo(loc)).bg).toBe(css(STRONG.light!));
        await away(page);
        await settle(page);
        expect((await pseudo(loc)).bg).toBe("rgba(0, 0, 0, 0)");
        await context.close();
      });
    }

    it("the moving accent line still follows the current link under reduced motion", async () => {
      const { page, context } = await open({ reduced: true });
      await navLink(page, "Sources").click();
      await page.waitForFunction(() => document.querySelector('nav a[aria-current="page"]')?.textContent?.includes("Sources"));
      expect(await navLink(page, "Dashboards").getAttribute("aria-current")).toBeNull();
      await context.close();
    });

    for (const kind of ["link", "tab"] as const) {
      // it.fails until nav-hover-line implementation merges
      it.fails(`3.7 ${kind}: the line's transition changes only its colour over the same duration as the host's colour (motion allowed)`, async () => {
        const { page, context } = await open({ hash: kind === "tab" ? "/alerts/reports" : "/dashboards" });
        const loc = kind === "link" ? navLink(page, "Sources") : tabs(page).first();
        await loc.waitFor();
        const p = await pseudo(loc);
        const split = (v: string) => v.split(",").map((x) => x.trim());
        const props = split(p.tProp);
        const durs = split(p.tDur);
        const hostProps = split(p.hostTProp);
        const hostDurs = split(p.hostTDur);
        const at = (ps: string[], ds: string[], name: string) => ds[Math.min(ps.indexOf(name), ds.length - 1)];
        expect(props).toEqual(["background-color"]);
        expect(parseFloat(durs[0]!)).toBeGreaterThan(0);
        expect(durs[0]).toBe(at(hostProps, hostDurs, "color"));
        expect(durs[0]).toBe(at(hostProps, hostDurs, "background-color"));
        await context.close();
      });
    }
  });

  describe("keyboard and narrow screens", () => {
    it("Tab to a link: focus ring is drawn, no hover fill and no hover line without the pointer", async () => {
      const { page, context } = await open();
      await away(page);
      const link = navLink(page, "Sources");
      for (let i = 0; i < 20 && !(await link.evaluate((e: HTMLElement) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
      expect(await link.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      await settle(page);
      const p = await pseudo(link);
      expect(p.hostBg).toBe("rgba(0, 0, 0, 0)");
      expect(p.bg === "rgba(0, 0, 0, 0)" || p.content === "none", "no hover line").toBe(true);
      const ring = await link.evaluate((e: HTMLElement) => {
        const c = getComputedStyle(e);
        return { w: c.outlineWidth, st: c.outlineStyle, col: c.outlineColor, sh: c.boxShadow };
      });
      const td = await tok(page, "--color-text-default");
      expect(
        (ring.st !== "none" && ring.w === "2px" && ring.col === td) || ring.sh.includes(td),
        `2 px text-default ring: ${JSON.stringify(ring)}`,
      ).toBe(true);
      await context.close();
    });

    it("Tab to a page tab: a focus ring is drawn and no hover line shows without the pointer", async () => {
      const { page, context } = await open({ hash: "/alerts/reports" });
      await away(page);
      const sel = page.getByRole("tab", { selected: true }).first();
      await sel.focus();
      await page.keyboard.press("ArrowLeft"); // roving focus moves to the first tab with the keyboard
      const t = page.locator('[role="tab"]:focus').first();
      await t.waitFor();
      await settle(page);
      const p = await pseudo(t);
      const isSel = (await t.getAttribute("aria-selected")) === "true";
      expect(p.bg === "rgba(0, 0, 0, 0)" || p.content === "none" || isSel, "no hover line").toBe(true);
      expect(p.hostBg, "no hover fill").not.toBe(css(HOVER.light!));
      const ring = await t.evaluate((e: HTMLElement) => {
        const c = getComputedStyle(e);
        return { st: c.outlineStyle, sh: c.boxShadow };
      });
      expect(ring.st !== "none" || ring.sh !== "none", "a ring").toBe(true);
      await context.close();
    });

    // it.fails until nav-hover-line implementation merges
    it.fails("below 640 px the tab list scrolls and the hover line is on the tab's bottom edge inside the scroll box", async () => {
      const { page, context } = await open({ width: 600, hash: "/alerts/reports" });
      const list = page.getByRole("tablist").first();
      await list.waitFor();
      expect(await list.evaluate((e: HTMLElement) => ["auto", "scroll"].includes(getComputedStyle(e).overflowX))).toBe(true);
      const tab = tabs(page).first();
      await tab.hover();
      await settle(page);
      const b = await box(tab);
      const lb = await box(list);
      const p = await pseudo(tab);
      expect(p.bg).toBe(css(STRONG.light!));
      expect(p.height).toBe(2);
      const bottom = Math.round(b.bottom);
      expect(bottom, "inside the scroll box").toBeLessThanOrEqual(Math.round(lb.bottom));
      const [r1, r2] = await pixels(page, Math.round(b.x + b.w / 2), [bottom - 1, bottom - 2]);
      expect(r1).toEqual(STRONG.light);
      expect(r2).toEqual(STRONG.light);
      await context.close();
    });
  });
});
