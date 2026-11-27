import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Black-box tests of the change icon-gestures-3 (the Designer's PR 733), from its spec deltas (controls: "A toggle has a hover
 * gesture and a press animation", widget-shell: "Table toggle in the header", "TableChartIcon"), over the stories of a static
 * Storybook build, with motion allowed. Skipped without `storybook-static/` and a browser (`A11Y_BROWSER`).
 * Stories used: Motion/Icon gestures (theme toggle, Edit), Widget Shell/Table Toggle Line Chart and Bar Chart.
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
  const context = await browser.newContext({ reducedMotion: "no-preference", serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`, { waitUntil: "load" });
  await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const close = (p: Page) => p.context().close();
const attr = (l: Locator, n: string) => l.getAttribute(n);
/** Names of the CSS animations running on the button or anything inside it. */
const running = (l: Locator) =>
  l.evaluate((b) => [b, ...b.querySelectorAll("*")].flatMap((e) => e.getAnimations()).filter((a) => a.playState === "running").map((a) => (a as CSSAnimation).animationName ?? ""));
const settled = async (l: Locator) => {
  for (let i = 0; i < 80; i++) {
    if ((await running(l)).length === 0) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("animations did not finish");
};
const away = (p: Page) => p.mouse.move(2, 2);

describe.skipIf(!built)("icon-gestures-3: a toggle is quiet after a press", () => {
  const theme = (p: Page) => p.getByRole("button", { name: /^Switch to (dark|light) theme$/ }).first();

  it("a click sets data-quiet; leaving and entering clears it and the hover gesture plays again", async () => {
    const p = await open("motion--icon-gestures");
    const t = theme(p);
    expect(await attr(t, "data-quiet")).toBeNull();
    await t.hover();
    await t.click();
    expect(await attr(t, "data-quiet"), "set by the click").not.toBeNull();
    await new Promise((r) => setTimeout(r, 150));
    await away(p);
    expect(await attr(t, "data-quiet"), "cleared by pointerleave").toBeNull();
    await settled(t);
    await t.hover();
    await expect.poll(() => running(t).then((a) => a.length), { timeout: 2_000 }).toBeGreaterThan(0);
    await close(p);
  });

  it("no hover gesture runs on the icon a press has brought in while the pointer stays on the button", async () => {
    const p = await open("motion--icon-gestures");
    const t = theme(p);
    await t.hover();
    await settled(t);
    await t.click();
    // The press may run its own change animation; it must stop and nothing new may start while quiet.
    await settled(t);
    expect(await attr(t, "data-quiet")).not.toBeNull();
    await new Promise((r) => setTimeout(r, 500));
    expect(await running(t), "quiet: still").toEqual([]);
    await close(p);
  });

  it("keyboard: Enter sets data-quiet, blur removes it", async () => {
    const p = await open("motion--icon-gestures");
    const t = theme(p);
    await t.focus();
    await p.keyboard.press("Enter");
    expect(await attr(t, "data-quiet")).not.toBeNull();
    await t.blur();
    expect(await attr(t, "data-quiet")).toBeNull();
    await close(p);
  });

  it("a plain button (no pressed, no quietAfterPress) has no data-quiet after a click", async () => {
    const p = await open("motion--icon-gestures");
    const edit = p.getByRole("button", { name: "Edit", exact: true }).first();
    await edit.click();
    expect(await attr(edit, "data-quiet")).toBeNull();
    await close(p);
  });
});

for (const [id, chart, rest, drawn] of [
  ["widgetshell--table-toggle-line-chart", "LineChart", "path[d='M7 13l3-3 4 4 5-5']", "chart-line"],
  ["widgetshell--table-toggle-bar-chart", "BarChart", "path[d='M13 17V5']", "chart-column"],
] as const)
  describe.skipIf(!built)(`icon-gestures-3: the table toggle of a ${chart} widget`, { timeout: 30_000 }, () => {
    it(`the label and the icon follow the state (${drawn} when the table is shown), no aria-pressed, no aria-expanded, no wash`, async () => {
      const p = await open(id);
      const toTable = p.getByRole("button", { name: "Show as table", exact: true });
      expect(await toTable.count()).toBe(1);
      expect(await attr(toTable, "aria-pressed")).toBeNull();
      expect(await attr(toTable, "aria-expanded")).toBeNull();
      expect(await attr(toTable, "data-morph"), "first render is at rest").toBeNull();
      expect(await toTable.locator("[data-morph]").count()).toBe(0);
      const bgOf = async (l: Locator) => {
        await away(p);
        await new Promise((r) => setTimeout(r, 300));
        return l.evaluate((b) => getComputedStyle(b).backgroundColor);
      };
      const bg = await bgOf(toTable);
      expect(bg, "no wash at rest").toBe("rgba(0, 0, 0, 0)");
      await toTable.hover();
      const tip = p.getByRole("tooltip");
      await tip.waitFor({ timeout: 5_000 });
      expect((await tip.textContent())?.trim()).toBe("Show as table");
      await toTable.click();
      const toChart = p.getByRole("button", { name: "Show as chart", exact: true });
      expect(await toChart.count()).toBe(1);
      expect(await p.getByRole("button", { name: "Show as table", exact: true }).count()).toBe(0);
      expect(await attr(toChart, "aria-pressed")).toBeNull();
      expect(await attr(toChart, "aria-expanded")).toBeNull();
      expect(await bgOf(toChart), "no wash in either state").toBe(bg);
      expect(await toChart.locator(rest).count(), `the ${chart} part is in the chart glyph`).toBe(1);
      await p.getByText("The table of every fetched row.").waitFor();
      await toChart.click();
      expect(await p.getByRole("button", { name: "Show as table", exact: true }).count()).toBe(1);
      await close(p);
    });

    it("the morph runs once per press and does not restart on a second hover and leave", async () => {
      const p = await open(id);
      const b = p.getByRole("button", { name: "Show as table", exact: true });
      await b.hover();
      await settled(b);
      await b.click();
      const btn = p.getByRole("button", { name: "Show as chart", exact: true });
      const morph = btn.locator("[data-morph]");
      await expect.poll(() => morph.count(), { timeout: 2_000 }).toBeGreaterThan(0);
      const dir = await attr(morph.first(), "data-morph");
      expect(dir).toBe("to-chart");
      const names = new Set(await running(btn));
      expect(names.size, "the morph animates").toBeGreaterThan(0);
      await settled(btn);
      for (let i = 0; i < 2; i++) {
        await away(p);
        await btn.hover();
        // The hover gesture of the chart icon may play; the morph's own keyframes must not.
        const seen: string[] = [];
        for (let k = 0; k < 10; k++) {
          seen.push(...(await running(btn)));
          await new Promise((r) => setTimeout(r, 100));
        }
        const replayed = seen.filter((n) => names.has(n));
        expect(replayed, `the morph keyframes are not replayed on hover ${i + 1}`).toEqual([]);
        await settled(btn);
      }
            await close(p);
    });
  });

describe.skipIf(!built)("icon-gestures-3: the inspector buttons are disclosures", () => {
  it("Show query, Edit and the bell have aria-controls naming a panel in the page, aria-expanded, no aria-pressed; only the open tab's opener is washed", async () => {
    const p = await open("widgetshell--inspector-tab-open");
    const names = ["Show query", "Edit", "Alerts: all OK"];
    const btn = (n: string) => p.getByRole("button", { name: n, exact: true });
    for (const n of names) {
      expect(await btn(n).count(), n).toBe(1);
      expect(await attr(btn(n), "aria-pressed"), n).toBeNull();
      const id = await attr(btn(n), "aria-controls");
      expect(id, n).toBe("pl-inspector");
      expect(await p.locator(`[id="${id}"]`).count(), `${n}: the panel is in the page`).toBe(1);
    }
    const state = async () => Promise.all(names.map((n) => attr(btn(n), "aria-expanded")));
    expect(await state()).toEqual(["true", "false", "false"]);
    await p.getByRole("radio", { name: "Edit" }).check({ force: true });
    await expect.poll(state).toEqual(["false", "true", "false"]);
    await p.mouse.move(2, 2);
    await new Promise((r) => setTimeout(r, 300));
    const bg = (n: string) => btn(n).evaluate((b) => getComputedStyle(b).backgroundColor);
    expect(await bg("Edit"), "the open one is washed").not.toBe("rgba(0, 0, 0, 0)");
    expect(await bg("Show query")).toBe("rgba(0, 0, 0, 0)");
    expect(await bg("Alerts: all OK")).toBe("rgba(0, 0, 0, 0)");
    await close(p);
  });
});
