import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser test of issue #735: the app's global :focus-visible outline must not show on the search field of an open
 * SelectMenu, nor on the links of dashboard and source cards (the card shows the ring), while a normal focused control keeps it.
 * Runs against the real built app (frontend/dist with ui.css). Skipped without a build or a browser (set A11Y_BROWSER).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let token = "";
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-select-search-focus: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-select-search-focus: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const t = await s.api("POST", "/api/v1/tokens", {
    name: "focus-admin",
    role: "admin",
    expiresInDays: 1,
  });
  expect(t.status).toBe(201);
  token = t.body.token;
  const src = await s.api("POST", "/api/v1/sources/csv?name=Focus%20src", undefined, {
    raw: "id,amount\n1,10\n2,20\n",
    headers: { "content-type": "text/csv" },
  });
  expect(src.status, JSON.stringify(src.body).slice(0, 200)).toBe(201);
  const d = await s.api("POST", "/api/v1/dashboards", {
    sourceId: src.body.id,
    dashboard: {
      version: 2,
      title: "Focus board",
      widgets: [
        {
          id: "k1",
          component: "KpiCard",
          props: { title: "Total" },
          confidence: 0.9,
          layout: { col: 0, row: 0, w: 3, h: 2 },
          query: {
            source: src.body.key,
            table: src.body.dataset.table,
            measures: [{ agg: "sum", field: "amount", alias: "total" }],
            dimensions: [],
            filters: [],
            orderBy: [],
            limit: 1,
          },
        },
      ],
    },
  });
  expect(d.status, JSON.stringify(d.body).slice(0, 200)).toBe(201);
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

async function open(hash: string) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, token);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  return { page, context };
}
const outline = (loc: Any) =>
  loc.evaluate((el: HTMLElement) => {
    const c = getComputedStyle(el);
    return { style: c.outlineStyle, width: c.outlineWidth };
  });
const hidden = (o: { style: string; width: string }) => o.style === "none" || o.width === "0px";
// every box-shadow within the card (the card or any descendant)
const shadows = (card: Any) =>
  card.evaluate((li: HTMLElement) =>
    [li, ...Array.from(li.querySelectorAll("*"))].map((e) => getComputedStyle(e).boxShadow),
  );

describe("#735 focus outlines in the real app", () => {
  it("the search field of an open SelectMenu has no outline; a normal focused control keeps the app outline", async (ctx) => {
    if (!ready) return ctx.skip();
    const { page, context } = await open("#/sources");
    await page.getByRole("button", { name: "Add source" }).click();
    await page.getByRole("menuitem", { name: "CSV file", exact: true }).click();
    const dlg = page.getByRole("dialog", { name: "Upload CSV" });
    await dlg.waitFor();
    const btn = dlg.getByRole("button", { name: /^Show money values in / });
    // normal controls keep the app outline when keyboard-focused (any button or link in the dialog or the page behind)
    const cands = [
      dlg.getByRole("button", { name: "Cancel" }),
      btn,
      page.getByRole("link").first(),
    ];
    const seen: string[] = [];
    for (const c of cands) {
      if (!(await c.count())) continue;
      await c.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      seen.push(JSON.stringify(await outline(c)));
    }
    expect(
      seen.some((x) => !hidden(JSON.parse(x))),
      `a normal focused control keeps the app outline, saw ${seen.join(" ")}`,
    ).toBe(true);
    await btn.click();
    const search = page.getByRole("combobox", { name: "Search currencies" });
    await search.waitFor();
    expect(await search.evaluate((el: HTMLElement) => document.activeElement === el)).toBe(true);
    const o = await outline(search);
    expect(hidden(o), `search field outline is ${o.style} ${o.width}`).toBe(true);
    await context.close();
  });

  it("dashboard and source card links have no own outline when keyboard-focused; the card shows the ring", async (ctx) => {
    if (!ready) return ctx.skip();
    for (const [hash, name] of [
      ["#/dashboards", "Focus board"],
      ["#/sources", "View data of Focus src"],
    ] as const) {
      const { page, context } = await open(hash);
      const link = page.getByRole("main").getByRole("link", { name, exact: true }).first();
      await link.waitFor();
      const card = page
        .getByRole("main")
        .getByRole("listitem")
        .filter({ has: page.getByRole("link", { name, exact: true }) })
        .first();
      await page.mouse.move(5, 5);
      await page.waitForTimeout(300);
      const rest = await shadows(card);
      await link.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await page.waitForTimeout(300);
      expect(await link.evaluate((el: HTMLElement) => document.activeElement === el)).toBe(true);
      const o = await outline(link);
      expect(hidden(o), `${name}: link outline is ${o.style} ${o.width}`).toBe(true);
      const focus = await shadows(card);
      expect(
        focus.some((x: string, i: number) => x !== "none" && x !== rest[i]),
        `${name}: the card shows a ring (box-shadow) on focus`,
      ).toBe(true);
      await context.close();
    }
  });
});
