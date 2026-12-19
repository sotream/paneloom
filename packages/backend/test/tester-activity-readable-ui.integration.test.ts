import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of activity-readable (#910), written by the tester from openspec/changes/activity-readable only
 * (activity-log, app-navigation, page-table-widths, audit-log). The real backend serves the built app; the audit log is seeded
 * through the store's table (no billed model call). Viewer time zone UTC. Skipped without a build or a browser.
 *
 * Assumed (the spec leaves them open):
 * - Table geometry: header cells are `th`, a data row is a `tr` with at least 6 cells, a day row is a `tr` with one cell whose text is
 *   Today / Yesterday / a date; the chevron is the only button with aria-expanded in a row; its `aria-controls` names the details.
 * - "Event is 400 px": the border box or the content box of the Event header cell is 400 px (either is accepted).
 * - "The line under the tabs": the tablist or its nearest ancestor with a bottom border; "the block" is that same element.
 * - "Text line 40 px from the window's left edge": the left of the first text of the Time cell at 1440 px.
 * - Tooltips are shown on focus or hover and have role=tooltip.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let AxeBuilder: Any;
let s: Service;
let ready = false;
let shopId = "";
let T = "";
let srcId = "";
const tok: Record<string, string> = {};
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard") as Any;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-activity-readable-ui: skipped, packages/frontend/dist is not built",
    );
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-activity-readable-ui: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  s = await startService({
    STATIC_DIR: dist,
    SMTP_HOST: "localhost",
    SMTP_PORT: "9",
    SMTP_TLS: "none",
    SMTP_FROM: "alerts@example.test",
    SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: "localhost:9",
    RATE_LIMIT_JOB_ACTIONS: "0",
    SCHEDULER_ENABLED: "false",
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
  const d = await s.api("POST", "/api/v1/dashboards", {
    sourceId: srcId,
    dashboard: { ...D, title: "Shop sales" },
  });
  expect(d.status).toBe(201);
  shopId = d.body.id;
  for (const role of ["viewer", "editor", "admin"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `ar-${role}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[role] = t.body.token;
  }
  const g = await s.api("POST", "/api/v1/tokens", {
    name: "Grafana sync",
    role: "viewer",
    expiresInDays: 1,
  });
  expect(g.status).toBe(201);
  T = g.body.token;
  // one row in each table of Monitoring and Settings that has one
  const hook = await s.api("POST", "/api/v1/webhooks", {
    name: "Ops channel",
    url: "https://localhost:9/h",
  });
  expect(hook.status, JSON.stringify(hook.body)).toBe(201);
  const a = await s.api("POST", "/api/v1/alerts", {
    name: "Leads low",
    dashboardId: shopId,
    widgetId: KPI.id,
    condition: { operator: "lt", threshold: 1_000_000 },
    schedule: { everyMinutes: 15 },
    recipients: ["ops@example.test"],
  });
  expect(a.status, JSON.stringify(a.body)).toBe(201);
  const r = await s.api("POST", "/api/v1/reports", {
    name: "Weekly",
    dashboardId: shopId,
    schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
    timezone: "Europe/Kyiv",
    recipients: ["ops@example.test"],
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Row = {
  at: string;
  kind: string;
  status?: string;
  ms?: number;
  dash?: string | null;
  widget?: string;
  text?: string;
  sql?: string;
  params?: unknown[];
  model?: string;
  prompts?: string[];
  trace?: string;
  actor?: [string, string, string] | null;
};
const at = (days: number, hm: string) =>
  `(date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '${days} days' + interval '${hm.split(":")[0]} hours ${hm.split(":")[1]} minutes')`;
async function seed(rows: Row[]) {
  await withClient(async (c) => {
    await c.query("DELETE FROM audit");
    for (const r of rows)
      await c.query(
        `INSERT INTO audit (at, kind, status, duration_ms, dashboard_id, widget_id, text, sql, params, model, prompt_ids, trace_id, actor_kind, actor_label, actor_id)
         VALUES (${r.at}, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          r.kind,
          r.status ?? "ok",
          r.ms ?? 0,
          r.dash === undefined ? shopId : r.dash,
          r.widget ?? null,
          r.text ?? null,
          r.sql ?? null,
          r.params ? JSON.stringify(r.params) : null,
          r.model ?? null,
          r.prompts ? JSON.stringify(r.prompts) : null,
          r.trace ?? null,
          r.actor?.[0] ?? null,
          r.actor?.[1] ?? null,
          r.actor?.[2] ?? null,
        ],
      );
  });
}
const user = (label: string): [string, string, string] => ["user", label, "ACTOR-ID-CANARY"];
const LONG =
  "Replaced the file of Shop orders with a longer file that adds a column and changes a type, and so touches a number of widgets on three different dashboards at once";
const SQL = `SELECT count(*) FROM crm.leads WHERE stage = $1 AND created >= $2`;
const MIXED: Row[] = [
  {
    at: at(0, "09:12"),
    kind: "run",
    ms: 340,
    widget: "leads-total",
    sql: SQL,
    params: ["month", "2026-02-01", 5, true, null, { a: 1 }, "O'Neil"],
    trace: "trace-xyz-1",
    actor: ["token", "Grafana sync", "ACTOR-ID-CANARY"],
  },
  {
    at: at(0, "09:00"),
    kind: "generate",
    ms: 6200,
    dash: null,
    model: "model-x",
    prompts: ["gen.v1"],
    actor: user("Ariel"),
  },
  { at: at(0, "08:50"), kind: "run", text: LONG, actor: user("Ariel") },
  {
    at: at(0, "08:40"),
    kind: "access",
    dash: null,
    text: "Shared with Bo",
    actor: ["static", "static token", "ACTOR-ID-CANARY"],
  },
  {
    at: at(0, "08:30"),
    kind: "run",
    widget: "gone-widget",
    sql: "SELECT 1",
    params: [],
    actor: user("Ariel"),
  },
  { at: at(1, "12:00"), kind: "edit", text: "Moved a widget", actor: user("Ariel") },
  {
    at: at(1, "11:00"),
    kind: "edit",
    text: "Moved another widget",
    actor: ["static", "Server token", "ACTOR-ID-CANARY"],
  },
  {
    at: at(10, "10:00"),
    kind: "replace",
    text: "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)",
    actor: user("Ariel"),
  },
];

async function open(
  role: string,
  o: { dark?: boolean; hash?: string; width?: number; token?: string } = {},
) {
  const context = await browser.newContext({
    viewport: { width: o.width ?? 1440, height: 900 },
    colorScheme: o.dark ? "dark" : "light",
    reducedMotion: "reduce",
    timezoneId: "UTC",
    locale: "en-US",
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, o.token ?? tok[role]);
  await page.goto(`http://127.0.0.1:${s.port}/${o.hash ?? "#/settings/activity"}`);
  return { page, context };
}
const norm = (t: string) => t.replace(/\s+/g, " ").trim();
const rowOf = (page: Any, text: string) => page.getByRole("row").filter({ hasText: text }).first();
const chev = (page: Any, text: string) => rowOf(page, text).locator("button[aria-expanded]");
const waitList = (page: Any) => page.getByRole("row").nth(1).waitFor({ timeout: 15_000 });
const expanded = (page: Any, text: string) => chev(page, text).getAttribute("aria-expanded");
const AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const opened = async (role = "admin", o: Parameters<typeof open>[1] = {}) => {
  const x = await open(role, o);
  await waitList(x.page);
  return x;
};

/** In-page helpers, injected as a string so every evaluate can use them. */
const H = `
  window.__t = (el) => { // rect of the first line of text of an element
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent || '').trim() ? 1 : 3 });
    const n = w.nextNode(); if (!n) return null;
    const r = document.createRange(); r.selectNodeContents(n);
    const rs = r.getClientRects(); return rs[0] || r.getBoundingClientRect();
  };
  window.__bg = (el) => getComputedStyle(el).backgroundColor;
  window.__clear = (c) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent';
`;
const withH = async (page: Any) => page.evaluate(H);

describe("Activity: widths and the block", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  for (const width of [1440, 1920])
    it(`${width} px: Event is 400 px; the table is 560 to 960 px wide from the inset line, and the line under the tabs runs inset to inset (list-page-layout-2)`, async () => {
      await seed(MIXED);
      const { page, context } = await opened("admin", { width });
      await withH(page);
      const m = await page.evaluate(() => {
        const W = window as Any;
        const table = document.querySelector("table")!.getBoundingClientRect();
        const ths = [...document.querySelectorAll("table th")] as HTMLElement[];
        const ev = ths.find((h) => (h.textContent ?? "").trim() === "Event")!;
        const cs = getComputedStyle(ev);
        const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
        const tl = document.querySelector("[role=tablist]") as HTMLElement;
        let line: HTMLElement = tl;
        for (let e: HTMLElement | null = tl; e; e = e.parentElement)
          if (parseFloat(getComputedStyle(e).borderBottomWidth) > 0) {
            line = e;
            break;
          }
        const l = line.getBoundingClientRect();
        const time = W.__t(document.querySelector("table tbody tr td, table tr:nth-child(2) td")!);
        const tds = [...document.querySelectorAll("table tr")].filter(
          (r) => r.children.length >= 6,
        );
        const timeText = W.__t(tds[0]!.children[0] as HTMLElement);
        return {
          table: { l: table.left, w: table.width },
          ev: ev.getBoundingClientRect().width,
          evPad: pad,
          line: { l: l.left, w: l.width },
          text: timeText?.left ?? time?.left,
          ellipsis: tds.some((r) =>
            [...r.children].some((c) => getComputedStyle(c).textOverflow === "ellipsis"),
          ),
        };
      });
      expect(
        [m.ev, m.ev - m.evPad].some((w) => Math.abs(w - 400) <= 1),
        `Event ${m.ev} (padding ${m.evPad})`,
      ).toBe(true);
      expect(m.table.w, "the table is as wide as its columns, not the content area").toBeLessThan(
        width - 80 - 1,
      );
      expect(m.table.w, "at least 560, at most 960 (Table width)").toBeGreaterThanOrEqual(560 - 1);
      expect(m.table.w).toBeLessThanOrEqual(960 + 1);
      expect(Math.abs(m.line.l - 40), "the line starts on the inset line").toBeLessThanOrEqual(1.5);
      expect(
        Math.abs(m.line.l + m.line.w - (width - 40)),
        `the line ends on the right inset (${width - 40})`,
      ).toBeLessThanOrEqual(1.5);
      expect(
        Math.abs(m.table.l - 40),
        "the frame's left edge is on the inset line",
      ).toBeLessThanOrEqual(2);
      expect(m.text, "the text is inside the frame by the cell padding").toBeGreaterThan(40 + 4);
      expect(m.text).toBeLessThanOrEqual(40 + 32);
      expect(m.ellipsis).toBe(false);
      await context.close();
    });

  it("the tab bar has no action on this tab, and the toolbar row has filters at its left and nothing at its right", async () => {
    await seed(MIXED);
    const { page, context } = await opened();
    const bar = page.getByRole("tablist").first();
    const actions = await bar.evaluate((tl: HTMLElement) =>
      [...(tl.parentElement ?? tl).querySelectorAll("button")]
        .filter((b) => b.getAttribute("role") !== "tab" && !tl.contains(b))
        .map((b) => (b.textContent ?? "").trim()),
    );
    expect(actions).toEqual([]);
    await context.close();
  });

  it("longer text wraps in the 400 px column, no ellipsis, the row grows; every cell still fits its content", async () => {
    await seed(MIXED);
    const { page, context } = await opened();
    const long = rowOf(page, "Replaced the file of Shop orders with a longer");
    const r = await long.evaluate((tr: HTMLElement) => {
      const ev = tr.children[1] as HTMLElement;
      const lines = (ev.querySelectorAll("*").length ? [...ev.querySelectorAll("*")] : [ev]).map(
        (e) => (e as HTMLElement).getBoundingClientRect().height,
      );
      return {
        h: tr.getBoundingClientRect().height,
        ev: ev.getBoundingClientRect().width,
        scrollW: ev.scrollWidth,
        clientW: ev.clientWidth,
        over: getComputedStyle(ev).textOverflow,
        lines: Math.max(...lines),
      };
    });
    expect(r.h).toBeGreaterThan(80);
    expect(r.over).not.toBe("ellipsis");
    expect(r.scrollW).toBeLessThanOrEqual(r.clientW + 1);
    const short = await rowOf(page, "Moved a widget").boundingBox();
    expect(short!.height, "a row is 56 px at least").toBeGreaterThanOrEqual(55);
    expect(r.h).toBeGreaterThan(short!.height + 20);
    await context.close();
  });

  it("the table does not change width when older events load (the Event column is not sized to its content)", async () => {
    await withClient(async (c) => {
      await c.query("DELETE FROM audit");
      await c.query(
        `INSERT INTO audit (at, kind, status, duration_ms, text, actor_kind, actor_label) SELECT now() - (i || ' minutes')::interval, 'chat', 'ok', 0, 'Short ' || i, 'user', 'Ariel' FROM generate_series(1, 50) i`,
      );
      await c.query(
        `INSERT INTO audit (at, kind, status, duration_ms, text, actor_kind, actor_label) SELECT now() - interval '3 days' - (i || ' minutes')::interval, 'chat', 'ok', 0, repeat('a very long old event ', 8) || i, 'user', 'Ariel' FROM generate_series(1, 20) i`,
      );
    });
    const { page, context } = await opened();
    const w1 = (await page.locator("table").first().boundingBox()).width;
    await page.getByRole("button", { name: "Load older events" }).click();
    await page
      .getByText(/a very long old event/)
      .first()
      .waitFor();
    const w2 = (await page.locator("table").first().boundingBox()).width;
    expect(Math.abs(w2 - w1)).toBeLessThanOrEqual(1);
    const ev = await page
      .locator("table th")
      .filter({ hasText: /^Event$/ })
      .first()
      .boundingBox();
    expect(
      Math.abs(ev.width - 400) <= 1 || Math.abs(ev.width - 400) <= 48,
      `Event ${ev.width}`,
    ).toBe(true);
    await context.close();
  });
});

describe("Activity: fills", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  for (const dark of [false, true])
    it(`the header row (chevron column included) is a surface-sunken band, the day rows have no fill; the header's bottom line is continuous; a row keeps its hover fill (${dark ? "dark" : "light"})`, async () => {
      await seed(MIXED);
      const { page, context } = await opened("admin", { dark });
      await withH(page);
      const m = await page.evaluate(() => {
        const W = window as Any;
        const table = document.querySelector("table")!;
        const hr = [...table.querySelectorAll("tr")].find((r) => r.querySelector("th"))!;
        const bgs = (el: Element) =>
          [el, ...el.querySelectorAll("*")].map((e) => W.__bg(e)).filter((c) => !W.__clear(c));
        const days = [...table.querySelectorAll("tr")].filter(
          (r) =>
            r !== hr &&
            /^(Today|Yesterday|\d{1,2} \w{3}|\w{3} \d{1,2})/.test((r.textContent ?? "").trim()) &&
            r.children.length < 6,
        );
        const cells = [...hr.children] as HTMLElement[];
        const rects = cells.map((c) => c.getBoundingClientRect());
        const tr = table.getBoundingClientRect();
        const bottom = (e: HTMLElement) => parseFloat(getComputedStyle(e).borderBottomWidth);
        const thead = hr.parentElement as HTMLElement;
        const lined =
          cells.every((c) => bottom(c) > 0) || bottom(hr as HTMLElement) > 0 || bottom(thead) > 0;
        const gaps = rects.slice(1).map((r, i) => Math.abs(r.left - rects[i]!.right));
        return {
          head: bgs(hr).concat(bgs(thead).slice(0, 1)),
          days: days.map((d) => ({ t: (d.textContent ?? "").trim(), bg: bgs(d) })),
          nDays: days.length,
          lined,
          gaps,
          first: rects[0]!.left - tr.left,
          last: tr.right - rects.at(-1)!.right,
          cells: cells.length,
        };
      });
      const sunken = await page.evaluate(() => {
        const d = document.createElement("div");
        d.style.backgroundColor = "var(--color-surface-sunken)";
        document.body.appendChild(d);
        const v = getComputedStyle(d).backgroundColor;
        d.remove();
        return v;
      });
      expect(m.head.length, "the header row has a fill").toBeGreaterThan(0);
      expect(
        m.head.every((c: string) => c === sunken),
        `the header row is on surface-sunken only (${m.head.join(" | ")})`,
      ).toBe(true);
      expect(m.nDays).toBeGreaterThanOrEqual(3);
      for (const d of m.days) expect.soft(d.bg, d.t).toEqual([]);
      expect(m.cells, "the chevron column has a header cell too").toBeGreaterThanOrEqual(7);
      expect(m.lined, "the header has a bottom line").toBe(true);
      for (const g of m.gaps) expect(g).toBeLessThanOrEqual(1);
      expect(m.first).toBeLessThanOrEqual(1);
      expect(m.last).toBeLessThanOrEqual(1);
      // hover fill on a row, as before
      const row = rowOf(page, "09:12");
      const before = await row.evaluate((r: HTMLElement) =>
        [r, ...r.children].map((e) => getComputedStyle(e as HTMLElement).backgroundColor).join("|"),
      );
      await row.locator("td").nth(1).hover();
      const after = await row.evaluate((r: HTMLElement) =>
        [r, ...r.children].map((e) => getComputedStyle(e as HTMLElement).backgroundColor).join("|"),
      );
      expect(after, "hover changes the fill").not.toBe(before);
      await context.close();
    });

  for (const dark of [false, true])
    it(`every page table has the surface-sunken header band (${dark ? "dark" : "light"})`, async () => {
      const header = async (hash: string, tab?: string) => {
        const { page, context } = await open("admin", { hash, dark });
        if (tab) await page.getByRole("tab", { name: tab, exact: true }).click();
        await page.locator("table th").first().waitFor({ timeout: 15_000 });
        await withH(page);
        const r = await page.evaluate(() => {
          const W = window as Any;
          const th = [...document.querySelectorAll("table th")] as HTMLElement[];
          return th
            .map((h) => W.__bg(h))
            .concat(
              th.map((h) => W.__bg(h.parentElement)),
              th.map((h) => W.__bg(h.parentElement!.parentElement)),
            );
        });
        await context.close();
        return r;
      };
      const sunken = await (async () => {
        const { page, context } = await open("admin", { hash: "#/alerts", dark });
        await page.locator("table th").first().waitFor({ timeout: 15_000 });
        const v = await page.evaluate(() => {
          const d = document.createElement("div");
          d.style.backgroundColor = "var(--color-surface-sunken)";
          document.body.appendChild(d);
          const c = getComputedStyle(d).backgroundColor;
          d.remove();
          return c;
        });
        await context.close();
        return v;
      })();
      for (const [name, hash, tab] of [
        ["Alerts", "#/alerts", undefined],
        ["Reports", "#/alerts", "Reports"],
        ["Webhooks", "#/settings", "Webhooks"],
        ["Access tokens", "#/settings", "Access tokens"],
        ["View data", `#/sources/${srcId}`, undefined],
      ] as [string, string, string | undefined][]) {
        const bg: string[] = await header(hash, tab);
        expect(
          bg.some((c) => c === sunken),
          `${name} header band on surface-sunken (${[...new Set(bg)].join(" | ")})`,
        ).toBe(true);
      }
    });
});

describe("Activity: alignment", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  it("Time, By, Dashboard, Status, Took and the chevron are on the line of the name, not the middle of a wrapped row; the name is body-strong", async () => {
    await seed(MIXED);
    const { page, context } = await opened();
    await withH(page);
    for (const key of ["Replaced the file of Shop orders with a longer", "09:12"]) {
      const m = await rowOf(page, key).evaluate((tr: HTMLElement) => {
        const W = window as Any;
        const tds = [...tr.children] as HTMLElement[];
        const kind = W.__t(tds[1]);
        const tops = [0, 2, 3, 4, 5].map((i) => W.__t(tds[i])?.top);
        const btn = tr.querySelector("button[aria-expanded]")!.getBoundingClientRect();
        const lines = [...tds[1]!.querySelectorAll("*")].filter(
          (e) => e.children.length === 0 && (e.textContent ?? "").trim(),
        );
        const nameEl = lines[0] as HTMLElement;
        const textEl = lines[1] as HTMLElement | undefined;
        return {
          kindTop: kind.top,
          kindMid: kind.top + kind.height / 2,
          tops,
          btnMid: btn.top + btn.height / 2,
          rowH: tr.getBoundingClientRect().height,
          nameW: Number(getComputedStyle(nameEl).fontWeight),
          textW: textEl ? Number(getComputedStyle(textEl).fontWeight) : 400,
          name: nameEl.textContent,
        };
      });
      for (const t of m.tops)
        expect(
          Math.abs(t - m.kindTop),
          `${key}: first line of a cell vs the name`,
        ).toBeLessThanOrEqual(3);
      expect(
        Math.abs(m.btnMid - m.kindMid),
        `${key}: chevron centre vs name line`,
      ).toBeLessThanOrEqual(8);
      expect(m.nameW, "the name is bolder than line 2").toBeGreaterThan(m.textW);
      expect(m.nameW).toBeGreaterThanOrEqual(500);
      if (key.startsWith("Replaced"))
        expect(m.rowH, "a wrapped row is taller than 56 px").toBeGreaterThan(70);
    }
    await context.close();
  });

  it("By reads: 'Server token' for static (also the old label 'static token'), 'Token \"Grafana sync\"', the person, 'scheduler', '—' for no actor", async () => {
    await seed([
      ...MIXED,
      {
        at: at(0, "07:00"),
        kind: "alert",
        status: "ok",
        actor: ["job", "alert-worker", "ACTOR-ID-CANARY"],
      },
      { at: at(0, "06:50"), kind: "run", actor: null },
    ]);
    const { page, context } = await opened();
    const t = async (k: string) => norm(await rowOf(page, k).innerText());
    expect(await t("Shared with Bo")).toContain("Server token");
    expect(await t("Shared with Bo")).not.toContain("static token");
    expect(await t("Moved another widget")).toContain("Server token");
    expect(await t("09:12")).toContain('Token "Grafana sync"');
    expect(await t("07:00")).toContain("scheduler");
    expect(await t("06:50")).toContain("—");
    expect(norm(await page.locator("main").innerText())).not.toContain("static token");
    await context.close();
  });
});

describe("The line under the tabs", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  const line = (page: Any) =>
    page.evaluate(() => {
      const tl = document.querySelector("[role=tablist]") as HTMLElement;
      // the line is the tab list and the action beside it (one line under the tabs and the action), so take the bar's children together
      const kids = [...(tl.parentElement ?? tl).children]
        .map((c) => c.getBoundingClientRect())
        .filter((r) => r.width > 0);
      const lineL = Math.min(...kids.map((r) => r.left));
      const lineR = Math.max(...kids.map((r) => r.right));
      const w = (window as Any).__t;
      const firstCell = document.querySelector("main table tbody tr td") as HTMLElement | null;
      const firstText = firstCell
        ? {
            left:
              firstCell.getBoundingClientRect().left +
              parseFloat(getComputedStyle(firstCell).paddingLeft),
          }
        : [...document.querySelectorAll("main p, main label, main h2, main h3, main li")]
            .map((n) => w(n))
            .filter((r) => r && r.left > 0)[0];
      const table = document.querySelector("main table") as HTMLElement | null;
      const tr = table?.getBoundingClientRect();
      const rowEl = table
        ? ([...table.querySelectorAll("tr")].find(
            (r) => r.children.length >= 3 && !r.querySelector("th"),
          ) as HTMLElement | undefined)
        : undefined;
      const divider = rowEl
        ? (() => {
            const r = rowEl.getBoundingClientRect();
            return { l: r.left, w: r.width };
          })()
        : null;
      const bordered = table
        ? parseFloat(getComputedStyle(table).borderLeftWidth) > 0 ||
          parseFloat(getComputedStyle(table.parentElement!).borderLeftWidth) > 0
        : false;
      return {
        left: lineL,
        width: lineR - lineL,
        text: firstText?.left,
        tableLeft: tr?.left,
        divider,
        bordered,
      };
    });
  const tabs: [string, string, string | undefined, string][] = [
    ["Activity", "#/settings/activity", undefined, ""],
    ["Alerts", "#/alerts", undefined, ""],
    ["Reports", "#/alerts", "Reports", ""],
    ["Webhooks", "#/settings", "Webhooks", ""],
    ["General", "#/settings/general", undefined, ""],
    ["Data & privacy", "#/settings/data-privacy", undefined, ""],
    ["Access tokens", "#/settings", "Access tokens", ""],
  ];
  for (const [name, hash, tab] of tabs)
    it(`${name} at 1440 px: the line under the tabs runs from 40 to 1400 and the frame (when there is one) starts on 40`, async () => {
      await seed(MIXED);
      const { page, context } = await open("admin", { hash });
      if (tab) await page.getByRole("tab", { name: tab, exact: true }).click();
      await page.getByRole("tablist").first().waitFor();
      await page.waitForTimeout(800);
      await withH(page);
      const m = await line(page);
      expect(Math.abs(m.left - 40), `${name}: line at ${m.left}`).toBeLessThanOrEqual(1.5);
      expect(
        Math.abs(m.left + m.width - 1400),
        `${name}: line ends at ${m.left + m.width}`,
      ).toBeLessThanOrEqual(1.5);
      if (m.tableLeft !== undefined)
        expect(Math.abs(m.tableLeft - 40), `${name}: frame at ${m.tableLeft}`).toBeLessThanOrEqual(
          2,
        );
      await context.close();
    });

  it("a table narrower than 560 px: the frame is 560 px and the line still runs inset to inset (Webhooks with one short row in a 1440 px window)", async () => {
    const { page, context } = await open("admin", { hash: "#/settings" });
    await page.getByRole("tab", { name: "Webhooks", exact: true }).click();
    await page.locator("table").first().waitFor();
    await withH(page);
    const m = await line(page);
    const t = await page.locator("table").first().boundingBox();
    expect(t.width, "the frame is the 560 px minimum").toBeGreaterThanOrEqual(557);
    expect(t.width).toBeLessThanOrEqual(562);
    expect(Math.abs(m.width - 1360), "the line is not the table's width").toBeLessThanOrEqual(1.5);
    await context.close();
  });
});

describe("Activity details", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    else await seed(MIXED);
  });

  it("a query's details: no SQL label, parameters as $<n> = <value> one per line (strings as they are, others as JSON), widget title, trace id", async () => {
    const { page, context } = await opened();
    await chev(page, "09:12").click();
    expect(await expanded(page, "09:12")).toBe("true");
    const body = await page.locator("main").innerText();
    const flat = norm(body);
    for (const x of ["Parameters", "Widget", "Leads", "Trace id", "trace-xyz-1", "Copy SQL"])
      expect(flat, x).toContain(x);
    const lines = (body as string).split("\n").map((l) => l.trim());
    for (const l of [
      "$1 = month",
      "$2 = 2026-02-01",
      "$3 = 5",
      "$4 = true",
      "$5 = null",
      '$6 = {"a":1}',
      "$7 = O'Neil",
    ])
      expect(lines, l).toContain(l);
    const idx = ["$1 = month", "$2 = 2026-02-01", "$3 = 5", "$7 = O'Neil"].map((l) =>
      lines.indexOf(l),
    );
    expect(
      [...idx].sort((a, b) => a - b),
      "in the order of params",
    ).toEqual(idx);
    const labels = await page
      .getByRole("main")
      .locator("*")
      .evaluateAll(
        (els: HTMLElement[]) =>
          els.filter((e) => e.children.length === 0 && (e.textContent ?? "").trim() === "SQL")
            .length,
      );
    expect(labels, "no label 'SQL'").toBe(0);
    await context.close();
  });

  it("a widget that no longer exists shows its id under Widget", async () => {
    const { page, context } = await opened();
    await chev(page, "08:30").click();
    const t = norm(await page.locator("main").innerText());
    expect(t).toMatch(/Widget\s*gone-widget/);
    await context.close();
  });

  it("Copy SQL puts copySql on the clipboard: the query with the values filled in, no $n, 'month' and '2026-02-01'", async () => {
    const { page, context } = await opened();
    await chev(page, "09:12").click();
    const api = ((await s.api("GET", "/api/v1/runs?limit=200")).body.runs as Any[]).find(
      (e) => e.traceId === "trace-xyz-1",
    )!;
    expect(typeof api.copySql).toBe("string");
    await page.getByRole("button", { name: "Copy SQL" }).click();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip.trim()).toBe(api.copySql.trim());
    expect(clip).toContain("'month'");
    expect(clip).toContain("'2026-02-01'");
    expect(clip).not.toMatch(/\$\d/);
    await context.close();
  });

  it("a generate entry shows Model and Prompt ids and no SQL, Parameters or Trace id", async () => {
    const { page, context } = await opened();
    await chev(page, "09:00").click();
    const body = norm(await page.locator("main").innerText());
    for (const x of ["Model", "model-x", "Prompt ids", "gen.v1"]) expect(body, x).toContain(x);
    for (const x of ["Copy SQL", "Trace id", "Parameters"]) expect(body, x).not.toContain(x);
    await context.close();
  });

  it("a click anywhere on the row toggles it: the Time cell opens it, the Status cell closes it, aria-expanded follows", async () => {
    const { page, context } = await opened();
    const row = rowOf(page, "09:12");
    expect(await expanded(page, "09:12")).toBe("false");
    await row.locator("td").nth(0).click();
    expect(await expanded(page, "09:12")).toBe("true");
    await row.locator("td").nth(4).click();
    expect(await expanded(page, "09:12")).toBe("false");
    await context.close();
  });

  it("one click on the chevron toggles once (it does not open and close)", async () => {
    const { page, context } = await opened();
    await chev(page, "09:12").click();
    expect(await expanded(page, "09:12")).toBe("true");
    await chev(page, "09:12").click();
    expect(await expanded(page, "09:12")).toBe("false");
    await context.close();
  });

  it("a selection does not toggle: dragging over the text of an open row leaves it open", async () => {
    const { page, context } = await opened();
    await chev(page, "08:50").click();
    expect(await expanded(page, "08:50")).toBe("true");
    const cell = rowOf(page, "Replaced the file of Shop orders with a longer").locator("td").nth(1);
    const b = await cell.boundingBox();
    await page.mouse.move(b.x + 8, b.y + 12);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 20, b.y + 34, { steps: 8 });
    await page.mouse.up();
    expect(
      (await page.evaluate(() => String(getSelection()))).length,
      "text is selected",
    ).toBeGreaterThan(3);
    expect(await expanded(page, "08:50")).toBe("true");
    await context.close();
  });

  it("the keyboard: Enter on the chevron opens once; its tooltip reads Hide details (Show details when closed); its accessible name stays 'Details of the <time> <kind>'", async () => {
    const { page, context } = await opened();
    const c = chev(page, "09:12");
    const name = await c.evaluate(
      (e: HTMLElement) => e.getAttribute("aria-label") ?? e.textContent,
    );
    expect(name).toMatch(/^Details of the 09:12 Query$/);
    await c.focus();
    await page.getByRole("tooltip").filter({ hasText: "Show details" }).waitFor({ timeout: 5_000 });
    await page.keyboard.press("Enter");
    expect(await expanded(page, "09:12")).toBe("true");
    await page.getByRole("tooltip").filter({ hasText: "Hide details" }).waitFor({ timeout: 5_000 });
    expect(
      await c.evaluate((e: HTMLElement) => e.getAttribute("aria-label") ?? e.textContent),
    ).toBe(name);
    expect(await page.getByRole("tooltip").filter({ hasText: "Show details" }).count()).toBe(0);
    await context.close();
  });

  it("the chevron points right when closed and down when open (rotation of the same icon, as Disclosure)", async () => {
    const { page, context } = await opened();
    const angle = (key: string) =>
      chev(page, key).evaluate((b: HTMLElement) => {
        const el = (b.querySelector("svg") ?? b) as HTMLElement;
        let a = 0;
        for (let e: HTMLElement | null = el; e && e !== b.parentElement; e = e.parentElement) {
          const t = getComputedStyle(e).transform;
          if (t && t !== "none") {
            const m = new DOMMatrix(t);
            a += Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
          }
        }
        return ((a % 360) + 360) % 360;
      });
    const closed = await angle("09:12");
    await chev(page, "09:12").click();
    await page.waitForTimeout(400);
    const open = await angle("09:12");
    expect(
      (open - closed + 360) % 360,
      `closed ${closed}, open ${open}: a quarter turn, clockwise`,
    ).toBe(90);
    await context.close();
  });

  for (const dark of [false, true])
    it(`the details continue the row: the row's fill, as wide as the table, no radius, no line between, the line under them; content at the Event column's left edge; the code block fills the width with Copy SQL in its corner (${dark ? "dark" : "light"})`, async () => {
      const { page, context } = await opened("admin", { dark });
      await withH(page);
      const closedBg = await rowOf(page, "09:12").evaluate(
        (r: HTMLElement) => getComputedStyle(r).backgroundColor,
      );
      await chev(page, "09:12").click();
      const id = await chev(page, "09:12").getAttribute("aria-controls");
      expect(id).toBeTruthy();
      await page.waitForTimeout(400);
      const m = await page.evaluate((id: string) => {
        const W = window as Any;
        const d = document.getElementById(id)!;
        const tr = ([...document.querySelectorAll("table tr")].find((r) =>
          r.querySelector("button[aria-expanded=true]"),
        ) as HTMLElement)!;
        const det = (d.closest("tr") ?? d) as HTMLElement;
        const table = document.querySelector("table")!.getBoundingClientRect();
        const dr = det.getBoundingClientRect();
        const bw = (e: Element, side: string) =>
          parseFloat(getComputedStyle(e).getPropertyValue(`border-${side}-width`));
        const fillOf = (e: Element) =>
          [e, ...e.querySelectorAll("*")].map((x) => W.__bg(x)).find((c) => !W.__clear(c));
        const radius = (e: Element) =>
          [e, ...e.querySelectorAll("*")]
            .slice(0, 1)
            .concat([...(det.children as unknown as Element[])])
            .map((x) => getComputedStyle(x).borderRadius);
        const ev = W.__t(tr.children[1] as HTMLElement);
        const code = d.querySelector("code") as HTMLElement;
        let block: HTMLElement = code;
        for (let e: HTMLElement | null = code; e && e !== d; e = e.parentElement)
          if (parseFloat(getComputedStyle(e).borderTopWidth) > 0) {
            block = e;
            break;
          }
        const br = block.getBoundingClientRect();
        const copy = [...d.querySelectorAll("button")]
          .find((b) => (b.textContent ?? "").trim() === "Copy SQL")!
          .getBoundingClientRect();
        const labelRect = [...d.querySelectorAll("*")]
          .filter(
            (e) =>
              e.children.length === 0 &&
              /^(Parameters|Widget|Trace id)$/.test((e.textContent ?? "").trim()),
          )
          .map((e) => W.__t(e).left);
        return {
          rowFill: W.__clear(W.__bg(tr)) ? fillOf(tr.children[0]!) : W.__bg(tr),
          detFill: fillOf(det),
          tableL: table.left,
          tableW: table.width,
          detL: dr.left,
          detW: dr.width,
          rowBottom: [...tr.children]
            .map((c) =>
              getComputedStyle(c).borderBottomStyle === "none" ||
              /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(c).borderBottomColor)
                ? 0
                : bw(c, "bottom"),
            )
            .concat(bw(tr, "bottom")),
          rowLine: [...tr.children]
            .map(
              (c) =>
                `${getComputedStyle(c).borderBottomStyle} ${getComputedStyle(c).borderBottomColor}`,
            )
            .join(";"),
          detTop:
            bw(det, "top") + [...det.children].map((c) => bw(c, "top")).reduce((a, b) => a + b, 0),
          detBottom: [det, ...det.children].map((c) => bw(c, "bottom")),
          radius: radius(det),
          evLeft: ev.left,
          labelLeft: labelRect,
          block: {
            t: br.top,
            l: br.left,
            r: br.right,
            w: br.width,
            b: bw(block, "top"),
            rad: getComputedStyle(block).borderRadius,
            bg: W.__bg(block),
            color: getComputedStyle(block).borderTopColor,
          },
          copy: { r: copy.right, t: copy.top },
          detR: dr.right,
        };
      }, id!);
      expect(m.detFill, "the details have a fill").toBeTruthy();
      expect(m.detFill, "the open row's fill").toBe(m.rowFill);
      expect(m.rowFill, "the open row has a fill the closed one lacks").not.toBe(closedBg);
      expect(Math.abs(m.detW - m.tableW)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(m.detL - m.tableL)).toBeLessThanOrEqual(1.5);
      expect(
        Math.max(...m.rowBottom),
        `no line between the row and its details (row cells and row: ${m.rowBottom.join(",")} ${m.rowLine}; details and cells: ${m.detBottom.join(",")}; details top ${m.detTop})`,
      ).toBe(0);
      expect(m.detTop, "no line above the details").toBe(0);
      expect(Math.max(...m.detBottom), "the line is under the details").toBeGreaterThan(0);
      for (const r of m.radius) expect(parseFloat(r) || 0, "no rounded corners").toBe(0);
      for (const l of m.labelLeft)
        expect(
          Math.abs(l - m.evLeft),
          "content starts at the Event column's left edge",
        ).toBeLessThanOrEqual(1.5);
      expect(Math.abs(m.block.l - m.evLeft)).toBeLessThanOrEqual(2);
      expect(m.block.b).toBe(1);
      expect(parseFloat(m.block.rad)).toBe(4);
      expect(m.block.r, "the code block takes the whole width of the details").toBeGreaterThan(
        m.detR - 48,
      );
      expect(m.copy.r, "Copy SQL in the corner").toBeGreaterThan(m.block.r - 24);
      expect(
        Math.abs(m.copy.t - m.block.t),
        "Copy SQL at the top of the block",
      ).toBeLessThanOrEqual(24);
      await context.close();
    });

  it("Nothing secret: with every row open the page holds 'Grafana sync' but not the token value, no actor id", async () => {
    const { page, context } = await opened();
    const chevs = page.locator("button[aria-expanded]");
    const n = await chevs.count();
    for (let i = 0; i < n; i++)
      if ((await chevs.nth(i).getAttribute("aria-expanded")) === "false")
        await chevs.nth(i).click();
    const body = await page.locator("body").innerText();
    expect(body).toContain("Grafana sync");
    expect(body).not.toContain(T);
    expect(body).not.toContain("ACTOR-ID-CANARY");
    expect(await page.content()).not.toContain(T);
    await context.close();
  });

  for (const dark of [false, true])
    for (const width of [320, 1280])
      it(`axe with a row open at ${width} px (${dark ? "dark" : "light"}), and no sideways scroll of the page`, async () => {
        const { page, context } = await opened("admin", { dark, width });
        await chev(page, "09:12").click();
        await page.getByRole("button", { name: "Copy SQL" }).waitFor();
        const r = await new AxeBuilder({ page }).withTags(AXE).analyze();
        expect(
          r.violations.map(
            (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
          ),
        ).toEqual([]);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          ),
        ).toBe(true);
        await context.close();
      });
});

describe("The server token has one name wherever a person sees it", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("Version history of a dashboard: a version saved by the static token reads 'Server token · HH:mm'; the stored label and the API stay 'static token'", async () => {
    const mk = await s.api("POST", "/api/v1/dashboards", {
      sourceId: srcId,
      dashboard: { ...D, title: "Versions of static" },
    });
    expect(mk.status).toBe(201);
    const id = mk.body.id;
    const cur = (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
    const put = await s.api(
      "PUT",
      `/api/v1/dashboards/${id}`,
      { baseVersion: cur.version, dashboard: { ...cur.dashboard, title: "Versions of static 2" } },
      { token: TOKEN },
    );
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    const raw = JSON.stringify((await s.api("GET", `/api/v1/dashboards/${id}/versions`)).body);
    expect(raw, "the API still answers the stored label").toContain("static token");
    expect(raw).not.toContain("Server token");
    const { page, context } = await open("admin", { hash: `#/dashboards/${id}` });
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    await page.getByRole("menuitem", { name: "Version history" }).click();
    const dlg = page.getByRole("dialog");
    await dlg
      .getByText(/Server token · \d\d:\d\d/)
      .first()
      .waitFor({ timeout: 10_000 });
    expect(norm(await dlg.innerText())).not.toContain("static token");
    await context.close();
  });

  it("Version history of a widget (the inspector's History) and the Choices badge: 'Set by Server token'", async () => {
    const mk = await s.api("POST", "/api/v1/dashboards", {
      sourceId: srcId,
      dashboard: { ...D, title: "Choices of static" },
    });
    expect(mk.status).toBe(201);
    const id = mk.body.id;
    const cur = (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
    const widgets = cur.dashboard.widgets.map((w: Any) =>
      w.id === KPI.id
        ? { ...w, props: { ...w.props, title: "Pinned by server" }, pinned: ["/props/title"] }
        : w,
    );
    const put = await s.api(
      "PUT",
      `/api/v1/dashboards/${id}`,
      { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets } },
      { token: TOKEN },
    );
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    const choices = JSON.stringify(
      (await s.api("GET", `/api/v1/dashboards/${id}/widgets/${KPI.id}/choices`)).body,
    );
    expect(choices, "the API keeps the stored label").toContain("static token");
    const { page, context } = await open("admin", { hash: `#/dashboards/${id}` });
    await page.getByRole("button", { name: "Edit Pinned by server", exact: true }).click();
    const insp = page.getByRole("complementary", { name: "Pinned by server" });
    await insp.getByRole("tab", { name: "Query" }).click();
    await insp
      .getByText("Set by Server token", { exact: true })
      .first()
      .waitFor({ timeout: 10_000 });
    expect(norm(await insp.innerText())).not.toContain("static token");
    await insp.getByRole("tab", { name: "Edit" }).click();
    await page.waitForTimeout(600);
    expect(
      norm(await insp.innerText()),
      "the widget's history names the actor the same way",
    ).not.toContain("static token");
    await context.close();
  });

  it("the author of a chat message of another actor: 'Server token', never 'static token'", async () => {
    const mk = await s.api("POST", "/api/v1/dashboards", {
      sourceId: srcId,
      dashboard: { ...D, title: "Chat of static" },
    });
    expect(mk.status).toBe(201);
    const id = mk.body.id;
    s.script([{ content: JSON.stringify({ outcome: "message", text: "Nothing to change." }) }]);
    const r = await s.api(
      "POST",
      `/api/v1/dashboards/${id}/chat`,
      { message: "Hello from the server token", baseVersion: mk.body.version },
      { token: TOKEN },
    );
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    const { page, context } = await open("admin", { hash: `#/dashboards/${id}` });
    const log = page.getByRole("log", { name: "Conversation" });
    await page.waitForTimeout(1500);
    if (!(await log.isVisible()))
      await page
        .getByRole("button", { name: /^(Expand|Open|Show)?\s*Ask AI|Open chat|Chat/i })
        .filter({ hasNotText: /Collapse/ })
        .first()
        .click();
    await log.getByText("Hello from the server token").waitFor({ timeout: 10_000 });
    const t = norm(await log.innerText());
    expect(t).toContain("Server token");
    expect(t).not.toContain("static token");
    await context.close();
  });

  it("Activity: a static entry written with the old label 'static token' reads 'Server token'", async () => {
    await seed([
      {
        at: at(0, "09:00"),
        kind: "edit",
        text: "Edited by server",
        actor: ["static", "static token", "ACTOR-ID-CANARY"],
      },
    ]);
    const { page, context } = await opened();
    expect(norm(await rowOf(page, "Edited by server").innerText())).toContain("Server token");
    await context.close();
  });
});
