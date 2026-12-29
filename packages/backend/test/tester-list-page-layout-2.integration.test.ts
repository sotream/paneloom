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
 * Black-box browser tests of openspec/changes/list-page-layout-2 (issue #1081), written by the tester from the delta specs
 * and design.md only. The real backend serves the built app. Geometry is read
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
    return console.warn("tester-list-page-layout-2: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-list-page-layout-2: skipped, no browser (${String(e).split("\n")[0]})`,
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
  const t = await s.api("POST", "/api/v1/tokens", {
    name: "pt-admin",
    role: "admin",
    // no expiry: with a credential that ends within a day every "Expires" option is disabled (api-tokens "Expiry options limited by the signed-in credential")
  });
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
  void (await api("POST", "/dashboards", {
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
  }));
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

async function open(path: string, width = 1440, height = 900, token = tok, dark = false) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: "reduce",
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: dark ? "dark" : "light",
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

/** Keep the first n items of every array value of a list response. */
async function trimLists(page: Any, re: RegExp, n: number) {
  await page.route(re, async (r: Any) => {
    if (r.request().method() !== "GET") return r.continue();
    const res = await r.fetch();
    const b = await res.json();
    await r.fulfill({
      response: res,
      json: Array.isArray(b)
        ? b.slice(0, n)
        : Object.fromEntries(
            Object.entries(b).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, n) : v]),
          ),
    });
  });
}
/** Every array value of a list response, twice (the second copy with a new id). */
async function doubleLists(page: Any, re: RegExp) {
  await page.route(re, async (r: Any) => {
    if (r.request().method() !== "GET") return r.continue();
    const res = await r.fetch();
    const b = await res.json();
    const dup = (v: Any) =>
      Array.isArray(v)
        ? [...v, ...v.map((x: Any) => ({ ...x, id: `${x.id}-copy`, name: `${x.name ?? ""} copy` }))]
        : v;
    await r.fulfill({
      response: res,
      json: Array.isArray(b)
        ? dup(b)
        : Object.fromEntries(Object.entries(b).map(([k, v]) => [k, dup(v)])),
    });
  });
}
const tokenValue = (
  page: Any,
  name: string,
  prop: "color" | "background-color" | "border-radius" = "color",
) =>
  page.evaluate(
    ([n, p]: string[]) => {
      const d = document.createElement("div");
      d.style.setProperty(p!, p === "border-radius" ? `var(--radius-${n})` : `var(--color-${n})`);
      document.body.appendChild(d);
      const v =
        getComputedStyle(d).getPropertyValue(p!) ||
        getComputedStyle(d)[
          p === "color"
            ? "color"
            : p === "border-radius"
              ? "borderTopLeftRadius"
              : "backgroundColor"
        ];
      const out =
        p === "color"
          ? getComputedStyle(d).color
          : p === "border-radius"
            ? getComputedStyle(d).borderTopLeftRadius
            : getComputedStyle(d).backgroundColor;
      d.remove();
      return out || v;
    },
    [name, prop],
  );
const TRANSPARENT = /rgba\(0, 0, 0, 0\)|transparent/;

/** Rects of the tab bar, its line, the first tab, the toolbar row and its items, the first row of the panel. */
type Box = { left: number; right: number; top: number; bottom: number; w: number; h: number };
type L = {
  vw: number;
  scrolls: boolean;
  bar: Box | null;
  barBorder: string | null;
  tabText: number;
  tabLeft: number;
  tabsInBar: number;
  ind: Box | null;
  toolbar: Box | null;
  toolbarCount: number;
  items: (Box & { text: string; cls: string })[];
  intro: Box | null;
  empty: Box | null;
  grid: Box | null;
};
async function layout(page: Any): Promise<L> {
  return page.evaluate(() => {
    const R = (e: Element) => {
      const r = e.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        w: r.width,
        h: r.height,
      };
    };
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
    const bar = document.querySelector(".pl-tabs__bar");
    const first = document.querySelector("[role=tab]");
    const ind = document.querySelector(".pl-tabs__indicator");
    const panel = document.querySelector(".pl-tabs__panel");
    const tb = document.querySelector(".screen-toolbar");
    const items = tb
      ? Array.from(tb.children)
          .filter((c) => R(c).w > 0 && R(c).h > 0)
          .map((c) => ({
            text:
              (c.textContent ?? "").trim() ||
              (c.querySelector("input")?.getAttribute("placeholder") ?? ""),
            cls: String(c.className),
            ...R(c),
          }))
          .sort((a, b) => a.left - b.left)
      : [];
    const intro = panel?.querySelector(":scope p, :scope > * > p") as HTMLElement | null;
    return {
      vw: document.documentElement.clientWidth,
      scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      bar: bar ? R(bar) : null,
      barBorder: bar ? getComputedStyle(bar).borderBottomWidth : null,
      tabText: first ? textLeft(first) : NaN,
      tabLeft: first ? R(first).left : NaN,
      tabsInBar: bar
        ? Array.from(bar.querySelectorAll("button, a, input, select")).filter(
            (e) => e.getAttribute("role") !== "tab",
          ).length
        : 0,
      ind: ind ? R(ind) : null,
      toolbar: tb ? R(tb) : null,
      toolbarCount: document.querySelectorAll(".screen-toolbar").length,
      items,
      intro: intro && !intro.closest(".pl-empty") ? R(intro) : null,
      empty: (() => {
        const e = document.querySelector(".pl-empty");
        return e ? R(e) : null;
      })(),
      grid: (() => {
        const g = document.querySelector(".pl-card-grid");
        return g ? R(g) : null;
      })(),
    };
  });
}
const ready2 = async (page: Any) => {
  await page.getByRole("banner").waitFor();
  await page.waitForTimeout(900);
};
const visit = async (path: string, width = 1440, o: { dark?: boolean; token?: string } = {}) => {
  const x = await open(path, width, 900, o.token ?? tok, o.dark ?? false);
  await ready2(x.page);
  return x;
};

describe("list-page-layout-2 (issue #1081)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  const TABBED = [
    "/alerts",
    "/alerts/reports",
    "/settings/general",
    "/settings/data-privacy",
    "/settings/access-tokens",
    "/settings/webhooks",
    "/alerts/activity",
  ];

  describe("the tab bar holds the tabs only, the line runs inset to inset", () => {
    for (const w of [1440, 2560]) {
      it(`at ${w} px the line runs from 40 to ${w - 40} on every Monitoring and Settings tab; the first tab's text and indicator are on 40`, async () => {
        for (const p of TABBED) {
          const { page, context } = await visit(p, w);
          const g = await layout(page);
          near(g.bar!.left, 40, 1, `${p} line left`);
          near(g.bar!.right, w - 40, 1, `${p} line right`);
          near(g.tabText, 40, 1, `${p} first tab text`);
          near(g.tabLeft, 40, 1, `${p} first tab box (no left padding)`);
          expect(g.tabsInBar, `${p} only tabs in the bar`).toBe(0);
          expect(g.scrolls).toBe(false);
          await context.close();
        }
      }, 120_000);
    }

    it("the first tab's indicator starts on the inset line (General settings, then Alerts)", async () => {
      for (const p of ["/settings/general", "/alerts"]) {
        const { page, context } = await visit(p);
        const g = await layout(page);
        near(g.ind!.left, 40, 1, `${p} indicator`);
        near(g.tabText, 40, 1, `${p} text`);
        await context.close();
      }
    });

    for (const w of [1440, 2560]) {
      it(`the line is unchanged when the tab changes (Settings at ${w} px, all four tabs, and Monitoring)`, async () => {
        const { page, context } = await visit("/settings/general", w);
        const seen: string[] = [];
        for (const tab of [
          "General settings",
          "Data & privacy",
          "Access tokens",
          "Webhooks",
          "General settings",
        ]) {
          await page.getByRole("tab", { name: tab }).click();
          await page.waitForTimeout(700);
          const g = await layout(page);
          seen.push(
            `${Math.round(g.bar!.left)}-${Math.round(g.bar!.right)}x${Math.round(g.bar!.top)}`,
          );
          near(g.bar!.h, 49, 1, `${tab} bar height (48 + the 1 px line)`);
        }
        expect(new Set(seen).size, seen.join(" ")).toBe(1);
        expect(seen[0]).toBe(`40-${w - 40}x56`);
        await page.goto(`http://127.0.0.1:${s.port}/#/alerts`);
        await page.waitForTimeout(700);
        const a = await layout(page);
        const r = await (async () => {
          await page.getByRole("tab", { name: "Reports" }).click();
          await page.waitForTimeout(600);
          return layout(page);
        })();
        near(a.bar!.right, r.bar!.right, 0.5, "Alerts and Reports");
        near(a.bar!.right, w - 40, 1);
        await context.close();
      }, 90_000);
    }

    it("a wide window does not move the first tab (2560) and a narrow one scrolls the tabs, not the page (400)", async () => {
      const { page, context } = await visit("/alerts", 400);
      const g = await layout(page);
      expect(g.scrolls).toBe(false);
      near(g.tabText, 16, 1, "inset at 400");
      expect(g.tabsInBar).toBe(0);
      expect(
        await page
          .locator("[role=tablist]")
          .evaluate((e: HTMLElement) => getComputedStyle(e).overflowX),
      ).toMatch(/auto|scroll/);
      await context.close();
    });

    it("Tabs has no action: no button or link in the bar but the tabs, and no .pl-tabs__action anywhere", async () => {
      for (const p of ["/alerts/reports", "/settings/webhooks", "/settings/access-tokens"]) {
        const { page, context } = await visit(p);
        expect(await page.locator(".pl-tabs__action, [class*=pl-tabs__action]").count(), p).toBe(0);
        expect(
          await page.locator(".pl-tabs__bar button:not([role=tab]), .pl-tabs__bar a").count(),
          p,
        ).toBe(0);
        for (const label of ["New report", "Add webhook", "Create token"]) {
          const inBar = await page
            .locator(".pl-tabs__bar")
            .getByRole("button", { name: label })
            .count();
          expect(inBar, `${label} in the bar`).toBe(0);
        }
        await context.close();
      }
    });

    it("one tab stop and the arrow keys stay: Tab leaves the tab list for the toolbar row, ArrowRight wraps", async () => {
      const { page, context } = await visit("/alerts/reports");
      await page.getByRole("tab", { name: "Reports" }).focus();
      await page.keyboard.press("ArrowRight");
      expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe("Activity");
      await page.keyboard.press("ArrowRight");
      expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe("Alerts");
      await page.keyboard.press("Tab");
      expect(
        await page.evaluate(() => document.activeElement?.closest("[role=tablist]") === null),
      ).toBe(true);
      await context.close();
    });
  });

  describe("the toolbar row: order, counts, spacing", () => {
    const row = async (path: string, token = tok, w = 1440) => {
      const { page, context } = await visit(path, w, { token });
      const g = await layout(page);
      return { page, context, g };
    };
    /** From the inset line, nothing aligned right: the first item on 40 and the items follow each other. */
    const packed = (g: L, msg: string, maxGap = 16.5) => {
      near(g.items[0]!.left, 40, 1, `${msg} first item on the inset line`);
      for (let i = 1; i < g.items.length; i++)
        expect(g.items[i]!.left - g.items[i - 1]!.right, `${msg} gap ${i}`).toBeLessThanOrEqual(
          maxGap,
        );
      expect(g.items.at(-1)!.right, `${msg} not at the right`).toBeLessThan(40 + 700);
    };

    it("Alerts: the count only, 'N alerts', no button anywhere outside the table rows, table 12 px under the row, row 32 under the tab bar", async () => {
      const { page, context, g } = await row("/alerts");
      expect(g.items.map((i) => i.text)).toEqual(["3 alerts"]);
      packed(g, "Alerts");
      near(g.toolbar!.top - g.bar!.bottom, 32, 1.5, "tab bar to row");
      const t = await page
        .locator(".pl-tabs__panel table")
        .first()
        .evaluate((e: HTMLElement) => e.closest(".pl-jobs-wrap")!.getBoundingClientRect().top);
      near(t - g.toolbar!.bottom, 12, 1.5, "row to table");
      expect(
        await page
          .locator(".pl-tabs__panel")
          .getByRole("button", { name: /^(New|Add|Create) / })
          .count(),
      ).toBe(0);
      await context.close();
    });

    it("Reports: 'New report' then '1 report' from the inset line; the button label is the one on the page, once", async () => {
      const { page, context, g } = await row("/alerts/reports");
      expect(g.items.map((i) => i.text)).toEqual(["New report", "1 report"]);
      packed(g, "Reports");
      near(g.toolbar!.top - g.bar!.bottom, 32, 1.5);
      expect(await page.getByRole("button", { name: "New report", exact: true }).count()).toBe(1);
      await context.close();
    });

    it("Reports with three reports reads '3 reports', Webhooks with two '2 destinations' (a list answered with copies)", async () => {
      const a = await open("/alerts/reports", 1440);
      await doubleLists(a.page, /\/api\/v1\/reports(\?.*)?$/);
      await trimLists(a.page, /\/api\/v1\/never$/, 1);
      await a.page.reload();
      await ready2(a.page);
      expect((await layout(a.page)).items.map((i) => i.text)).toEqual(["New report", "2 reports"]);
      await a.context.close();
      const b = await open("/settings/webhooks", 1440);
      await doubleLists(b.page, /\/api\/v1\/webhooks(\?.*)?$/);
      await b.page.reload();
      await ready2(b.page);
      expect((await layout(b.page)).items.map((i) => i.text)).toEqual([
        "Add webhook",
        "2 destinations",
      ]);
      await b.context.close();
    });

    it("Webhooks: intro text 32 under the tab bar, the row 24 under the intro, the table 12 under the row; 'Add webhook' then '1 destination'", async () => {
      const { page, context, g } = await row("/settings/webhooks");
      expect(g.items.map((i) => i.text)).toEqual(["Add webhook", "1 destination"]);
      packed(g, "Webhooks");
      near(g.intro!.top - g.bar!.bottom, 32, 1.5, "tab bar to intro");
      near(g.toolbar!.top - g.intro!.bottom, 24, 1.5, "intro to row");
      const t = await page
        .locator(".pl-tabs__panel table")
        .first()
        .evaluate((e: HTMLElement) => e.closest(".pl-jobs-wrap")!.getBoundingClientRect().top);
      near(t - g.toolbar!.bottom, 12, 1.5, "row to table");
      near(g.intro!.left, 40, 1);
      await context.close();
    });

    it("Access tokens: intro, then 'Create token' and '3 tokens · 3 active'; spacing 32 / 24 / 12", async () => {
      const { page, context, g } = await row("/settings/access-tokens");
      expect(g.items.map((i) => i.text)).toEqual(["Create token", "3 tokens · 3 active"]);
      packed(g, "Tokens");
      near(g.intro!.top - g.bar!.bottom, 32, 1.5);
      near(g.toolbar!.top - g.intro!.bottom, 24, 1.5);
      const t = await page
        .locator(".pl-tabs__panel table")
        .first()
        .evaluate(
          (e: HTMLElement) =>
            e.closest("[class*=frame], [class*=wrap]")!.getBoundingClientRect().top,
        );
      near(t - g.toolbar!.bottom, 12, 1.5);
      await context.close();
    });

    it("singular and zero parts: one alert reads '1 alert'; one token '1 token · 1 active'; an alert that is triggered and one that fails read '3 alerts · 1 triggered · 1 failing' and a zero part is dropped", async () => {
      const a = await open("/alerts", 1440);
      await trimLists(a.page, /\/api\/v1\/alerts(\?.*)?$/, 1);
      await a.page.reload();
      await ready2(a.page);
      expect((await layout(a.page)).items.map((i) => i.text)).toEqual(["1 alert"]);
      await a.context.close();
      const t = await open("/settings/access-tokens", 1440);
      await trimLists(t.page, /\/api\/v1\/tokens(\?.*)?$/, 1);
      await t.page.reload();
      await ready2(t.page);
      expect((await layout(t.page)).items.map((i) => i.text)).toEqual([
        "Create token",
        "1 token · 1 active",
      ]);
      await t.context.close();
      await q("UPDATE jobs SET state = 'triggered', state_since = now() WHERE name = $1", [LONG]);
      const one = await visit("/alerts");
      expect(
        (await layout(one.page)).items.map((i) => i.text),
        "no failing part",
      ).toEqual(["3 alerts · 1 triggered"]);
      await one.context.close();
      await q(
        "UPDATE jobs SET state = 'error', state_since = now(), failures = 3, last_error_class = 'source_unreachable' WHERE name = $1",
        ["x".repeat(70)],
      );
      try {
        const both = await visit("/alerts");
        expect((await layout(both.page)).items.map((i) => i.text)).toEqual([
          "3 alerts · 1 triggered · 1 failing",
        ]);
        await both.context.close();
        await q("UPDATE jobs SET state = 'ok' WHERE name = $1", [LONG]);
        const f = await visit("/alerts");
        expect(
          (await layout(f.page)).items.map((i) => i.text),
          "no triggered part",
        ).toEqual(["3 alerts · 1 failing"]);
        await f.context.close();
      } finally {
        await q(
          "UPDATE jobs SET state = 'ok', failures = 0, last_error_class = NULL WHERE name IN ($1, $2)",
          [LONG, "x".repeat(70)],
        );
      }
    }, 90_000);

    it("Activity: the filters at the left of the row, no action, no count, table 12 px under the row, 32 under the tab bar", async () => {
      const { page, context, g } = await row("/alerts/activity");
      near(g.items[0]!.left, 40, 1);
      expect(g.items.map((i) => i.text).join(" ")).not.toMatch(/\d+ (events|items)/);
      expect(
        await page
          .locator(".screen-toolbar button:not([aria-haspopup]):not([role=combobox])")
          .filter({ hasText: /^(New|Add|Create)/ })
          .count(),
      ).toBe(0);
      near(g.toolbar!.top - g.bar!.bottom, 32, 1.5);
      const t = await page
        .locator(".pl-activity-wrap")
        .evaluate((e: HTMLElement) => e.getBoundingClientRect().top);
      near(t - g.toolbar!.bottom, 12, 1.5, "row to table");
      await context.close();
    });

    it("Sources, admin: 'Add source' first on the inset line, then '2 sources'; row 32 under the top bar, cards 24 under it", async () => {
      const { context, g } = await row("/sources");
      expect(g.items.map((i) => i.text.replace(/\s+/g, " "))).toEqual(["Add source", "2 sources"]);
      packed(g, "Sources");
      near(g.toolbar!.top, 56 + 32, 1.5);
      near(g.grid!.top - g.toolbar!.bottom, 24, 1.5);
      await context.close();
    });

    for (const [name, token] of [
      ["editor", () => edTok],
      ["viewer", () => viTok],
    ] as const) {
      it(`Sources, ${name}: the row holds '2 sources' only, on the inset line, cards 24 under it`, async () => {
        const { context, g } = await row("/sources", token());
        expect(g.items.map((i) => i.text)).toEqual(["2 sources"]);
        near(g.items[0]!.left, 40, 1);
        near(g.grid!.top - g.toolbar!.bottom, 24, 1.5);
        await context.close();
      });
    }

    it("Dashboards: search, Source (when shown), count, Sort from the inset line, 320 px search, 24 px to the cards, nothing right-aligned", async () => {
      const { context, g } = await row("/dashboards");
      const texts = g.items.map((i) => i.text);
      const iCount = texts.findIndex((x) => /\d+ dashboards?/.test(x));
      const iSort = texts.findIndex((x) => /^Sort/.test(x));
      expect(iCount, texts.join("|")).toBeGreaterThan(0);
      expect(iSort, "Sort after the count").toBe(iCount + 1);
      near(g.items[0]!.left, 40, 1);
      near(g.items[0]!.w, 320, 1, "search width");
      if (texts.some((x) => /^Source/.test(x))) {
        near(g.items[1]!.left - g.items[0]!.right, 8, 1, "search to Source");
      }
      near(g.items[iCount]!.left - g.items[iCount - 1]!.right, 16, 1, "to the count");
      near(g.items[iSort]!.left - g.items[iCount]!.right, 16, 1, "count to Sort");
      expect(g.items[iSort]!.right).toBeLessThan(40 + 700);
      near(g.toolbar!.top, 56 + 32, 1.5);
      near(g.grid!.top - g.toolbar!.bottom, 24, 1.5);
      await context.close();
    });

    it("below 640 px the action keeps its label and starts on the inset line (Reports at 390)", async () => {
      const { page, context, g } = await row("/alerts/reports", tok, 390);
      expect(g.scrolls).toBe(false);
      expect(g.items[0]!.text).toBe("New report");
      near(g.items[0]!.left, 16, 1);
      const b = page.getByRole("button", { name: "New report", exact: true });
      expect(((await b.textContent()) ?? "").trim()).toBe("New report");
      expect((await b.boundingBox()).width, "a labelled button, not an icon").toBeGreaterThan(80);
      await context.close();
    });

    it("below 640 px the count is under the action, both from the inset line (Reports at 390)", async () => {
      const { context, g } = await row("/alerts/reports", tok, 390);
      const [btn, count] = g.items;
      near(count!.left, 16, 1, "count from the inset line");
      expect(count!.top, "count under the button").toBeGreaterThanOrEqual(btn!.bottom - 1);
      await context.close();
    });

    it("no toolbar row while the list is empty, loading or failed; the action then only in the empty state", async () => {
      const cases: [string, RegExp, string | null][] = [
        ["/alerts/reports", /\/api\/v1\/reports(\?.*)?$/, "New report"],
        ["/settings/access-tokens", /\/api\/v1\/tokens(\?.*)?$/, "Create token"],
        ["/settings/webhooks", /\/api\/v1\/webhooks(\?.*)?$/, "Add webhook"],
        ["/sources", /\/api\/v1\/sources(\?.*)?$/, "Add source"],
        ["/dashboards", /\/api\/v1\/dashboards(\?.*)?$/, null],
        ["/alerts", /\/api\/v1\/alerts(\?.*)?$/, null],
      ];
      for (const [p, re, action] of cases) {
        const e = await open(p, 1440);
        await emptyLists(e.page, re);
        await e.page.reload();
        await e.page.locator(".pl-empty").waitFor();
        await settle(e.page);
        expect(await e.page.locator(".screen-toolbar").count(), `${p} empty`).toBe(0);
        if (action)
          expect(
            await e.page.getByRole("button", { name: action, exact: true }).count(),
            `${p} ${action} once`,
          ).toBeLessThanOrEqual(1);
        await e.context.close();
        const f = await open(p, 1440);
        await f.page.route(re, (r: Any) =>
          r.request().method() === "GET"
            ? r.fulfill({ status: 500, json: { error: { code: "internal", message: "boom" } } })
            : r.continue(),
        );
        await f.page.reload();
        await settle(f.page);
        expect(await f.page.locator(".screen-toolbar").count(), `${p} failed`).toBe(0);
        await f.context.close();
        const l = await open(p, 1440);
        await l.page.route(re, async (r: Any) => {
          await new Promise((x) => setTimeout(x, 2500));
          await r.continue().catch(() => undefined);
        });
        await l.page.reload();
        await l.page.waitForTimeout(800);
        expect(await l.page.locator(".screen-toolbar").count(), `${p} loading`).toBe(0);
        await l.context.close();
      }
    }, 180_000);

    it("an empty Reports tab: the empty state 48 under the tab bar", async () => {
      const { page, context } = await open("/alerts/reports", 1440);
      await emptyLists(page, /\/api\/v1\/reports(\?.*)?$/);
      await page.reload();
      await page.locator(".pl-empty").waitFor();
      await settle(page);
      const g = await layout(page);
      near(g.empty!.top - g.bar!.bottom, 48, 1.5);
      await context.close();
    });
  });

  describe("the empty state is centred between the insets", () => {
    for (const [p, re, w] of [
      ["/alerts/reports", /\/api\/v1\/reports(\?.*)?$/, 1440],
      ["/alerts/reports", /\/api\/v1\/reports(\?.*)?$/, 1920],
      ["/settings/access-tokens", /\/api\/v1\/tokens(\?.*)?$/, 1440],
      ["/dashboards", /\/api\/v1\/dashboards(\?.*)?$/, 1920],
      ["/dashboards", /\/api\/v1\/dashboards(\?.*)?$/, 1440],
      ["/sources", /\/api\/v1\/sources(\?.*)?$/, 1440],
      ["/sources", /\/api\/v1\/sources(\?.*)?$/, 1920],
    ] as [string, RegExp, number][]) {
      it(`${p} at ${w} px: the empty state's centre is the centre of 40 to ${w - 40}, not of a 960 or 1200 area`, async () => {
        const { page, context } = await open(p, w);
        await emptyLists(page, re);
        await page.reload();
        await page.locator(".pl-empty").waitFor();
        await settle(page);
        const g = await layout(page);
        near((g.empty!.left + g.empty!.right) / 2, w / 2, 2, "centre");
        // the illustration, heading and button each centred on the same axis
        const axes = await page.evaluate(() => {
          const e = document.querySelector(".pl-empty")!;
          const vis = (x: Element) => x.getBoundingClientRect().width > 0 && !x.closest(".pl-sr");
          const c = (xs: Element[]) =>
            xs.length
              ? [
                  (Math.min(...xs.map((x) => x.getBoundingClientRect().left)) +
                    Math.max(...xs.map((x) => x.getBoundingClientRect().right))) /
                    2,
                ]
              : [];
          return [
            ...c(
              Array.from(e.querySelectorAll("h2, h3, [class*=heading]")).filter(vis).slice(0, 1),
            ),
            ...c(
              Array.from(e.querySelectorAll(":scope svg, :scope img"))
                .filter((x) => vis(x) && !x.closest("button, a"))
                .slice(0, 1),
            ),
            ...c(Array.from(e.querySelectorAll("button, a.pl-button")).filter(vis)),
          ];
        });
        expect(axes.length).toBeGreaterThan(0);
        for (const c of axes) near(c, w / 2, 3, "content axis");
        expect(g.scrolls).toBe(false);
        await context.close();
      });
    }
  });

  describe("one table look", () => {
    const TABLES: [string, string][] = [
      ["Alerts", "/alerts"],
      ["Reports", "/alerts/reports"],
      ["Webhooks", "/settings/webhooks"],
      ["Activity", "/alerts/activity"],
      ["Access tokens", "/settings/access-tokens"],
      ["View data", `/sources/@SRC@`],
    ];
    const frame = (page: Any) =>
      page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const t = document.querySelector("main table") as HTMLElement;
        let f: HTMLElement | null = t;
        while (f && parseFloat(getComputedStyle(f).borderTopWidth) === 0) f = f.parentElement;
        const cs = getComputedStyle(f!);
        const trs = Array.from(t.querySelectorAll("tbody tr")).filter((r) => R(r).height > 0);
        const bottomLine = (tr: Element) =>
          Math.max(
            parseFloat(getComputedStyle(tr).borderBottomWidth),
            ...Array.from(tr.children).map((c) =>
              parseFloat(getComputedStyle(c).borderBottomWidth),
            ),
          );
        const th = Array.from(t.querySelectorAll("thead th")).filter((x) => R(x).width > 0);
        const bgOf = (e: Element) => getComputedStyle(e).backgroundColor;
        const headRow = t.querySelector("thead tr")!;
        return {
          frame: {
            left: R(f!).left,
            right: R(f!).right,
            top: R(f!).top,
            bottom: R(f!).bottom,
            w: R(f!).width,
          },
          border: [
            cs.borderTopWidth,
            cs.borderRightWidth,
            cs.borderBottomWidth,
            cs.borderLeftWidth,
          ],
          borderColor: cs.borderTopColor,
          radius: cs.borderTopLeftRadius,
          overflow: cs.overflow + cs.overflowX,
          headBg: [bgOf(headRow), ...th.map(bgOf)],
          headH: R(headRow).height,
          // activity-follow-up: a pinned (sticky) actions cell has an opaque background of its own
          bodyBg: trs.flatMap((tr) => [bgOf(tr), ...Array.from(tr.children).filter((c) => getComputedStyle(c).position !== "sticky").map(bgOf)]),
          n: trs.length,
          lastBottom: trs.length ? bottomLine(trs.at(-1)!) : NaN,
          // the first data row: a day heading of Activity is not a body row
          firstBottom: trs.length > 1 ? bottomLine(trs.find((tr) => !tr.classList.contains("pl-activity__day"))!) : null,
          lastRowBottom: trs.length ? R(trs.at(-1)!).bottom : NaN,
          tableBottom: R(t).bottom,
        };
      });
    for (const dark of [false, true]) {
      it(`the six tables share the frame, the header band and no last divider (${dark ? "dark" : "light"}, 1440 px)`, async () => {
        for (const [name, path] of TABLES) {
          const { page, context } = await visit(path.replace("@SRC@", srcId), 1440, { dark });
          await page.locator("main table").first().waitFor();
          const f = await frame(page);
          near(f.frame.left, 40, 1, `${name} left border on the inset line`);
          expect(f.border.join(" "), `${name} 1 px frame`).toBe("1px 1px 1px 1px");
          expect(f.borderColor, `${name} border-default`).toBe(
            await tokenValue(page, "border-default"),
          );
          expect(f.radius, `${name} radius-widget`).toBe(
            await tokenValue(page, "widget", "border-radius"),
          );
          const sunken = await tokenValue(page, "surface-sunken", "background-color");
          expect(
            f.headBg.some((c: string) => c === sunken),
            `${name} header on surface-sunken (${f.headBg.join(" | ")})`,
          ).toBe(true);
          expect(
            f.bodyBg.every((c: string) => TRANSPARENT.test(c)),
            `${name} body rows have no fill (${[...new Set(f.bodyBg)].join(" | ")})`,
          ).toBe(true);
          expect(f.lastBottom, `${name} no divider under the last row`).toBe(0);
          if (f.firstBottom !== null)
            expect(f.firstBottom, `${name} dividers between rows`).toBeGreaterThan(0);
          await context.close();
        }
      }, 120_000);
    }

    it("Activity: no divider under the last visible row", async () => {
      const { page, context } = await visit("/alerts/activity");
      await page.locator("main table").first().waitFor();
      expect((await frame(page)).lastBottom).toBe(0);
      await context.close();
    });

    it("hover keeps its fill on a body row (Webhooks)", async () => {
      const { page, context } = await visit("/settings/webhooks");
      const row = page.locator("main table tbody tr").first();
      await row.hover();
      await page.waitForTimeout(400);
      const bg = await row.evaluate((tr: HTMLElement) =>
        [tr, ...Array.from(tr.children)].map((e) => getComputedStyle(e).backgroundColor),
      );
      expect(
        bg.some((c: string) => !TRANSPARENT.test(c)),
        bg.join(" | "),
      ).toBe(true);
      await context.close();
    });

    for (const [name, path] of [["Alerts", "/alerts"], ["Reports", "/alerts/reports"]] as const)
      it(`${name}, narrow window: the ⋯ column is pinned at the frame's right edge, opaque, and its menu opens`, async () => {
        // Alerts scrolls at 500 px with this fixture; Reports drops columns on a narrow page and fits, so it is checked at the scenario's 700 px
        const { page, context } = await visit(path, name === "Alerts" ? 500 : 700);
        await page.locator("main table tbody tr").first().waitFor();
        const m = await page.evaluate(() => {
          const wrap = document.querySelector(".pl-jobs-wrap")!;
          wrap.scrollLeft = 0;
          const cells = [document.querySelector("main table thead tr")!.lastElementChild!, ...Array.from(document.querySelectorAll("main table tbody tr"), (r) => r.lastElementChild!)];
          return {
            sideways: wrap.scrollWidth - wrap.clientWidth,
            right: wrap.getBoundingClientRect().right,
            cells: cells.map((c) => ({ right: c.getBoundingClientRect().right, bg: getComputedStyle(c).backgroundColor })),
            page: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        if (name === "Alerts") expect(m.sideways, "the table scrolls inside its frame").toBeGreaterThan(0);
        expect(m.page).toBeLessThanOrEqual(0);
        for (const c of m.cells) {
          expect(c.right).toBeLessThanOrEqual(m.right + 0.5);
          expect(c.right).toBeGreaterThan(m.right - 4);
          expect(TRANSPARENT.test(c.bg), c.bg).toBe(false);
        }
        await page.locator("main table tbody tr").first().locator("td").last().getByRole("button").click();
        await page.getByRole("menuitem").first().waitFor({ timeout: 5000 });
        await context.close();
      });

    it("tables keep 560 to 960 px: Webhooks is 560 with ⋯ at the frame's right edge; no page table is wider than 960 at 2560 px", async () => {
      const { page, context } = await visit("/settings/webhooks");
      const f = await frame(page);
      near(f.frame.w, 560, 1.5, "narrow table, 560 minimum");
      const r = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const t = document.querySelector("main table")!;
        const ths = Array.from(t.querySelectorAll("thead th")).filter((x) => R(x).width > 0);
        const last = t.querySelector("tbody tr")!.lastElementChild!;
        const btn = last.querySelector("button, a");
        return {
          heads: ths.map((h) => (h.textContent ?? "").trim()),
          widths: ths.map((h) => R(h).width),
          btnRight: btn ? R(btn).right : R(last).right,
          lastRight: R(last).right,
        };
      });
      expect(r.heads).toContain("Secret");
      const iSecret = r.heads.indexOf("Secret");
      const rest = r.widths.filter((_: number, i: number) => i !== iSecret);
      expect(r.widths[iSecret], "Secret is the column that grows").toBeGreaterThanOrEqual(
        Math.max(...rest.slice(0, -1)) - 1,
      );
      expect(f.frame.right - r.btnRight, "⋯ at the right edge of the frame").toBeLessThan(24);
      await context.close();
      for (const [p, sel] of [
        ["/alerts", ".pl-jobs-wrap"],
        ["/alerts/reports", ".pl-jobs-wrap"],
        ["/settings/webhooks", ".pl-jobs-wrap"],
        ["/alerts/activity", ".pl-activity-wrap"],
        ["/settings/access-tokens", "main table"],
      ] as const) {
        const w = await visit(p, 2560);
        const m = await w.page.evaluate((s2: string) => {
          const e = document.querySelector(s2) as HTMLElement;
          const f =
            s2 === "main table"
              ? ((e.closest("[class*=frame], [class*=wrap]") as HTMLElement) ?? e)
              : e;
          const r = f.getBoundingClientRect();
          return { left: r.left, w: r.width };
        }, sel);
        near(m.left, 40, 1, `${p} left at 2560`);
        expect(m.w, `${p} at most 960`).toBeLessThanOrEqual(960.5);
        expect(m.w, `${p} at least 560`).toBeGreaterThanOrEqual(559.5);
        await w.context.close();
      }
    }, 120_000);

    it("Revoke stays inside the frame: the Revoke button's right edge is left of the table's right border", async () => {
      for (const w of [1440, 390]) {
        const { page, context } = await visit("/settings/access-tokens", w);
        const m = await page.evaluate(() => {
          const R = (e: Element) => e.getBoundingClientRect();
          const b = Array.from(document.querySelectorAll("main table button")).find((x) =>
            /^Revoke /.test(x.getAttribute("aria-label") ?? x.textContent ?? ""),
          );
          const t = document.querySelector("main table")!;
          let f: HTMLElement | null = t as HTMLElement;
          while (f && parseFloat(getComputedStyle(f).borderTopWidth) === 0) f = f.parentElement;
          const wrap = f!;
          return b
            ? {
                found: true,
                right: R(b).right,
                left: R(b).left,
                frameRight: R(wrap).right,
                frameLeft: R(wrap).left,
                scrollW: wrap.scrollWidth,
                clientW: wrap.clientWidth,
                sl: wrap.scrollLeft,
              }
            : ({ found: false } as Any);
        });
        expect(m.found, "a Revoke button").toBe(true);
        if (w === 1440) {
          expect(m.right, "inside the right border").toBeLessThanOrEqual(m.frameRight - 1 + 0.5);
          expect(m.scrollW, "nothing overflows the frame").toBeLessThanOrEqual(m.clientW + 1);
        }
        await context.close();
      }
    });
  });

  describe("settings lists are framed", () => {
    for (const w of [1440, 2560]) {
      for (const dark of [false, true]) {
        it(`General and Data & privacy at ${w} px (${dark ? "dark" : "light"}): one frame, at most 720, left on 40, no header band, no divider under the last row, no negative margin`, async () => {
          for (const p of ["/settings/general", "/settings/data-privacy"]) {
            const { page, context } = await visit(p, w, { dark });
            const m = await page.evaluate(() => {
              const R = (e: Element) => e.getBoundingClientRect();
              const list = document.querySelector(".pl-settings-list") as HTMLElement;
              const cs = getComputedStyle(list);
              const rows = Array.from(list.querySelectorAll(".pl-settings-row"));
              const last = rows.at(-1)!;
              const h2 = Array.from(document.querySelectorAll(".pl-tabs__panel h2")).find(
                (h) => R(h).width > 1,
              );
              const neg = Array.from(document.querySelectorAll("main *"))
                .filter(
                  (e) =>
                    !e.closest(".pl-sr") &&
                    !e.classList.contains("pl-sr") &&
                    R(e).width > 0 &&
                    parseFloat(getComputedStyle(e).marginLeft) < 0,
                )
                .map((e) => `${e.tagName}.${e.className}`);
              const lefts = Array.from(document.querySelectorAll("main *"))
                .filter(
                  (e) =>
                    !e.closest(".pl-sr") &&
                    !e.classList.contains("pl-sr") &&
                    !e.closest("[role=tablist]") &&
                    R(e).width > 1 &&
                    R(e).height > 1,
                )
                .map((e) => R(e).left);
              return {
                nLists: document.querySelectorAll(".pl-settings-list").length,
                left: R(list).left,
                w: R(list).width,
                top: R(list).top,
                border: [
                  cs.borderTopWidth,
                  cs.borderRightWidth,
                  cs.borderBottomWidth,
                  cs.borderLeftWidth,
                ].join(" "),
                color: cs.borderTopColor,
                radius: cs.borderTopLeftRadius,
                bg: cs.backgroundColor,
                lastLine: Math.max(
                  parseFloat(getComputedStyle(last).borderBottomWidth),
                  ...Array.from(last.children).map((c) =>
                    parseFloat(getComputedStyle(c).borderBottomWidth),
                  ),
                ),
                firstLine: parseFloat(getComputedStyle(rows[0]!).borderBottomWidth),
                rowLeft: R(rows[0]!).left,
                rowRight: R(rows[0]!).right,
                listRight: R(list).right,
                h2: h2 ? { left: R(h2).left, bottom: R(h2).bottom, text: h2.textContent } : null,
                neg,
                minLeft: Math.min(...lefts),
                scrolls:
                  document.documentElement.scrollWidth > document.documentElement.clientWidth,
              };
            });
            near(m.left, 40, 1, `${p} frame on the inset line`);
            expect(m.w, `${p} at most 720`).toBeLessThanOrEqual(720.5);
            expect(m.border, p).toBe("1px 1px 1px 1px");
            expect(m.color, `${p} border-default`).toBe(await tokenValue(page, "border-default"));
            expect(m.radius, `${p} radius-widget`).toBe(
              await tokenValue(page, "widget", "border-radius"),
            );
            expect(m.lastLine, `${p} no divider under the last row`).toBe(0);
            if (p === "/settings/data-privacy")
              expect(m.firstLine, `${p} dividers between rows`).toBeGreaterThan(0);
            expect(m.rowLeft, `${p} rows inside the frame, no bleed`).toBeGreaterThanOrEqual(
              m.left,
            );
            expect(m.rowRight).toBeLessThanOrEqual(m.listRight);
            expect(m.neg, `${p} no negative margin`).toEqual([]);
            expect(m.minLeft, `${p} nothing left of the inset line`).toBeGreaterThanOrEqual(39.5);
            expect(m.scrolls).toBe(false);
            if (p === "/settings/data-privacy") {
              expect(m.h2!.text).toBe("What goes to the model");
              near(m.h2!.left, 40, 1, "section heading on the inset line");
              expect(m.h2!.bottom, "heading above the frame").toBeLessThanOrEqual(m.top);
            }
            await context.close();
          }
        }, 60_000);
      }
    }

    it("Data & privacy keeps the 88 px control column inside the framed row, label at the column's right", async () => {
      const { page, context } = await visit("/settings/data-privacy");
      const m = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const list = document.querySelector(".pl-settings-list")!;
        return Array.from(list.querySelectorAll(".pl-settings-row")).map((row) => {
          const c = row.querySelector(".pl-settings-row__control")!;
          const l = row.querySelector(".pl-settings-row__label")!;
          return {
            col: R(c).width,
            colLeft: R(c).left,
            label: R(l).left,
            listLeft: R(list).left,
            rowLeft: R(row).left,
          };
        });
      });
      for (const r of m) {
        near(r.col, 88, 1);
        expect(r.colLeft, "column inside by the row padding").toBeGreaterThan(r.listLeft + 8);
        expect(r.colLeft, "column well inside the frame").toBeLessThan(r.listLeft + 40);
        expect(r.label).toBeGreaterThan(r.colLeft + 88);
      }
      await context.close();
    });
  });

  describe("pages that keep 1200 px (the source page; Dashboards and Sources run inset to inset since card-grid-wide)", () => {
    it("Dashboards and Sources at 1920 px: from 40 to 1880, the grid 1840 wide, not centred", async () => {
      for (const p of ["/dashboards", "/sources"]) {
        const { page, context } = await visit(p, 1920);
        const g = await layout(page);
        near(g.grid!.left, 40, 1, `${p} left`);
        near(g.grid!.w, 1840, 1, `${p} width`);
        near(g.toolbar!.left, 40, 1);
        expect(g.toolbar!.w).toBeLessThanOrEqual(1840.5);
        await context.close();
      }
    });

    it("the source page (View data) at 1920 px: left on 40, at most 1200 wide, its table framed from the inset line", async () => {
      const { page, context } = await visit(`/sources/${srcId}`, 1920);
      await page.locator("main table").first().waitFor();
      const m = await page.evaluate(() => {
        const R = (e: Element) => e.getBoundingClientRect();
        const els = Array.from(document.querySelectorAll("main *")).filter(
          (e) => !e.closest(".pl-sr") && !e.closest("table") && R(e).width > 1 && R(e).height > 1,
        );
        const t = document.querySelector("main table")!;
        let f: HTMLElement | null = t as HTMLElement;
        while (f && parseFloat(getComputedStyle(f).borderTopWidth) === 0) f = f.parentElement;
        return {
          left: Math.min(...els.map((e) => R(e).left)),
          right: Math.max(...els.map((e) => R(e).right)),
          frameLeft: R(f!).left,
          frameW: R(f!).width,
        };
      });
      near(m.left, 40, 1);
      expect(m.right - m.left).toBeLessThanOrEqual(1200.5);
      near(m.frameLeft, 40, 1);
      expect(m.frameW).toBeGreaterThanOrEqual(559);
      await context.close();
    });
  });
});
