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
 * Black-box browser tests of openspec/changes/table-column-widths (issue #854), written by the tester from the delta specs
 * and the issue only: page-table-widths, activity-log and alert-components. The real backend serves the built app; the
 * jobs, the webhook and the sources are real. The Activity table has its checks in tester-activity-log-ui. Widths are read from
 * the layout of the page (getBoundingClientRect); text is measured as nowrap in the page itself. Skipped without a build or a browser.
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
let src2Id = "";
let shortId = "";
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
const SCHED = "Mon, Tue, Wed, Thu, Fri, Sat at 08:30";
const ZONE = "America/Argentina/Buenos_Aires";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-table-column-widths-ui: skipped, packages/frontend/dist is not built",
    );
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-table-column-widths-ui: skipped, no browser (${String(e).split("\n")[0]})`,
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
    INSERT INTO tw860.customer_events VALUES (2, repeat('second long sample value ', 4), false), (3, repeat('third long sample value ', 4), true);
    GRANT USAGE ON SCHEMA tw860 TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA tw860 TO pa_reader;
    DROP SCHEMA IF EXISTS tw1271 CASCADE; CREATE SCHEMA tw1271; CREATE TABLE tw1271.cities (id int NOT NULL, city text);
    INSERT INTO tw1271.cities VALUES (1, 'Kyiv'), (2, 'Lviv'), (3, 'Odesa');
    GRANT USAGE ON SCHEMA tw1271 TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA tw1271 TO pa_reader;`);
  await su.end();
  const src2 = await s.api("POST", "/api/v1/sources", {
    name: "Events",
    key: "events",
    type: "postgres",
    url: SRC_URL,
    schema: "tw860",
  });
  expect(src2.status, JSON.stringify(src2.body)).toBe(201);
  src2Id = src2.body.id;
  const short = await s.api("POST", "/api/v1/sources", { name: "Cities", key: "cities", type: "postgres", url: SRC_URL, schema: "tw1271" });
  expect(short.status, JSON.stringify(short.body)).toBe(201);
  shortId = short.body.id;
  const t = await s.api("POST", "/api/v1/tokens", {
    name: "pt-admin",
    role: "admin",
    expiresInDays: 1,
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

async function open(path: string, width = 1440) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
    locale: "en-US",
    timezoneId: "UTC",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, tok);
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context };
}

type Col = {
  overflow: number;
  head: string;
  w: number;
  pad: number;
  natural: number;
  wrapped: boolean;
  ellipsis: boolean;
  h: number;
};
type Info = {
  table: { x: number; w: number; right: number };
  wrap: { x: number; w: number; right: number };
  cols: Col[];
  pageScrolls: boolean;
  wrapScrolls: boolean;
};
/** Per column of every table matching `sel` (the first `tableIndex`): the width of its header cell, its padding, the widest nowrap text of its cells, and whether a cell wraps. */
async function measure(page: Any, sel = "table", tableIndex = 0): Promise<Info> {
  // atomic: the element is resolved and measured in one step (a two-step wait + querySelectorAll raced with the tables being replaced)
  return page
    .locator(sel)
    .nth(tableIndex)
    .evaluate((table: HTMLElement) => {
      const box = (e: Element) => {
        const r = e.getBoundingClientRect();
        return { x: r.left, w: r.width, right: r.right };
      };
      const ths = (
        Array.from(table.querySelectorAll("thead th, thead td")) as HTMLElement[]
      ).filter((h) => h.innerText.trim() !== "" || h.tagName === "TH");
      const trs = Array.from(table.querySelectorAll("tr")) as HTMLElement[];
      const textWidth = (cell: HTMLElement) => {
        let l = Infinity;
        let r = -Infinity;
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent?.trim()) continue;
          const rg = document.createRange();
          rg.selectNodeContents(n);
          for (const rc of Array.from(rg.getClientRects())) {
            l = Math.min(l, rc.left);
            r = Math.max(r, rc.right);
          }
        }
        return r > l ? r - l : 0;
      };
      const all = [table, ...Array.from(table.querySelectorAll("*"))] as HTMLElement[];
      const saved = all.map((e) => [
        e.style.getPropertyValue("white-space"),
        e.style.getPropertyPriority("white-space"),
      ]);
      const cols = ths.map((h, i) => {
        const cs = getComputedStyle(h);
        const cells = trs.map((tr) => tr.children[i] as HTMLElement).filter(Boolean);
        // wrapped: a cell whose text spans more than one line (its client rects have two tops)
        let wrapped = false;
        let ellipsis = false;
        let hh = 0;
        let overflow = 0;
        for (const c of cells) {
          const tops = new Set<number>();
          const walker = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const rg = document.createRange();
            rg.selectNodeContents(n);
            for (const rc of Array.from(rg.getClientRects())) tops.add(Math.round(rc.top));
          }
          const secondary = c.querySelectorAll(".pl-jobs__primary, .pl-jobs__secondary").length;
          if (tops.size > Math.max(1, secondary)) wrapped = true;
          for (const e of [c, ...Array.from(c.querySelectorAll("*"))] as HTMLElement[])
            if (getComputedStyle(e).textOverflow === "ellipsis") ellipsis = true;
          overflow = Math.max(overflow, c.scrollWidth - c.clientWidth);
          if (c.tagName === "TD") hh = Math.max(hh, c.getBoundingClientRect().height);
        }
        return {
          overflow,
          head: h.innerText.trim(),
          w: h.getBoundingClientRect().width,
          pad: parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight),
          natural: 0,
          wrapped,
          ellipsis,
          h: hh,
        };
      });
      for (const e of all) e.style.setProperty("white-space", "nowrap", "important");
      cols.forEach((c, i) => {
        c.natural = Math.max(
          ...trs.map((tr) => (tr.children[i] ? textWidth(tr.children[i] as HTMLElement) : 0)),
        );
      });
      all.forEach((e, i) =>
        saved[i]![0]
          ? e.style.setProperty("white-space", saved[i]![0]!, saved[i]![1]!)
          : e.style.removeProperty("white-space"),
      );
      const wrapEl = (table.closest(".table-wrap, .pl-jobs-wrap") ??
        table.parentElement) as HTMLElement;
      return {
        table: box(table),
        wrap: box(wrapEl),
        cols,
        pageScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        wrapScrolls: wrapEl.scrollWidth > wrapEl.clientWidth,
      };
    });
}
// page-table-widths: Column and Hide from model of View data are at least 160 and 128 px
const VIEW_DATA_MIN: Record<string, number | undefined> = { Column: 160, "Hide from model": 128 };
const fits = (c: Col, max = 281) => {
  // text columns: no text runs out of its cell (overflow), at most 280 px, and not wider than the content plus padding
  expect.soft(c.overflow, `${c.head}: no text runs out of its cell`).toBeLessThanOrEqual(0);
  expect.soft(c.w, `${c.head}: at most 280`).toBeLessThanOrEqual(max);
  if (c.natural + c.pad <= 280)
    expect
      .soft(c.w, `${c.head}: not wider than its content (${c.natural})`)
      .toBeLessThanOrEqual(Math.max(VIEW_DATA_MIN[c.head] ?? 72, (c.natural + c.pad) * 1.25 + 8));
  const min = VIEW_DATA_MIN[c.head];
  if (min) expect.soft(c.w, `${c.head}: at least ${min}`).toBeGreaterThanOrEqual(min - 1);
};
const TEXT = new Set([
  "Alert",
  "Report",
  "Condition",
  "Last value",
  "Checks",
  "Schedule",
  "Last sent",
  "Next",
  "Destination",
  "Used by",
  "Secret",
]);

describe("Table column widths (page-table-widths)", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("Alerts, Reports and Webhooks", () => {
    it("Alerts: columns fit their content, the name is at most 280 px and wraps whole, the table does not stretch and starts on the inset line (page-layout-inset)", async () => {
      const { page, context } = await open("/alerts");
      await page.getByRole("link", { name: "Daily ops" }).waitFor();
      const m = await measure(page);
      for (const c of m.cols.filter((c) => TEXT.has(c.head)))
        fits(c, c.head === "Alert" ? Infinity : 281); // an unbroken 70-character name widens its column (design.md), it must not overlap
      const name = m.cols.find((c) => c.head === "Alert")!;
      expect(name.natural, "the 76-character name is wider than the maximum").toBeGreaterThan(280);
      expect(name.w, "the name column is 280 px").toBeGreaterThanOrEqual(279);
      // the widest unbroken word of the column, measured in the cell's own font: glyph widths differ by renderer
      // (headless Chromium on Linux rounds each advance to a whole pixel), so the bound is measured, not a fixed number
      const word = await page.evaluate(() => {
        const table = document.querySelector("table")!;
        const i = [...table.querySelectorAll("thead th")].findIndex((th) => th.textContent?.trim() === "Alert");
        let max = 0;
        for (const tr of table.querySelectorAll("tbody tr")) {
          const td = tr.children[i] as HTMLElement | undefined;
          if (!td) continue;
          const probe = document.createElement("span");
          probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${getComputedStyle(td).font}`;
          document.body.append(probe);
          for (const w of (td.textContent ?? "").split(/\s+/)) {
            probe.textContent = w;
            max = Math.max(max, probe.getBoundingClientRect().width);
          }
          probe.remove();
        }
        return max;
      });
      expect
        .soft(
          name.w,
          "the wrapping name does not make it wider than the unbroken 70-char name and the padding",
        )
        .toBeLessThanOrEqual(Math.max(280, word + name.pad) + 1);
      expect(name.wrapped, "the long name wraps").toBe(true);
      expect(
        m.cols.some((c) => c.ellipsis),
        "no ellipsis",
      ).toBe(false);
      // list-page-layout-2 ("Table width", "One table look"): the frame starts on the 40 px inset line (the table inside it by the 1 px border),
      // the table is at least 560 and at most 960 px wide, and the tab bar is the full width of the page (no longer the table's block)
      const block = await page.evaluate(() => {
        const r = (document.querySelector(".pl-tabs") as HTMLElement).getBoundingClientRect();
        return { x: r.left, w: r.width, right: r.right };
      });
      expect(
        Math.abs(m.table.x - 40),
        "starts on the inset line (inside the 1 px frame)",
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(block.x - 40),
        "the tab container starts on the inset line",
      ).toBeLessThanOrEqual(1);
      expect(m.table.w, "does not stretch to the content area").toBeLessThanOrEqual(960 + 2);
      expect(m.table.w, "at least 560").toBeGreaterThanOrEqual(560 - 2);
      expect(
        Math.abs(block.right - (1440 - 40)),
        "the tab container runs to the right inset",
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(
          m.table.right -
            (m.table.x +
              m.cols.reduce((a, c) => a + c.w, 0) +
              (m.table.w - m.cols.reduce((a, c) => a + c.w, 0))),
        ),
        "ends at its last column",
      ).toBeLessThanOrEqual(1);
      // the whole name is in the page, wrapped, and its row grew
      const link = page.getByRole("link", { name: LONG });
      expect(await link.count()).toBe(1);
      const rowH = await link.evaluate(
        (e: HTMLElement) => (e.closest("tr") as HTMLElement).getBoundingClientRect().height,
      );
      expect(rowH, "the row grows with its wrapped lines").toBeGreaterThan(56);
      const short = await page
        .getByRole("link", { name: "Daily ops" })
        .evaluate(
          (e: HTMLElement) => (e.closest("tr") as HTMLElement).getBoundingClientRect().height,
        );
      expect(short, "a row of short text is 56 px").toBeGreaterThanOrEqual(56);
      expect(short).toBeLessThan(rowH);
      await context.close();
    }, 60_000);

    it("Alerts: the header counts: Last value is as wide as its label", async () => {
      const { page, context } = await open("/alerts");
      await page.getByRole("link", { name: "Daily ops" }).waitFor();
      const m = await measure(page);
      const lv = m.cols.find((c) => c.head === "Last value")!;
      const label = await page
        .getByRole("columnheader", { name: "Last value" })
        .evaluate((e: HTMLElement) => {
          const r = document.createRange();
          r.selectNodeContents(e);
          return r.getBoundingClientRect().width;
        });
      expect(lv.w).toBeGreaterThanOrEqual(label + lv.pad - 2);
      await context.close();
    }, 60_000);

    it("Reports: Daily ops sits next to its Schedule, the Schedule fits on one line with the time zone under it, and the table ends at its last column", async () => {
      const { page, context } = await open("/alerts/reports");
      await page.getByRole("button", { name: "Daily ops", exact: true }).waitFor();
      const m = await measure(page);
      for (const c of m.cols.filter((c) => TEXT.has(c.head))) fits(c);
      const sch = m.cols.find((c) => c.head === "Schedule")!;
      expect(sch.natural, "the time zone and the schedule fit in 280 px").toBeLessThan(280);
      expect(sch.w).toBeGreaterThanOrEqual(sch.natural + sch.pad - 3);
      const gap = await page.evaluate(() => {
        const n = (Array.from(document.querySelectorAll("button, a")) as HTMLElement[]).find(
          (e) => e.textContent?.trim() === "Daily ops",
        )!;
        const cell = n.closest("td") as HTMLElement;
        const next = cell.nextElementSibling as HTMLElement;
        const rg = document.createRange();
        rg.selectNodeContents(n);
        const text = rg.getBoundingClientRect();
        return {
          toSchedule: next.getBoundingClientRect().left - text.right,
          lines: new Set(
            Array.from(next.querySelectorAll(".pl-jobs__primary")).map((e) =>
              Math.round(e.getBoundingClientRect().height),
            ),
          ).size,
        };
      });
      expect(gap.toSchedule, "Daily ops is next to its Schedule, not 500 px from it").toBeLessThan(
        120,
      );
      const first = await page
        .getByText(SCHED, { exact: true })
        .evaluate((e: HTMLElement) => e.getClientRects().length);
      expect(first, "the schedule is on one line").toBe(1);
      // list-page-layout-2 "Table width": natural width, between 560 and 960 px (never stretched to the content area)
      expect(m.table.w, "natural width, 560..960").toBeGreaterThanOrEqual(556);
      expect(m.table.w, "natural width, 560..960").toBeLessThanOrEqual(962);
      expect(Math.abs(m.table.x - m.wrap.x)).toBeLessThanOrEqual(1);
      expect(m.cols.some((c) => c.ellipsis)).toBe(false);
      await context.close();
    }, 60_000);

    it("Webhooks: the Destination column is as wide as the longer of the name and the host line, and the table does not stretch", async () => {
      const { page, context } = await open("/settings/webhooks");
      await page.getByRole("table", { name: "Webhooks" }).waitFor();
      const m = await measure(page);
      const d = m.cols.find((c) => c.head === "Destination")!;
      expect(
        d.natural,
        "the host line (localhost:port) is longer than the name Ops",
      ).toBeGreaterThan(60);
      fits(d);
      // list-page-layout-2 "Table width": a table narrower than 560 px gives the spare width to the column before the last action column (Secret)
      for (const c of m.cols.filter((c) => TEXT.has(c.head) && c.head !== "Secret")) fits(c);
      const sec = m.cols.find((c) => c.head === "Secret")!;
      expect(sec.w, "Secret keeps at least its content").toBeGreaterThanOrEqual(
        sec.natural + sec.pad - 3,
      );
      expect(m.table.w, "560 minimum, 960 maximum").toBeGreaterThanOrEqual(556);
      expect(m.table.w).toBeLessThanOrEqual(962);
      expect(Math.abs(m.table.x - m.wrap.x)).toBeLessThanOrEqual(1);
      await context.close();
    }, 60_000);

    it("a wide window gives no column the spare width: Alerts, Reports and Webhooks are the same width at 1440 and 1900 px", async () => {
      for (const p of ["/alerts", "/alerts/reports", "/settings/webhooks"]) {
        const a = await open(p, 1440);
        await a.page.getByRole("table").first().waitFor();
        const w1 = await measure(a.page);
        await a.page.setViewportSize({ width: 1900, height: 900 });
        await a.page.waitForTimeout(300);
        const w2 = await measure(a.page);
        expect(Math.abs(w2.table.w - w1.table.w), p).toBeLessThanOrEqual(1);
        expect(
          w2.cols.map((c) => Math.round(c.w)),
          p,
        ).toEqual(w1.cols.map((c) => Math.round(c.w)));
        await a.context.close();
      }
    }, 90_000);

    it("a narrow jobs table: at 800 px Checks and Sends to are hidden, and the page does not scroll", async () => {
      const { page, context } = await open("/alerts", 800);
      await page.getByRole("link", { name: "Daily ops" }).waitFor();
      const heads = (await page.getByRole("columnheader").allTextContents()).map((t: string) =>
        t.trim(),
      );
      expect(heads).not.toContain("Checks");
      expect(heads).not.toContain("Sends to");
      expect((await measure(page)).pageScrolls).toBe(false);
      await context.close();
    }, 60_000);
  });

  describe("View data", () => {
    const view = async (id: string, width = 1440, samples = false) => {
      const o = await open(`/sources/${id}`, width);
      await o.page.getByRole("heading", { level: 2 }).first().waitFor();
      if (samples) {
        await o.page.getByRole("switch", { name: "Show sample values" }).click();
        await o.page.getByRole("columnheader", { name: "Sample values" }).first().waitFor();
      }
      return o;
    };
    it("toggling 'Show sample values' keeps the tables mounted (no swap to Loading...)", async () => {
      await api("PUT", "/settings", {
        includeSamples: true,
        redactColumns: [],
        categoryValues: true,
      });
      const { page, context } = await view(src2Id);
      await page
        .locator("table")
        .first()
        .evaluate(
          (t: HTMLElement) => ((window as unknown as { __first?: HTMLElement }).__first = t),
        );
      await page.getByRole("switch", { name: "Show sample values" }).click();
      await page.getByRole("columnheader", { name: "Sample values" }).first().waitFor();
      await page.waitForTimeout(800);
      const same = await page.evaluate(
        () =>
          (window as unknown as { __first?: HTMLElement }).__first ===
          document.querySelector("table"),
      );
      await api("PUT", "/settings", {
        includeSamples: false,
        redactColumns: [],
        categoryValues: true,
      });
      await context.close();
      expect(same, "the first table is the same element after the toggle").toBe(true);
    }, 60_000);

    it("samples off: three columns, as wide as their content, the table is not stretched and sits at the content's left edge", async () => {
      const { page, context } = await view(srcId);
      const m = await measure(page);
      expect(m.cols.map((c) => c.head)).toEqual(["Column", "Hide from model", "Type"]);
      // list-page-layout-2 "Table width": View data's table gets the 560 minimum; the spare width goes to the last column (Type)
      for (const c of m.cols.slice(0, 2)) fits(c);
      expect(m.cols[2]!.w, "Type keeps at least its content").toBeGreaterThanOrEqual(
        m.cols[2]!.natural + m.cols[2]!.pad - 3,
      );
      expect(m.table.w, "at least 560 (inside the 1 px frame)").toBeGreaterThanOrEqual(556);
      expect(m.table.w, "not 1200 px").toBeLessThanOrEqual(962);
      expect(Math.abs(m.table.x - m.wrap.x), "at the left edge").toBeLessThanOrEqual(1);
      const h2 = await page
        .getByRole("heading", { level: 2 })
        .first()
        .evaluate((e: HTMLElement) => e.getBoundingClientRect().left);
      expect(Math.abs(m.table.x - h2), "left edge of the heading").toBeLessThanOrEqual(1);
      await context.close();
    }, 60_000);

    // chat-waiting-and-page-polish (#1271 point 7): no fill column; Sample values is as wide as its longest value, at most the page
    const samplesSettings = (on: boolean) =>
      api("PUT", "/settings", { includeSamples: on, redactColumns: [], categoryValues: true });
    const HEADS = ["Column", "Hide from model", "Type", "Sample values"];

    it("short samples: every column as wide as its content, the table narrower than the page and at the left edge, no wider in a wider window", async () => {
      await samplesSettings(true);
      try {
        const { page, context } = await view(shortId, 1900, true);
        const m = await measure(page);
        expect(m.cols.map((c) => c.head)).toEqual(HEADS);
        for (const c of m.cols.slice(0, 2)) fits(c);
        // the 560 px minimum gives its spare width to the last column
        expect(m.table.w, "at least 560").toBeGreaterThanOrEqual(556);
        expect(m.table.w, "not stretched to the 1200 px page").toBeLessThan(900);
        expect(m.cols[3]!.w).toBeGreaterThanOrEqual(m.cols[3]!.natural + m.cols[3]!.pad - 3);
        expect(Math.abs(m.table.x - m.wrap.x), "at the left edge").toBeLessThanOrEqual(1);
        await context.close();
      } finally {
        await samplesSettings(false);
      }
    }, 90_000);

    it("long samples: no 280 px cap; at page width only Sample values gives way, on one line with an ellipsis; very narrow, the frame scrolls and samples keep 120 px", async () => {
      await samplesSettings(true);
      try {
        const { page, context } = await view(src2Id, 1900, true);
        const wide = await measure(page, "table", 0);
        expect(wide.cols.map((c) => c.head)).toEqual(HEADS);
        expect(wide.cols[3]!.w, "no 280 px cap").toBeGreaterThan(300);
        expect(wide.table.w, "at most the page (1200)").toBeLessThanOrEqual(1202);
        await page.setViewportSize({ width: 1100, height: 900 });
        await page.waitForTimeout(400);
        const m = await measure(page, "table", 0);
        expect(m.pageScrolls).toBe(false);
        expect(Math.abs(m.table.w - m.wrap.w), "as wide as the page").toBeLessThanOrEqual(2);
        // one line: the pieces of a sample list differ by a px in their tops (two fonts), a second line by its line height
        const cells = await page.locator(".page-table").first().locator("td.pl-colrow__samples").evaluateAll((els: HTMLElement[]) => els.map((e) => { const r = document.createRange(); r.selectNodeContents(e); const tops = Array.from(r.getClientRects()).map((x) => x.top); return { spread: Math.max(...tops) - Math.min(...tops), title: e.title, text: e.textContent! }; }));
        expect(cells.length).toBeGreaterThan(0);
        expect(cells.filter((c: Any) => c.spread > 8), "one line").toEqual([]);
        expect(cells.filter((c: Any) => c.title !== c.text), "the whole text in the tooltip").toEqual([]);
        expect(m.cols[3]!.ellipsis).toBe(true);
        for (const k of [0, 1, 2])
          expect(Math.abs(m.cols[k]!.w - wide.cols[k]!.w), `${m.cols[k]!.head} does not give way`).toBeLessThanOrEqual(1);
        await page.setViewportSize({ width: 420, height: 900 });
        await page.waitForTimeout(400);
        const n = await measure(page, "table", 0);
        expect(n.cols[3]!.w, "samples keep 120 px").toBeGreaterThanOrEqual(119);
        expect(n.wrapScrolls, "the table scrolls inside its frame").toBe(true);
        expect(n.pageScrolls).toBe(false);
        await context.close();
      } finally {
        await samplesSettings(false);
      }
    }, 90_000);

    it("the tables of one source share column widths, from the longest value over all of them, with samples off and on", async () => {
      for (const samples of [false, true]) {
        if (samples)
          await api("PUT", "/settings", {
            includeSamples: true,
            redactColumns: [],
            categoryValues: true,
          });
        const { page, context } = await view(src2Id, 1900, samples);
        const a = await measure(page, "table", 0);
        const b = await measure(page, "table", 1);
        const label = `samples ${samples}`;
        expect(
          a.cols.map((c) => Math.round(c.w)),
          `${label}: same widths`,
        ).toEqual(b.cols.map((c) => Math.round(c.w)));
        // the Column column is the one for the longer name (58 characters, past 280 px so 280)
        expect(
          a.cols[0]!.w,
          `${label}: Column is as wide as the longer table needs`,
        ).toBeGreaterThanOrEqual(279);
        expect(Math.abs(a.cols[1]!.w - b.cols[1]!.w)).toBeLessThanOrEqual(1);
        expect(Math.abs(a.table.x - b.table.x)).toBeLessThanOrEqual(1);
        await context.close();
        if (samples)
          await api("PUT", "/settings", {
            includeSamples: false,
            redactColumns: [],
            categoryValues: true,
          });
      }
    }, 90_000);

    it("a snake_case name wraps only after an underscore: no mid-word break, no ellipsis, the text whole; a name that fits is on one line", async () => {
      const { page, context } = await view(src2Id, 1440);
      const lines = await page.evaluate((name: string) => {
        const cell = (Array.from(document.querySelectorAll("td")) as HTMLElement[]).find(
          (c) => c.textContent?.replace(/\u200b/g, "") === name,
        )!;
        const out: string[] = [];
        let cur = "";
        let top = -1;
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const t = n.textContent!;
          for (let i = 0; i < t.length; i++) {
            const rg = document.createRange();
            rg.setStart(n, i);
            rg.setEnd(n, i + 1);
            const rc = rg.getClientRects()[0];
            if (!rc) continue;
            if (top >= 0 && Math.abs(rc.top - top) > 4) {
              out.push(cur);
              cur = "";
            }
            top = rc.top;
            cur += t[i];
          }
        }
        out.push(cur);
        const cs = getComputedStyle(cell);
        return { out, ellipsis: cs.textOverflow === "ellipsis" };
      }, LONGCOL);
      expect.soft(lines.out.length, "wrapped").toBeGreaterThan(1);
      expect(lines.out.join("").replace(/\u200b/g, ""), "whole").toBe(LONGCOL);
      for (const l of lines.out.slice(0, -1))
        expect(l.replace(/\u200b/g, "").endsWith("_"), `a line ends after _: ${l}`).toBe(true);
      expect(lines.ellipsis).toBe(false);
      const overflow = await page.evaluate((name: string) => {
        const c = (Array.from(document.querySelectorAll("td")) as HTMLElement[]).find(
          (c) => c.textContent === name,
        )!;
        return c.scrollWidth - c.clientWidth;
      }, LONGCOL);
      expect.soft(overflow, "the name stays inside its cell").toBeLessThanOrEqual(0);
      const id = await page.evaluate(() => {
        const c = (Array.from(document.querySelectorAll("td")) as HTMLElement[]).find(
          (c) => c.textContent === "id",
        )!;
        return new Set(
          Array.from(
            (() => {
              const r = document.createRange();
              r.selectNodeContents(c);
              return r.getClientRects();
            })(),
          ).map((x) => Math.round(x.top)),
        ).size;
      });
      expect(id, "id is on one line").toBe(1);
      await context.close();
    }, 60_000);

    it("a narrow window keeps the horizontal scroll inside the table's container and the page does not scroll", async () => {
      const { page, context } = await view(src2Id, 375);
      const m = await measure(page);
      expect(m.wrapScrolls, "the container scrolls").toBe(true);
      expect(m.pageScrolls, "the page does not").toBe(false);
      await context.close();
    }, 60_000);
  });

  describe("The widget DataTable follows the page rule (canvas-table-windowing, #1204)", () => {
    it("a wide card: each column is as wide as its content within 72..280 px and the table does not fill the card", async () => {
      const { page, context } = await open(`/dashboards/${wdash}`);
      await page.getByRole("cell").first().waitFor({ timeout: 20_000 });
      await page.waitForTimeout(600);
      const r = await page.evaluate(() => {
        const t = document.querySelector("table") as HTMLElement;
        const ths = Array.from(t.querySelectorAll("th")) as HTMLElement[];
        const card = t.closest('[role="region"]') as HTMLElement;
        const longest = (k: number) => Math.max(...Array.from(t.querySelectorAll(`tbody tr:not([aria-hidden]) td:nth-child(${k + 1})`)).map((c) => (c.textContent ?? "").trim().length));
        return {
          table: t.getBoundingClientRect().width,
          card: card.clientWidth,
          widths: ths.map((h) => h.getBoundingClientRect().width),
          heads: ths.map((h) => (h.textContent ?? "").trim().length),
          values: ths.map((_, k) => longest(k)),
        };
      });
      r.widths.forEach((w: number, k: number) => {
        const want = Math.min(280, Math.max(72, Math.max(7 * r.heads[k]! + 20, 7 * r.values[k]!) + 16));
        expect(Math.abs(w - want), `column ${k}: ${w} px, content wants ${want}`).toBeLessThanOrEqual(4);
      });
      expect(r.table, "does not fill the card").toBeLessThan(r.card - 100);
      await context.close();
    }, 60_000);
  });
});
