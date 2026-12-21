import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of openspec/changes/dashboards-page-tools (issue #878), written by the tester from the delta specs
 * (dashboards-toolbar, app-navigation, chat-panel, dashboards-api), design.md, docs/api.md and the issue only. The real
 * backend serves the built app; the browser parts skip without a build or a browser. Unreadable sources and a failing
 * second page are produced by answering the list routes. The tests share one database and run in order: the ones that
 * change data (rename, delete, the bulk read) come last.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let browserOk = false;
const ids: Record<string, string> = {}; // dashboard title -> id
const src: Record<string, string> = {}; // source name -> id
const PH = "Search dashboards and widgets";

const all = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, "../../catalog/fixtures/v2/all-components.json"),
    "utf8",
  ),
) as { widgets: Any[] };
const base = (c: string) => (D.widgets as Any[]).find((w) => w.component === c)!;
type W = [component: "KpiCard" | "LineChart" | "BarChart" | "DataTable" | "Filter", title?: string];
function widgets(key: string, ws: W[]) {
  return ws.map(([c, title], i) => {
    const w = JSON.parse(
      JSON.stringify(c === "Filter" ? all.widgets.find((x) => x.component === "Filter") : base(c)),
    );
    w.id = `w${i}`;
    w.query.source = key;
    w.layout = { col: 0, row: 1 + i * 4, w: c === "KpiCard" ? 4 : 12, h: c === "KpiCard" ? 3 : 4 };
    if (c === "Filter") {
      w.props.label = title;
      w.layout = { col: 0, row: 0, w: 3, h: 1 };
    } else if (title === undefined) delete w.props.title;
    else w.props.title = title;
    return w;
  });
}
const mkSource = async (name: string, key: string) => {
  const r = await s.api("POST", "/api/v1/sources", {
    name,
    key,
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  src[name] = r.body.id;
  return key;
};
const mkDash = async (title: string, source: string, key: string, ws: W[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", {
    sourceId: src[source],
    dashboard: { ...D, title, widgets: widgets(key, ws) },
  });
  expect(r.status, `${title}: ${JSON.stringify(r.body).slice(0, 300)}`).toBe(201);
  ids[title] = r.body.id;
};
const listAll = async () => {
  const out: Any[] = [];
  for (let off: number | null = 0; off !== null;) {
    const r = await s.api("GET", `/api/v1/dashboards?limit=200&offset=${off}`);
    out.push(...r.body.dashboards);
    off = r.body.next;
  }
  return out;
};

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-dashboards-page-tools: skipped, packages/frontend/dist is not built",
    );
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const shop = await mkSource("Shop DB", "shop_db");
  const crm = await mkSource("Sales CRM", "sales_crm");
  const hid = await mkSource("Hidden DB", "hidden_db");
  await mkSource("Unused CRM", "unused_crm");
  // created oldest first: the default order (newest first) is the reverse
  await mkDash("Zeta report", "Hidden DB", hid, [["DataTable"]]);
  await mkDash("Support", "Sales CRM", crm, [
    ["BarChart", "Tickets by tag"],
    ["DataTable"],
    ["Filter", "Region"],
  ]);
  await mkDash("alpha 2", "Shop DB", shop, []);
  await mkDash("Alpha", "Sales CRM", crm, [
    ["LineChart", "Revenue by month"],
    ["KpiCard", "Revenue"],
  ]);
  await mkDash("beta", "Shop DB", shop, [["LineChart", "Trend"]]);
  await mkDash("Open invoices", "Shop DB", shop, [
    ["DataTable", "Invoices list"],
    ["KpiCard", "Overdue"],
  ]);
  await mkDash("Sales overview", "Shop DB", shop, [
    ["KpiCard", "Revenue"],
    ["KpiCard", "Orders"],
    ["LineChart", "Margin"],
    ["BarChart", "Sales by region"],
  ]);
  await mkDash("Pipeline", "Sales CRM", crm, [
    ["LineChart", "Revenue by month"],
    ["LineChart", "Win rate"],
  ]);
  await mkDash("Ops", "Sales CRM", crm, [["KpiCard", "Uptime"]]);
  ready = true;
  try {
    pw = await import(
      pathToFileURL(
        resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs"),
      ).href
    );
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
    browserOk = true;
  } catch (e) {
    console.warn(
      `tester-dashboards-page-tools: browser tests skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const NEWEST = [
  "Ops",
  "Pipeline",
  "Sales overview",
  "Open invoices",
  "beta",
  "Alpha",
  "alpha 2",
  "Support",
  "Zeta report",
];
const BY_NAME = [
  "Alpha",
  "alpha 2",
  "beta",
  "Open invoices",
  "Ops",
  "Pipeline",
  "Sales overview",
  "Support",
  "Zeta report",
];

async function open(
  hash = "#/dashboards",
  o: {
    width?: number;
    height?: number;
    hideSource?: string;
    oneSource?: boolean;
    role?: string;
  } = {},
) {
  const context = await browser.newContext({
    viewport: { width: o.width ?? 1440, height: o.height ?? 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.hideSource)
    await page.route(/\/api\/v1\/sources(\?.*)?$/, async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      body.sources = body.sources.filter((x: Any) => x.name !== o.hideSource);
      await route.fulfill({ response: res, json: body });
    });
  if (o.oneSource)
    await page.route(/\/api\/v1\/dashboards(\?.*)?$/, async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      for (const d of body.dashboards) d.sourceId = src["Shop DB"];
      await route.fulfill({ response: res, json: body });
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor({ state: "attached" });
  await page.waitForTimeout(600);
  return { page, context };
}
const search = (page: Any) => page.getByPlaceholder(PH);
const countEl = (page: Any) =>
  page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /dashboard/ })
    .first();
const countText = async (page: Any) => ((await countEl(page).textContent()) ?? "").trim();
const cards = (page: Any) => page.getByRole("main").getByRole("listitem");
const titles = (page: Any): Promise<string[]> =>
  cards(page).evaluateAll((els: HTMLElement[]) =>
    els.map((li) => (li.querySelector("a")?.textContent ?? "").trim()).filter(Boolean),
  );
const card = (page: Any, title: string) =>
  cards(page).filter({ has: page.getByRole("link", { name: title, exact: true }) });
const trig = (page: Any, label: string) =>
  page.getByRole("main").getByRole("combobox", { name: new RegExp(`^${label}: `) });
async function choose(page: Any, label: string, option: string) {
  await trig(page, label).click();
  const item = page.getByRole("option").filter({ hasText: new RegExp(`^${option}$`) });
  await item.first().click();
  await page.waitForTimeout(250);
}
async function menuOptions(page: Any, label: string) {
  await trig(page, label).click();
  await page.waitForTimeout(150);
  const opts: string[] = await page
    .getByRole("option")
    .evaluateAll((els: HTMLElement[]) => els.map((e) => (e.textContent ?? "").trim()));
  await page.keyboard.press("Escape");
  return opts;
}
const type = async (page: Any, text: string) => {
  await search(page).fill(text);
  await page.waitForTimeout(250);
};
const near = (a: number, b: number, tol = 1, msg = "") =>
  expect(Math.abs(a - b), `${msg} ${a} vs ${b}`).toBeLessThanOrEqual(tol);
const box = (
  loc: Any,
): Promise<{
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}> =>
  loc.evaluate((e: HTMLElement) => {
    const r = e.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  });
const hashOf = (page: Any) => new URL(page.url()).hash;
const matchLine = async (page: Any, title: string) => {
  const t: string = await card(page, title).innerText();
  return t
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
};

describe("dashboards-api: a list row carries its widgets' titles", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  it("layout items carry title (a Filter's label too), the type is the component name, no title key without one", async () => {
    const rows = await listAll();
    const row = (t: string) => rows.find((r) => r.id === ids[t])!;
    expect(row("Sales overview").layout.map((x: Any) => [x.type, x.title])).toEqual([
      ["KpiCard", "Revenue"],
      ["KpiCard", "Orders"],
      ["LineChart", "Margin"],
      ["BarChart", "Sales by region"],
    ]);
    const sup = row("Support").layout;
    expect(sup.map((x: Any) => x.type)).toEqual(["BarChart", "DataTable", "Filter"]);
    expect(sup.find((x: Any) => x.type === "Filter").title).toBe("Region");
    const table = sup.find((x: Any) => x.type === "DataTable");
    expect("title" in table, "no title key for a table without a title").toBe(false);
    for (const x of sup)
      for (const k of ["x", "y", "w", "h", "type"]) expect(x, k).toHaveProperty(k);
    expect(row("Zeta report").layout).toHaveLength(1);
    expect(row("Zeta report").widgetCount).toBe(1);
    // never a type name or an id as a title
    for (const r of rows)
      for (const x of r.layout)
        if (x.title !== undefined) expect(x.title).not.toMatch(/^(w\d|KpiCard|Table|Filter)$/);
  });
  it("limit, offset and next are unchanged; the order is newest change first", async () => {
    const a = await s.api("GET", "/api/v1/dashboards?limit=4");
    expect(a.body.dashboards.map((d: Any) => d.title)).toEqual(NEWEST.slice(0, 4));
    expect(a.body.next).toBe(4);
    const b = await s.api("GET", "/api/v1/dashboards?limit=4&offset=4");
    expect(b.body.dashboards.map((d: Any) => d.title)).toEqual(NEWEST.slice(4, 8));
    const c = await s.api("GET", "/api/v1/dashboards?limit=4&offset=8");
    expect(c.body.dashboards.map((d: Any) => d.title)).toEqual(NEWEST.slice(8));
    expect(c.body.next).toBeNull();
  });
  it("a caller who cannot view a dashboard does not get its row or its titles", async () => {
    const t = await s.api("POST", "/api/v1/tokens", { name: "dpt-viewer", role: "viewer" });
    expect(t.status).toBe(201);
    const p = await s.api("PATCH", `/api/v1/dashboards/${ids["Zeta report"]}/access`, {
      mode: "restricted",
    });
    expect(p.status, JSON.stringify(p.body).slice(0, 200)).toBeLessThan(300);
    const asViewer = await s.api("GET", "/api/v1/dashboards", undefined, { token: t.body.token });
    expect(asViewer.body.dashboards.map((d: Any) => d.title)).not.toContain("Zeta report");
    expect(asViewer.body.dashboards).toHaveLength(8);
    const asAdmin = await s.api("GET", "/api/v1/dashboards");
    const z = asAdmin.body.dashboards.find((d: Any) => d.title === "Zeta report");
    expect(z.restricted).toBe(true);
    const o = await s.api("PATCH", `/api/v1/dashboards/${ids["Zeta report"]}/access`, {
      mode: "open",
    });
    expect(o.status).toBeLessThan(300);
  });
});

describe("Dashboards toolbar in the browser", () => {
  beforeEach((ctx) => {
    if (!ready || !browserOk) ctx.skip();
  });

  it("the row: 320 px search 32 px high, Source at its right 8 px, then the count and Sort each 16 px after the one before, from the inset line, grid 24 px under, row 32 under the top bar", async () => {
    const { page, context } = await open();
    expect(await titles(page)).toEqual(NEWEST);
    const se = await box(search(page));
    const so = await box(trig(page, "Source"));
    const sr = await box(trig(page, "Sort"));
    const ct = await box(countEl(page));
    near(se.width, 320, 1, "search width");
    near(se.height, 32, 1, "search height");
    near(so.left - se.right, 8, 1, "search to Source");
    near(sr.left - ct.right, 16, 1.5, "count to Sort");
    near(ct.left - so.right, 16, 1.5, "Source to count");
    near(se.left, 40, 1, "search on the inset line");
    expect(
      sr.right,
      "nothing aligned right: Sort ends well before the right edge",
    ).toBeLessThan(40 + 1200 - 400);
    const bar = await page.getByRole("navigation", { name: "Main" }).evaluate((n: HTMLElement) => {
      let el: HTMLElement = n;
      while (
        el.parentElement &&
        !el.parentElement.querySelector("main") &&
        el.parentElement !== document.body
      )
        el = el.parentElement;
      return el.getBoundingClientRect().bottom;
    });
    near(se.top - bar, 32, 1, "row under the top bar");
    const rowBottom = await search(page).evaluate((e: HTMLElement) => {
      const grid = document.querySelector("main ul, main ol")!;
      let el: HTMLElement = e;
      while (el.parentElement && !el.parentElement.contains(grid)) el = el.parentElement;
      return el.getBoundingClientRect().bottom;
    });
    near((await box(cards(page).first())).top - rowBottom, 24, 1, "row to grid");
    expect(await countText(page)).toBe("9 dashboards");
    expect(
      await trig(page, "Source")
        .getAttribute("aria-label")
        .then((v: string | null) => v ?? ""),
    ).toMatch(/^(Source: All)?$/);
    expect(await trig(page, "Source").count()).toBe(1);
    await page.getByRole("combobox", { name: "Source: All", exact: true }).waitFor();
    await page.getByRole("combobox", { name: "Sort: Last updated", exact: true }).waitFor();
    expect(await page.getByRole("searchbox", { name: PH }).count()).toBe(1);
    await context.close();
  });

  it("the count is a polite live region that takes no focus; 1 dashboard singular; 3 of 9 while narrowed", async () => {
    const { page, context } = await open();
    const live = await countEl(page).evaluate((e: HTMLElement) => ({
      role: e.getAttribute("role"),
      live: e.getAttribute("aria-live"),
      tab: e.tabIndex,
    }));
    expect(live.role).toBe("status");
    expect(live.live).toBe("polite");
    expect(live.tab).toBeLessThan(0);
    await type(page, "support");
    expect(await countText(page)).toBe("1 of 9 dashboards");
    await type(page, "alpha");
    expect(await countText(page)).toBe("2 of 9 dashboards");
    await type(page, "zzz");
    expect(await countText(page)).toBe("0 of 9 dashboards");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))).toBe(PH);
    await context.close();
  });

  it("Source and Sort are borderless at rest and get a fill on hover", async () => {
    const { page, context } = await open();
    await page.mouse.move(5, 500);
    for (const l of ["Source", "Sort"]) {
      const rest = await trig(page, l).evaluate((e: HTMLElement) => {
        const c = getComputedStyle(e);
        return {
          bg: c.backgroundColor,
          bw: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth],
          bs: c.borderTopStyle,
          bc: [c.borderTopColor, c.borderRightColor, c.borderBottomColor, c.borderLeftColor],
        };
      });
      expect(["rgba(0, 0, 0, 0)", "transparent"], `${l} fill at rest`).toContain(rest.bg);
      expect(
        rest.bw.every((w: string) => w === "0px") ||
          rest.bs === "none" ||
          rest.bc.every((x: string) => /^rgba\(\d+, \d+, \d+, 0\)$|^transparent$/.test(x)),
        `${l} border at rest (none or transparent)`,
      ).toBe(true);
      await trig(page, l).hover();
      await page.waitForTimeout(250);
      const hov = await trig(page, l).evaluate(
        (e: HTMLElement) => getComputedStyle(e).backgroundColor,
      );
      expect(["rgba(0, 0, 0, 0)", "transparent"], `${l} fill on hover`).not.toContain(hov);
      await page.mouse.move(5, 500);
    }
    await context.close();
  });

  it("search: name, widget title, widget type, source; any case; each word somewhere; as the person types", async () => {
    const { page, context } = await open();
    await search(page).click();
    await page.keyboard.type("sal", { delay: 30 });
    await page.waitForTimeout(150);
    expect(await countText(page), "filters while typing, no button").toMatch(/of 9 dashboards$/);
    await type(page, "SALES");
    expect((await titles(page)).sort()).toEqual(
      ["Alpha", "Ops", "Pipeline", "Sales overview", "Support"].sort(),
    ); // name, or source "Sales CRM"
    await type(page, "  sales  ");
    expect(await titles(page)).toHaveLength(5);
    await type(page, "invoices");
    expect(await titles(page)).toEqual(["Open invoices"]);
    await type(page, "list");
    expect(await titles(page), "a widget title only").toEqual(["Open invoices"]);
    await type(page, "shop kpi");
    expect(await titles(page)).toEqual(["Sales overview", "Open invoices"]);
    await type(page, "shop kpi cats");
    expect(await titles(page)).toEqual([]);
    await type(page, "line chart");
    expect(await titles(page)).toEqual(["Pipeline", "Sales overview", "beta", "Alpha"]);
    expect(await countText(page)).toBe("4 of 9 dashboards");
    await type(page, "table");
    expect((await titles(page)).sort()).toEqual(["Open invoices", "Support", "Zeta report"]);
    await type(page, "bar chart");
    expect((await titles(page)).sort()).toEqual(["Sales overview", "Support"]);
    await type(page, "filter");
    expect(await titles(page)).toEqual(["Support"]);
    await type(page, "region");
    expect((await titles(page)).sort(), "a Filter's label and a bar title").toEqual([
      "Sales overview",
      "Support",
    ]);
    await type(page, "data table");
    expect(await titles(page), "'Data table' is not a type name any more").toEqual([]);
    await context.close();
  });

  it("the match line: types and titles grouped, ' · ' between types in first-appearance order, none when the name or source matched alone, none without a search", async () => {
    const { page, context } = await open();
    for (const t of NEWEST)
      expect(
        (await matchLine(page, t)).filter((l) =>
          /^(KPI|Line chart|Bar chart|Table|Filter)\b/.test(l),
        ),
        `${t} with no search: no match line`,
      ).toEqual([]);
    await type(page, "kpi");
    expect(await titles(page)).toEqual(["Ops", "Sales overview", "Open invoices", "Alpha"]);
    const so = await matchLine(page, "Sales overview");
    expect(so).toContain("KPI: Revenue, Orders");
    expect(so.join(" ")).not.toContain("Margin");
    expect(await matchLine(page, "Open invoices")).toContain("KPI: Overdue");
    await type(page, "revenue");
    expect(await titles(page)).toEqual(["Pipeline", "Sales overview", "Alpha"]);
    expect(await matchLine(page, "Alpha")).toContain("Line chart: Revenue by month · KPI: Revenue");
    expect(await matchLine(page, "Pipeline")).toContain("Line chart: Revenue by month");
    expect(await matchLine(page, "Sales overview")).toContain("KPI: Revenue");
    await type(page, "sales");
    expect(
      (await matchLine(page, "Sales overview")).join(" "),
      "name matched: no line though a widget is 'Sales by region'",
    ).not.toMatch(/Sales by region/);
    expect((await matchLine(page, "Ops")).join(" "), "source matched: no line").not.toMatch(/KPI/);
    await type(page, "table");
    expect(await matchLine(page, "Zeta report"), "no title: the type alone").toContain("Table");
    expect((await matchLine(page, "Support")).join("\n")).not.toContain("Data table");
    expect(await matchLine(page, "Open invoices")).toContain("Table: Invoices list");
    await type(page, "region");
    expect(await matchLine(page, "Support")).toContain("Filter: Region");
    await type(page, "shop kpi");
    expect(await matchLine(page, "Sales overview")).toContain("KPI: Revenue, Orders");
    await context.close();
  });

  it("a long match line stays one line with an ellipsis", async () => {
    const long = Array.from({ length: 12 }, (_, i) => `Revenue figure number ${i} of the quarter`);
    const key = "shop_db";
    await mkDash(
      "Long match",
      "Shop DB",
      key,
      long.map((t) => ["KpiCard", t] as W),
    );
    const { page, context } = await open("#/dashboards?q=revenue");
    const m = await card(page, "Long match").evaluate((li: HTMLElement) => {
      const el = Array.from(li.querySelectorAll<HTMLElement>("*")).find(
        (e) => e.children.length === 0 && /^KPI: /.test(e.textContent ?? ""),
      )!;
      const c = getComputedStyle(el);
      return {
        overflow: c.textOverflow,
        ws: c.whiteSpace,
        clipped: el.scrollWidth > el.clientWidth,
        h: el.getBoundingClientRect().height,
        lh: parseFloat(c.lineHeight),
      };
    });
    expect(m.overflow).toBe("ellipsis");
    expect(m.ws).toBe("nowrap");
    expect(m.clipped).toBe(true);
    expect(m.h).toBeLessThanOrEqual(m.lh + 2);
    await context.close();
    await s.api("DELETE", `/api/v1/dashboards/${ids["Long match"]}`);
  });

  it("SearchField: clear button appears with text and is named Clear search; the clear button and Escape empty the field and keep focus; Escape when empty does nothing", async () => {
    const { page, context } = await open();
    const clear = page.getByRole("button", { name: "Clear search", exact: true });
    expect(await clear.count()).toBe(0);
    await type(page, "invoices");
    expect(await clear.count()).toBe(1);
    await search(page).focus();
    await page.keyboard.press("Escape");
    expect(await search(page).inputValue()).toBe("");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))).toBe(PH);
    expect(await titles(page)).toHaveLength(9);
    expect(await clear.count()).toBe(0);
    await type(page, "invoices");
    await clear.click();
    expect(await search(page).inputValue()).toBe("");
    expect(
      await page.evaluate(() => document.activeElement?.getAttribute("placeholder")),
      "focus stays in the field",
    ).toBe(PH);
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))).toBe(PH);
    expect(await titles(page)).toHaveLength(9);
    await context.close();
  });

  it("SearchField: the typed text starts after the leading search icon (no overlap)", async () => {
    const { page, context } = await open();
    // the leading icon does not sit on the text
    await type(page, "abc");
    const g = await search(page).evaluate((e: HTMLElement) => {
      const ic = e.parentElement!.querySelector("svg")!.getBoundingClientRect();
      const r = e.getBoundingClientRect();
      return {
        iconRight: ic.right,
        textLeft:
          r.left +
          parseFloat(getComputedStyle(e).paddingLeft) +
          parseFloat(getComputedStyle(e).borderLeftWidth),
      };
    });
    expect(g.textLeft, "the typed text starts after the search icon").toBeGreaterThanOrEqual(
      g.iconRight,
    );
    await context.close();
  });

  it("Sort: Last updated, Name A–Z (case-insensitive, then newest); the menu holds the two choices with the chosen one marked", async () => {
    const { page, context } = await open();
    expect(await menuOptions(page, "Sort")).toEqual(["Last updated", "Name A–Z"]);
    await choose(page, "Sort", "Name A–Z");
    expect(await titles(page)).toEqual(BY_NAME);
    await page.getByRole("combobox", { name: "Sort: Name A–Z", exact: true }).waitFor();
    expect(hashOf(page)).toBe("#/dashboards?sort=name");
    await trig(page, "Sort").click();
    const checked: Any[][] = await page
      .getByRole("option")
      .evaluateAll((els: HTMLElement[]) =>
        els.map((e) => [
          (e.textContent ?? "").trim(),
          e.getAttribute("aria-selected"),
          !!e.querySelector("svg"),
        ]),
      );
    expect(checked.find((c: Any[]) => c[0] === "Name A–Z")!.slice(1)).toEqual(["true", true]);
    expect(checked.find((c: Any[]) => c[0] === "Last updated")!.slice(1)).toEqual(["false", false]);
    await page.keyboard.press("Escape");
    await choose(page, "Sort", "Last updated");
    expect(await titles(page)).toEqual(NEWEST);
    expect(hashOf(page)).toBe("#/dashboards");
    await context.close();
  });

  it("Source: All, then sources with a dashboard A to Z (not one without), checked choice; narrows with the search; count and address follow", async () => {
    const { page, context } = await open();
    expect(await menuOptions(page, "Source")).toEqual(["All", "Hidden DB", "Sales CRM", "Shop DB"]);
    await choose(page, "Source", "Shop DB");
    await page.getByRole("combobox", { name: "Source: Shop DB", exact: true }).waitFor();
    expect((await titles(page)).sort()).toEqual(
      ["Open invoices", "Sales overview", "alpha 2", "beta"].sort(),
    );
    expect(await countText(page)).toBe("4 of 9 dashboards");
    expect(hashOf(page)).toBe(`#/dashboards?source=${src["Shop DB"]}`);
    await type(page, "sales");
    expect(await titles(page), "search and source narrow together").toEqual(["Sales overview"]);
    expect(await countText(page)).toBe("1 of 9 dashboards");
    expect(new URL(page.url()).hash).toBe(`#/dashboards?q=sales&source=${src["Shop DB"]}`);
    await type(page, "");
    await choose(page, "Source", "All");
    expect(await titles(page)).toEqual(NEWEST);
    expect(hashOf(page)).toBe("#/dashboards");
    await context.close();
  });

  it("sources the person cannot read are one choice, Other sources, last; it lists them and their cards say Another source", async () => {
    const { page, context } = await open("#/dashboards", { hideSource: "Hidden DB" });
    expect(await menuOptions(page, "Source")).toEqual([
      "All",
      "Sales CRM",
      "Shop DB",
      "Other sources",
    ]);
    await choose(page, "Source", "Other sources");
    expect(await titles(page)).toEqual(["Zeta report"]);
    expect(await countText(page)).toBe("1 of 9 dashboards");
    expect((await matchLine(page, "Zeta report")).join(" ")).toContain("Another source · ");
    await context.close();
  });

  it("with only one source among the dashboards there is no Source trigger and the search is the only control at the left", async () => {
    const { page, context } = await open("#/dashboards", { oneSource: true });
    expect(await trig(page, "Source").count()).toBe(0);
    expect(await search(page).count()).toBe(1);
    await trig(page, "Sort").waitFor();
    await context.close();
  });

  // it.fails until card-grid-wide is merged (centre 720 between the insets; main centres in the 1200 area)
  it.fails("no results: toolbar stays, centred empty state without an illustration; Clear search empties the field and focuses it", async () => {
    const { page, context } = await open();
    await type(page, "  invoicez ");
    await page.getByRole("heading", { name: "No dashboards found" }).waitFor();
    await page
      .getByText("Nothing matches “invoicez”. Try another word or a widget name.", { exact: true })
      .waitFor();
    expect(await countText(page)).toBe("0 of 9 dashboards");
    expect(await search(page).count(), "toolbar stays").toBe(1);
    const clear = page.getByRole("main").getByRole("button", { name: "Clear search", exact: true });
    expect(
      await clear.count(),
      "the text button; the field's x has the same name",
    ).toBeGreaterThanOrEqual(1);
    const info = await page
      .getByRole("heading", { name: "No dashboards found" })
      .evaluate((h: HTMLElement) => {
        let el: HTMLElement = h;
        while (el.parentElement && el.parentElement.getBoundingClientRect().width <= 441)
          el = el.parentElement;
        const r = el.getBoundingClientRect();
        const grid = document.querySelector("main ul, main ol");
        return {
          centre: Math.round(r.left + r.width / 2),
          top: Math.round(r.top),
          art: el.querySelectorAll("img, svg:not(button svg), picture, canvas").length,
          grid: !!grid && grid.children.length,
        };
      });
    near(info.centre, 720, 3, "centred between the insets, 40 to 1400 (card-grid-wide)");
    expect(info.art, "no illustration").toBe(0);
    expect(info.grid || 0).toBe(0);
    await page.getByRole("main").getByRole("button", { name: "Clear search" }).last().click();
    await page.waitForTimeout(250);
    expect(await search(page).inputValue()).toBe("");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))).toBe(PH);
    expect(await titles(page)).toEqual(NEWEST);
    await context.close();
  });

  it("no results with a source too: 'Clear search and source' clears both; the error text is typed text between curly quotes", async () => {
    const { page, context } = await open();
    await choose(page, "Source", "Shop DB");
    await type(page, "zzz");
    await page
      .getByText("Nothing matches “zzz”. Try another word or a widget name.", { exact: true })
      .waitFor();
    const b = page.getByRole("button", { name: "Clear search and source", exact: true });
    expect(await b.count()).toBe(1);
    await b.click();
    await page.waitForTimeout(300);
    expect(await search(page).inputValue()).toBe("");
    await page.getByRole("combobox", { name: "Source: All", exact: true }).waitFor();
    expect(await titles(page)).toEqual(NEWEST);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))).toBe(PH);
    expect(hashOf(page)).toBe("#/dashboards");
    await context.close();
  });

  it("the state is in the address (replace, no history entries), survives a reload, opening a dashboard and Back, and the Dashboards link", async () => {
    const { page, context } = await open();
    const h0 = await page.evaluate(() => history.length);
    await search(page).click();
    await page.keyboard.type("invoices", { delay: 40 });
    await page.waitForTimeout(250);
    expect(hashOf(page)).toBe("#/dashboards?q=invoices");
    await choose(page, "Source", "Shop DB");
    await choose(page, "Sort", "Name A–Z");
    const want = `#/dashboards?q=invoices&source=${src["Shop DB"]}&sort=name`;
    const h = hashOf(page);
    const u = new URLSearchParams(h.split("?")[1]);
    expect([u.get("q"), u.get("source"), u.get("sort")]).toEqual([
      "invoices",
      src["Shop DB"],
      "name",
    ]);
    expect(h.split("?")[0] + "?").toBe(want.split("?")[0] + "?");
    expect(
      await page.evaluate(() => history.length),
      "typing and choosing add no history entry",
    ).toBe(h0);
    const restored = async (p: Any) => {
      expect(await search(p).inputValue()).toBe("invoices");
      await p.getByRole("combobox", { name: "Source: Shop DB", exact: true }).waitFor();
      await p.getByRole("combobox", { name: "Sort: Name A–Z", exact: true }).waitFor();
      expect(await titles(p)).toEqual(["Open invoices"]);
      expect(await countText(p)).toBe("1 of 9 dashboards");
    };
    await page.reload();
    await page.locator("main h1").first().waitFor({ state: "attached" });
    await page.waitForTimeout(500);
    await restored(page);
    await page.getByRole("link", { name: "Open invoices", exact: true }).click();
    await page.waitForURL(/#\/dashboards\/[0-9a-f-]{36}/);
    await page.goBack();
    await page.waitForTimeout(500);
    await restored(page);
    await page.getByRole("link", { name: "Open invoices", exact: true }).click();
    await page.waitForURL(/#\/dashboards\/[0-9a-f-]{36}/);
    await page
      .getByRole("main")
      .getByRole("link", { name: /Dashboards/ })
      .first()
      .click();
    await page.waitForTimeout(500);
    await restored(page);
    expect(
      await page.evaluate(() => [
        Object.keys(localStorage),
        Object.keys(sessionStorage).filter((k) => !/token/.test(k)),
      ]),
    ).toEqual([[], []]);
    await context.close();
  });

  it("a typed address is read; a source id that is not in the list and a sort that is not name are the defaults; Sources ignores the query", async () => {
    const { page, context } = await open(`#/dashboards?q=sales&source=${src["Shop DB"]}&sort=name`);
    expect(await search(page).inputValue()).toBe("sales");
    expect(await titles(page)).toEqual(["Sales overview"]);
    await page.goto(
      `http://127.0.0.1:${s.port}/#/dashboards?source=00000000-0000-4000-8000-000000000000&sort=bogus`,
    );
    await page.reload();
    await page.waitForTimeout(600);
    await page.getByRole("combobox", { name: "Source: All", exact: true }).waitFor();
    await page.getByRole("combobox", { name: "Sort: Last updated", exact: true }).waitFor();
    expect(await titles(page)).toEqual(NEWEST);
    expect(await countText(page)).toBe("9 dashboards");
    await page.goto(`http://127.0.0.1:${s.port}/#/sources?q=zzz&source=${src["Shop DB"]}`);
    await page.reload();
    await page.waitForTimeout(600);
    expect(
      await cards(page).count(),
      "Sources lists its sources whatever the query says",
    ).toBeGreaterThanOrEqual(4);
    expect(await page.getByPlaceholder(PH).count()).toBe(0);
    await context.close();
  });

  it("below 640 px: search at full width, Source and Sort side by side from the left on one line, count on its own line; 8 px apart; focus order search, Source, Sort", async () => {
    const { page, context } = await open("#/dashboards", { width: 390 });
    const se = await box(search(page));
    const so = await box(trig(page, "Source"));
    const sr = await box(trig(page, "Sort"));
    const ct = await box(countEl(page));
    near(se.left, 16, 1);
    near(se.right, 390 - 16, 1.5, "search as wide as the content");
    near(so.top, sr.top, 1.5, "Source and Sort on one line");
    near(so.left, 16, 1.5);
    near(sr.left - so.right, 8, 1.5, "Sort next to Source, from the left");
    expect(sr.right, "Sort is no longer right-aligned").toBeLessThan(390 - 16 - 40);
    near(so.top - se.bottom, 8, 1.5, "lines 8 px apart");
    expect(ct.top, "count under them").toBeGreaterThanOrEqual(Math.max(so.bottom, sr.bottom) - 1);
    near(ct.top - Math.max(so.bottom, sr.bottom), 8, 2, "count line 8 px under");
    near(ct.left, 16, 1.5, "count on its own line from the inset line");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await search(page).focus();
    const active = () =>
      page.evaluate(
        () =>
          document.activeElement?.getAttribute("aria-label") ??
          document.activeElement?.getAttribute("placeholder") ??
          document.activeElement?.textContent?.trim(),
      );
    await page.keyboard.press("Tab");
    expect(await active()).toMatch(/^Source: All$|^Source/);
    await page.keyboard.press("Tab");
    expect(await active()).toMatch(/Sort/);
    // 639 px is narrow, 640 is not
    await page.setViewportSize({ width: 639, height: 900 });
    await page.waitForTimeout(250);
    const a = await box(search(page));
    expect(a.width).toBeGreaterThan(639 - 2 * 24 - 2);
    await page.setViewportSize({ width: 640, height: 900 });
    await page.waitForTimeout(250);
    near((await box(search(page))).width, 320, 1, "320 from 640 px");
    await context.close();
  });

  it("'Table' not 'Data table': an untitled table on the canvas is named Table", async () => {
    const { page, context } = await open(`#/dashboards/${ids["Support"]}`);
    await page.waitForTimeout(1200);
    const text: string = await page.locator("body").innerText();
    expect(text).not.toMatch(/Data table/i);
    expect(text).toMatch(/\bTable\b/);
    await context.close();
  });
});

describe("the list after a change (data-changing tests, last)", () => {
  beforeEach((ctx) => {
    if (!ready || !browserOk) ctx.skip();
  });
  const rowMenu = async (page: Any, title: string, item: string) => {
    await card(page, title).hover();
    await card(page, title).getByRole("button").first().click();
    await page.getByRole("menuitem", { name: item }).click();
  };

  it("rename keeps the card's place (and focus on its title) until a reload or a sort change, then it is the first", async () => {
    const { page, context } = await open();
    expect((await titles(page))[2]).toBe("Sales overview");
    await rowMenu(page, "Sales overview", "Rename");
    const input = page.getByRole("textbox").last();
    await input.fill("Zulu board");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    const t = await titles(page);
    expect(t[2], "same third place").toBe("Zulu board");
    expect(t).toHaveLength(9);
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe(
      "Zulu board",
    );
    await choose(page, "Sort", "Name A–Z");
    await choose(page, "Sort", "Last updated");
    expect((await titles(page))[0], "after a sort change it is the newest").toBe("Zulu board");
    // reload: first as well
    await page.reload();
    await page.waitForTimeout(600);
    expect((await titles(page))[0]).toBe("Zulu board");
    // a renamed dashboard is matched by its new name
    await type(page, "zulu");
    expect(await titles(page)).toEqual(["Zulu board"]);
    await context.close();
    ids["Zulu board"] = ids["Sales overview"]!;
  });

  it("rename keeps the place under Name A–Z too, and returns on the next open", async () => {
    const { page, context } = await open("#/dashboards?sort=name");
    const before = await titles(page);
    const i = before.indexOf("beta");
    await rowMenu(page, "beta", "Rename");
    await page.getByRole("textbox").last().fill("zz moved");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    expect((await titles(page))[i], "no jump").toBe("zz moved");
    await page.reload();
    await page.waitForTimeout(600);
    const after = await titles(page);
    expect(after.indexOf("zz moved")).toBeGreaterThan(i);
    await context.close();
  });

  it("delete takes the card out of the list and the count", async () => {
    const { page, context } = await open();
    await rowMenu(page, "Ops", "Delete dashboard");
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /^Delete/ })
      .click();
    await page.waitForTimeout(800);
    expect(await titles(page)).not.toContain("Ops");
    expect(await countText(page)).toBe("8 dashboards");
    await context.close();
  });

  it("deleting the last dashboard of a search shows No results with the new total", async () => {
    const { page, context } = await open("#/dashboards?q=pipeline");
    expect(await titles(page)).toEqual(["Pipeline"]);
    await rowMenu(page, "Pipeline", "Delete dashboard");
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /^Delete/ })
      .click();
    await page.getByRole("heading", { name: "No dashboards found" }).waitFor();
    expect(await countText(page)).toBe("0 of 7 dashboards");
    await context.close();
  });

  it("deleting the last dashboard of the chosen source: This source has no dashboards. and Clear source", async () => {
    const { page, context } = await open(`#/dashboards?source=${src["Hidden DB"]}`);
    expect(await titles(page)).toEqual(["Zeta report"]);
    await rowMenu(page, "Zeta report", "Delete dashboard");
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /^Delete/ })
      .click();
    await page.getByRole("heading", { name: "No dashboards found" }).waitFor();
    await page.getByText("This source has no dashboards.", { exact: true }).waitFor();
    expect(await countText(page)).toBe("0 of 6 dashboards");
    expect(
      await page
        .getByRole("main")
        .getByRole("button", { name: "Clear source", exact: true })
        .count(),
    ).toBe(1);
    expect(await page.getByRole("button", { name: /Clear search/ }).count()).toBe(0);
    await page.getByRole("button", { name: "Clear source", exact: true }).click();
    await page.waitForTimeout(300);
    expect(await titles(page)).toHaveLength(6);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))).toBe(PH);
    await context.close();
  });

  it("deleting the last dashboard of the page: the empty page, no toolbar row", async () => {
    for (const r of await listAll())
      if (r.title !== "Support") await s.api("DELETE", `/api/v1/dashboards/${r.id}`);
    const { page, context } = await open();
    expect(await titles(page)).toEqual(["Support"]);
    expect(await countText(page)).toBe("1 dashboard");
    await rowMenu(page, "Support", "Delete dashboard");
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /^Delete/ })
      .click();
    await page.getByText("Build your first dashboard").waitFor();
    expect(await search(page).count()).toBe(0);
    expect(
      await page
        .getByRole("main")
        .getByRole("status")
        .filter({ hasText: /dashboard/ })
        .count(),
    ).toBe(0);
    await context.close();
  });

  it("every dashboard is read: more than 200, two list reads (limit=200, offset=200), count, Source choices and search cover the second page", async () => {
    await mkSource("Archive", "archive");
    await mkDash("Old archive report", "Archive", "archive", [["KpiCard", "Deep marker"]]);
    for (let i = 0; i < 205; i += 5)
      await Promise.all(
        Array.from({ length: 5 }, (_, j) => mkDash(`Bulk ${i + j}`, "Shop DB", "shop_db", [])),
      );
    const total = (await listAll()).length;
    expect(total).toBe(206);
    const { page, context } = await (async () => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const p = await ctx.newPage();
      await signInWithToken(p, `http://127.0.0.1:${s.port}`, TOKEN);
      const reads: string[] = [];
      p.on("request", (r: Any) => {
        if (/\/api\/v1\/dashboards\?/.test(r.url()) && r.method() === "GET")
          reads.push(new URL(r.url()).search);
      });
      (p as Any).reads = reads;
      await p.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
      await p.locator("main h1").first().waitFor({ state: "attached" });
      await p.waitForTimeout(1500);
      return { page: p, context: ctx };
    })();
    const reads: string[] = (page as Any).reads;
    expect(reads.length, reads.join(" ")).toBe(2);
    expect(reads[0]).toMatch(/limit=200/);
    expect(reads[1]).toMatch(/offset=200/);
    expect(reads.join(" ")).not.toMatch(/(search|sort|q)=/);
    expect(await countText(page)).toBe("206 dashboards");
    expect(await menuOptions(page, "Source")).toEqual(["All", "Archive", "Shop DB"]);
    await type(page, "deep marker");
    expect(await titles(page), "found on the second page").toEqual(["Old archive report"]);
    expect(await countText(page)).toBe("1 of 206 dashboards");
    reads.length = 0;
    await type(page, "bulk 1");
    expect(reads.length, "typing sends nothing").toBe(0);
    await context.close();
  });

  it("a failed second page shows the page error and Try again, and no partial list", async () => {
    const { page, context } = await (async () => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const p = await ctx.newPage();
      await signInWithToken(p, `http://127.0.0.1:${s.port}`, TOKEN);
      await p.route(/\/api\/v1\/dashboards\?.*offset=200/, (r: Any) =>
        r.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "boom" }),
        }),
      );
      await p.goto(`http://127.0.0.1:${s.port}/#/dashboards`);
      await p.waitForTimeout(1500);
      return { page: p, context: ctx };
    })();
    await page.getByText("The dashboards could not be loaded.").waitFor();
    expect(await page.getByRole("button", { name: "Try again" }).count()).toBe(1);
    expect(await cards(page).count()).toBe(0);
    expect(await search(page).count(), "no toolbar after a failed load").toBe(0);
    await context.close();
  });
});
