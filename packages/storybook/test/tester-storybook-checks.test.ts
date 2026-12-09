import { createServer, type Server } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Black-box Storybook browser checks, written by the tester from the specs and read off the rendered stories:
 * - alerts-review-448 7.4: BarRow and DataTable row hover (bar-chart "BarRow", data-table "DataTable"), light and dark.
 * - alerts-review-448 7.5: line chart points and the tooltip motion scenarios (line-chart "Tooltip and crosshair").
 * - canvas-row-height 3.3 and alerts-review-448 7.4: the Storybook Frame 6x4 is 336 px high.
 * - alerts-review-448 8.1: evidence only (screenshots and contrast numbers of the Other row on hover), no assertion.
 * Tokens are read as computed values in the page, through a probe element inside the story's themed wrapper. Needs
 * `storybook-static/` and a Chromium (A11Y_BROWSER); skipped without them.
 *
 * Assumed: the stories linechart--in-shell, barchart--rows, barchart--folded and datatable--sizes are the fixtures; the
 * plot is the one `[role=group][tabindex=0]`; the card, crosshair and points are found by data-testid
 * (chart-tooltip, chart-crosshair) and by the circle of radius 5; opacity/transform motion is read from the Web
 * Animations API (element.getAnimations()), whatever CSS made it.
 */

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
const toMs = (s: string) => (s.endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000);
const T = {
  color: ["color-surface-hover", "color-surface-sunken", "color-surface-default", "color-surface-popover", "color-border-control", "color-text-default", "color-text-muted", "color-text-subtle", "data-series-1", "data-series-other"],
  len: ["radius-control", "layout-row-unit", "layout-gutter"],
  ms: ["motion-duration-hover", "motion-duration-fast", "motion-duration-base"],
  ease: ["motion-ease-standard", "motion-ease-enter", "motion-ease-exit"],
};
const TRANSPARENT = /^rgba\(0, 0, 0, 0\)$|^transparent$/;

describe.skipIf(!built)("Storybook checks", () => {
  it("the tokens resolve to values (sanity)", async () => {
    const p = await open("barchart--rows");
    const t = await tokens(p, T);
    for (const n of [...T.color, ...T.len, ...T.ms, ...T.ease]) expect(t[n], n).toBeTruthy();
    expect(t["color-surface-sunken"]).not.toBe(t["color-surface-default"]);
    await close(p);
  });

  // ---- canvas-row-height 3.3 / alerts-review-448 7.4: Frame 6x4 is 336 px
  describe("Frame 6x4", () => {
    for (const id of ["linechart--in-shell", "barchart--folded", "datatable--sizes"])
      it(`${id}: the 6x4 frame is 336 px high, the tokens' h x row unit + (h - 1) x gutter`, async () => {
        const p = await open(id);
        const t = await tokens(p, { len: ["layout-row-unit", "layout-gutter"] });
        expect(parseFloat(t["layout-row-unit"]!) * 4 + parseFloat(t["layout-gutter"]!) * 3).toBe(336);
        const heights = await p.evaluate(() => [...document.querySelectorAll("section.pl-shell")].map((s) => ({ title: s.getAttribute("aria-label"), frame: s.parentElement!.getBoundingClientRect().height, cols: s.parentElement!.getBoundingClientRect().width })));
        expect(heights.length).toBeGreaterThan(0);
        const unit = parseFloat(t["layout-row-unit"]!);
        const six = heights.filter((h) => Math.abs(h.cols - unit * 1.5 * 6) < 1 || Math.abs(h.cols - unit * 1.5 * 4) < 1);
        const fourHigh = heights.filter((h) => h.frame === 336);
        expect(fourHigh.length, JSON.stringify(heights)).toBeGreaterThan(0);
        expect(six.length).toBeGreaterThan(0);
        await close(p);
      });
  });

  // ---- 7.4: row hover
  for (const theme of THEMES) {
    it(`BarRow hover: the whole row is surface-hover with radius-control, the label text-default, other rows unchanged (${theme})`, async () => {
      const p = await open("barchart--rows", theme);
      const t = await tokens(p, T);
      const rows = p.locator("li.pl-bar-row, li[data-kind]");
      expect(await rows.count()).toBe(4);
      const snap = () => rows.evaluateAll((els) => els.map((e) => { const l = e.querySelector("[class*=label]") as HTMLElement; return { bg: getComputedStyle(e).backgroundColor, radius: getComputedStyle(e).borderTopLeftRadius + "|" + getComputedStyle(e).borderBottomRightRadius, label: getComputedStyle(l).color }; }));
      const before = await snap();
      for (const b of before) expect(b.bg).toMatch(TRANSPARENT);
      expect(before[0]!.label, "default label").toBe(t["color-text-muted"]);
      expect(before[2]!.label, "other label").toBe(t["color-text-subtle"]);
      for (const i of [0, 2, 3]) {
        await rows.nth(i).hover();
        await p.waitForTimeout(400);
        const now = await snap();
        expect(now[i]!.bg, `row ${i} fill`).toBe(t["color-surface-hover"]);
        expect(now[i]!.radius, `row ${i} radius`).toBe(`${t["radius-control"]}|${t["radius-control"]}`);
        expect(now[i]!.label, `row ${i} label`).toBe(t["color-text-default"]);
        for (const j of [0, 1, 2, 3].filter((k) => k !== i)) expect(now[j], `row ${j} while ${i} hovered`).toEqual(before[j]);
      }
      await close(p);
    });

    it(`BarRow hover changes the fill and label colour over motion-duration-hover with motion-ease-standard (${theme})`, async () => {
      const p = await open("barchart--rows", theme);
      const t = await tokens(p, T);
      const li = p.locator("li[data-kind]").nth(1);
      const tr = await li.evaluate((e) => { const l = e.querySelector("[class*=label]") as HTMLElement; const list = (v: string) => v.split(/,\s*(?![^(]*\))/) as string[]; const f = (el: Element) => { const s = getComputedStyle(el); return list(s.transitionProperty).map((prop, i) => ({ prop, d: list(s.transitionDuration)[i % list(s.transitionDuration).length]!, e: list(s.transitionTimingFunction)[i % list(s.transitionTimingFunction).length]! })); }; return { row: f(e), label: f(l) }; });
      const has = (list: { prop: string; d: string; e: string }[], prop: string) => list.find((x) => x.prop === prop || x.prop === "all");
      for (const [list, prop] of [[tr.row, "background-color"], [tr.label, "color"]] as const) {
        const x = has(list, prop);
        expect(x, prop).toBeTruthy();
        expect(toMs(x!.d), prop).toBe(toMs(t["motion-duration-hover"]!));
        expect(x!.e, prop).toBe(t["motion-ease-standard"]);
      }
      await close(p);
    });

    it(`DataTable hover: every cell of the row is surface-hover, first cell left radius-control, last cell right; other rows no fill (${theme})`, async () => {
      const p = await open("datatable--sizes", theme);
      const t = await tokens(p, T);
      const body = p.locator("table:visible").first().locator("tbody tr");
      const n = await body.count();
      expect(n).toBeGreaterThanOrEqual(3);
      const snap = () => body.evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c, i, a) => { const s = getComputedStyle(c); return { bg: s.backgroundColor, tl: s.borderTopLeftRadius, bl: s.borderBottomLeftRadius, tr: s.borderTopRightRadius, br: s.borderBottomRightRadius, first: i === 0, last: i === a.length - 1 }; })));
      const before = await snap();
      for (const row of before) for (const c of row) expect(c.bg, "no hover fill before hover").not.toBe(t["color-surface-hover"]);
      await body.nth(1).hover();
      await p.waitForTimeout(400);
      const now = await snap();
      const r = t["radius-control"]!;
      for (const c of now[1]!) {
        expect(c.bg).toBe(t["color-surface-hover"]);
        if (c.first) { expect(c.tl).toBe(r); expect(c.bl).toBe(r); }
        if (c.last) { expect(c.tr).toBe(r); expect(c.br).toBe(r); }
        if (!c.first) { expect(c.tl).toBe("0px"); expect(c.bl).toBe("0px"); }
        if (!c.last) { expect(c.tr).toBe("0px"); expect(c.br).toBe("0px"); }
      }
      for (const i of [0, 2]) for (const [k, c] of now[i]!.entries()) expect(c.bg, `row ${i} cell ${k} keeps its fill`).toBe(before[i]![k]!.bg);
      // the header row is not touched by a body-row hover
      const thead = await p.locator("table:visible").first().locator("thead th").evaluateAll((ths) => ths.map((e) => getComputedStyle(e).backgroundColor));
      for (const bg of thead) expect(bg, "header has no fill").not.toBe(t["color-surface-hover"]);
      await close(p);
    });

    it(`DataTable row fill changes over motion-duration-hover with motion-ease-standard (${theme})`, async () => {
      const p = await open("datatable--sizes", theme);
      const t = await tokens(p, T);
      const x = await p.locator("table:visible").first().locator("tbody tr").nth(1).locator("td").first().evaluate((e) => { const list = (v: string) => v.split(/,\s*(?![^(]*\))/) as string[]; const s = getComputedStyle(e); return list(s.transitionProperty).map((prop, i) => ({ prop, d: list(s.transitionDuration)[i % list(s.transitionDuration).length]!, e: list(s.transitionTimingFunction)[i % list(s.transitionTimingFunction).length]! })).find((y) => y.prop === "background-color" || y.prop === "all"); });
      expect(x).toBeTruthy();
      expect(toMs(x!.d)).toBe(toMs(t["motion-duration-hover"]!));
      expect(x!.e).toBe(t["motion-ease-standard"]);
      await close(p);
    });
  }


  // ---- surface-hover-token: the role of the token
  const lumOf = (c: string) => { const [r, g, b] = (c.match(/[\d.]+/g) ?? []).map(Number); const f = (v: number) => { const x = v! / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!); };
  const ratioOf = (a: string, b: string) => { const [x, y] = [lumOf(a), lumOf(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const theme of THEMES)
    it(`surface-hover equals surface-sunken in light, and in dark differs from it and is lighter than surface-default and surface-popover (${theme})`, async () => {
      const p = await open("barchart--rows", theme);
      const t = await tokens(p, T);
      if (theme === "light") expect(t["color-surface-hover"]).toBe(t["color-surface-sunken"]);
      else {
        expect(t["color-surface-hover"]).not.toBe(t["color-surface-sunken"]);
        expect(lumOf(t["color-surface-hover"]!), "vs default").toBeGreaterThan(lumOf(t["color-surface-default"]!));
        expect(lumOf(t["color-surface-hover"]!), "vs popover").toBeGreaterThan(lumOf(t["color-surface-popover"]!));
      }
      await close(p);
    });
  // theme-tokens "Border of a control on the hover fill" (issue #804)
  for (const theme of THEMES) {
    it(`border-control is at least 3:1 on surface-hover (${theme})`, async () => {
      const p = await open("barchart--rows", theme);
      const t = await tokens(p, T);
      expect(ratioOf(t["color-border-control"]!, t["color-surface-hover"]!)).toBeGreaterThanOrEqual(3);
      await close(p);
    });
  }

  // ---- 7.5: line chart
  const plotOf = (p: Page) => p.locator('[role="group"][tabindex="0"]');
  /** x (px from the plot's left) of the points of the first line, read from the drawn polyline plus the partial segment. */
  const pointXs = (p: Page) => p.evaluate(() => {
    const poly = document.querySelector("polyline.pl-lc__line, .pl-lc__series polyline")!;
    const xs = poly.getAttribute("points")!.trim().split(/\s+/).map((s) => parseFloat(s.split(",")[0]!));
    const partial = document.querySelector(".pl-lc__line--partial");
    if (partial) xs.push(parseFloat(partial.getAttribute("x2")!));
    return xs;
  });
  const moveTo = async (p: Page, x: number, y = 100) => { const bb = (await plotOf(p).boundingBox())!; await p.mouse.move(bb.x + x, bb.y + y, { steps: 2 }); };
  /** Opacity/transform animations on the card and the crosshair right now. */
  const anims = (p: Page) => p.evaluate(() => {
    const pick = (el: Element | null) => (el?.getAnimations() ?? []).map((a) => { const e = a.effect as KeyframeEffect; const t = e.getTiming(); const props = new Set<string>([...(("transitionProperty" in a ? [(a as CSSTransition).transitionProperty] : []) as string[]), ...e.getKeyframes().flatMap((k) => Object.keys(k).filter((x) => !["offset", "easing", "composite", "computedOffset"].includes(x)))]); const kf = e.getKeyframes()[0]?.easing as string | undefined; return { props: [...props], duration: t.duration, easing: t.easing !== "linear" ? (t.easing as string) : kf ?? "linear" }; });
    const card = document.querySelector('[data-testid="chart-tooltip"]')?.parentElement ?? null;
    return { card: pick(card), cross: [...pick(document.querySelector('[data-testid="chart-crosshair"]')), ...pick(document.querySelector('[data-testid="chart-crosshair"]')?.parentElement ?? null)], point: pick(document.querySelector("circle.pl-lc__point, .pl-lc__hover circle")) };
  });
  const has = (list: { props: string[]; duration?: string | number | CSSNumericValue | undefined; easing?: string }[], prop: string) => list.filter((a) => a.props.some((x) => x === prop || x === "all"));
  const state = (p: Page) => p.evaluate(() => {
    const tip = document.querySelector('[data-testid="chart-tooltip"]') as HTMLElement | null;
    const card = tip?.parentElement ?? null;
    const cross = document.querySelector('[data-testid="chart-crosshair"]') as SVGElement | null;
    const circle = document.querySelector(".pl-lc__hover circle") as SVGCircleElement | null;
    const plot = document.querySelector('[role="group"][tabindex="0"]')!.getBoundingClientRect();
    return {
      tip: tip?.textContent ?? null,
      cardRect: card ? card.getBoundingClientRect().toJSON() : null,
      cardOpacity: card ? parseFloat(getComputedStyle(card).opacity) : null,
      crossX: cross ? cross.getBoundingClientRect().x : null,
      crossOpacity: cross ? parseFloat(getComputedStyle(cross).opacity) : null,
      cx: circle ? circle.getBoundingClientRect().x + circle.getBoundingClientRect().width / 2 : null,
      plot: plot.toJSON(),
    };
  });

  for (const theme of THEMES)
    it(`points: an 8 px disc in the series colour with a 2 px surface-default ring above the lines, a 1 px text-subtle crosshair (${theme})`, async () => {
      const p = await open("linechart--in-shell", theme);
      const t = await tokens(p, T);
      const xs = await pointXs(p);
      await moveTo(p, xs[8]!);
      await p.waitForTimeout(500);
      const r = await p.evaluate(() => {
        const c = document.querySelector('circle[r="5"]') as SVGCircleElement;
        const line = document.querySelector("polyline.pl-lc__line, .pl-lc__series polyline")!;
        const cross = document.querySelector('[data-testid="chart-crosshair"]') as SVGElement;
        const cs = getComputedStyle(c);
        const tmp = document.createElement("div");
        return { r: c.getAttribute("r"), fill: cs.fill, stroke: cs.stroke, sw: cs.strokeWidth, above: Boolean(line.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING), count: document.querySelectorAll('circle[r="5"]').length, cross: { stroke: getComputedStyle(cross).stroke, sw: getComputedStyle(cross).strokeWidth }, tmp: tmp.nodeName };
      });
      expect(r.count, "one series, one point").toBe(1);
      expect(r.r).toBe("5");
      expect(r.sw).toBe("2px");
      expect(r.stroke).toBe(t["color-surface-default"]);
      expect(r.fill).toBe(t["data-series-1"]);
      expect(r.above, "drawn above the lines").toBe(true);
      expect(r.cross.sw).toBe("1px");
      expect(r.cross.stroke).toBe(t["color-text-subtle"]);
      const s = await state(p);
      expect(Math.abs(s.cx! - s.crossX!), "point on the crosshair").toBeLessThan(1.5);
      await close(p);
    });

  it("the card is 8 px from the crosshair on the right, inside the plot, not over the point", async () => {
    const p = await open("linechart--in-shell");
    const xs = await pointXs(p);
    await moveTo(p, xs[3]!);
    await p.waitForTimeout(500);
    const s = await state(p);
    expect(s.cardRect!.x - (s.crossX! + 0.5)).toBeGreaterThanOrEqual(7);
    expect(s.cardRect!.x - s.crossX!).toBeLessThan(9.5);
    expect(s.cardRect!.x + s.cardRect!.width).toBeLessThanOrEqual(s.plot.x + s.plot.width + 1);
    await close(p);
  });

  it("first appearance: the card and the crosshair fade in over motion-duration-base with motion-ease-enter, no movement", async () => {
    const p = await open("linechart--in-shell");
    const t = await tokens(p, T);
    const xs = await pointXs(p);
    expect((await state(p)).tip).toBeNull();
    await moveTo(p, xs[3]!);
    const a = await anims(p);
    for (const [name, list] of [["card", a.card], ["crosshair", a.cross]] as const) {
      const fades = has(list, "opacity");
      expect(fades.length, `${name} fades in`).toBeGreaterThan(0);
      expect(toMs(String(fades[0]!.duration) + "ms"), name).toBe(toMs(t["motion-duration-base"]!));
      expect(fades[0]!.easing, name).toBe(t["motion-ease-enter"]);
      expect(has(list, "transform"), `${name} does not move on first appearance`).toEqual([]);
    }
    await close(p);
  });

  it("the card travels: values change at once, card and crosshair get a transform transition of motion-duration-fast and motion-ease-standard, points jump", async () => {
    const p = await open("linechart--in-shell");
    const t = await tokens(p, T);
    const xs = await pointXs(p);
    await moveTo(p, xs[3]!);
    await p.waitForTimeout(600);
    const before = await state(p);
    await moveTo(p, xs[4]!);
    const a = await anims(p);
    const s = await state(p);
    expect(s.tip).toContain("Week of 9 Feb");
    expect(s.tip).not.toBe(before.tip);
    for (const [name, list] of [["card", a.card], ["crosshair", a.cross]] as const) {
      const tf = has(list, "transform");
      expect(tf.length, `${name} transitions transform`).toBeGreaterThan(0);
      expect(toMs(String(tf[0]!.duration) + "ms"), name).toBe(toMs(t["motion-duration-fast"]!));
      expect(tf[0]!.easing, name).toBe(t["motion-ease-standard"]);
    }
    expect(a.point, "the points are drawn at the new point at once").toEqual([]);
    expect(Math.abs(s.cx! - (s.plot.x + xs[4]!)), "disc at the 5th point").toBeLessThan(1.5);
    await close(p);
  });

  it("the card flips: on the left at once with no transform transition, the crosshair still moves", async () => {
    const p = await open("linechart--in-shell");
    const xs = await pointXs(p);
    await moveTo(p, xs[3]!);
    await p.waitForTimeout(600);
    await moveTo(p, xs[10]! - 2);
    const a = await anims(p);
    const s = await state(p);
    expect(s.cardRect!.x + s.cardRect!.width, "right edge of the card 8 px left of the crosshair").toBeLessThanOrEqual(s.cx! - 7);
    expect(s.cardRect!.x).toBeGreaterThanOrEqual(s.plot.x - 1);
    expect(has(a.card, "transform"), "no transition for the card").toEqual([]);
    expect(has(a.cross, "transform").length, "crosshair moves").toBeGreaterThan(0);
    await close(p);
  });

  /** Records, per animation frame from the moment `event` fires on the plot, the card's opacity and its opacity animations. */
  const record = (p: Page, event: string) => p.evaluate((ev) => {
    const w = window as unknown as { __rec: { t: number; op: number | null; cross: number | null; circles: number; fades: { duration: unknown; easing: string }[] }[] };
    w.__rec = [];
    const plot = document.querySelector('[role="group"][tabindex="0"]')!;
    const start = (t0: number) => {
      const tick = () => {
        const t = performance.now() - t0;
        const card = document.querySelector('[data-testid="chart-tooltip"]')?.parentElement ?? null;
        const cross = document.querySelector('[data-testid="chart-crosshair"]');
        const fades = (card?.getAnimations() ?? []).filter((a) => { const e = a.effect as KeyframeEffect; return ("transitionProperty" in a && (a as CSSTransition).transitionProperty === "opacity") || e.getKeyframes().some((k) => "opacity" in k); }).map((a) => { const e = a.effect as KeyframeEffect; const te = e.getTiming().easing as string; return { duration: e.getTiming().duration, easing: te !== "linear" ? te : (e.getKeyframes()[0]?.easing as string) ?? "linear" }; });
        w.__rec.push({ t, op: card ? parseFloat(getComputedStyle(card).opacity) : null, cross: cross ? parseFloat(getComputedStyle(cross).opacity) : null, circles: document.querySelectorAll(".pl-lc__hover circle").length, fades });
        if (t < 700) requestAnimationFrame(tick);
      };
      tick();
    };
    plot.addEventListener(ev, () => start(performance.now()), { once: true, capture: true });
  }, event);
  const rec = (p: Page) => p.evaluate(() => (window as unknown as { __rec: { t: number; op: number | null; cross: number | null; circles: number; fades: { duration: unknown; easing: string }[] }[] }).__rec);

  for (const reduced of [false, true])
    it(`leaving the plot: shown at 50 ms, fade out from 100 ms over motion-duration-fast with motion-ease-exit (${reduced ? "reduced motion" : "motion"})`, async () => {
      const p = await open("linechart--in-shell", "light", reduced);
      const t = await tokens(p, T);
      const xs = await pointXs(p);
      await moveTo(p, xs[3]!);
      await p.waitForTimeout(700);
      await record(p, "mouseleave");
      await p.mouse.move(5, 5);
      await p.waitForTimeout(900);
      const r = await rec(p);
      expect(r.length, "recorded").toBeGreaterThan(10);
      const at50 = r.filter((x) => x.t >= 40 && x.t <= 70);
      expect(at50.length).toBeGreaterThan(0);
      for (const x of at50) { expect(x.op, "card at ~50 ms").toBe(1); expect(x.cross, "crosshair at ~50 ms").toBe(1); expect(x.circles, "points at ~50 ms").toBeGreaterThan(0); expect(x.fades, "no fade yet").toEqual([]); }
      for (const x of r.filter((y) => y.t < 90)) expect(x.fades, `no fade at ${x.t | 0} ms`).toEqual([]);
      const first = r.find((x) => x.fades.length > 0);
      expect(first, "a fade starts").toBeTruthy();
      expect(first!.t, "fade starts at about 100 ms").toBeGreaterThanOrEqual(90);
      expect(first!.t).toBeLessThan(180);
      expect(toMs(String(first!.fades[0]!.duration) + "ms")).toBe(toMs(t["motion-duration-fast"]!));
      expect(first!.fades[0]!.easing).toBe(t["motion-ease-exit"]);
      expect(r.at(-1)!.op === null || r.at(-1)!.op === 0, "gone at the end").toBe(true);
      await close(p);
    }, 30_000);

  it("the pointer coming back within 100 ms cancels the leave", async () => {
    const p = await open("linechart--in-shell");
    const xs = await pointXs(p);
    await moveTo(p, xs[3]!);
    await p.waitForTimeout(700);
    await record(p, "mouseleave");
    await p.mouse.move(5, 5);
    await moveTo(p, xs[3]!);
    await p.waitForTimeout(600);
    const r = await rec(p);
    expect(r.length).toBeGreaterThan(10);
    const back = r.filter((x) => x.t > 0 && x.t < 400);
    for (const x of back) expect(x.fades.filter((f) => f.easing !== "" && Number(f.duration) > 0 && x.op !== 1), `no fade-out at ${x.t | 0} ms`).toEqual([]);
    expect(r.at(-1)!.op, "card still shown").toBe(1);
    await close(p);
  });

  it("Escape starts the fade out at once", async () => {
    const p = await open("linechart--in-shell");
    const xs = await pointXs(p);
    await plotOf(p).focus();
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(700);
    expect((await state(p)).tip).not.toBeNull();
    await p.evaluate(() => {
      const w = window as unknown as { __esc: number[] };
      w.__esc = [];
      document.addEventListener("keydown", () => { const t0 = performance.now(); const tick = () => { const card = document.querySelector('[data-testid="chart-tooltip"]')?.parentElement; const op = card ? parseFloat(getComputedStyle(card).opacity) : 0; w.__esc.push(performance.now() - t0, op); if (performance.now() - t0 < 300) requestAnimationFrame(tick); }; tick(); }, { once: true, capture: true });
    });
    await p.keyboard.press("Escape");
    await p.waitForTimeout(500);
    const log = await p.evaluate(() => (window as unknown as { __esc: number[] }).__esc);
    // by 60 ms the opacity has already started to drop (a 100 ms wait would still read 1)
    const early = [];
    for (let i = 0; i < log.length; i += 2) if (log[i]! >= 40 && log[i]! <= 90) early.push(log[i + 1]!);
    expect(early.length).toBeGreaterThan(0);
    expect(Math.min(...early), "already fading by ~60 ms").toBeLessThan(1);
    expect(xs.length).toBeGreaterThan(0);
    await close(p);
  });

  it("reduced motion: nothing moves, the card is at the 5th point at once, first appearance is a fade over motion-duration-fast", async () => {
    const p = await open("linechart--in-shell", "light", true);
    const t = await tokens(p, T);
    const xs = await pointXs(p);
    await moveTo(p, xs[3]!);
    const first = await anims(p);
    for (const [name, list] of [["card", first.card], ["crosshair", first.cross]] as const) {
      const fades = has(list, "opacity");
      expect(fades.length, `${name} fades in`).toBeGreaterThan(0);
      expect(toMs(String(fades[0]!.duration) + "ms"), name).toBe(toMs(t["motion-duration-fast"]!));
      expect(has(list, "transform"), name).toEqual([]);
    }
    await p.waitForTimeout(600);
    await moveTo(p, xs[4]!);
    const a = await anims(p);
    const s = await state(p);
    expect(has(a.card, "transform"), "card").toEqual([]);
    expect(has(a.cross, "transform"), "crosshair").toEqual([]);
    expect(s.tip).toContain("Week of 9 Feb");
    expect(Math.abs(s.cx! - (s.plot.x + xs[4]!))).toBeLessThan(1.5);
    expect(Math.abs(s.crossX! - (s.plot.x + xs[4]!))).toBeLessThan(1.5);
    expect(s.cardRect!.x - s.crossX!, "card placed 8 px from the crosshair at once").toBeLessThan(10);
    await close(p);
  });

  // ---- 8.1: evidence only, no assertion
  for (const theme of THEMES)
    it(`8.1 evidence: the Other row on its surface-hover hover (${theme}), screenshot and contrast`, async () => {
      mkdirSync(SHOTS, { recursive: true });
      const p = await open("barchart--folded", theme);
      const row = p.locator("li[data-kind='other']").first();
      await row.hover();
      await p.waitForTimeout(500);
      const nums = await row.evaluate((li) => {
        const px = (css: string) => { const c = document.createElement("canvas").getContext("2d")!; c.clearRect(0, 0, 1, 1); c.fillStyle = css; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data] as [number, number, number, number]; };
        const lum = ([r, g, b]: number[]) => { const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!); };
        const over = (a: number[], b: number[]) => { const al = a[3]! / 255; return [0, 1, 2].map((i) => a[i]! * al + b[i]! * (1 - al)); };
        const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(over(a, b)), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const bar = li.querySelector("[class*='__bar']") as HTMLElement;
        const fillCss = getComputedStyle(bar).backgroundColor;
        const hoverCss = getComputedStyle(li).backgroundColor;
        let n: Element | null = li.parentElement;
        let normalCss = "rgba(0, 0, 0, 0)";
        while (n && /rgba\(0, 0, 0, 0\)/.test((normalCss = getComputedStyle(n).backgroundColor))) n = n.parentElement;
        const fill = px(fillCss), hover = px(hoverCss), normal = px(normalCss);
        return { fillCss, hoverCss, normalCss, opacity: getComputedStyle(bar).opacity, vsHover: ratio(fill, hover), vsNormal: ratio(fill, normal) };
      });
      const box = (await row.boundingBox())!;
      await p.screenshot({ path: join(SHOTS, `other-hover-${theme}.png`), clip: { x: Math.max(0, box.x - 24), y: Math.max(0, box.y - 28), width: box.width + 48, height: box.height + 56 } });
      writeFileSync(join(SHOTS, `other-hover-${theme}.json`), JSON.stringify(nums, null, 2));
      console.log(`8.1 ${theme}: Other bar ${nums.fillCss} vs hover ${nums.hoverCss} = ${nums.vsHover.toFixed(2)}:1, vs normal ${nums.normalCss} = ${nums.vsNormal.toFixed(2)}:1`);
      await close(p);
    });
  // ---- series-other: the Other bar token, opaque, 3:1 to the row background at rest and on hover
  const OTHER_RGB: Record<Theme, string> = { light: "rgb(140, 127, 115)", dark: "rgb(123, 121, 117)" };
  for (const theme of THEMES)
    it(`series-other: the Other bar is data-series-other (${OTHER_RGB[theme]}), at least 3:1 to the row background at rest and on hover (${theme})`, async () => {
      const p = await open("barchart--folded", theme);
      const t = await tokens(p, { color: ["data-series-other", "color-surface-default", "color-surface-hover"] });
      expect(t["data-series-other"]).toBe(OTHER_RGB[theme]);
      const row = p.locator("li[data-kind='other']").first();
      const read = () => row.evaluate((li) => {
        const lum = ([r, g, b]: number[]) => { const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!); };
        const rgb = (css: string) => (css.match(/[\d.]+/g) ?? []).map(Number);
        const bar = getComputedStyle(li.querySelector("[class*='__bar']") as HTMLElement).backgroundColor;
        return { bar, lum: lum(rgb(bar)), barRgb: rgb(bar) };
      });
      const ratio = (a: string, b: string) => { const lum = ([r, g, bl]: number[]) => { const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(bl!); }; const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number); const [x, y] = [lum(rgb(a)), lum(rgb(b))]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const rest = await read();
      expect(rest.bar, "bar at rest").toBe(t["data-series-other"]);
      expect(ratio(rest.bar, t["color-surface-default"]!), "vs surface-default at rest").toBeGreaterThanOrEqual(3);
      await row.hover();
      await p.waitForTimeout(500);
      const hover = await read();
      expect(await row.evaluate((li) => getComputedStyle(li).backgroundColor)).toBe(t["color-surface-hover"]);
      expect(hover.bar, "bar on hover").toBe(t["data-series-other"]);
      expect(ratio(hover.bar, t["color-surface-hover"]!), "vs surface-hover on hover").toBeGreaterThanOrEqual(3);
      await close(p);
    });
});

/*
 * chat-send-disabled: computed styles of the MessageBox send button (chat-panel "Message box"). The story is found in
 * index.json by title /chat/ and "send" in title or name; one story holds all states (enabled, hover, focus-visible,
 * disabled), so enabled/disabled buttons are picked by aria-disabled; the button is `.pl-msgbox__send`.
 */
describe.skipIf(!built)("chat-send-disabled: send button styles", () => {
  const idOf = (re: RegExp) => {
    const entries = Object.values(JSON.parse(readFileSync(join(root, "index.json"), "utf8")).entries) as { id: string; title: string; name: string; type: string }[];
    const e = entries.find((x) => x.type === "story" && /chat/i.test(x.title) && /send/i.test(x.title + " " + x.name));
    expect(e, `a Chat send button story (${re})`).toBeTruthy();
    return e!.id;
  };
  const sendOf = (p: Page, which: "enabled" | "disabled") => p.locator(which === "enabled" ? ".pl-msgbox__send:not([aria-disabled='true'])" : ".pl-msgbox__send[aria-disabled='true']").first();
  const css = (l: ReturnType<typeof sendOf>) => l.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, color: c.color, cursor: c.cursor, outlineStyle: c.outlineStyle, outlineWidth: c.outlineWidth, boxShadow: c.boxShadow, transform: c.transform }; });
  const NAMES = ["color-surface-action-soft", "color-surface-action-soft-hover", "color-icon-default", "color-border-strong", "color-text-muted"];
  const HEX = { light: { soft: "rgb(230, 218, 207)", hover: "rgb(217, 203, 190)" }, dark: { soft: "rgb(52, 53, 58)", hover: "rgb(63, 64, 69)" } } as const;
  const NOPLATE = /^(transparent|rgba\(0, 0, 0, 0\))$/;
  for (const theme of THEMES) {
    it(`something to send: plate surface-action-soft (${theme === "light" ? "#E6DACF" : "#34353A"}), arrow icon-default; hover and focus surface-action-soft-hover (${theme})`, async () => {
      const p = await open(idOf(/enabled|default/i), theme);
      const t = await tokens(p, { color: NAMES });
      expect(t["color-surface-action-soft"]).toBe(HEX[theme].soft);
      expect(t["color-surface-action-soft-hover"]).toBe(HEX[theme].hover);
      const b = sendOf(p, "enabled");
      const rest = await css(b);
      expect(rest.bg).toBe(t["color-surface-action-soft"]);
      expect(rest.color).toBe(t["color-icon-default"]);
      await b.hover();
      await p.waitForTimeout(400);
      expect((await css(b)).bg, "hover").toBe(t["color-surface-action-soft-hover"]);
      await p.mouse.move(0, 0);
      await p.waitForTimeout(400);
      await b.focus();
      await p.keyboard.press("Shift+Tab");
      await p.keyboard.press("Tab");
      expect(await b.evaluate((e) => e === document.activeElement), "focused by keyboard").toBe(true);
      await p.waitForTimeout(400);
      expect((await css(b)).bg, "focus").toBe(t["color-surface-action-soft-hover"]);
      await close(p);
    });
    it(`empty: no plate, arrow border-strong, not-allowed, no change on hover or press, focus ring visible (${theme})`, async () => {
      const p = await open(idOf(/disabled/i), theme);
      const t = await tokens(p, { color: NAMES });
      const b = sendOf(p, "disabled");
      const rest = await css(b);
      expect(rest.bg, "no plate").toMatch(NOPLATE);
      expect(rest.color).toBe(t["color-border-strong"]);
      expect(rest.cursor).toBe("not-allowed");
      await b.hover();
      await p.waitForTimeout(400);
      expect((await css(b)).bg, "hover").toBe(rest.bg);
      await p.mouse.down();
      await p.waitForTimeout(300);
      const pressed = await css(b);
      expect(pressed.bg, "pressed").toBe(rest.bg);
      expect(pressed.transform, "no press scale").toBe(rest.transform);
      await p.mouse.up();
      await p.mouse.move(0, 0);
      await b.focus();
      await p.keyboard.press("Shift+Tab");
      await p.keyboard.press("Tab");
      expect(await b.evaluate((e) => e === document.activeElement), "focused by keyboard").toBe(true);
      const f = await css(b);
      expect(f.outlineStyle !== "none" && parseFloat(f.outlineWidth) > 0 || f.boxShadow !== "none", `focus ring ${JSON.stringify(f)}`).toBe(true);
      await close(p);
    });
  }
});

/*
 * tabs-indicator-slide (widget-inspector "Tabs"). Assumptions: the Tabs stories are the index entries whose title matches
 * /tabs/i (the one used has at least 3 tabs of different widths, task 1.4); the tab row is role=tablist, tabs role=tab; the
 * indicator is the tablist descendant that is aria-hidden, outside every tab, 2 px high. Geometry is read from
 * getBoundingClientRect (so transform + width both count), transitions from computed style, motion from sampling per frame.
 */
describe.skipIf(!built)("tabs-indicator-slide: the indicator slides", () => {
  const tabsStory = async () => {
    const entries = Object.values(JSON.parse(readFileSync(join(root, "index.json"), "utf8")).entries) as { id: string; title: string; type: string }[];
    const c = entries.filter((x) => x.type === "story" && /tabs/i.test(x.title) && !/inspector/i.test(x.title));
    expect(c.length, "a Tabs story in the Storybook index").toBeGreaterThan(0);
    for (const e of c) {
      const p = await open(e.id);
      const w = await p.getByRole("tab").evaluateAll((t) => t.map((x) => Math.round(x.getBoundingClientRect().width)));
      if (w.length >= 3 && new Set(w).size > 1) return { p, id: e.id };
      await close(p);
    }
    return { p: await open(c[0]!.id), id: c[0]!.id };
  };
  const IND = `(() => {
    const l = document.querySelector('[role=tablist]');
    return [...l.querySelectorAll('[aria-hidden=true]')].filter((e) => !e.closest('[role=tab]') && Math.abs(e.getBoundingClientRect().height - 2) < 0.6);
  })()`;
  const rects = (p: Page) => p.evaluate(`(() => { const i = ${IND}; return { count: i.length, ...(i[0] ? (({ left, width, bottom }) => ({ left, width, bottom }))(i[0].getBoundingClientRect()) : {}) }; })()`) as Promise<{ count: number; left: number; width: number; bottom: number }>;
  const tabRect = (p: Page, i: number) => p.getByRole("tab").nth(i).evaluate((e) => { const r = e.getBoundingClientRect(); return { left: r.left, width: r.width }; });
  /** per-frame samples of the indicator left/width for `ms` milliseconds, started now */
  const sample = (p: Page, ms: number) => p.evaluate(`new Promise((done) => { const out = []; const t0 = performance.now(); const f = () => { const i = ${IND}[0]; const r = i && i.getBoundingClientRect(); out.push({ t: performance.now() - t0, left: r?.left, width: r?.width }); if (performance.now() - t0 < ${ms}) requestAnimationFrame(f); else done(out); }; f(); })`) as Promise<{ t: number; left: number; width: number }[]>;
  /** duration (ms) of the computed transition for one property, "all" counted */
  const trans = (p: Page, prop: string) => p.evaluate(`(() => { const i = ${IND}[0]; const c = getComputedStyle(i); const pr = c.transitionProperty.split(",").map((s) => s.trim()); const du = c.transitionDuration.split(",").map((s) => s.trim()); const ea = c.transitionTimingFunction.split(/,(?![^(]*\\))/).map((s) => s.trim());
    const k = pr.findIndex((x) => x === "${prop}" || x === "all"); if (k < 0) return null; const n = (a) => a[k % a.length]; return { duration: n(du), ease: n(ea) }; })()`) as Promise<{ duration: string; ease: string } | null>;
  const near = (a: number, b: number, tol = 0.75) => Math.abs(a - b) <= tol;

  it("one 2 px accent-fill indicator for the row, whose bottom edge is the row's bottom edge, under the selected tab at rest", async () => {
    const { p } = await tabsStory();
    const t = await tokens(p, { color: ["color-accent-fill"] });
    const r = await rects(p);
    expect(r.count).toBe(1);
    const bg = await p.evaluate(`getComputedStyle(${IND}[0]).backgroundColor`);
    expect(bg).toBe(t["color-accent-fill"]);
    const sel = await p.locator('[role=tab][aria-selected=true]').evaluate((e) => { const b = e.getBoundingClientRect(); const l = document.querySelector("[role=tablist]")!.getBoundingClientRect(); return { left: b.left, width: b.width, listBottom: l.bottom }; });
    expect(near(r.left, sel.left)).toBe(true);
    expect(near(r.width, sel.width)).toBe(true);
    expect(near(r.bottom, sel.listBottom)).toBe(true);
    await close(p);
  });

  it("transform/position and width transition over motion-duration-base with motion-ease-standard (both, together)", async () => {
    const { p } = await tabsStory();
    const t = await tokens(p, { ms: ["motion-duration-base"], ease: ["motion-ease-standard"] });
    // read while it moves: the spec fixes the transition for a selection change, not at rest
    await p.getByRole("tab").nth(1).click();
    const tr = await trans(p, "transform");
    const wd = await trans(p, "width");
    expect(tr, "a transform transition").not.toBeNull();
    expect(wd, "a width transition").not.toBeNull();
    for (const x of [tr!, wd!]) {
      expect(toMs(x.duration)).toBe(toMs(t["motion-duration-base"]!));
      expect(x.ease.replace(/\s/g, "")).toBe(t["motion-ease-standard"]!.replace(/\s/g, ""));
    }
    expect(toMs(t["motion-duration-base"]!)).toBe(200);
    await close(p);
  });

  it("clicking another tab: the same single element travels (in-between positions), ends under the tab in about 200 ms", async () => {
    const { p } = await tabsStory();
    const before = await rects(p);
    const target = await tabRect(p, 1);
    const s = p.evaluate(`0`).then(() => sample(p, 500));
    await p.getByRole("tab").nth(1).click();
    const frames = await s;
    const last = frames[frames.length - 1]!;
    expect(near(last.left, target.left) && near(last.width, target.width), "ends under tab 2").toBe(true);
    const mid = frames.filter((f) => f.left > Math.min(before.left, target.left) + 0.5 && f.left < Math.max(before.left, target.left) - 0.5);
    expect(mid.length, "intermediate frames: it slides, not jumps").toBeGreaterThan(2);
    // the move lasts about 200 ms: from the first frame that left the start to the first frame at the target
    const start = frames.find((f) => !near(f.left, before.left, 0.5))!;
    const end = frames.find((f) => near(f.left, target.left, 0.5) && near(f.width, target.width, 0.5))!;
    expect(end.t - start.t).toBeGreaterThan(120);
    expect(end.t - start.t).toBeLessThan(320);
    expect((await rects(p)).count).toBe(1);
    await close(p);
  });

  it("different widths: position and width animate together and end exactly under the full width of the target tab", async () => {
    const { p } = await tabsStory();
    const n = await p.getByRole("tab").count();
    const widths = await p.getByRole("tab").evaluateAll((t) => t.map((x) => x.getBoundingClientRect().width));
    const from = widths.indexOf(Math.min(...widths)), to = widths.indexOf(Math.max(...widths));
    expect(n).toBeGreaterThanOrEqual(3);
    expect(widths[to]! - widths[from]!, "tabs of different widths in the story").toBeGreaterThan(8);
    await p.getByRole("tab").nth(from).click();
    await p.waitForTimeout(400);
    const a = await rects(p);
    const target = await tabRect(p, to);
    const s = sample(p, 450);
    await p.getByRole("tab").nth(to).click();
    const frames = await s;
    const last = frames[frames.length - 1]!;
    expect(near(last.left, target.left) && near(last.width, target.width)).toBe(true);
    const inter = frames.filter((f) => f.width > a.width + 0.5 && f.width < target.width - 0.5);
    expect(inter.length, "width passes through in-between values").toBeGreaterThan(2);
    // together: while the width is part-way, the position is part-way too (left and right edge both moved)
    for (const f of inter) expect(Math.abs(f.left - a.left) > 0.01 || Math.abs(f.left + f.width - (a.left + a.width)) > 0.01).toBe(true);
    // never wider than the union of both tabs
    const lo = Math.min(a.left, target.left), hi = Math.max(a.left + a.width, target.left + target.width);
    for (const f of frames) { expect(f.left).toBeGreaterThanOrEqual(lo - 1); expect(f.left + f.width).toBeLessThanOrEqual(hi + 1); }
    await close(p);
  });

  it("rapid ArrowRight presses: each activates at once; the indicator retargets from where it is, without jumping back", async () => {
    const { p } = await tabsStory();
    await p.getByRole("tab").first().focus();
    const t3 = await tabRect(p, 2);
    const t1 = await tabRect(p, 0);
    const s = sample(p, 600);
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(60);
    await p.keyboard.press("ArrowRight");
    expect(await p.getByRole("tab").nth(2).getAttribute("aria-selected"), "activated at once").toBe("true");
    const frames = await s;
    const lefts = frames.map((f) => f.left);
    for (let i = 1; i < lefts.length; i++) expect(lefts[i]!, `frame ${i} did not move back`).toBeGreaterThanOrEqual(lefts[i - 1]! - 0.5);
    for (const l of lefts) expect(l).toBeGreaterThanOrEqual(t1.left - 0.5);
    const last = frames[frames.length - 1]!;
    expect(near(last.left, t3.left) && near(last.width, t3.width)).toBe(true);
    await close(p);
  });

  it("first render: the indicator is already under the selected tab at its first frame and nothing animates", async () => {
    const { p, id } = await tabsStory();
    await close(p);
    const context = await browser.newContext({ reducedMotion: "no-preference", serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript(`window.__s = []; window.__t0 = 0; (function f() { const l = document.querySelector('[role=tablist]'); const i = l && [...l.querySelectorAll('[aria-hidden=true]')].find((e) => !e.closest('[role=tab]') && Math.abs(e.getBoundingClientRect().height - 2) < 0.6); const sel = l && l.querySelector('[role=tab][aria-selected=true]'); if (i && sel) { const r = i.getBoundingClientRect(), b = sel.getBoundingClientRect(); window.__t0 = window.__t0 || performance.now(); window.__s.push({ dl: r.left - b.left, dw: r.width - b.width, anim: i.getAnimations().length, ready: document.fonts.status === 'loaded' && performance.now() - window.__t0 > 500 }); } if (window.__s.length < 120) requestAnimationFrame(f); })();`);
    await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:light`, { waitUntil: "load" });
    await page.waitForSelector("[role=tablist]");
    await page.waitForTimeout(800);
    const s = (await page.evaluate("window.__s")) as { dl: number; dw: number; anim: number; ready: boolean }[];
    expect(s.length).toBeGreaterThan(0);
    for (const f of s) expect(f.anim).toBe(0);
    // geometry is strict only after the web font has loaded (a font swap changes tab widths, it is not an animation)
    const ready = s.filter((f) => f.ready);
    expect(ready.length).toBeGreaterThan(0);
    for (const f of ready) { expect(Math.abs(f.dl)).toBeLessThan(1); expect(Math.abs(f.dw)).toBeLessThan(1); }
    await context.close();
  });

  it("reduced motion: no slide (it is under the new tab at once, no position/width duration), colour fades over motion-duration-fast", async () => {
    const entries = Object.values(JSON.parse(readFileSync(join(root, "index.json"), "utf8")).entries) as { id: string; title: string; type: string }[];
    const { p: probe, id } = await tabsStory();
    await close(probe);
    expect(entries.length).toBeGreaterThan(0);
    const p = await open(id, "light", true);
    const t = await tokens(p, { ms: ["motion-duration-fast"] });
    const target = await tabRect(p, 1);
    const s = sample(p, 300);
    await p.getByRole("tab").nth(1).click();
    // read the transitions right after the selection change (not at rest)
    for (const prop of ["transform", "width"]) {
      const x = await trans(p, prop);
      expect(x === null || toMs(x.duration) === 0, `${prop} not transitioned`).toBe(true);
    }
    const bgT = await trans(p, "background-color");
    expect(bgT, "a background-color transition").not.toBeNull();
    expect(toMs(bgT!.duration)).toBe(toMs(t["motion-duration-fast"]!));
    const frames = await s;
    const moving = frames.filter((f) => !near(f.left, frames[0]!.left, 0.5) && !near(f.left, target.left, 0.5));
    expect(moving.length, "no in-between frames").toBe(0);
    const last = frames[frames.length - 1]!;
    expect(near(last.left, target.left) && near(last.width, target.width)).toBe(true);
    await close(p);
  });
});

/*
 * dashboard-card-tilt (specs app-navigation "One hover language for cards" / "Dashboard card tilt", app-shell "Page frame
 * and grid", source-screens "A source card"; design.md decisions 1, 2, 9). Assumptions, from docs/design-system.md and the
 * existing tests, no source read:
 * - Stories: dashboardcard--in-the-grid and sourcecard--in-the-grid (a `.pl-card-grid`, three columns at the story's
 *   1200 px), dashboardcard--states and sourcecard--states for single cards. There is no Dashboards or Sources page story
 *   (the pages are in the frontend), so the gaps are read in the in-the-grid stories; the page side margins are a CSS-text
 *   check in packages/frontend/test/tester-dashboard-card-tilt.test.ts.
 * - Class selectors from the docs: `.pl-dcard`, `.pl-thumb` (the thumbnail, aria-hidden), `.pl-scard`, `.pl-card-grid`,
 *   and from tasks 1.4 `.pl-card-grid--dashboards` (added to the story's grid if the story lacks it).
 * - The leaning element is `.pl-thumb` or an ancestor of it inside the card; its lean is read from the computed transform
 *   matrix (angles from the rotation terms, so it works whether perspective is in the matrix or on a parent).
 * - The rim (design.md decision 2): a ::before or ::after of the thumbnail or its wrappers with a conic-gradient
 *   background or mask, faded by the registered property `--pl-rim` (0 to 1) read from the computed style.
 * - Touch and pen: pointermove events with pointerType touch/pen are dispatched on the card (Playwright's mouse is a mouse).
 * - Waits use 1.5 x the slow duration; the stories may force hover with `.force-hover`, so the real pointer is used.
 */
describe.skipIf(!built)("dashboard-card-tilt", () => {
  const LEAN = `(el) => { const m = getComputedStyle(el).transform; if (!m || m === "none") return { ax: 0, ay: 0, s: 1, none: true };
    const a = m.startsWith("matrix3d") ? m.slice(9, -1).split(",").map(Number) : null;
    if (!a) { const b = m.slice(7, -1).split(",").map(Number); return { ax: 0, ay: 0, s: Math.hypot(b[0], b[1]), none: false }; }
    const s = Math.hypot(a[0], a[1], a[2]) || 1;
    return { ax: Math.atan2(a[6], a[5]) * 180 / Math.PI, ay: Math.atan2(a[8], a[10]) * 180 / Math.PI, s, none: false }; }`;
  /** The lean of the thumbnail (the first of .pl-thumb and its ancestors inside the card that has a transform), plus the transforms of everything else in the card. */
  const state = (p: Page, i = 0) =>
    p.evaluate(
      ([lean, idx]) => {
        const f = eval(lean as string) as (el: Element) => { ax: number; ay: number; s: number; none: boolean };
        const card = document.querySelectorAll(".pl-dcard")[idx as number] as HTMLElement;
        const thumb = card.querySelector(".pl-thumb") as HTMLElement;
        const chain: HTMLElement[] = [];
        for (let n: HTMLElement | null = thumb; n && n !== card; n = n.parentElement) chain.push(n);
        const leaning = chain.map(f).find((x) => !x.none) ?? { ax: 0, ay: 0, s: 1, none: true };
        const others = [...card.querySelectorAll("*")].filter((e) => !chain.includes(e as HTMLElement) && !thumb.contains(e) && getComputedStyle(e).transform !== "none").map((e) => e.className + ":" + getComputedStyle(e).transform);
        // the rim: the max of --pl-rim over the chain's pseudo-elements and elements, and whether a conic pseudo-element exists
        let rim = 0, conic = false;
        for (const el of chain.concat([card])) for (const ps of [null, "::before", "::after"]) {
          const cs = getComputedStyle(el, ps);
          const v = parseFloat(cs.getPropertyValue("--pl-rim")); if (v > rim) rim = v;
          if (ps && /conic-gradient/.test(cs.backgroundImage + cs.maskImage + cs.webkitMaskImage)) conic = true;
        }
        const tilt = ["--pl-tilt-x", "--pl-tilt-y", "--pl-rim-angle"].map((n) => [card, ...card.querySelectorAll("*")].map((e) => (e as HTMLElement).style.getPropertyValue(n) || getComputedStyle(e).getPropertyValue(n)).join("").trim()).join("|");
        return { ...leaning, card: f(card), others, rim, conic, tilt, name: (card.querySelector("a") as HTMLElement).getBoundingClientRect().toJSON(), thumbRect: thumb.getBoundingClientRect().toJSON(), cardTop: card.getBoundingClientRect().top };
      },
      [LEAN, i] as const,
    );
  const sleepFor = (p: Page, ms: number) => p.waitForTimeout(ms);
  const SLOW = 800;

  it("a mouse at a corner of the thumbnail leans it to 7 degrees on both axes, at the centre it does not lean; the card itself has no transform", async () => {
    const p = await open("dashboardcard--in-the-grid");
    const r = (await state(p)).thumbRect;
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await sleepFor(p, SLOW);
    const mid = await state(p);
    expect(Math.abs(mid.ax)).toBeLessThan(0.5);
    expect(Math.abs(mid.ay)).toBeLessThan(0.5);
    await p.mouse.move(r.x + r.width - 1, r.y + 1);
    await sleepFor(p, SLOW);
    const s = await state(p);
    expect(Math.abs(s.ax), "rotateX").toBeGreaterThan(6.3);
    expect(Math.abs(s.ax)).toBeLessThanOrEqual(7.05);
    expect(Math.abs(s.ay), "rotateY").toBeGreaterThan(6.3);
    expect(Math.abs(s.ay)).toBeLessThanOrEqual(7.05);
    expect(s.s, "grows by 2 %").toBeGreaterThan(1.015);
    expect(s.s).toBeLessThan(1.03);
    expect(s.card.none, "the card does not lift or tilt").toBe(true);
    await close(p);
  });

  it("with the pointer on the name row or the meta line the lean is held at the edge (7 degrees, never more)", async () => {
    const p = await open("dashboardcard--in-the-grid");
    const r = (await state(p)).thumbRect;
    await p.mouse.move(r.x + r.width / 2, r.y + r.height + 14); // the name row, horizontally centred
    await sleepFor(p, SLOW);
    const s = await state(p);
    expect(Math.abs(s.ax)).toBeGreaterThan(6.3);
    expect(Math.abs(s.ax)).toBeLessThanOrEqual(7.05);
    expect(Math.abs(s.ay)).toBeLessThan(0.7);
    await p.mouse.move(r.x + r.width - 2, r.y + r.height + 40); // lower right, the meta line
    await sleepFor(p, SLOW);
    const t = await state(p);
    expect(Math.abs(t.ax)).toBeLessThanOrEqual(7.05);
    expect(Math.abs(t.ay)).toBeLessThanOrEqual(7.05);
    await close(p);
  });

  it("the text never moves: the name and meta line keep their box and have no transform while the thumbnail leans", async () => {
    const p = await open("dashboardcard--in-the-grid");
    const before = await state(p);
    const r = before.thumbRect;
    await p.mouse.move(r.x + r.width - 1, r.y + 1);
    await sleepFor(p, SLOW);
    const s = await state(p);
    expect(s.ax).not.toBe(0);
    expect(s.others, "transforms outside the thumbnail").toEqual([]);
    expect(s.name.x).toBe(before.name.x);
    expect(s.name.y).toBe(before.name.y);
    expect(s.name.width).toBe(before.name.width);
    expect(s.cardTop, "no 2 px lift").toBe(before.cardTop);
    await close(p);
  });

  it("the rim fades in on hover (--pl-rim goes 0 to 1 over motion-duration-base) and out on leave, and the thumbnail returns to flat", async () => {
    const p = await open("dashboardcard--in-the-grid");
    const idle = await state(p);
    expect(idle.rim).toBe(0);
    const r = idle.thumbRect;
    await p.mouse.move(r.x + r.width - 1, r.y + 1);
    await sleepFor(p, SLOW);
    const on = await state(p);
    expect(on.conic, "a conic-gradient pseudo-element is the rim").toBe(true);
    expect(on.rim).toBeGreaterThan(0.9);
    await p.mouse.move(2, 2);
    await sleepFor(p, SLOW * 1.5);
    const off = await state(p);
    expect(off.rim).toBe(0);
    expect(Math.abs(off.ax) + Math.abs(off.ay)).toBeLessThan(0.1);
    expect(off.s).toBeCloseTo(1, 2);
    await close(p);
  });

  it("the tilt follows the pointer over motion-duration-fast and returns over motion-duration-slow; the rim fades over motion-duration-base, with motion-ease-standard", async () => {
    const p = await open("dashboardcard--in-the-grid");
    const t = await tokens(p, { ms: ["motion-duration-fast", "motion-duration-slow", "motion-duration-base"], ease: ["motion-ease-standard"] });
    const r = (await state(p)).thumbRect;
    await p.mouse.move(r.x + r.width - 1, r.y + 1);
    await sleepFor(p, 100);
    const read = () =>
      p.evaluate(() => {
        const thumb = document.querySelector(".pl-dcard .pl-thumb") as HTMLElement;
        const out: { el: string; prop: string[]; dur: string[]; ease: string[] }[] = [];
        for (let n: HTMLElement | null = thumb; n && !n.classList.contains("pl-dcard"); n = n.parentElement)
          for (const ps of [null, "::before", "::after"]) { const cs = getComputedStyle(n, ps); out.push({ el: n.className + (ps ?? ""), prop: cs.transitionProperty.split(", "), dur: cs.transitionDuration.split(", "), ease: cs.transitionTimingFunction.split(/, (?![^(]*\))/) }); }
        return out;
      });
    const moving = await read();
    const dursOf = (rows: Awaited<ReturnType<typeof read>>, re: RegExp) => rows.flatMap((x) => x.prop.map((pr, i) => ({ pr, d: x.dur[i % x.dur.length]!, e: x.ease[i % x.ease.length]! }))).filter((x) => re.test(x.pr));
    const tr = dursOf(moving, /^(transform|all)$/);
    expect(tr.length, "a transform transition").toBeGreaterThan(0);
    expect(tr.some((x) => toMs(x.d) === toMs(t["motion-duration-fast"]!) && x.e === t["motion-ease-standard"]), "fast while the pointer moves").toBe(true);
    await p.mouse.move(2, 2);
    await sleepFor(p, 30);
    const leaving = dursOf(await read(), /^(transform|all)$/);
    expect(leaving.some((x) => toMs(x.d) === toMs(t["motion-duration-slow"]!) && x.e === t["motion-ease-standard"]), "slow for the return").toBe(true);
    await close(p);
  });

  it("keyboard focus: focus-ring-canvas on the thumbnail, no lean, no rim", async () => {
    const p = await open("dashboardcard--in-the-grid");
    for (let i = 0; i < 4; i++) {
      await p.keyboard.press("Tab");
      if (await p.evaluate(() => !!document.activeElement?.closest(".pl-dcard") && document.activeElement?.tagName === "A")) break;
    }
    expect(await p.evaluate(() => document.activeElement?.tagName)).toBe("A");
    await sleepFor(p, SLOW);
    const s = await state(p);
    expect(s.none, "no transform on the thumbnail").toBe(true);
    expect(s.rim).toBe(0);
    const ring = await p.evaluate(() => { const probe = document.createElement("div"); document.body.appendChild(probe); probe.style.boxShadow = "var(--effect-focus-ring-canvas)"; const v = getComputedStyle(probe).boxShadow; probe.remove(); return [v, getComputedStyle(document.querySelector(".pl-dcard .pl-thumb")!).boxShadow]; });
    expect(ring[1]).toBe(ring[0]);
    await close(p);
  });

  for (const type of ["touch", "pen"]) {
    it(`${type}: no lean, no scale, no rim (pointer events of type ${type} on the card)`, async () => {
      const p = await open("dashboardcard--in-the-grid");
      const r = (await state(p)).thumbRect;
      await p.evaluate(([t, x, y]) => {
        const card = document.querySelector(".pl-dcard")!;
        for (const n of ["pointerover", "pointerenter", "pointermove"]) card.dispatchEvent(new PointerEvent(n, { pointerType: t as string, clientX: x as number, clientY: y as number, bubbles: n !== "pointerenter", pointerId: 7, isPrimary: true }));
      }, [type, r.x + r.width - 1, r.y + 1]);
      await sleepFor(p, SLOW);
      const s = await state(p);
      expect(s.none).toBe(true);
      expect(s.rim).toBe(0);
      expect(s.tilt.replace(/\|/g, "")).toBe("");
      await close(p);
    });
  }

  it("reduced motion: a hovering mouse gives no lean, no scale and no rim, but the border-strong and shadow-popover remain", async () => {
    const p = await open("dashboardcard--in-the-grid", "light", true);
    const r = (await state(p)).thumbRect;
    await p.mouse.move(r.x + r.width - 1, r.y + 1);
    await sleepFor(p, SLOW);
    const s = await state(p);
    expect(s.none).toBe(true);
    expect(s.rim).toBe(0);
    expect(s.cardTop).toBe((await state(p)).cardTop);
    const want = await p.evaluate(() => { const pr = document.createElement("div"); document.body.appendChild(pr); pr.style.borderColor = "var(--color-border-strong)"; pr.style.boxShadow = "var(--effect-shadow-popover)"; const o = [getComputedStyle(pr).borderTopColor, getComputedStyle(pr).boxShadow]; pr.remove(); return o; });
    const got = await p.evaluate(() => { const cs = getComputedStyle(document.querySelector(".pl-dcard .pl-thumb")!); return [cs.borderTopColor, cs.boxShadow]; });
    expect(got).toEqual(want);
    await close(p);
  });

  for (const theme of THEMES) {
    it(`one hover language (${theme}): the source card and the dashboard thumbnail take the same border-strong and shadow-popover, and the ⋯ shows on both`, async () => {
      const probe = (p: Page) => p.evaluate(() => { const pr = document.createElement("div"); document.body.appendChild(pr); pr.style.borderColor = "var(--color-border-strong)"; pr.style.boxShadow = "var(--effect-shadow-popover)"; const o = { border: getComputedStyle(pr).borderTopColor, shadow: getComputedStyle(pr).boxShadow }; pr.remove(); return o; });
      const frame = (p: Page, sel: string) => p.evaluate((s) => { const el = document.querySelector(s)!; const cs = getComputedStyle(el); const btn = el.closest(".pl-dcard, .pl-scard")!.querySelector("button[aria-label^='Actions for']")!; return { border: cs.borderTopColor, shadow: cs.boxShadow, transform: getComputedStyle(el.closest(".pl-dcard, .pl-scard")!).transform, menu: getComputedStyle(btn).color }; }, sel);
      const out: Record<string, Awaited<ReturnType<typeof frame>> & { before: Awaited<ReturnType<typeof frame>> }> = {};
      let want = { border: "", shadow: "" };
      for (const [story, sel] of [["dashboardcard--states", ".pl-dcard .pl-thumb"], ["sourcecard--states", ".pl-scard"]] as const) {
        const p = await open(story, theme);
        want = await probe(p);
        const before = await frame(p, sel);
        const b = (await p.locator(sel).first().boundingBox())!; // a real pointer move: the card's link is stretched over it, so locator.hover() would wait for a covered target
        await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await sleepFor(p, 500);
        out[story] = { ...(await frame(p, sel)), before };
        await close(p);
      }
      for (const [story, o] of Object.entries(out)) {
        expect(o.border, `${story} border`).toBe(want.border);
        expect(o.shadow, `${story} shadow`).toBe(want.shadow);
        expect(o.before.border, `${story} border before hover differs`).not.toBe(want.border);
        expect(o.menu, `${story} ⋯ visible on hover`).not.toMatch(TRANSPARENT);
      }
      expect(out["dashboardcard--states"]!.border).toBe(out["sourcecard--states"]!.border);
      expect(out["dashboardcard--states"]!.shadow).toBe(out["sourcecard--states"]!.shadow);
    }, 30_000);
  }

  it("a source card hovered by a mouse has no transform, no tilt properties (only --pl-rim-angle may be set) and does not move; hover changes over motion-duration-hover", async () => {
    const p = await open("sourcecard--in-the-grid");
    const t = await tokens(p, { ms: ["motion-duration-hover"], ease: ["motion-ease-standard"] });
    const card = p.locator(".pl-scard").first();
    await card.scrollIntoViewIfNeeded();
    const box = (await card.boundingBox())!;
    await p.mouse.move(box.x + box.width - 5, box.y + 5);
    await p.mouse.move(box.x + box.width - 6, box.y + 6);
    await sleepFor(p, 600);
    const r = await p.evaluate(() => { const el = document.querySelector(".pl-scard") as HTMLElement; const cs = getComputedStyle(el); const props = ["--pl-tilt-x", "--pl-tilt-y"].map((n) => [el, ...el.querySelectorAll("*")].map((e) => getComputedStyle(e).getPropertyValue(n).trim()).join("")).join(""); return { transform: cs.transform, props, td: cs.transitionDuration.split(", "), tp: cs.transitionProperty.split(", "), te: cs.transitionTimingFunction, rect: el.getBoundingClientRect().toJSON(), kids: [...el.querySelectorAll("*")].filter((e) => getComputedStyle(e).transform !== "none").length }; });
    expect(r.transform).toBe("none");
    expect(r.kids).toBe(0);
    expect(r.props).toBe("");
    expect(r.rect.y).toBeCloseTo(box.y, 1);
    expect(r.rect.width).toBe(box.width);
    const i = r.tp.findIndex((x) => x === "box-shadow");
    expect(i, "box-shadow is transitioned").toBeGreaterThanOrEqual(0);
    expect(toMs(r.td[i % r.td.length]!)).toBe(toMs(t["motion-duration-hover"]!));
    await close(p);
  });

  it("keyboard focus on a source card link shows focus-ring-canvas on the card, no transform", async () => {
    const p = await open("sourcecard--in-the-grid");
    for (let i = 0; i < 4; i++) {
      await p.keyboard.press("Tab");
      if (await p.evaluate(() => document.activeElement?.tagName === "A")) break;
    }
    expect(await p.evaluate(() => document.activeElement?.closest(".pl-scard") !== null)).toBe(true);
    await sleepFor(p, 500);
    const r = await p.evaluate(() => { const pr = document.createElement("div"); document.body.appendChild(pr); pr.style.boxShadow = "var(--effect-focus-ring-canvas)"; const want = getComputedStyle(pr).boxShadow; pr.remove(); const el = document.activeElement!.closest(".pl-scard")!; return { want, got: getComputedStyle(el).boxShadow, transform: getComputedStyle(el).transform }; });
    expect(r.got).toBe(r.want);
    expect(r.transform).toBe("none");
    await close(p);
  });

  // ---- grid gaps (app-shell "Page frame and grid")
  const gaps = (p: Page, withClass?: string) =>
    p.evaluate((cls) => {
      const g = document.querySelector(".pl-card-grid") as HTMLElement;
      if (cls) g.classList.add(cls);
      const cs = getComputedStyle(g);
      const kids = [...g.children].map((c) => c.getBoundingClientRect());
      const cols = new Set(kids.map((k) => Math.round(k.left))).size;
      return { col: cs.columnGap, row: cs.rowGap, cols, width: g.getBoundingClientRect().width, count: kids.length, className: g.className };
    }, withClass);

  it("Dashboards grid: space-7 (32 px) between columns and space-8 (48 px) between rows, three columns at 1200 px", async () => {
    const p = await open("dashboardcard--in-the-grid");
    const t = await tokens(p, { len: ["space-6", "space-7", "space-8"] });
    const g = await gaps(p, "pl-card-grid--dashboards");
    expect(t["space-7"]).toBe("32px");
    expect(t["space-8"]).toBe("48px");
    expect(g.col, "column gap").toBe(t["space-7"]);
    expect(g.row, "row gap").toBe(t["space-8"]);
    expect(g.cols).toBe(3);
    await close(p);
  });

  it("Sources grid keeps space-6 (24 px) on both axes, three columns", async () => {
    const p = await open("sourcecard--in-the-grid");
    const t = await tokens(p, { len: ["space-6"] });
    const g = await gaps(p);
    expect(g.className).not.toContain("--dashboards");
    expect(g.col).toBe(t["space-6"]);
    expect(g.row).toBe(t["space-6"]);
    expect(g.cols).toBe(3);
    await close(p);
  });

  it("the --dashboards modifier is the only thing that widens the gaps: the plain grid stays 24 px", async () => {
    const p = await open("dashboardcard--in-the-grid");
    const plain = await p.evaluate(() => { const g = document.querySelector(".pl-card-grid") as HTMLElement; g.classList.remove("pl-card-grid--dashboards"); const cs = getComputedStyle(g); return [cs.columnGap, cs.rowGap]; });
    expect(plain).toEqual(["24px", "24px"]);
    await close(p);
  });

  it("evidence only: a screenshot of the corner lean (light, dark) for the designer", async () => {
    for (const theme of THEMES) {
      const p = await open("dashboardcard--in-the-grid", theme);
      const r = (await state(p)).thumbRect;
      await p.mouse.move(r.x + r.width - 1, r.y + 1);
      await sleepFor(p, SLOW);
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, `card-tilt-${theme}.png`), await p.screenshot());
      await close(p);
    }
  });
});

/*
 * version-history-list 5.1 (browser part). Stories are found in index.json by title and a name pattern, because they do not exist yet; ASSUMED (tasks.md 3.4):
 * title "VersionRow" with stories named like current / restorable / restoring / disabled / long name, and title "Dialog" with stories named like
 * "List ... A single version", "... B many days", "... C restoring", "... D restore failed" (matched by /list/ plus /single|state a|\bA\b/ etc.). A missing
 * story fails the test with the list of titles it did find. The dialog is found as [role=dialog] named "Version history"; rows as the elements that
 * contain a "Current" word or a button named Restore/Restoring…; the right area as the parent of the Restore button.
 */
type IndexEntry = { id: string; title: string; name: string; type: string };
function findStory(title: string, name: RegExp, extra?: RegExp): string {
  const idx = JSON.parse(readFileSync(join(root, "index.json"), "utf8")) as { entries: Record<string, IndexEntry> };
  const all = Object.values(idx.entries).filter((e) => e.type === "story" && e.title === title);
  const hit = all.find((e) => name.test(e.name) && (!extra || extra.test(e.name)));
  if (!hit) throw new Error(`no story ${title} / ${name} in index.json; found: ${all.map((e) => e.name).join(", ") || "(none)"}`);
  return hit.id;
}
const VH_DIALOG = (p: Page) => p.getByRole("dialog", { name: "Version history" });

describe.skipIf(!built)("version-history-list: VersionRow stories", () => {
  const ROW: Record<string, RegExp> = { current: /current/i, restorable: /restorable|restore$|default/i, restoring: /restoring/i, disabled: /disabled/i, long: /long/i };
  for (const theme of THEMES) {
    it(`current row: 44 px high, the 84 px right area holds Current, no button (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", ROW.current!), theme);
      const cur = p.getByText("Current", { exact: true }).first();
      await cur.waitFor();
      expect(await p.getByRole("button").count()).toBe(0);
      const h = await cur.evaluate((e) => { let n: HTMLElement | null = e as HTMLElement; while (n && n.getBoundingClientRect().height < 30) n = n.parentElement; return n?.getBoundingClientRect().height; });
      expect(h).toBe(44);
      const colors = await cur.evaluate((e) => getComputedStyle(e).color);
      const t = await tokens(p, { color: ["color-text-muted"] });
      expect(colors).toBe(t["color-text-muted"]);
      await close(p);
    });

    it(`restorable row: ghost Restore with an icon, the area is 84 px, the row 44 px (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", ROW.restorable!, /^(?!.*(restoring|disabled|long|current)).*$/i), theme, true);
      const b = p.getByRole("button", { name: "Restore", exact: true }).first();
      await b.waitFor();
      expect(await b.locator("svg").count()).toBe(1);
      const r = await b.evaluate((e) => { const a = e.parentElement!.getBoundingClientRect(); const own = e.getBoundingClientRect(); return { area: a.width, btn: own.width, h: own.height }; });
      expect(r.area).toBe(84);
      expect(r.btn).toBeLessThanOrEqual(84);
      expect(r.h).toBe(28);
      await close(p);
    });

    it(`restoring: Restoring… disabled, no svg icon, 78 px wide inside the 84 px area (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", ROW.restoring!), theme);
      const b = p.getByRole("button", { name: "Restoring…", exact: true });
      await b.waitFor();
      expect(await b.isDisabled()).toBe(true);
      expect(await b.locator("svg").count()).toBe(0);
      expect(Math.round((await b.boundingBox())!.width)).toBe(78);
      await close(p);
    });

    it(`disabled: Restore disabled with its label (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", ROW.disabled!), theme);
      const b = p.getByRole("button", { name: "Restore", exact: true }).first();
      expect(await b.isDisabled()).toBe(true);
      await close(p);
    });

    it(`long name: two lines with an ellipsis, the row 64 px with 12 px above and below, the meta whole and Restore whole on the first line, a tooltip with the full text on hover and on Restore focus (${theme})`, async () => {
      const p = await open(findStory("Product/VersionRow", ROW.long!), theme);
      const li = await p.evaluate(() => {
        // the cut text: a leaf whose content is taller than its box (two lines clamped)
        const els = [...document.querySelectorAll<HTMLElement>("#storybook-root *")].filter((e) => e.children.length === 0 && e.scrollHeight > e.clientHeight + 1);
        const t = els[0];
        if (!t) return null;
        const cs = getComputedStyle(t);
        let row: HTMLElement | null = t;
        while (row && !row.querySelector("button")) row = row.parentElement; // the row: the first ancestor that holds the Restore button
        const r = row!.getBoundingClientRect();
        const tr = t.getBoundingClientRect();
        const meta = [...row!.querySelectorAll<HTMLElement>("*")].find((e) => e.children.length === 0 && /·/.test(e.textContent ?? ""));
        const mr = meta?.getBoundingClientRect();
        return { text: t.textContent, clamp: cs.getPropertyValue("-webkit-line-clamp") || (cs as unknown as Record<string, string>)["webkitLineClamp"], lineH: parseFloat(cs.lineHeight), boxH: tr.height, scrollH: t.scrollHeight, rowH: r.height - parseFloat(getComputedStyle(row!).borderTopWidth), top: tr.top - r.top, bottom: r.bottom - tr.bottom, meta: meta ? { whole: meta.scrollWidth <= meta.clientWidth, ws: getComputedStyle(meta).whiteSpace, top: mr!.top - tr.top, h: mr!.height } : null };
      });
      expect(li, "a cut text exists").not.toBeNull();
      expect(li!.clamp).toBe("2");
      expect(li!.boxH, "two lines of body text").toBeCloseTo(2 * li!.lineH, 0);
      expect(li!.scrollH, "more text than two lines: it is cut").toBeGreaterThan(li!.boxH);
      expect(li!.rowH).toBe(64);
      expect(li!.top).toBe(12);
      expect(li!.bottom).toBe(12);
      expect(li!.meta, "the meta").not.toBeNull();
      expect(li!.meta!.whole).toBe(true);
      expect(li!.meta!.ws).toBe("nowrap");
      expect(li!.meta!.top, "the meta is on the first line, not centred on the row").toBeLessThan(li!.lineH);
      const text = p.getByText(li!.text!, { exact: true }).first();
      await text.hover();
      const tip = p.getByRole("tooltip").first();
      await tip.waitFor({ timeout: 3000 });
      expect(((await tip.textContent()) ?? "").trim()).toBe(li!.text);
      await p.mouse.move(2, 2);
      await p.waitForTimeout(200);
      expect(await p.getByRole("tooltip").count()).toBe(0);
      const b = p.getByRole("button", { name: "Restore", exact: true }).first();
      if (await b.count()) { await b.focus(); await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Tab"); await p.getByRole("tooltip").first().waitFor({ timeout: 3000 }); }
      await close(p);
    });

    it(`dividers: in a group of rows the first has no top border, the others a 1 px border-default (${theme})`, async () => {
      const id = findStory("Product/Version history", /many days|\bB\b|scroll/i, /list|version|history/i);
      const p = await open(id, theme, true);
      await VH_DIALOG(p).waitFor();
      const t = await tokens(p, { color: ["color-border-default"] });
      const res = await p.evaluate(() => {
        const d = document.querySelector("[role=dialog]")!;
        const btns = [...d.querySelectorAll("button")].filter((b) => /Restore/.test(b.textContent ?? ""));
        const rowOf = (b: Element) => { let n = b as HTMLElement; while (n.parentElement && n.getBoundingClientRect().height < 40) n = n.parentElement; return n; };
        return btns.slice(0, 3).map((b) => { const cs = getComputedStyle(rowOf(b)); return { top: cs.borderTopWidth, color: cs.borderTopColor, first: rowOf(b).previousElementSibling === null }; });
      });
      expect(res.length).toBeGreaterThan(1);
      for (const r of res) if (!r.first) { expect(r.top).toBe("1px"); expect(r.color).toBe(t["color-border-default"]); }
      await close(p);
    });
  }
});

describe.skipIf(!built)("version-history-list: Dialog list, states A to D", () => {
  const STATES: Record<string, [RegExp, RegExp?]> = { A: [/single|\bA\b|one version/i, /list|version|history/i], B: [/many|\bB\b|scroll/i, /list|version|history/i], C: [/restoring|\bC\b/i, /list|version|history/i], D: [/fail|\bD\b/i, /list|version|history/i] };
  for (const theme of THEMES)
    for (const k of Object.keys(STATES)) {
      it(`state ${k}: a 480 px dialog named Version history, no footer, tokens in ${theme}`, async () => {
        const [n, x] = STATES[k]!;
        const p = await open(findStory("Product/Version history", n, x), theme, true); // reduced motion: geometry is measured at rest, not during the scale-in
        const d = VH_DIALOG(p);
        await d.waitFor();
        const m = await d.evaluate((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { w: r.width, h: r.height, bg: cs.backgroundColor, border: cs.borderTopColor, sh: e.scrollHeight - e.clientHeight, footer: !!e.querySelector("footer, [class*=footer]") }; });
        expect(m.w).toBe(480);
        expect(m.footer).toBe(false);
        expect(m.sh, "the box does not scroll as a whole").toBeLessThanOrEqual(1);
        const t = await tokens(p, { color: ["color-surface-popover", "color-border-strong"] });
        expect(m.bg).toBe(t["color-surface-popover"]);
        expect(m.border).toBe(t["color-border-strong"]);
        expect(await d.getByRole("button", { name: "Close", exact: true }).count()).toBe(1);
        if (k === "A") { expect(Math.round(m.h)).toBe(158); expect(await d.getByText("Today", { exact: true }).count()).toBe(1); expect(await d.getByText("Current", { exact: true }).count()).toBe(1); expect(await d.getByRole("button", { name: /Restor/ }).count()).toBe(0); }
        if (k === "B") {
          expect(m.h).toBe(458);
          const body = await d.evaluate((e) => { const b = [...e.querySelectorAll<HTMLElement>("*")].find((n) => getComputedStyle(n).overflowY === "auto" || getComputedStyle(n).overflowY === "scroll"); return b ? { h: b.clientHeight, scrolls: b.scrollHeight > b.clientHeight, max: getComputedStyle(b).maxHeight, bb: getComputedStyle(b).borderBottomWidth } : null; });
          expect(body, "a scrolling body").not.toBeNull();
          expect(body!.scrolls).toBe(true);
          expect(body!.max).toBe("372px");
          expect(body!.bb).toBe("0px");
          const labels = await d.getByText(/^(Today|Yesterday|\d{1,2} [A-Z][a-z]{2}( \d{4})?)$/).allTextContents();
          expect(labels.slice(0, 3)).toEqual(["Today", "Yesterday", labels[2]]);
          expect(labels.some((l) => / \d{4}$/.test(l))).toBe(true);
          expect(labels[2], "the day label is day first").toMatch(/^\d{1,2} [A-Z][a-z]{2}( \d{4})?$/);
        }
        if (k === "C") {
          expect(m.h, "story data decides the height of C (designer frame: 246)").toBeLessThanOrEqual(458);
          const r = d.getByRole("button", { name: "Restoring…", exact: true });
          expect(await r.isDisabled()).toBe(true);
          for (const b of await d.getByRole("button", { name: "Restore", exact: true }).all()) expect(await b.isDisabled()).toBe(true);
        }
        if (k === "D") {
          expect(m.h, "story data decides the height of D (designer frame: 338)").toBeLessThanOrEqual(458);
          const alert = d.getByRole("alert");
          expect(((await alert.textContent()) ?? "")).toContain("Couldn’t restore this version");
          expect(((await alert.textContent()) ?? "")).toContain("The dashboard wasn’t changed. Check your connection and try again.");
          const above = await d.evaluate((e) => { const a = e.querySelector("[role=alert]")!.getBoundingClientRect(); const row = [...e.querySelectorAll("button")].find((b) => /Restore/.test(b.textContent ?? "")); return row ? a.bottom <= row.getBoundingClientRect().top : true; });
          expect(above).toBe(true);
          for (const b of await d.getByRole("button", { name: "Restore", exact: true }).all()) expect(await b.isDisabled()).toBe(false);
        }
        await close(p);
      });
    }

  for (const theme of THEMES)
    it(`a 375 px phone: the box is 343 px, nothing scrolls horizontally, rows keep two lines at most (${theme})`, async () => {
      const p = await open(findStory("Product/Version history", /phone/i, /list/i), theme, true);
      const d = VH_DIALOG(p);
      await d.waitFor();
      expect(Math.round((await d.boundingBox())!.width)).toBe(343);
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const rows = await d.evaluate((e) => [...e.querySelectorAll("button")].filter((b) => /Restore/.test(b.textContent ?? "")).map((b) => { let n = b as HTMLElement; while (n.parentElement && n.getBoundingClientRect().height < 40) n = n.parentElement; return n.getBoundingClientRect().height - parseFloat(getComputedStyle(n).borderTopWidth); }));
      expect(rows.length).toBeGreaterThan(0);
      for (const h of rows) expect([44, 64], `row height ${h}`).toContain(h);
      await close(p);
    });

  it("no Dialog story at all lacks a theme: the list stories exist for the four states", () => {
    for (const k of Object.keys(STATES)) expect(() => findStory("Product/Version history", ...STATES[k]!)).not.toThrow();
  });
});
