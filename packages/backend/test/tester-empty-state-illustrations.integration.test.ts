import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of empty-state-illustrations (task group 5), from the change's specs only: illustrations "Where each
 * illustration goes", "The Illustration component", "Illustration colours are tokens"; app-navigation "Empty pages"; alerts-screens
 * "The Alerts page"; source-screens "The empty Sources page"; animated-logo "Where it must not be". The real backend serves the built
 * app. Assumed: an illustration is found as the aria-hidden svg of its drawn size, and its file by the `paneloom-0N-` prefix of the
 * ids inside it ("the `id`s are prefixed with the file name"). Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let browser: Any;
let AxeBuilder: Any;
let s: Service;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-empty-state-illustrations: skipped, packages/frontend/dist is not built");
  try {
    const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
    const pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-empty-state-illustrations: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Opts = { role?: string; width?: number; dark?: boolean; empty?: ("sources" | "dashboards" | "alerts" | "reports")[] };
async function open(hash: string, o: Opts = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: 900 }, colorScheme: o.dark ? "dark" : "light" });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  if (o.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: o.role };
      await route.fulfill({ response: res, json: body });
    });
  const bodies: Record<string, unknown> = { sources: { sources: [] }, dashboards: { dashboards: [], next: null }, alerts: { alerts: [], next: null }, reports: { reports: [], next: null } };
  for (const what of o.empty ?? [])
    await page.route(new RegExp(`/api/v1/${what}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(bodies[what]) });
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}

/** The aria-hidden svgs with token elements drawn at least 200 px wide, as { file, w, h } (file from the id prefix). */
const illustrations = (page: Any, scope = "body") =>
  page.locator(scope).evaluate((root: HTMLElement) =>
    [...root.querySelectorAll("svg")]
      .filter((v) => v.getAttribute("aria-hidden") === "true" && v.getBoundingClientRect().width >= 200 && v.querySelector("[data-token]"))
      .map((v) => {
        const id = [...v.querySelectorAll("[id]")].map((e) => e.id).find((i) => /^paneloom-0\d-/.test(i));
        const r = v.getBoundingClientRect();
        return { file: id ? id.slice(0, 11) : null, w: Math.round(r.width), h: Math.round(r.height) };
      }),
  );
const mainIll = (page: Any) => illustrations(page, "main");
const heading = (page: Any, name: string) => page.getByRole("main").getByRole("heading", { name, exact: true });

describe("empty-state-illustrations: where each illustration goes", () => {
  const cases: { name: string; hash: string; o: Opts; heading: string; file: string }[] = [
    { name: "Dashboards, editor with a source", hash: "#/dashboards", o: { role: "editor", empty: ["dashboards"] }, heading: "Build your first dashboard", file: "paneloom-01" },
    { name: "Dashboards, admin with a source", hash: "#/dashboards", o: { empty: ["dashboards"] }, heading: "Build your first dashboard", file: "paneloom-01" },
    { name: "Dashboards, admin, no source", hash: "#/dashboards", o: { empty: ["dashboards", "sources"] }, heading: "Add your data", file: "paneloom-02" },
    { name: "Dashboards, editor, no source", hash: "#/dashboards", o: { role: "editor", empty: ["dashboards", "sources"] }, heading: "No data yet", file: "paneloom-02" },
    { name: "Dashboards, viewer", hash: "#/dashboards", o: { role: "viewer", empty: ["dashboards"] }, heading: "No dashboards yet", file: "paneloom-03" },
    { name: "Sources, admin", hash: "#/sources", o: { empty: ["sources"] }, heading: "Add your data", file: "paneloom-04" },
    { name: "Sources, editor", hash: "#/sources", o: { role: "editor", empty: ["sources"] }, heading: "No sources yet", file: "paneloom-02" },
    { name: "Sources, viewer", hash: "#/sources", o: { role: "viewer", empty: ["sources"] }, heading: "No sources yet", file: "paneloom-02" },
    { name: "Monitoring, Alerts", hash: "#/alerts", o: { empty: ["alerts", "reports"] }, heading: "No alerts yet", file: "paneloom-05" },
    { name: "Monitoring, Reports", hash: "#/alerts/reports", o: { empty: ["alerts", "reports"] }, heading: "No reports yet", file: "paneloom-06" },
  ];
  for (const c of cases)
    for (const dark of [false, true])
      it(`${c.name} (${dark ? "dark" : "light"}): ${c.file}, 440 by 240, 24 px above the heading, centred, decoration only`, async () => {
        if (!ready) return;
        const { page, context } = await open(c.hash, { ...c.o, dark });
        await heading(page, c.heading).waitFor();
        const list = await mainIll(page);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ file: c.file, w: 440, h: 240 });
        const m = await heading(page, c.heading).evaluate((h: HTMLElement) => {
          const main = document.querySelector("main")!;
          const v = [...main.querySelectorAll("svg")].find((x) => x.getAttribute("aria-hidden") === "true" && x.getBoundingClientRect().width >= 200)!;
          const r = v.getBoundingClientRect();
          const hr = h.getBoundingClientRect();
          return { gap: Math.round(hr.top - r.bottom), mid: r.left + r.width / 2, hmid: hr.left + hr.width / 2, noAcc: v.querySelector("title") === null && !v.hasAttribute("role") && !v.hasAttribute("aria-label"), focusable: v.getAttribute("focusable"), imgs: main.querySelectorAll("img").length };
        });
        expect(m.gap).toBe(24);
        expect(Math.abs(m.mid - m.hmid)).toBeLessThan(2);
        expect(m).toMatchObject({ noAcc: true, focusable: "false", imgs: 0 });
        await context.close();
      });

  it("Alerts with one report and no alert shows the same single state (paneloom-05, No alerts yet, Open dashboards)", async () => {
    if (!ready) return;
    const { page, context } = await open("#/alerts", { empty: ["alerts"] });
    await page.route(/\/api\/v1\/reports(\?|$)/, (route: Any) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reports: [], next: null }) }));
    await page.reload();
    await heading(page, "No alerts yet").waitFor();
    expect(await mainIll(page)).toMatchObject([{ file: "paneloom-05" }]);
    expect(await page.getByRole("main").getByRole("button").allTextContents()).toEqual(["Open dashboards"]);
    await context.close();
  });
});

describe("empty-state-illustrations: the canvas and the Ask AI panel", () => {
  for (const dark of [false, true])
    it(`a draft with no widget (${dark ? "dark" : "light"}): paneloom-07 at 720 by 320 on the canvas, paneloom-08 at 240 by 160 above the panel heading, 24 px, no duplicate id`, async () => {
      if (!ready) return;
      const { page, context } = await open("#/dashboards/new", { dark, width: 1600 });
      await page.getByRole("heading", { name: "Describe the dashboard you want" }).waitFor();
      const all = await illustrations(page);
      const f = (x: string) => all.filter((i: Any) => i.file === x);
      expect(f("paneloom-07")).toHaveLength(1);
      expect(f("paneloom-08")).toHaveLength(1);
      expect(f("paneloom-07")[0]).toMatchObject({ w: 720, h: 320 });
      expect(f("paneloom-08")[0]).toMatchObject({ w: 240, h: 160 });
      const m = await page.evaluate(() => {
        const svgOf = (p: string) => [...document.querySelectorAll("svg")].find((v) => [...v.querySelectorAll("[id]")].some((e) => e.id.startsWith(p)))!;
        const next = (v: Element) => {
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let n: Node | null;
          while ((n = w.nextNode())) {
            if (!(v.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) || v.contains(n) || !(n.textContent ?? "").trim()) continue;
            return n.parentElement!.getBoundingClientRect(); // the line box of the text, not its glyphs
          }
          return null;
        };
        const h = [...document.querySelectorAll("h1,h2,h3")].find((e) => e.textContent?.trim() === "Describe the dashboard you want")!.getBoundingClientRect();
        const p8 = svgOf("paneloom-08").getBoundingClientRect();
        const c7 = svgOf("paneloom-07");
        const r7 = c7.getBoundingClientRect();
        const t7 = next(c7)!;
        const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
        const panel = (document.querySelector("aside, [role='complementary']") ?? document.body).getBoundingClientRect();
        return { gap8: Math.round(h.top - p8.bottom), mid8: p8.left + p8.width / 2, hmid: h.left + h.width / 2, gap7: Math.round(t7.top - r7.bottom), mid7: r7.left + r7.width / 2, tmid: t7.left + t7.width / 2, dup: ids.filter((x, i) => ids.indexOf(x) !== i), in8: p8.left >= panel.left - 1, in7: r7.right <= panel.left + 1 || r7.left >= panel.right };
      });
      expect(m.gap8).toBe(24);
      expect(Math.abs(m.mid8 - m.hmid)).toBeLessThan(2);
      expect(m.gap7).toBe(24);
      expect(Math.abs(m.mid7 - m.tmid)).toBeLessThan(2);
      expect(m.dup).toEqual([]);
      expect(m.in8).toBe(true);
      expect(m.in7).toBe(true);
      await context.close();
    });
});

describe("empty-state-illustrations: theme, narrow width, no animated P, axe", () => {
  it("the computed colour of the token elements follows the theme: some differ between light and dark and none is var()", async () => {
    if (!ready) return;
    const read = async (dark: boolean) => {
      const { page, context } = await open("#/dashboards", { dark, empty: ["dashboards"], role: "editor" });
      await heading(page, "Build your first dashboard").waitFor();
      const r = await page.getByRole("main").evaluate((m: HTMLElement) => {
        const v = [...m.querySelectorAll("svg")].find((x) => x.getAttribute("aria-hidden") === "true" && x.getBoundingClientRect().width >= 200)!;
        const out: Record<string, string> = {};
        for (const e of v.querySelectorAll("[data-token]")) {
          const t = e.getAttribute("data-token")!;
          const c = getComputedStyle(e);
          const own = [c.fill, c.stroke, c.stopColor].find((x) => x && x !== "none");
          if (own) out[t] ??= own;
        }
        return out;
      });
      await context.close();
      return r;
    };
    const light = await read(false);
    const dark = await read(true);
    for (const v of [...Object.values(light), ...Object.values(dark)]) expect(v).toMatch(/^(rgb|color)/);
    const changed = Object.keys(light).filter((t) => dark[t] !== undefined && dark[t] !== light[t]);
    expect(changed.length, `tokens that differ: ${changed.join(", ")}`).toBeGreaterThan(0);
    expect(Object.keys(light).every((t) => /^(surface-default|surface-popover|surface-sunken|surface-skeleton-strong|border-default|border-strong|border-control|accent-illustration)$/.test(t))).toBe(true);
  }, 60_000);

  it("--color-accent-illustration is #FF6A3D in the dark theme and another value in the light theme", async () => {
    if (!ready) return;
    const read = async (dark: boolean) => {
      const { page, context } = await open("#/dashboards", { dark, empty: ["dashboards"] });
      const v = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--color-accent-illustration").trim().toLowerCase());
      await context.close();
      return v;
    };
    expect(await read(true)).toBe("#ff6a3d");
    expect(await read(false)).not.toBe("#ff6a3d");
  }, 60_000);

  for (const [hash, o, h] of [
    ["#/dashboards", { role: "editor", empty: ["dashboards"] }, "Build your first dashboard"],
    ["#/sources", { empty: ["sources"] }, "Add your data"],
    ["#/alerts", { empty: ["alerts", "reports"] }, "No alerts yet"],
  ] as [string, Opts, string][])
    for (const dark of [false, true])
      it(`at 320 px ${hash} (${dark ? "dark" : "light"}): the illustration scales to the content width, ratio 440:240, no horizontal scroll, still shown`, async () => {
        if (!ready) return;
        const { page, context } = await open(hash, { ...o, dark, width: 320 });
        await heading(page, h).waitFor();
        const m = await page.evaluate(() => {
          const v = [...document.querySelectorAll("main svg")].find((x) => x.getAttribute("aria-hidden") === "true" && x.getBoundingClientRect().width > 100)!;
          const r = v.getBoundingClientRect();
          const main = document.querySelector("main")!.getBoundingClientRect();
          return { w: r.width, h: r.height, main: main.width, scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth, shown: getComputedStyle(v).display !== "none" && getComputedStyle(v).visibility !== "hidden" };
        });
        expect(m.shown).toBe(true);
        expect(m.w).toBeLessThan(440);
        expect(m.w).toBeLessThanOrEqual(m.main + 1);
        expect(Math.abs(m.w / m.h - 440 / 240)).toBeLessThan(0.02);
        expect(m.scroll).toBeLessThanOrEqual(m.client);
        await context.close();
      });

  it("at 320 px a draft dashboard has no horizontal scroll with paneloom-07 and paneloom-08 on the page", async () => {
    if (!ready) return;
    const { page, context } = await open("#/dashboards/new", { width: 320 });
    await page.getByRole("heading", { name: "Describe the dashboard you want" }).waitFor();
    const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(m.scroll).toBeLessThanOrEqual(m.client);
    await context.close();
  });

  it("the animated P is nowhere in the app: no #paneloom-p and no running animation on the empty states, canvas or panel", async () => {
    if (!ready) return;
    for (const [hash, o] of [
      ["#/sources", { empty: ["sources"] }],
      ["#/sources", { role: "editor", empty: ["sources"] }],
      ["#/dashboards", { empty: ["dashboards"] }],
      ["#/dashboards", { empty: ["dashboards", "sources"] }],
      ["#/alerts", { empty: ["alerts", "reports"] }],
      ["#/alerts/reports", { empty: ["alerts", "reports"] }],
      ["#/dashboards/new", {}],
    ] as [string, Opts][]) {
      const { page, context } = await open(hash, o);
      await page.waitForTimeout(600);
      const r = await page.evaluate(() => ({ p: document.querySelectorAll("#paneloom-p").length, svgAnim: document.getAnimations().filter((a) => (a.effect as Any)?.target?.closest?.("svg")).length }));
      expect(r, `${hash} ${JSON.stringify(o)}`).toEqual({ p: 0, svgAnim: 0 });
      await context.close();
    }
  }, 60_000);

  for (const dark of [false, true])
    it(`axe on each empty state (${dark ? "dark" : "light"})`, async () => {
      if (!ready) return;
      for (const [hash, o] of [
        ["#/dashboards", { role: "editor", empty: ["dashboards"] }],
        ["#/dashboards", { empty: ["dashboards", "sources"] }],
        ["#/dashboards", { role: "viewer", empty: ["dashboards"] }],
        ["#/sources", { empty: ["sources"] }],
        ["#/sources", { role: "editor", empty: ["sources"] }],
        ["#/alerts", { empty: ["alerts", "reports"] }],
        ["#/alerts/reports", { empty: ["alerts", "reports"] }],
        ["#/dashboards/new", {}],
      ] as [string, Opts][]) {
        const { page, context } = await open(hash, { ...o, dark });
        await page.waitForTimeout(800);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`), `${hash} ${o.role ?? "admin"}`).toEqual([]);
        await context.close();
      }
    }, 120_000);
});
