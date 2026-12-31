import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/dashboard-card-frame, written by the tester from the delta specs
 * (app-navigation, dashboards-toolbar) and design.md only. Real backend and built app; `restricted`, `brokenWidgets`,
 * the names and the layouts of the list rows are set by rewriting the answer of GET /api/v1/dashboards.
 * Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let browser: Any;
let s: Service;
let ready = false;
const LONG = "Quarterly revenue and the biggest open deals by country and region";
const LONG_SOURCE = "Sales pipeline export from the old CRM, all regions 2026-12-27";
const ids: Record<string, string> = {};

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-dashboard-card-frame-ui: skipped, no frontend build");
  try {
    const pw: Any = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    browser = await pw.chromium.launch({ ...(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {}), args: ["--hide-scrollbars"] });
  } catch (e) {
    return console.warn(`tester-dashboard-card-frame-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const sourceId = (await s.api("POST", "/api/v1/sources", crmBody)).body.id;
  const make = async (title: string, widgets: unknown[] = D.widgets) => {
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title, widgets } });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
    ids[title] = r.body.id;
  };
  const first = D.widgets[0] as Any;
  await make("Alpha", [{ ...first, props: { ...first.props, title: "Zebrafish count" } }]);
  await make("Beta zebrafish");
  await make("Gamma");
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Patch = Record<string, Record<string, unknown>>;
async function open(o: { width?: number; patch?: Patch; sourceName?: string } = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1280, height: 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.route(/\/api\/v1\/dashboards(\?.*)?$/, async (route: Any) => {
    if (route.request().method() !== "GET") return route.continue();
    const res = await route.fetch();
    const body = await res.json();
    for (const row of body.dashboards) Object.assign(row, o.patch?.[row.title ?? row.name] ?? {});
    await route.fulfill({ response: res, json: body });
  });
  // the card takes its source's name from the sources list
  if (o.sourceName)
    await page.route(/\/api\/v1\/sources(\?.*)?$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      for (const x of body.sources) x.name = o.sourceName;
      await route.fulfill({ response: res, json: body });
    });
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
  await page.locator("main .pl-dcard").first().waitFor();
  await page.waitForTimeout(400);
  return { context, page };
}
const card = (page: Any, title: string) => page.locator("main .pl-dcard").filter({ has: page.getByRole("link", { name: title, exact: true }) });
const token = (page: Any, prop: string, value: string) =>
  page.evaluate(([p, v]: string[]) => {
    const e = document.createElement("div");
    e.style.cssText = `${p}:${v};position:absolute;border-style:solid`;
    document.body.appendChild(e);
    const out = getComputedStyle(e).getPropertyValue(p!);
    e.remove();
    return out;
  }, [prop, value]);
const box = async (l: Any) => (await l.boundingBox())!;

const tips = async (page: Any): Promise<string[]> => (await page.locator('[role="tooltip"]:visible').allInnerTexts()).map((t: string) => t.trim());

const BROKEN = () => ({ Gamma: { restricted: true, brokenWidgets: 2, widgetCount: 4, updatedAt: "2025-12-27T17:27:00.000Z" } });

describe("Dashboard card frame", () => {
  it("surface-default, 1 px border-default, radius-widget, space-3 padding; the thumbnail 16:10 inside, space-3 above the text", async () => {
    if (!ready) return;
    const { context, page } = await open();
    const c = card(page, "Gamma");
    const got = await c.evaluate((el: HTMLElement) => {
      const cs = getComputedStyle(el);
      const t = el.querySelector(".pl-thumb")!.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const link = el.querySelector("a")!.getBoundingClientRect();
      return { bg: cs.backgroundColor, bc: cs.borderTopColor, bw: cs.borderTopWidth, radius: cs.borderTopLeftRadius, pad: [cs.paddingTop, cs.paddingLeft, cs.paddingRight, cs.paddingBottom], ratio: t.width / t.height, inset: [t.left - r.left, r.right - t.right, t.top - r.top], gap: link.top - t.bottom };
    });
    expect(got.bg).toBe(await token(page, "background-color", "var(--color-surface-default)"));
    expect(got.bc).toBe(await token(page, "border-top-color", "var(--color-border-default)"));
    expect(got.bw).toBe("1px");
    expect(got.radius).toBe(await token(page, "border-top-left-radius", "var(--radius-widget)"));
    const s3 = parseFloat(await token(page, "padding-top", "var(--space-3)"));
    expect(got.pad.map(parseFloat)).toEqual([s3, s3, s3, s3]);
    expect(got.ratio).toBeCloseTo(1.6, 1);
    for (const i of got.inset) expect(i).toBeCloseTo(s3 + 1, 0);
    expect(Math.abs(got.gap - s3)).toBeLessThanOrEqual(3);
    await context.close();
  });

  it("hover: border-strong and shadow-popover on the card, no lift; keyboard focus: focus-ring-canvas on the card; the ⋯ shows in both", async () => {
    if (!ready) return;
    const { context, page } = await open();
    const c = card(page, "Gamma");
    const style = () => c.evaluate((el: HTMLElement) => ({ bc: getComputedStyle(el).borderTopColor, sh: getComputedStyle(el).boxShadow, y: el.getBoundingClientRect().y, menu: getComputedStyle(el.querySelector("button[aria-label^='Actions for']")!).color }));
    const rest = await style();
    const b = await box(c);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 6);
    await page.waitForTimeout(500);
    const hover = await style();
    expect(hover.bc).toBe(await token(page, "border-top-color", "var(--color-border-strong)"));
    expect(hover.sh).toBe(await token(page, "box-shadow", "var(--effect-shadow-popover)"));
    expect(hover.y).toBe(rest.y);
    expect(hover.menu).not.toBe("rgba(0, 0, 0, 0)");
    await page.mouse.move(1, 1);
    await page.waitForTimeout(400);
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate(() => document.activeElement?.closest(".pl-dcard") !== null && document.activeElement?.tagName === "A")) break;
    }
    await page.waitForTimeout(500);
    const focused = await page.evaluate(() => {
      const el = document.activeElement!.closest(".pl-dcard") as HTMLElement;
      return { sh: getComputedStyle(el).boxShadow, menu: getComputedStyle(el.querySelector("button[aria-label^='Actions for']")!).color };
    });
    expect(focused.sh).toBe(await token(page, "box-shadow", "var(--effect-focus-ring-canvas)"));
    expect(focused.menu).not.toBe("rgba(0, 0, 0, 0)");
    await context.close();
  });

  it("the ⋯ sits space-2 from the thumbnail's top right, 28 px, sibling of the link, and does not move while the thumbnail leans", async () => {
    if (!ready) return;
    const { context, page } = await open();
    const c = card(page, "Gamma");
    const menu = c.getByRole("button", { name: "Actions for Gamma" });
    const thumb = await box(c.locator(".pl-thumb"));
    // at rest (the thumbnail grows 2 % under the pointer): focus shows the button without leaning it
    await menu.focus();
    await page.waitForTimeout(300);
    const atRest = await box(menu);
    const s2 = parseFloat(await token(page, "padding-top", "var(--space-2)"));
    expect(Math.abs(thumb.x + thumb.width - (atRest.x + atRest.width) - s2)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(atRest.y - thumb.y - s2)).toBeLessThanOrEqual(1.5);
    await menu.blur();
    await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2);
    await page.waitForTimeout(600);
    const a = await box(menu);
    expect(Math.round(a.width)).toBe(28);
    expect(Math.round(a.height)).toBe(28);
    await page.mouse.move(thumb.x + 3, thumb.y + thumb.height - 3);
    await page.waitForTimeout(700);
    expect(await box(menu)).toEqual(a);
    expect(await menu.evaluate((e: HTMLElement) => !!e.closest("a"))).toBe(false);
    await context.close();
  });
});

describe("Dashboard card text", () => {
  it("320 px, restricted, long name and source, 2 of 4 to fix: two lines, whole time and warning, the name ends with an ellipsis, the source keeps start and end", async () => {
    if (!ready) return;
    const { context, page } = await open({ width: 352, sourceName: LONG_SOURCE, patch: { Gamma: { ...BROKEN().Gamma, title: LONG, name: LONG } } });
    const c = card(page, LONG);
    expect(Math.abs((await box(c)).width - 320)).toBeLessThanOrEqual(40);
    const link = c.getByRole("link", { name: LONG, exact: true });
    const time = c.locator("time");
    const lock = c.getByRole("img", { name: "Restricted", exact: true });
    const fix = c.getByText("2 of 4 need editing");
    const source = c.locator(".pl-dcard__source");
    expect(await link.evaluate((e: HTMLElement) => [getComputedStyle(e).textOverflow, e.scrollWidth > e.clientWidth])).toEqual(["ellipsis", true]);
    const cb = await box(c);
    for (const l of [time, lock, fix, source]) {
      const b = await box(l);
      expect(b.x).toBeGreaterThanOrEqual(cb.x);
      expect(b.x + b.width).toBeLessThanOrEqual(cb.x + cb.width);
    }
    for (const l of [time, fix]) expect((await box(l)).height, "one line").toBeLessThan(26);
    const [n, t, sc, f] = [await box(link), await box(time), await box(source), await box(fix)];
    expect(Math.abs(n.y + n.height / 2 - (t.y + t.height / 2))).toBeLessThan(6);
    expect(Math.abs(sc.y + sc.height / 2 - (f.y + f.height / 2))).toBeLessThan(6);
    expect(sc.y).toBeGreaterThan(n.y + n.height - 2);
    expect(cb.y + cb.height - (sc.y + sc.height), "nothing under line 2").toBeLessThan(20);
    expect((await box(lock)).width).toBeLessThanOrEqual(13);
    const shown: string = await source.evaluate((e: HTMLElement) => e.innerText);
    expect(shown.replace(/\s+/g, " ")).toMatch(/^Sales/);
    expect(await source.textContent()).toContain("2026-12-27");
    expect(await c.innerText()).toContain("12-27");
    await context.close();
  });

  it("the time: visible words without 'Updated', the tooltip with it (no title), dateTime the ISO instant; lock named; warning in status-warning; counts", async () => {
    if (!ready) return;
    const { context, page } = await open({ patch: { ...BROKEN(), Alpha: { brokenWidgets: 1, widgetCount: 31 }, "Beta zebrafish": { brokenWidgets: 1, widgetCount: 1 } } });
    const c = card(page, "Gamma");
    const time = c.locator("time");
    expect(await time.getAttribute("datetime")).toBe("2025-12-27T17:27:00.000Z");
    expect(await time.getAttribute("title")).toBeNull();
    await time.hover();
    await expect.poll(() => tips(page)).toEqual([expect.stringMatching(/^Updated 27 Dec 2025, \d\d:\d\d$/)]);
    expect((await time.textContent())!.replace(/\s+/g, " ")).toBe("Updated 27 Dec 2025");
    const visibleUpdated = await time.evaluate((e: HTMLElement) => [...e.querySelectorAll("*")].filter((x) => x.textContent!.trim() === "Updated").map((x) => x.getBoundingClientRect().width));
    expect(visibleUpdated).toEqual([1]);
    const lockImg = c.getByRole("img", { name: "Restricted" });
    expect(await lockImg.getAttribute("title")).toBeNull();
    await lockImg.hover();
    await expect.poll(() => tips(page)).toEqual(["Restricted"]);
    await page.mouse.move(1, 1);
    expect(await c.getByText("Restricted", { exact: true }).count()).toBe(0);
    expect(await card(page, "Alpha").getByRole("img", { name: "Restricted" }).count()).toBe(0);
    const fix = c.getByText("2 of 4 need editing");
    expect(await fix.evaluate((e: HTMLElement) => getComputedStyle(e).color)).toBe(await token(page, "color", "var(--color-status-warning)"));
    expect(await fix.locator("xpath=.").evaluate((e: HTMLElement) => (e.querySelector("svg") ?? e.parentElement!.querySelector("svg"))!.getBoundingClientRect().width)).toBe(12);
    expect(await c.innerText()).not.toContain("4 widgets");
    expect(await card(page, "Alpha").getByText("1 of 31 needs editing").count()).toBe(1);
    expect(await card(page, "Beta zebrafish").getByText("1 widget needs editing").count()).toBe(1);
    await context.close();
  });

  it("an empty dashboard: nothing at the right of line 2", async () => {
    if (!ready) return;
    const { context, page } = await open({ patch: { Gamma: { layout: [], widgetCount: 0 } } });
    const text: string = await card(page, "Gamma").innerText();
    expect(text).toContain("No widgets yet");
    expect(text).not.toMatch(/\d+ widgets?/);
    expect(text).toContain("CRM");
    await context.close();
  });

  for (const [what, pick] of [
    ["time", (c: Any) => c.locator("time")],
    ["lock", (c: Any) => c.getByRole("img", { name: "Restricted" })],
    ["source", (c: Any) => c.locator(".pl-dcard__source")],
  ] as const) {
    it(`a click on the ${what} opens the dashboard; Ctrl or Cmd and the middle button open a new tab`, async () => {
      if (!ready) return;
      const { context, page } = await open({ patch: BROKEN(), sourceName: LONG_SOURCE });
      const el = pick(card(page, "Gamma"));
      const b = await box(el);
      const at = [b.x + b.width / 2, b.y + b.height / 2] as const;
      for (const click of [
        async () => {
          await page.keyboard.down(process.platform === "darwin" ? "Meta" : "Control");
          await page.mouse.click(...at);
          await page.keyboard.up(process.platform === "darwin" ? "Meta" : "Control");
        },
        () => page.mouse.click(...at, { button: "middle" }),
      ]) {
        const popup = context.waitForEvent("page", { timeout: 5000 });
        await click();
        const p = await popup;
        await p.waitForURL(new RegExp(`#/dashboards/${ids["Gamma"]}$`), { timeout: 5000 });
        await p.close();
        expect(page.url()).toMatch(/#\/dashboards$/);
      }
      await page.mouse.click(...at);
      await page.waitForURL(new RegExp(`#/dashboards/${ids["Gamma"]}$`), { timeout: 5000 });
      await context.close();
    });
  }

  it("rename on a restricted card: line 1 is the input alone, the card is as high as before", async () => {
    if (!ready) return;
    const { context, page } = await open({ patch: BROKEN(), sourceName: LONG_SOURCE });
    const c = page.locator("main .pl-dcard").filter({ has: page.getByRole("button", { name: "Actions for Gamma" }) });
    const before = (await box(c)).height;
    await c.getByRole("button", { name: "Actions for Gamma" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await c.getByRole("textbox").waitFor();
    expect((await box(c)).height).toBeCloseTo(before, 0);
    expect(await c.locator("time").filter({ visible: true }).count()).toBe(0);
    expect(await c.getByRole("img", { name: "Restricted" }).filter({ visible: true }).count()).toBe(0);
    await context.close();
  });

  it("a match in one card of a row: a third line under the second, and every card of the row is as high", async () => {
    if (!ready) return;
    const { context, page } = await open();
    const plain = (await box(card(page, "Alpha"))).height;
    await page.getByRole("searchbox", { name: "Search dashboards and widgets" }).fill("zebrafish");
    await page.getByText(/Zebrafish count/).waitFor();
    await page.waitForTimeout(300);
    const a = card(page, "Alpha");
    const b = card(page, "Beta zebrafish");
    const [ha, hb] = [await box(a), await box(b)];
    expect(Math.abs(ha.y - hb.y), "same row").toBeLessThan(2);
    expect(ha.height).toBeCloseTo(hb.height, 0);
    expect(ha.height).toBeGreaterThan(plain + 8);
    const line = await box(a.getByText(/Zebrafish count/));
    expect(line.y).toBeGreaterThan((await box(a.getByText("CRM", { exact: true }))).y + 8);
    await context.close();
  });
});

describe("Layout thumbnail of a large dashboard", () => {
  // LineChart cells of 4 rows each, one under another
  const stack = (n: number) => Array.from({ length: n }, (_, i) => ({ x: 0, y: i * 4, w: 12, h: 4, type: "LineChart" }));
  const cells = (page: Any, title: string) =>
    card(page, title).evaluate((el: HTMLElement) => {
      const f = el.querySelector(".pl-thumb")!.getBoundingClientRect();
      return { frame: f.height, cells: [...el.querySelectorAll("rect.pl-thumb__cell")].map((r) => r.getBoundingClientRect()).map((r) => ({ top: r.top - f.top, bottom: r.bottom - f.top, h: r.height })) };
    });

  it("12 rows: every cell whole; 84 rows of 21 widgets: the 12-row height from the top, cut by the bottom edge, none wholly below", async () => {
    if (!ready) return;
    const { context, page } = await open({ patch: { Alpha: { layout: stack(3), widgetCount: 3 }, Gamma: { layout: [{ x: 0, y: 0, w: 12, h: 2, type: "KpiCard" }, ...stack(20).map((w) => ({ ...w, y: w.y + 2 }))], widgetCount: 21 } } });
    const twelve = await cells(page, "Alpha");
    const large = await cells(page, "Gamma");
    expect(twelve.cells).toHaveLength(3);
    for (const c of twelve.cells) expect(c.bottom).toBeLessThanOrEqual(twelve.frame);
    // 2 + 4 + 4 rows are whole, the next chart crosses the edge, everything below is not drawn
    expect(large.cells).toHaveLength(4);
    for (const c of large.cells.slice(1)) expect(c.h, "not shortened, the 12-row height").toBeCloseTo(twelve.cells[0]!.h, 0);
    for (const c of large.cells) expect(c.top).toBeLessThan(large.frame);
    expect(large.cells.at(-1)!.bottom, "crosses the bottom edge").toBeGreaterThan(large.frame);
    await context.close();
  });
});

describe("Dashboard card tooltips (designer-answers-1280)", () => {
  const focusLink = async (page: Any, title: string) => {
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      if ((await page.evaluate(() => (document.activeElement?.tagName === "A" ? document.activeElement.textContent : ""))) === title) return;
    }
    throw new Error(`no Tab stop on ${title}`);
  };
  const description = (page: Any) => page.evaluate(() => (document.activeElement!.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "));

  it("a cut source name: its tooltip shows with keyboard focus on the link and Esc closes it; the link is described by the full time, Restricted and the source; tab stops are the link and ⋯", async () => {
    if (!ready) return;
    const { context, page } = await open({ width: 352, sourceName: LONG_SOURCE, patch: BROKEN() });
    await focusLink(page, "Gamma");
    await expect.poll(() => tips(page)).toEqual([LONG_SOURCE]);
    const d = await description(page);
    expect(d).toMatch(/Updated 27 Dec 2025, \d\d:\d\d/);
    expect(d).toContain("Restricted");
    expect(d).toContain(LONG_SOURCE);
    await page.keyboard.press("Escape");
    await expect.poll(() => tips(page)).toEqual([]);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement!.getAttribute("aria-label"))).toBe("Actions for Gamma");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement!.closest(".pl-dcard")?.querySelector("a")?.textContent ?? "")).not.toBe("Gamma");
    await context.close();
  });

  it("a whole source name has no tooltip, on hover or focus", async () => {
    if (!ready) return;
    const { context, page } = await open();
    await card(page, "Gamma").locator(".pl-dcard__source").hover();
    await page.waitForTimeout(1200);
    expect(await tips(page)).toEqual([]);
    await page.mouse.move(1, 1);
    await focusLink(page, "Gamma");
    await page.waitForTimeout(800);
    expect(await tips(page)).toEqual([]);
    await context.close();
  });
});
