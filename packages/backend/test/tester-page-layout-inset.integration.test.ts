import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createFixtures,
  D,
  SRC_URL,
  SUPER_SRC_URL,
  startService,
  type Service,
} from "./api-harness.js";
import { makeCert } from "./certs.js";
import { withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/page-layout-inset (issue #855), written by the tester from the delta specs,
 * design.md and the issue (incl. the designer's comments) only. The real backend serves the built app. Geometry is read
 * from the layout of the page (getBoundingClientRect); empty lists, webhooks off and other roles are produced with
 * route interception on the real API. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
let ready = false;
let tok = "";
let srcId = "";
let wdash = "";
const LONGCOL = "customer_lifetime_value_in_us_dollars_for_all_orders_total";
const q = (sql: string, args: unknown[] = []) =>
  withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const api = async (method: string, path: string, body?: unknown) => {
  const r = await s.api(method, `/api/v1${path}`, body, { token: tok });
  expect(r.status, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`).toBeLessThan(300);
  return r.body;
};
const LONG = "Refund rate over the last quarter against the one before, EU shops only wide";
const ZONE = "America/Argentina/Buenos_Aires";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-page-layout-inset: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-page-layout-inset: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  const caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    req.resume();
    req.on("end", () => res.writeHead(204).end());
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    STATIC_DIR: dist,
    SMTP_HOST: "localhost",
    SMTP_PORT: String(smtp.port),
    SMTP_TLS: "none",
    SMTP_FROM: "alerts@example.test",
    SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort}`,
    WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1",
    NODE_EXTRA_CA_CERTS: caFile,
    JOBS_MIN_PERIOD: "5",
    SCHEDULER_ENABLED: "false",
    RATE_LIMIT_JOB_ACTIONS: "0",
    SOURCE_QUERY_BUDGET: "100000",
  });
  const src = await s.api("POST", "/api/v1/sources", {
    name: "CRM",
    key: "crm",
    type: "postgres",
    url: SRC_URL,
    schema: "crm",
  });
  expect(src.status).toBe(201);
  srcId = src.body.id;
  // a source of two tables whose longest column names differ: 12 and 58 characters (snake_case, no space to wrap at)
  const su = new pg.Client({ connectionString: SUPER_SRC_URL });
  await su.connect();
  await su.query(`DROP SCHEMA IF EXISTS tw860 CASCADE; CREATE SCHEMA tw860;
    CREATE TABLE tw860.orders (id int NOT NULL, order_total_x numeric, status text);
    CREATE TABLE tw860.customer_events (id int NOT NULL, ${LONGCOL} text, ok boolean);
    INSERT INTO tw860.orders VALUES (1, 5, 'paid'); INSERT INTO tw860.customer_events VALUES (1, 'a long sample value that runs on and on and on and on and on and on and on and on and on', true);
    GRANT USAGE ON SCHEMA tw860 TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA tw860 TO pa_reader;`);
  await su.end();
  const src2 = await s.api("POST", "/api/v1/sources", {
    name: "Events",
    key: "events",
    type: "postgres",
    url: SRC_URL,
    schema: "tw860",
  });
  expect(src2.status, JSON.stringify(src2.body)).toBe(201);
  // no expiry: with a credential that ends within a day every "Expires" option is disabled (api-tokens "Expiry options limited by the signed-in credential");
  // under security-hardening that is neverExpires: true (an omitted expiry is 90 days); before it the key is 400 and omitting gives no expiry
  let t = await s.api("POST", "/api/v1/tokens", { name: "pt-admin", role: "admin", neverExpires: true });
  if (t.status === 400) t = await s.api("POST", "/api/v1/tokens", { name: "pt-admin", role: "admin" });
  expect(t.status).toBe(201);
  tok = t.body.token;
  const dash = (
    await api("POST", "/dashboards", { sourceId: srcId, dashboard: { ...D, title: "Shop sales" } })
  ).id as string;
  const widget = (D.widgets as Any[])[0].id as string;
  for (const name of ["Daily ops", LONG, "x".repeat(70)])
    await api("POST", "/alerts", {
      name,
      dashboardId: dash,
      widgetId: widget,
      condition: { operator: "lt", threshold: 100 },
      schedule: { everyMinutes: 15 },
      recipients: ["ops@example.test"],
    });
  await api("POST", "/reports", {
    name: "Daily ops",
    dashboardId: dash,
    schedule: { frequency: "weekly", weekdays: [1, 2, 3, 4, 5, 6], time: "08:30" },
    timezone: ZONE,
    recipients: ["ops@example.test"],
  });
  await api("POST", "/webhooks", {
    name: "Ops",
    url: `https://localhost:${hookPort}/hooks.example.test`,
  });
  const Q = {
    source: "crm",
    table: "leads",
    measures: [],
    dimensions: [
      { field: "id", alias: "id" },
      { field: "name", alias: "name" },
    ],
    filters: [],
    orderBy: [{ by: "id", dir: "asc" }],
    limit: 20,
  };
  wdash = (
    await api("POST", "/dashboards", {
      sourceId: srcId,
      dashboard: {
        version: 2,
        title: "Widget table",
        widgets: [
          {
            id: "table",
            component: "DataTable",
            confidence: 0.9,
            layout: { col: 0, row: 0, w: 12, h: 5 },
            query: Q,
            props: {
              title: "Leads",
              columns: [
                { field: "id", label: "Id", type: "number", priority: 1 },
                { field: "name", label: "Name", type: "text", priority: 1 },
              ],
            },
          },
        ],
      },
    })
  ).id as string;
  await q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
  hooks?.close();
});

let edTok = "";
let viTok = "";
beforeAll(async () => {
  if (!ready) return;
  for (const [name, role] of [
    ["pli-editor", "editor"],
    ["pli-viewer", "viewer"],
  ] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    if (role === "editor") edTok = t.body.token;
    else viTok = t.body.token;
  }
}, 60_000);

async function open(path: string, width = 1440, height = 900, token = tok) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: "reduce",
    locale: "en-US",
    timezoneId: "UTC",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, token);
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context };
}
const settle = (page: Any) => page.waitForTimeout(400);
const near = (a: number, b: number, tol = 1.5, msg = "") =>
  expect.soft(Math.abs(a - b), `${msg} ${a} vs ${b}`).toBeLessThanOrEqual(tol);
/** Replace every array value of a list response by [] (the lists are { reports: [...] }, { webhooks: [...] }, ...). */
async function emptyLists(page: Any, re: RegExp) {
  await page.route(re, async (r: Any) => {
    if (r.request().method() !== "GET") return r.continue();
    const res = await r.fetch();
    const b = await res.json();
    await r.fulfill({
      response: res,
      json: Array.isArray(b)
        ? []
        : Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Array.isArray(v) ? [] : v])),
    });
  });
}
const inset = (w: number) => (w >= 1024 ? 40 : w >= 640 ? 24 : 16);

type Geo = {
  vw: number;
  brandLeft: number;
  accountRight: number;
  scrolls: boolean;
  tabs: null | {
    left: number;
    right: number;
    barH: number;
    tabH: number;
    tabLeft: number;
    tabTextLeft: number;
    indicatorLeft: number;
    lineLeft: number;
    lineRight: number;
    panelTop: number;
    barBottom: number;
    firstTop: number;
    action: null | {
      text: string;
      label: string;
      left: number;
      right: number;
      w: number;
      h: number;
      cls: string;
      svg: boolean;
      textShown: boolean;
    };
    listOverflowX: string;
    listScrolls: boolean;
  };
  table: null | { left: number; right: number; textLeft: number; rowLeft: number };
  intro: null | { textLeft: number; bottom: number };
};
/** Everything the checks read from the page, in one evaluate. */
async function geo(page: Any): Promise<Geo> {
  return page.evaluate(() => {
    const R = (e: Element) => e.getBoundingClientRect();
    const textLeft = (e: Element) => {
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent?.trim()) continue;
        const rg = document.createRange();
        rg.selectNodeContents(n);
        const rc = rg.getClientRects()[0];
        if (rc && rc.width > 0) return rc.left;
      }
      return NaN;
    };
    const bar = document.querySelector("header, [role=banner]")!;
    const vis = Array.from(bar.querySelectorAll("*")).filter(
      (e) => R(e).width > 0 && R(e).height > 0,
    );
    const brandLeft = Math.min(...vis.map((e) => R(e).left));
    const accountRight = Math.max(...vis.map((e) => R(e).right));
    const tl = document.querySelector("[role=tablist]");
    let tabs: Geo["tabs"] = null;
    let table: Geo["table"] = null;
    let intro: Geo["intro"] = null;
    if (tl) {
      const root = tl.closest(".pl-tabs")!;
      const barEl = root.querySelector(".pl-tabs__bar")!;
      const panel = root.querySelector(".pl-tabs__panel")!;
      const first = tl.querySelector("[role=tab]")!;
      const act = barEl.querySelector(
        ".pl-tabs__action button, .pl-tabs__action a",
      ) as HTMLElement | null;
      const ind = tl.querySelector(".pl-tabs__indicator") as HTMLElement | null;
      const ta = act ? R(act) : null;
      const content = Array.from(panel.querySelectorAll("*")).find(
        (e) =>
          (R(e).height > 0 &&
            R(e).width > 0 &&
            !e.closest(".pl-sr") &&
            !e.classList.contains("pl-sr") &&
            e.children.length === 0 &&
            !!e.textContent?.trim()) ||
          (e.matches(
            "svg, table, ul.list, .pl-empty, select, input, .pl-settings-list, .screen-toolbar",
          ) &&
            R(e).height > 0),
      );
      const lastRight = Math.max(
        R(tl).right,
        ta ? ta.right : 0,
        ta ? R(act!.closest(".pl-tabs__action")!).right : 0,
      );
      tabs = {
        left: R(root).left,
        right: R(root).right,
        barH: R(barEl).height,
        tabH: R(first).height,
        tabLeft: R(first).left,
        tabTextLeft: textLeft(first),
        indicatorLeft: ind ? R(ind).left : NaN,
        lineLeft: R(tl).left,
        lineRight: lastRight,
        panelTop: R(panel).top,
        barBottom: R(barEl).bottom,
        firstTop: content ? R(content).top : NaN,
        action: act
          ? {
              text: act.textContent!.trim(),
              label: act.getAttribute("aria-label") ?? "",
              left: ta!.left,
              right: ta!.right,
              w: ta!.width,
              h: ta!.height,
              cls: act.className,
              svg: !!act.querySelector("svg"),
              textShown: Array.from(act.querySelectorAll("span")).some(
                (x) => x.textContent!.trim() && R(x).width > 0,
              ),
            }
          : null,
        listOverflowX: getComputedStyle(tl).overflowX,
        listScrolls: tl.scrollWidth > tl.clientWidth,
      };
      const t = panel.querySelector("table");
      if (t) {
        const tr = t.querySelector(
          "tbody tr.pl-jobs__row, tbody tr.pl-activity__row",
        ) as HTMLElement | null;
        const cell = t.querySelector("thead th");
        table = {
          left: R(t).left,
          right: R(t).right,
          textLeft: cell ? textLeft(cell) : NaN,
          rowLeft: tr ? R(tr).left : NaN,
        };
      }
      const p = panel.querySelector(
        ".webhooks-tab__head p, .tokens-tab > p, :scope > p",
      ) as HTMLElement | null;
      if (p) intro = { textLeft: textLeft(p), bottom: R(p).bottom };
    }
    return {
      vw: document.documentElement.clientWidth,
      brandLeft,
      accountRight,
      scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      tabs,
      table,
      intro,
    };
  });
}

describe("page-layout-inset (issue #855)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("AppNav inset", () => {
    for (const w of [1440, 1024, 1023, 800, 640, 639, 390]) {
      it(`the brand and the account are ${inset(w)} px from the window edges at ${w} px, the same on Dashboards and on the canvas`, async () => {
        const seen: number[][] = [];
        for (const p of ["/dashboards", `/dashboards/${wdash}`, "/alerts", "/sources"]) {
          const { page, context } = await open(p, w);
          await page.getByRole("banner").waitFor();
          await settle(page);
          const g = await geo(page);
          seen.push([g.brandLeft, g.vw - g.accountRight]);
          near(g.brandLeft, inset(w), 1, `${p} brand left`);
          near(g.vw - g.accountRight, inset(w), 1, `${p} account right`);
          await context.close();
        }
        expect(new Set(seen.map((x) => x.join())).size, "identical on every screen").toBe(1);
      }, 60_000);
    }

    it("New dashboard is primary with a plus, 32 px after the Monitoring link; brand to first link is 32 px; theme and account stay at the right", async () => {
      const { page, context } = await open("/dashboards", 1440);
      const nav = page.getByRole("banner");
      await nav.waitFor();
      const r = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const bar = document.querySelector("header, [role=banner]")!;
        const links = Array.from(bar.querySelectorAll("a.pl-nav-item"));
        const nd = Array.from(bar.querySelectorAll("a, button")).find((e) =>
          /New dashboard/.test(e.getAttribute("aria-label") ?? e.textContent ?? ""),
        )!;
        const logo = bar.querySelector(".pl-appnav__logo")!;
        const theme = bar.querySelector(".pl-appnav__actions")!;
        return {
          linkRight: R(links.at(-1)!).right,
          firstLeft: R(links[0]!).left,
          logoRight: R(logo).right,
          ndLeft: R(nd).left,
          ndRight: R(nd).right,
          cls: nd.className,
          svg: !!nd.querySelector("svg"),
          h: R(nd).height,
          themeLeft: R(theme).left,
          labels: links.map((l) => l.textContent!.trim()),
        };
      });
      near(r.ndLeft - r.linkRight, 32, 1, "last NavItem to New dashboard");
      near(r.firstLeft - r.logoRight, 32, 1, "brand to links");
      expect(r.cls).toContain("pl-button--primary");
      expect(r.svg, "plus icon").toBe(true);
      expect(r.ndRight, "not at the right of the bar").toBeLessThan(r.themeLeft - 200);
      expect(r.labels).toEqual(["Dashboards", "Sources", "Monitoring"]);
      await context.close();
    });

    it("a viewer has no New dashboard; AppNav has no Add source (it stays in the Sources toolbar)", async () => {
      const v = await open("/dashboards", 1440, 900, viTok);
      await v.page.getByRole("banner").waitFor();
      expect(await v.page.getByRole("banner").getByText("New dashboard").count()).toBe(0);
      await v.context.close();
      const a = await open("/sources", 1440);
      await a.page.getByRole("banner").waitFor();
      expect(
        await a.page.getByRole("banner").getByRole("button", { name: "Add source" }).count(),
      ).toBe(0);
      expect(
        await a.page.getByRole("banner").getByRole("link", { name: "New dashboard" }).count(),
      ).toBe(1);
      await a.context.close();
    });
  });

  describe("list pages: inset line, Sources and Dashboards inset to inset, not centred", () => {
    for (const w of [1920, 1440, 800, 390]) {
      it(`Sources, Dashboards, Alerts and Settings start ${inset(w)} px from the left at ${w} px, Sources and Dashboards no wider than inset to inset (card-grid-wide), no horizontal scroll`, async () => {
        for (const p of [
          "/sources",
          "/dashboards",
          "/alerts",
          "/settings/general",
          "/settings/webhooks",
        ]) {
          const { page, context } = await open(p, w);
          await page.getByRole("banner").waitFor();
          await settle(page);
          const m = await page.evaluate(() => {
            const main = document.querySelector("main")!;
            const els = Array.from(main.querySelectorAll("*")).filter(
              (e) =>
                !e.closest(".pl-sr") &&
                !e.classList.contains("pl-sr") &&
                e.getBoundingClientRect().width > 0 &&
                e.getBoundingClientRect().height > 0 &&
                !e.closest(".pl-tabs__list") &&
                !e.closest("table") &&
                !e.closest(".pl-jobs-wrap") &&
                // a borderless SettingsRow takes the -12 px bleed (divider, hover); its first column is on the line
                !e.classList.contains("pl-settings-row") &&
                !e.classList.contains("settings-list"),
            );
            const rows = Array.from(main.querySelectorAll(".pl-settings-list")).map(
              (e) => e.getBoundingClientRect().left,
            );
            const leftmost = els.reduce((a, b) =>
              a.getBoundingClientRect().left <= b.getBoundingClientRect().left ? a : b,
            );
            return {
              rows,
              who: `${leftmost.tagName}.${leftmost.className}`,
              left: Math.min(...els.map((e) => e.getBoundingClientRect().left)),
              right: Math.max(...els.map((e) => e.getBoundingClientRect().right)),
              scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            };
          });
          near(m.left, inset(w), 1, `${p} left at ${w} (${m.who})`);
          for (const r of m.rows)
            near(
              r,
              inset(w),
              1,
              `${p} the framed settings list starts on the inset line, no bleed, at ${w}`,
            );
          // card-grid-wide: Dashboards and Sources have no maximum width (inset to inset); on Monitoring and Settings the tab line runs inset to inset (list-page-layout-2 "Page widths")
          expect(m.right - m.left, `${p} width at ${w}`).toBeLessThanOrEqual(w - 2 * inset(w) + 1);
          if (w === 1920) expect(m.left, `${p} not centred`).toBeLessThan(100);
          expect(m.scrolls, `${p} horizontal scroll at ${w}`).toBe(false);
          await context.close();
        }
      }, 120_000);
    }

    it("no horizontal scroll at 320 px on a list page", async () => {
      for (const p of [
        "/alerts",
        "/alerts/reports",
        "/settings/general",
        "/settings/webhooks",
        "/alerts/activity",
        "/sources",
        "/dashboards",
      ]) {
        const { page, context } = await open(p, 320);
        await page.getByRole("banner").waitFor();
        await settle(page);
        const g = await geo(page);
        expect(g.scrolls, `${p} scrolls sideways at 320`).toBe(false);
        // below 640 px the tab row scrolls sideways (to the selected tab): the first tab is measured unscrolled
        const scrolled = g.tabs ? await page.getByRole("tablist").first().evaluate((e: HTMLElement) => e.scrollLeft) : 0;
        if (g.tabs)
          expect(
            Math.min(g.tabs.tabLeft + scrolled, g.table?.left ?? 99),
            `${p} bleed inside`,
          ).toBeGreaterThanOrEqual(0);
        await context.close();
      }
    }, 120_000);
  });

  describe("all text sits on one line", () => {
    it("Webhooks: brand, first tab, intro line, toolbar row and the table's left border are 40 px from the left; the Destination text is inside by the cell padding; nothing bleeds", async () => {
      const { page, context } = await open("/settings/webhooks", 1440);
      await page.getByRole("table", { name: "Webhooks" }).waitFor();
      await settle(page);
      const g = await geo(page);
      near(g.brandLeft, 40, 1, "brand");
      near(g.tabs!.tabTextLeft, 40, 1, "first tab text");
      near(g.tabs!.tabLeft, 40, 1, "first tab box, no left padding");
      near(g.intro!.textLeft, 40, 1, "intro text");
      const m = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const tb = document.querySelector(".pl-tabs__panel .screen-toolbar")!;
        const wrap = document.querySelector(".pl-tabs__panel table")!.closest(".pl-jobs-wrap")!;
        return { tb: R(tb.firstElementChild!).left, frame: R(wrap).left };
      });
      near(m.tb, 40, 1, "toolbar row");
      near(m.frame, 40, 1, "left border of the table");
      expect(g.table!.textLeft, "Destination text inside by the cell padding").toBeGreaterThan(
        40 + 4,
      );
      expect(g.table!.textLeft).toBeLessThanOrEqual(40 + 32);
      near(g.table!.rowLeft, 41, 1.5, "rows start inside the 1 px frame, not 12 px out");
      const row = page.getByRole("table", { name: "Webhooks" }).locator("tbody tr").first();
      await row.hover();
      await settle(page);
      const bg = await row.evaluate((tr: HTMLElement) => {
        const bgOf = (e: Element) => getComputedStyle(e).backgroundColor;
        const cands = [tr, ...Array.from(tr.querySelectorAll("td"))].filter(
          (e) => !/rgba\(0, 0, 0, 0\)|transparent/.test(bgOf(e)),
        );
        return cands.length ? Math.min(...cands.map((e) => e.getBoundingClientRect().left)) : NaN;
      });
      expect(bg, "hover background stays inside the frame").toBeGreaterThanOrEqual(40);
      await context.close();
    });

    it("the tab indicator of the first tab starts on the inset line, under its text (General settings)", async () => {
      const { page, context } = await open("/settings/general", 1440);
      await page.getByRole("tab", { name: "General settings" }).waitFor();
      await settle(page);
      const g = await geo(page);
      near(g.tabs!.indicatorLeft, 40, 1.5, "indicator");
      near(g.tabs!.tabTextLeft, 40, 1, "tab text");
      await context.close();
    });

    it("Alerts, Activity and Reports: the frame on the line, first-column text inside it by the cell padding, no bleed", async () => {
      for (const p of ["/alerts", "/alerts/activity", "/alerts/reports"]) {
        const { page, context } = await open(p, 1440);
        await page.getByRole("table").first().waitFor();
        await settle(page);
        const g = await geo(page);
        expect(
          g.table!.textLeft,
          `${p} first column text inside the frame by the cell padding`,
        ).toBeGreaterThan(40 + 4);
        expect(g.table!.textLeft, `${p} cell padding`).toBeLessThanOrEqual(40 + 32);
        near(g.table!.rowLeft, 41, 1.5, `${p} row left: inside the frame, no 12 px bleed`);
        near(g.tabs!.tabTextLeft, 40, 1, `${p} tab text`);
        await context.close();
      }
    });

    it("Settings: General and Data & privacy: the heading and the frame on the line, nothing left of it", async () => {
      for (const t of ["General settings", "Data & privacy"]) {
        const { page, context } = await open("/settings/general", 1440);
        await page.getByRole("tab", { name: t }).click();
        await settle(page);
        const lefts = await page.evaluate(() => {
          const panel = document.querySelector(".pl-tabs__panel")!;
          const out: number[] = [];
          for (const e of Array.from(
            panel.querySelectorAll("h2, label, p, .pl-segmented__label, button.pl-button"),
          ))
            if (!e.closest(".pl-sr") && e.getBoundingClientRect().width > 0)
              out.push(Math.round(e.getBoundingClientRect().left));
          return out;
        });
        expect(lefts.length).toBeGreaterThan(0);
        expect(
          Math.min(...lefts),
          `${t}: nothing sticks out left of the inset line`,
        ).toBeGreaterThanOrEqual(40);
        if (t === "Data & privacy") expect(lefts[0], t).toBe(40);
        await context.close();
      }
    });

    it("Access tokens: the table frame has its border on the 40 px line", async () => {
      const { page, context } = await open("/settings/access-tokens", 1440);
      await page.getByRole("table").filter({ hasText: "pt-admin" }).first().waitFor();
      const l = await page
        .getByRole("table")
        .filter({ hasText: "pt-admin" })
        .first()
        .evaluate((e: HTMLElement) => e.getBoundingClientRect().left);
      near(l, 40, 1, "list border");
      await context.close();
    });
  });

  // "a tabbed page is one block" (720 to 1200 block, the line as wide as the table) was REMOVED by list-page-layout-2: the line runs inset to inset
  // and the content is at most 960 px; those rules are pinned in tester-list-page-layout-2.

  describe("the tab bar", () => {
    it("is 48 px (tabs 48 px high, bar 48 plus its 1 px line at most), content starts 32 px under it with a list or intro, 48 px with an empty state", async () => {
      for (const [p, gapWant] of [
        ["/alerts", 32],
        ["/alerts/reports", 32],
        ["/settings/general", 32],
        ["/settings/webhooks", 32],
        ["/alerts/activity", 32],
        ["/settings/data-privacy", 32],
        ["/settings/access-tokens", 32],
      ] as [string, number][]) {
        const { page, context } = await open(p, 1440);
        await page.getByRole("tablist").waitFor();
        await page.waitForTimeout(900);
        const g = await geo(page);
        near(g.tabs!.tabH, 48, 0.5, `${p} tab height`);
        expect(g.tabs!.barH, `${p} bar height`).toBeLessThanOrEqual(49);
        expect(g.tabs!.barH).toBeGreaterThanOrEqual(48);
        near(
          g.tabs!.firstTop - g.tabs!.barBottom,
          gapWant,
          1.5,
          `${p} first row under the tab bar`,
        );
        await context.close();
      }
    });

    it("directly under the top bar (56 px)", async () => {
      const { page, context } = await open("/alerts", 1440);
      await page.getByRole("tablist").waitFor();
      const g = await geo(page);
      near(g.tabs!.barBottom - g.tabs!.barH, 56, 1);
      await context.close();
    });

    it("the action per tab: New report, Add webhook, Create token; secondary, size m, plus icon, the first item of the toolbar row on the inset line, never in the tab bar", async () => {
      for (const [p, label] of [
        ["/alerts/reports", "New report"],
        ["/settings/webhooks", "Add webhook"],
        ["/settings/access-tokens", "Create token"],
      ] as [string, string][]) {
        const { page, context } = await open(p, 1440);
        await page.getByRole("tablist").waitFor();
        await page.waitForTimeout(900);
        const g = await geo(page);
        expect(g.tabs!.action, `${p} no action in the tab bar`).toBeNull();
        const a = await page.evaluate((l: string) => {
          const R = (e: Element) => e.getBoundingClientRect();
          const tb = document.querySelector(".screen-toolbar")!;
          const b = tb.firstElementChild!.matches("button, a")
            ? tb.firstElementChild!
            : tb.firstElementChild!.querySelector("button, a")!;
          return {
            text: (b.textContent ?? "").trim(),
            cls: b.className,
            svg: !!b.querySelector("svg"),
            left: R(b).left,
            h: R(b).height,
            n: Array.from(document.querySelectorAll("button")).filter(
              (x) => (x.textContent ?? "").trim() === l,
            ).length,
          };
        }, label);
        expect(a.text).toBe(label);
        expect(a.cls).toContain("pl-button--secondary");
        expect(a.cls).toContain("pl-button--m");
        expect(a.svg, "plus icon").toBe(true);
        near(a.left, 40, 1, `${p} first item on the inset line`);
        near(a.h, 32, 0.5);
        expect(a.n, `${label} once on the page`).toBe(1);
        await context.close();
      }
    });

    it("no action on Alerts, General settings, Data & privacy and Activity; Alerts has no New alert anywhere; a toolbar row on Alerts (count) and Activity (filters), none on the settings lists", async () => {
      for (const p of [
        "/alerts",
        "/settings/general",
        "/settings/data-privacy",
        "/alerts/activity",
      ]) {
        const { page, context } = await open(p, 1440);
        await page.getByRole("tablist").waitFor();
        await page.waitForTimeout(700);
        const g = await geo(page);
        expect(g.tabs!.action, `${p} action`).toBeNull();
        expect(await page.getByText(/New alert/i).count(), `${p} New alert`).toBe(0);
        expect(await page.locator(".screen-toolbar").count(), `${p} toolbar row`).toBe(
          p === "/alerts" || p === "/alerts/activity" ? 1 : 0,
        );
        await context.close();
      }
    });

    it("an editor on Alerts: tabs only", async () => {
      const { page, context } = await open("/alerts", 1440, 900, edTok);
      await page.getByRole("tablist").waitFor();
      await page.waitForTimeout(700);
      expect((await geo(page)).tabs!.action).toBeNull();
      await context.close();
    });

    it("an editor on Reports: the tab bar holds the tabs only; New report, if the role may create, is the first item of the toolbar row", async () => {
      const { page, context } = await open("/alerts/reports", 1440, 900, edTok);
      await page.getByRole("tablist").waitFor();
      await page.waitForTimeout(700);
      expect((await geo(page)).tabs!.action).toBeNull();
      expect(
        await page.getByRole("button", { name: "New report", exact: true }).count(),
      ).toBeLessThanOrEqual(1);
      await context.close();
    });

    it("an empty Reports list: no action in the tab bar, New report once in the empty state, 48 px under the tab bar, centred in the block", async () => {
      const { page, context } = await open("/alerts/reports", 1440);
      await emptyLists(page, /\/api\/v1\/reports(\?.*)?$/);
      await page.reload();
      await page.locator(".pl-empty").waitFor();
      await settle(page);
      const g = await geo(page);
      expect(g.tabs!.action, "no tab-bar action").toBeNull();
      expect(await page.getByRole("button", { name: "New report", exact: true }).count()).toBe(1);
      expect(
        await page
          .locator(".pl-empty")
          .getByRole("button", { name: "New report", exact: true })
          .count(),
      ).toBe(1);
      expect(await page.locator(".screen-toolbar").count()).toBe(0);
      const e = await page.locator(".pl-empty").evaluate((x: HTMLElement) => {
        const r = x.getBoundingClientRect();
        return { cx: r.left + r.width / 2, top: r.top };
      });
      near(e.top - g.tabs!.barBottom, 48, 1.5, "48 under the tab bar");
      expect(g.tabs!.right - g.tabs!.left).toBeGreaterThanOrEqual(719);
      near(e.cx, (g.tabs!.left + g.tabs!.right) / 2, 2, "centred in the block, not in the window");
      await context.close();
    });

    it("no tokens: Create token only in the empty state, tab bar holds the tabs", async () => {
      const { page, context } = await open("/settings/access-tokens", 1440);
      await emptyLists(page, /\/api\/v1\/tokens(\?.*)?$/);
      await page.reload();
      await page.locator(".pl-empty").waitFor();
      await settle(page);
      const g = await geo(page);
      expect(g.tabs!.action).toBeNull();
      expect(await page.getByRole("button", { name: "Create token", exact: true }).count()).toBe(1);
      expect(
        await page
          .locator(".pl-empty")
          .getByRole("button", { name: "Create token", exact: true })
          .count(),
      ).toBe(1);
      await context.close();
    });

    it("webhooks off on the server: no action in the tab bar", async () => {
      const { page, context } = await open("/settings/webhooks", 1440);
      await page.route(/\/api\/v1\/settings(\?.*)?$/, async (r: Any) => {
        if (r.request().method() !== "GET") return r.continue();
        const res = await r.fetch();
        const b = await res.json();
        b.jobs = { ...(b.jobs ?? {}), webhooks: { ...(b.jobs?.webhooks ?? {}), available: false } };
        await r.fulfill({ response: res, json: b });
      });
      await page.reload();
      await page.getByRole("tablist").waitFor();
      await page.waitForTimeout(900);
      expect((await geo(page)).tabs!.action).toBeNull();
      expect(await page.getByRole("button", { name: "Add webhook" }).count()).toBe(0);
      await context.close();
    });

    it("the tab bar stays the same while the tab changes: Access tokens -> Webhooks -> General settings, always the same 48 px tab height, the toolbar row's first item follows the tab", async () => {
      const { page, context } = await open("/settings/access-tokens", 1440);
      await page.getByRole("tablist").waitFor();
      const want: [string, string | null][] = [
        ["Access tokens", "Create token"],
        ["Webhooks", "Add webhook"],
        ["General settings", null],
      ];
      for (const [tab, act] of want) {
        await page.getByRole("tab", { name: tab }).click();
        await page.waitForTimeout(900);
        const g = await geo(page);
        expect(g.tabs!.action, `${tab} no action in the tab bar`).toBeNull();
        near(g.tabs!.tabH, 48, 0.5, `${tab} height`);
        const first = await page.evaluate(() =>
          (
            document.querySelector(".pl-tabs__panel .screen-toolbar button")?.textContent ?? ""
          ).trim(),
        );
        if (act) expect(first, tab).toBe(act);
        else expect(first, `${tab} has no action`).not.toMatch(/^(New|Add|Create)\b/);
      }
      await context.close();
    });

    it("one tab stop: ArrowRight on the last tab wraps to the first; Tab leaves the tab list for the toolbar row's action", async () => {
      const a = await open("/alerts/reports", 1440);
      await a.page.getByRole("tablist").waitFor();
      await a.page.waitForTimeout(600);
      await a.page.getByRole("tab", { name: "Reports" }).focus();
      await a.page.keyboard.press("ArrowRight");
      expect(await a.page.evaluate(() => document.activeElement?.textContent?.trim())).toBe("Activity");
      await a.page.keyboard.press("ArrowRight");
      expect(await a.page.evaluate(() => document.activeElement?.textContent?.trim())).toBe(
        "Alerts",
      );
      await a.context.close();
      const { page, context } = await open("/alerts/reports", 1440);
      await page.getByRole("tablist").waitFor();
      await page.waitForTimeout(600);
      await page.getByRole("tab", { name: "Reports" }).focus();
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => (document.activeElement?.textContent ?? "").trim())).toBe(
        "New report",
      );
      await context.close();
    });

    it("Create token opens a dialog 'Create access token' (Token name, Role, Expires 90 days); an empty name shows the error under Token name and sends nothing", async () => {
      const { page, context } = await open("/settings/access-tokens", 1440);
      const posts: string[] = [];
      page.on(
        "request",
        (r: Any) =>
          r.method() === "POST" && r.url().endsWith("/api/v1/tokens") && posts.push(r.url()),
      );
      await page.getByRole("button", { name: "Create token" }).click();
      const d = page.getByRole("dialog", { name: "Create access token", exact: true });
      await d.waitFor();
      expect(await d.getByRole("textbox", { name: "Token name" }).count()).toBe(1);
      // api-tokens "The create-token dialog": Role is a fieldset of three radio options, Expires a Select
      expect(await d.getByRole("group", { name: "Role" }).getByRole("radio").count()).toBe(3);
      expect(
        await d
          .getByRole("button", { name: /^Expires/ })
          .locator(".pl-searchable__text")
          .textContent(),
      ).toBe("90 days");
      expect(await d.getByRole("button", { name: "Cancel" }).count()).toBe(1);
      await d.getByRole("button", { name: "Create token", exact: true }).click();
      await settle(page);
      expect(posts).toEqual([]);
      expect(((await d.textContent()) ?? "").length).toBeGreaterThan(30);
      expect(
        await d.getByRole("textbox", { name: "Token name" }).getAttribute("aria-invalid"),
      ).toBe("true");
      await context.close();
    });
  });

  describe("toolbar rows that stay, intro text", () => {
    it("Sources for an admin: toolbar 32 under the top bar, Add source first on the inset line, grid 24 under it (space-6, dashboards-page-tools)", async () => {
      const { page, context } = await open("/sources", 1440);
      await page.locator(".pl-card-grid").waitFor();
      await settle(page);
      const m = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const tb = document.querySelector(".screen-toolbar")!;
        const g = document.querySelector(".pl-card-grid")!;
        const b = Array.from(tb.querySelectorAll("button, a")).find((x) =>
          /Add source/.test(x.textContent ?? ""),
        )!;
        return {
          tbTop: R(tb).top,
          tbBottom: R(tb).bottom,
          gTop: R(g).top,
          gRight: R(g).right,
          gLeft: R(g).left,
          bLeft: R(b).left,
          w: R(g).width,
        };
      });
      near(m.tbTop, 56 + 32, 1);
      near(m.gTop - m.tbBottom, 24, 1);
      near(m.bLeft, 40, 1.5, "Add source on the inset line");
      near(m.gLeft, 40, 1);
      await context.close();
    });

    it("Sources for an editor: the toolbar row holds the count only, the grid is 24 px under it", async () => {
      const { page, context } = await open("/sources", 1440, 900, edTok);
      await page.locator(".pl-card-grid").waitFor();
      await settle(page);
      expect(await page.locator(".screen-toolbar").count()).toBe(1);
      expect(((await page.locator(".screen-toolbar").textContent()) ?? "").trim()).toMatch(
        /^\d+ sources?$/,
      );
      const m = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        return {
          tb: R(document.querySelector(".screen-toolbar")!),
          g: R(document.querySelector(".pl-card-grid")!),
        };
      });
      near(m.tb.top, 88, 1);
      near(m.tb.left, 40, 1);
      near(m.g.top - m.tb.bottom, 24, 1);
      await context.close();
    });

    it("Dashboards: toolbar row 32 under the top bar (search, Source, count, Sort from the left), cards 24 under it", async () => {
      const { page, context } = await open("/dashboards", 1440);
      await page.locator(".pl-card-grid").waitFor();
      await settle(page);
      expect(await page.locator(".screen-toolbar").count()).toBe(1);
      const m = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const tb = document.querySelector(".screen-toolbar")!;
        const g = document.querySelector(".pl-card-grid")!;
        return { tbTop: R(tb).top, tbBottom: R(tb).bottom, gTop: R(g).top };
      });
      near(m.tbTop, 56 + 32, 1);
      near(m.gTop - m.tbBottom, 24, 1);
      await context.close();
    });

    it("Activity: the filters are at the left of a toolbar row above the table, 12 px above it (Spacing of a list page); the tab bar holds the tabs only", async () => {
      const { page, context } = await open("/alerts/activity", 1440);
      await page.getByRole("table").first().waitFor();
      await settle(page);
      const m = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const tb = document.querySelector(".pl-tabs__panel .screen-toolbar")!;
        const t = document.querySelector(".pl-tabs__panel table")!;
        const sels = Array.from(tb.querySelectorAll("select, input, button")).map((e) => R(e));
        return {
          tbBottom: R(tb).bottom,
          tTop: R(t).top,
          left: Math.min(...sels.map((x) => x.left)),
          maxRight: Math.max(...sels.map((x) => x.right)),
          tbRight: R(tb).right,
          n: sels.length,
        };
      });
      expect(m.n).toBeGreaterThan(0);
      near(m.left, 40, 1);
      expect(m.maxRight, "filters stay at the left").toBeLessThan(m.tbRight - 300);
      near(m.tTop - m.tbBottom, 12, 1.5);
      await context.close();
    });

    it("Webhooks and Access tokens: the intro stays above the toolbar row (24 px), the table 12 px under the row", async () => {
      for (const p of ["/settings/webhooks", "/settings/access-tokens"]) {
        const { page, context } = await open(p, 1440);
        await page.getByRole("tablist").waitFor();
        await page.waitForTimeout(900);
        const g = await geo(page);
        expect(g.intro, p).toBeTruthy();
        const below = await page.evaluate(() => {
          const panel = document.querySelector(".pl-tabs__panel")!;
          const p = (
            panel.querySelector(".webhooks-tab__head p, .tokens-tab > p, :scope > p") as HTMLElement
          ).getBoundingClientRect();
          const next = panel.querySelector(".screen-toolbar")!.getBoundingClientRect();
          return {
            gap: next.top - p.bottom,
            btn: !!panel.querySelector(".webhooks-tab__head button, :scope > p button"),
          };
        });
        near(below.gap, 24, 1.5, `${p} intro to toolbar row`);
        expect(below.btn).toBe(false);
        near(g.tabs!.firstTop - g.tabs!.barBottom, 32, 1.5, `${p} intro 32 under the tab bar`);
        await context.close();
      }
    });
  });

  describe("empty states are centred in their block", () => {
    it("Dashboards empty at 1920: centred between the insets (40 to 1880)", async () => {
      const { page, context } = await open("/dashboards", 1920);
      await emptyLists(page, /\/api\/v1\/dashboards(\?.*)?$/);
      await page.reload();
      await page.locator(".pl-empty").waitFor();
      await settle(page);
      const c = await page
        .locator(".pl-empty")
        .evaluate(
          (e: HTMLElement) => e.getBoundingClientRect().left + e.getBoundingClientRect().width / 2,
        );
      near(c, 960, 2, "centre of 40..1880, not of a 1200 area");
      await context.close();
    });

    it("Sources empty at 1440 (admin): centred between the insets (40 to 1400)", async () => {
      const { page, context } = await open("/sources", 1440);
      await emptyLists(page, /\/api\/v1\/sources(\?.*)?$/);
      await page.reload();
      await page.locator(".pl-empty").waitFor();
      await settle(page);
      const c = await page
        .locator(".pl-empty")
        .evaluate(
          (e: HTMLElement) => e.getBoundingClientRect().left + e.getBoundingClientRect().width / 2,
        );
      near(c, 720, 2, "centre of 40..1400, not of a 1200 area");
      expect(
        await page.locator(".screen-toolbar").count(),
        "no toolbar row with an empty list",
      ).toBe(0);
      await context.close();
    });
  });

  describe("narrow screens (below 640 px)", () => {
    // the icon-only 32 px tab-bar action and "the action shows its text again from 640 px" were REMOVED by list-page-layout-2 (Tabs has no action;
    // the action keeps its label at every width)
    it("Reports at 400 px: the tabs scroll sideways, the tab bar holds the tabs only, New report keeps its label from the inset line, no page scroll", async () => {
      const { page, context } = await open("/alerts/reports", 400);
      await page.getByRole("tablist").waitFor();
      await page.waitForTimeout(900);
      const g = await geo(page);
      expect(g.tabs!.action).toBeNull();
      expect(g.scrolls).toBe(false);
      const btn = page.getByRole("button", { name: "New report", exact: true });
      expect(await btn.count(), "accessible name New report").toBe(1);
      expect(((await btn.textContent()) ?? "").trim()).toBe("New report");
      const b = await btn.boundingBox();
      expect(b.width, "a labelled button").toBeGreaterThan(80);
      near(b.x, 16, 1, "inset at 400");
      await context.close();
    });

    it("Settings at 390 px: the tabs scroll sideways (overflow-x auto, content wider); Add webhook and Create token keep their labels in the toolbar row", async () => {
      for (const [p, name] of [
        ["/settings/webhooks", "Add webhook"],
        ["/settings/access-tokens", "Create token"],
      ] as [string, string][]) {
        const { page, context } = await open(p, 390);
        await page.getByRole("tablist").waitFor();
        await page.waitForTimeout(900);
        const g = await geo(page);
        expect(["auto", "scroll"], p).toContain(g.tabs!.listOverflowX);
        expect(g.tabs!.listScrolls, `${p} tabs overflow`).toBe(true);
        expect(g.tabs!.action, `${p} no action in the tab bar`).toBeNull();
        const btn = page.getByRole("button", { name, exact: true });
        expect(await btn.count()).toBe(1);
        expect(((await btn.textContent()) ?? "").trim()).toBe(name);
        near((await btn.boundingBox()).x, 16, 1, `${p} from the inset line`);
        expect(g.scrolls, p).toBe(false);
        await context.close();
      }
    });
  });

  describe("the source page (View data) and the inspector", () => {
    it("View data: starts on the inset line, left-aligned, at most 1200 wide, bordered table's border on the line, no scroll", async () => {
      for (const w of [1920, 1440, 800, 390]) {
        const { page, context } = await open(`/sources/${srcId}`, w);
        await page.getByRole("banner").waitFor();
        await page.getByRole("table").first().waitFor();
        await settle(page);
        const m = await page.evaluate(() => {
          const R = (e: Element) => e.getBoundingClientRect();
          const main = document.querySelector("main")!;
          const els = Array.from(main.querySelectorAll("*")).filter(
            (e) =>
              !e.closest(".pl-sr") &&
              !e.closest("table") &&
              R(e).width > 0 &&
              R(e).height > 0 &&
              !e.closest("[class*=wrap]"),
          );
          const t = main.querySelector("table")!;
          const box = (t.closest("[class*=wrap], [class*=table]") ?? t) as HTMLElement;
          return {
            left: Math.min(...els.map((e) => R(e).left)),
            right: Math.max(...els.map((e) => R(e).right)),
            tableLeft: R(box).left,
            scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          };
        });
        near(m.left, inset(w), 1, `content left at ${w}`);
        expect(m.right - m.left, `width at ${w}`).toBeLessThanOrEqual(1201);
        near(m.tableLeft, inset(w), 1.5, `table border at ${w}`);
        expect(m.scrolls, `scroll at ${w}`).toBe(false);
        await context.close();
      }
    }, 90_000);

    it("the canvas inspector tabs stay 40 px high while page tab bars are 48 px", async () => {
      const { page, context } = await open(`/dashboards/${wdash}`, 1440);
      await page.getByRole("banner").waitFor();
      await settle(page);
      await page
        .getByRole("button", { name: /Show query/ })
        .first()
        .click();
      await page.getByRole("tab", { name: "Query" }).waitFor();
      await settle(page);
      const hs = await page.evaluate(() =>
        Array.from(document.querySelectorAll(".pl-tabs:not(.pl-tabs--page) [role=tab]")).map(
          (t) => t.getBoundingClientRect().height,
        ),
      );
      expect(hs.length, "the inspector has tabs").toBeGreaterThan(0);
      for (const h of hs) near(h, 40, 0.5, "inspector tab height");
      await context.close();
    }, 60_000);
  });

  describe("SettingsRow and SegmentedControl (#528)", () => {
    const tok2 = (page: Any, name: string, prop = "backgroundColor") =>
      page.evaluate(
        ([n, p]: string[]) => {
          const d = document.createElement("div");
          d.style.setProperty(p === "color" ? "color" : "background-color", `var(--color-${n})`);
          document.body.appendChild(d);
          const v = getComputedStyle(d)[p === "color" ? "color" : "backgroundColor"];
          d.remove();
          return v;
        },
        [name, prop],
      );

    it("General: Theme is shown once (the label), the control is still named Theme", async () => {
      const { page, context } = await open("/settings/general", 1440);
      await page.getByRole("radiogroup", { name: "Theme" }).waitFor();
      await settle(page);
      expect(await page.getByRole("radiogroup", { name: "Theme" }).count()).toBe(1);
      const shown = await page.evaluate(() => {
        const panel = document.querySelector(".pl-tabs__panel")!;
        let n = 0;
        const w = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
        for (let x = w.nextNode(); x; x = w.nextNode()) {
          const el = x.parentElement!;
          if (x.textContent?.trim() === "Theme" && !el.closest(".pl-sr")) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) n++;
          }
        }
        return n;
      });
      expect(shown, "the word Theme drawn once").toBe(1);
      await context.close();
    });

    it("General: the Theme row is inside the frame on the inset line (no bleed), its label inside by the row padding; the control is 352 px at 1440 and full width below that", async () => {
      for (const w of [1440, 320]) {
        const { page, context } = await open("/settings/general", w);
        await page.getByRole("radiogroup", { name: "Theme" }).waitFor();
        await settle(page);
        const m = await page.evaluate(() => {
          const R = (e: Element) => e.getBoundingClientRect();
          const row = document.querySelector(".pl-settings-row")!;
          const cs = getComputedStyle(row);
          const g = document.querySelector("[role=radiogroup]")!;
          const text = row.querySelector(".pl-settings-row__text")!;
          return {
            rowLeft: R(row).left,
            labelLeft: R(row.querySelector(".pl-settings-row__label")!).left,
            groupW: R(g).width,
            textW: R(text).width,
            bw: cs.borderBottomWidth,
            bs: cs.borderBottomStyle,
            bc: cs.borderBottomColor,
            hasCol: !!row.querySelector(".pl-settings-row__control"),
          };
        });
        const bd = await tok2(page, "border-default");
        near(
          m.rowLeft,
          inset(w),
          2,
          `row left at ${w}: in the frame on the inset line, no 12 px bleed`,
        );
        expect(m.labelLeft, `label inside the row by its padding at ${w}`).toBeGreaterThan(
          inset(w) + 8,
        );
        expect(m.labelLeft).toBeLessThanOrEqual(inset(w) + 24);
        expect(m.hasCol, "no 88 px column on a segmented row").toBe(false);
        // the only row of General is the last one: the frame closes it, no divider under it
        expect(m.bw, "no divider under the last row").toBe("0px");
        void bd;
        if (w === 1440) near(m.groupW, 352, 1, "Theme control 352 px");
        else near(m.groupW, m.textW, 1.5, "full width below 352");
        await context.close();
      }
    });

    it("General: SegmentedControl look: 32 px, one 1 px border-control, no fill; selected accent-wash with no border; hover surface-hover; segments touch", async () => {
      const { page, context } = await open("/settings/general", 1440);
      await page.getByRole("radiogroup", { name: "Theme" }).waitFor();
      await settle(page);
      const read = () =>
        page.evaluate(() => {
          const R = (e: Element) => e.getBoundingClientRect();
          const g = document.querySelector("[role=radiogroup]") as HTMLElement;
          const gs = getComputedStyle(g);
          const opts = Array.from(g.querySelectorAll("[role=radio]")) as HTMLElement[];
          return {
            h: R(g).height,
            gb: [gs.borderTopWidth, gs.borderRightWidth, gs.borderBottomWidth, gs.borderLeftWidth],
            gbc: gs.borderTopColor,
            gbg: gs.backgroundColor,
            pad: gs.padding,
            gap: gs.gap,
            opts: opts.map((o) => {
              const c = getComputedStyle(o);
              return {
                checked: o.getAttribute("aria-checked"),
                bg: c.backgroundColor,
                b: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth],
                left: R(o).left,
                right: R(o).right,
              };
            }),
          };
        });
      const m = await read();
      near(m.h, 32, 0.5, "group height");
      expect(m.gb.join(" ")).toBe("1px 1px 1px 1px");
      expect(m.gbc, "border-control").toBe(await tok2(page, "border-control", "color"));
      expect(m.gbg, "no fill").toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
      expect(parseFloat(m.pad), "no inner padding").toBe(0);
      expect(m.gap === "normal" || parseFloat(m.gap) === 0, `no gap (${m.gap})`).toBe(true);
      const sel = m.opts.find((o: Any) => o.checked === "true")!;
      expect(sel.bg, "selected accent-wash").toBe(await tok2(page, "accent-wash"));
      expect(sel.b.join(" "), "selected has no border of its own").toBe("0px 0px 0px 0px");
      for (const o of m.opts.filter((o: Any) => o.checked !== "true"))
        expect(o.bg, "unselected no fill").toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
      for (let i = 1; i < m.opts.length; i++)
        near(m.opts[i].left, m.opts[i - 1].right, 1, "segments touch");
      await page.getByRole("radio", { name: "Dark" }).hover();
      await settle(page);
      const h = await read();
      expect(h.opts[2].bg, "hover surface-hover").toBe(await tok2(page, "surface-hover"));
      await context.close();
    });

    it("Data & privacy: label body-strong, help label size, 88 px column inside the framed row, label 16 px after it, 1 px border-default line under every row but the last, hover on a switch row", async () => {
      const { page, context } = await open("/settings/data-privacy", 1440);
      await page.locator(".pl-settings-row").first().waitFor();
      await settle(page);
      const bd = await tok2(page, "border-default");
      const rows = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const fs = (e: Element) => getComputedStyle(e);
        return Array.from(document.querySelectorAll(".pl-settings-row")).map((row) => {
          const col = row.querySelector(".pl-settings-row__control")!;
          const first = col.firstElementChild as HTMLElement;
          const cs = fs(row);
          const lab = row.querySelector(".pl-settings-row__label")!;
          const line = row.querySelector(".pl-settings-row__line");
          const sw = getComputedStyle(first);
          return {
            kind: row.getAttribute("data-control"),
            rowLeft: R(row).left,
            colW: R(col).width,
            colLeft: R(col).left,
            firstLeft: R(first).left,
            // text rect for status/value text (the span can be wider than its text)
            textLeft: (() => {
              const w = document.createTreeWalker(first, NodeFilter.SHOW_TEXT);
              const n = w.nextNode();
              if (!n) return NaN;
              const rg = document.createRange();
              rg.selectNodeContents(n);
              return rg.getBoundingClientRect().left;
            })(),
            labelLeft: R(lab).left,
            labelSize: fs(lab).fontSize,
            labelWeight: fs(lab).fontWeight,
            lineSize: line ? fs(line).fontSize : null,
            bw: cs.borderBottomWidth,
            bc: cs.borderBottomColor,
            justify: fs(col).justifyContent,
            dummy: sw.display,
          };
        });
      });
      expect(rows.length).toBeGreaterThan(3);
      for (const [i, r] of rows.entries()) {
        const m = `${r.kind}`;
        near(r.rowLeft, 40, 2, `${m} row left: in the frame on the inset line`);
        near(r.colW, 88, 1, `${m} column width`);
        expect(r.colLeft, `${m} column inside the row by the row padding`).toBeGreaterThan(
          r.rowLeft + 8,
        );
        expect(r.colLeft).toBeLessThanOrEqual(r.rowLeft + 24);
        near(
          r.kind === "switch" ? r.firstLeft : r.textLeft,
          r.colLeft,
          1.5,
          `${m} content at the left of the column`,
        );
        near(r.labelLeft - (r.colLeft + 88), 16, 1.5, `${m} label 16 px after the column`);
        expect(r.labelSize, `${m} label 13 px`).toBe("13px");
        expect(Number(r.labelWeight), `${m} label weight`).toBe(500);
        if (r.lineSize) expect(r.lineSize, `${m} help 12 px (label style)`).toBe("12px");
        if (i < rows.length - 1) {
          expect(r.bw, `${m} line under`).toBe("1px");
          expect(r.bc, `${m} line colour`).toBe(bd);
        } else expect(r.bw, `${m} no divider under the last row`).toBe("0px");
      }
      await context.close();
    });

    it("an error line of a row is label-sized (12 px), role alert", async () => {
      const { page, context } = await open("/settings/data-privacy", 1440);
      await page.locator(".pl-settings-row").first().waitFor();
      await settle(page);
      await page.route(/\/api\/v1\//, async (r: Any) => {
        if (r.request().method() === "GET") return r.continue();
        await r.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } });
      });
      await page.getByRole("switch").first().click();
      const al = page.locator(".pl-settings-row [role=alert]").first();
      await al.waitFor({ timeout: 5000 });
      expect(await al.evaluate((e: Element) => getComputedStyle(e).fontSize)).toBe("12px");
      await context.close();
    });
  });
});
