import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of report-dialog-kpi-dashboards (#873; spec: openspec/changes/report-dialog-kpi-dashboards, the
 * deltas of alerts-screens "The Dashboard select", "The cards of a dashboard with no KPI card", "When nothing can send the
 * report"), from the specs and issue #873 only. Skipped without a build or a browser (set A11Y_BROWSER). Three phases on one
 * store: (1) email and webhooks available, (2) the same store with email off and no webhook, (3) the same with no
 * dashboard that has a KPI card the editor can edit. The browser reports UTC and en-US. Assumed: the Dashboard trigger is
 * a button named "Dashboard ...", the search a combobox "Search ...", rows are options.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) =>
  pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
let caFile = "";
let ready = false;
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const q = (sql: string, args: unknown[] = []) =>
  withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const Y = new Date().getFullYear();
const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const KPI_IDS = ["leads-total", "refund-rate", "revenue-card"];
const KPI_TITLES: Record<string, string> = {
  "leads-total": "Orders today",
  "refund-rate": "Refund rate",
  "revenue-card": "Revenue",
};
const KEY: Record<string, string> = {
  "Sales CRM": "crm",
  "Shop orders": "orders",
  "Shop DB": "db",
};
const doc = (title: string, kpis: string[], withLine = true, key = "crm") => {
  const kpi = base.find((w) => w.id === "leads-total")!;
  const line = base.find((w) => w.id === "leads-per-month")!;
  const bar = base.find((w) => w.id === "leads-by-stage")!;
  const ws: Any[] = kpis.map((id, i) => ({
    ...structuredClone(kpi),
    id,
    props: { title: KPI_TITLES[id] ?? id, format: "number" },
    layout: i === 0 ? kpi.layout : { ...kpi.layout, row: 30 + i * 4 },
  }));
  ws.push(withLine ? structuredClone(line) : structuredClone(bar));
  for (const w of ws) w.query = { ...w.query, source: key };
  return { ...D, title, widgets: ws };
};
const api = async (method: string, path: string, body?: unknown, who = "admin") => {
  const r = await s.api(method, `/api/v1${path}`, body, { token: tok[who] });
  expect(r.status, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`).toBeLessThan(300);
  return r.body;
};
const parkJobs = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");
const src: Record<string, string> = {};
type Seed = { title: string; source: string; at: string; kpis: string[] };
const seeds: Seed[] = [];
const dated = new Map<string, string>();
const applyDates = async () => {
  for (const [id, at] of dated) {
    await q("UPDATE dashboards SET updated_at = $2 WHERE id = $1", [id, at]);
    await q("UPDATE dashboard_versions SET created_at = $2 WHERE dashboard_id = $1", [id, at]);
  }
};
const seed = async (title: string, source: string, at: string, kpis: string[]) => {
  const r = await api("POST", "/dashboards", {
    sourceId: src[source],
    dashboard: doc(title, kpis, true, KEY[source]),
  });
  dated.set(r.id, at);
  seeds.push({ title, source, at, kpis });
  ids[title + "|" + source + "|" + at] = r.id;
  return r.id as string;
};
const dt = (y: number, mo: number, d: number, h = 10, mi = 0) =>
  new Date(Date.UTC(y, mo - 1, d, h, mi)).toISOString();
const widgetsOf = async (dashId: string, keep: string[]) => {
  const cur = await api("GET", `/dashboards/${dashId}`);
  const d = cur.dashboard;
  d.widgets = d.widgets.filter((w: Any) => w.component !== "KpiCard" || keep.includes(w.id));
  await api("PUT", `/dashboards/${dashId}`, { baseVersion: cur.version, dashboard: d });
};

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-report-dialog-kpi-dashboards: skipped, frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-report-dialog-kpi-dashboards: skipped, no browser (${String(e).split("\n")[0]})`,
    );
  }
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    req.resume();
    req.on("end", () => res.writeHead(204).end());
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  await startA();
  for (const [key, name] of [
    ["crm", "Sales CRM"],
    ["orders", "Shop orders"],
    ["db", "Shop DB"],
  ] as [string, string][]) {
    const r = await s.api("POST", "/api/v1/sources", {
      name,
      key,
      type: "postgres",
      url: SRC_URL,
      schema: "crm",
    });
    expect(r.status).toBe(201);
    src[name] = r.body.id;
  }
  for (const [name, role] of [
    ["E", "editor"],
    ["admin", "admin"],
  ] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = t.body.token;
    ids[`tok-${name}`] = t.body.id;
  }
  const K = ["leads-total"];
  ids.sales = await seed("Sales", "Sales CRM", dt(Y, 12, 4, 10), K);
  ids.ops = await seed("Ops", "Shop orders", dt(Y, 12, 6, 9), K);
  await seed("Charts only", "Sales CRM", dt(Y, 12, 5, 9), []);
  ids.board = await seed("Board", "Sales CRM", dt(Y, 12, 3, 9), K);
  await seed("Weekly sales", "Sales CRM", dt(Y, 12, 4, 11), K);
  await seed("Weekly sales", "Shop DB", dt(Y, 11, 20, 11), K);
  await seed("Sales overview", "Shop orders", dt(Y, 12, 4, 14, 30), K);
  await seed("Sales overview", "Shop orders", dt(Y, 12, 4, 16, 5), K);
  await seed("Ops daily", "Shop orders", dt(Y, 12, 4, 8), K);
  await seed("Old pair", "Shop DB", dt(Y - 1, 12, 4, 13, 15), K);
  await seed("Old pair", "Shop DB", dt(Y - 1, 12, 4, 16, 40), K);
  ids.shop = await seed("Shop sales", "Sales CRM", dt(Y, 12, 5, 12), KPI_IDS.slice(0, 2));
  for (let i = 1; i <= 12; i++) await seed(`Filler ${i}`, "Shop DB", dt(Y, 10, i, 9), K);
  // Board: restricted, the editor may only view it
  await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [ids.board]);
  const g = await s.api(
    "POST",
    `/api/v1/dashboards/${ids.board}/grants`,
    { principal: { kind: "token", id: ids["tok-E"] }, level: "view" },
    { token: tok.admin },
  );
  expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
  // a dashboard whose KPI cards are deleted later
  const mkReport = (name: string, dashboardId: string, extra: Record<string, unknown> = {}) =>
    api("POST", "/reports", {
      name,
      dashboardId,
      schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
      timezone: "UTC",
      recipients: ["ops@example.test"],
      ...extra,
    });
  ids.lost = await seed("Lost KPI", "Shop DB", dt(Y, 9, 1), ["leads-total"]);
  ids.lostReport = (await mkReport("pt lost", ids.lost, { widgetIds: ["leads-total"] })).id;
  await widgetsOf(ids.lost, []);
  ids.lost2 = await seed("Lost KPI two", "Shop DB", dt(Y, 9, 2), ["leads-total"]);
  ids.noWidgets = (await mkReport("pt no_widgets", ids.lost2)).id;
  await widgetsOf(ids.lost2, []);
  ids.del = await seed("Deleted card", "Shop DB", dt(Y, 9, 3), KPI_IDS);
  ids.delReport = (
    await mkReport("pt deleted card", ids.del, { widgetIds: ["leads-total", "revenue-card"] })
  ).id;
  await widgetsOf(ids.del, ["leads-total", "refund-rate"]);
  ids.shopReport = (await mkReport("pt shop", ids.shop)).id;
  await q("UPDATE jobs SET state='error', last_error_class='no_widgets' WHERE id = $1", [
    ids.noWidgets,
  ]);
  await applyDates();
  await parkJobs();
  ready = true;
}, 240_000);
const startA = async () => {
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
};
// Phase 2 and 3: the same store, email off (no SMTP), webhooks on but none created
const startB = async () => {
  await s.stop();
  s = await startService(
    {
      STATIC_DIR: dist,
      WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort}`,
      WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1",
      NODE_EXTRA_CA_CERTS: caFile,
      JOBS_MIN_PERIOD: "5",
      SCHEDULER_ENABLED: "false",
      RATE_LIMIT_JOB_ACTIONS: "0",
      SOURCE_QUERY_BUDGET: "100000",
      SMTP_HOST: undefined,
      SMTP_PORT: undefined,
      SMTP_FROM: undefined,
    },
    { reset: false },
  );
};
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
  hooks?.close();
});

type Req = { method: string; url: string; body: string | null; status?: number };
async function open(path: string, who: string, opts: { dark?: boolean; width?: number } = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1440, height: 900 },
    colorScheme: opts.dark ? "dark" : "light",
    reducedMotion: "reduce",
    timezoneId: "UTC",
    locale: "en-US",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, tok[who]);
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/"))
      reqs.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  page.on("response", (r: Any) => {
    const x = [...reqs]
      .reverse()
      .find((y) => y.url === r.url() && y.method === r.request().method());
    if (x) x.status = r.status();
  });
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context, reqs };
}
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
const norm = (t: string) =>
  String(t ?? "")
    .replace(/\s+/g, " ")
    .trim();
const path = (r: Req) => new URL(r.url).pathname;
async function newReport(who = "E", opts: { dark?: boolean; width?: number } = {}) {
  const o = await open("/alerts/reports", who, opts);
  const mark = o.reqs.length;
  await o.page.getByRole("button", { name: "New report" }).click();
  const dlg = o.page.getByRole("dialog", { name: "Email report" });
  await dlg.waitFor();
  return {
    ...o,
    mark,
    dlg,
    trigger: dlg.getByRole("button", { name: /^Dashboard\b/ }),
    search: o.page.getByRole("combobox", { name: /^Search/ }),
    options: o.page.getByRole("option"),
    name: dlg.getByRole("textbox", { name: "Name" }),
    create: dlg.getByRole("button", { name: "Create report" }),
  };
}
const openMenu = async (f: Any) => {
  await f.trigger.click();
  await f.search.waitFor();
};
const rowTexts = async (f: Any): Promise<string[]> =>
  (await f.options.allInnerTexts()).map((t: string) => norm(t));
const NOTE = "Dashboards without KPI cards aren't listed.";
const LONG = (m: number, d: number, y = Y) =>
  `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}${y === Y ? "" : " " + y}`;
const has = (rows: string[], title: string, trailing: string) =>
  rows.some((r) => r.startsWith(title) && r.endsWith(trailing));

describe("report dialog: dashboards with KPI cards", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("The Dashboard select", () => {
    it("lists only editable dashboards with a KPI card, newest change first (ties by name)", async () => {
      const f = await newReport();
      await openMenu(f);
      const rows = await rowTexts(f);
      // newest first: Ops (6 Dec), Shop sales (5 Dec), then the 4 Dec rows
      expect(rows[0]).toMatch(/^Ops\b/);
      expect(rows[1]).toMatch(/^Shop sales\b/);
      for (const bad of ["Charts only", "Board"])
        expect(
          rows.filter((r) => r.startsWith(bad)),
          bad,
        ).toHaveLength(0);
      // the full order, from the API
      const api = await s.api("GET", "/api/v1/dashboards", undefined, { token: tok.E });
      const kpi = (api.body.dashboards as Any[]).filter(
        (d) => d.level !== "view" && (d.layout as Any[]).some((l) => l.type === "KpiCard"),
      );
      expect(rows).toHaveLength(kpi.length);
      rows.forEach((r, i) =>
        expect(r.startsWith(kpi[i].title), `${i}: ${r} vs ${kpi[i].title}`).toBe(true),
      );
      // newest change first
      const stamps = kpi.map((d) => Date.parse(d.updatedAt));
      expect(stamps).toEqual([...stamps].sort((a, b) => b - a));
      await f.context.close();
    });

    it("a row is the title with '<source> · <date>' at its right; the trigger then reads '<name> · <source>'", async () => {
      const f = await newReport();
      await openMenu(f);
      const rows = await rowTexts(f);
      expect(
        has(rows, "Sales", `Sales CRM · ${LONG(12, 4)}`) ||
          rows.some((r) => /^Sales\s*Sales CRM · /.test(r)),
      ).toBe(true);
      expect(
        rows.some((r) => /^Ops\s*Shop orders · 6 Dec$/.test(r)),
        rows.join("\n"),
      ).toBe(true);
      await f.options.filter({ hasText: /^Ops/ }).first().click();
      expect(norm(await f.trigger.innerText())).toBe("Ops · Shop orders");
      await f.context.close();
    });

    it("the same name twice: both rows, with their own source and date, no time and no id", async () => {
      const f = await newReport();
      await openMenu(f);
      const rows = (await rowTexts(f)).filter((r) => r.startsWith("Weekly sales"));
      expect(rows).toHaveLength(2);
      expect(rows.some((r) => r.endsWith(`Sales CRM · ${LONG(12, 4)}`))).toBe(true);
      expect(rows.some((r) => r.endsWith(`Shop DB · ${LONG(11, 20)}`))).toBe(true);
      for (const r of rows) expect(r).not.toMatch(/\d:\d\d|[0-9a-f]{8}-/);
      await f.context.close();
    });

    it("identical rows add the time in the row and in the trigger; others do not; search finds the time", async () => {
      const f = await newReport();
      await openMenu(f);
      const rows = await rowTexts(f);
      const so = rows.filter((r) => r.startsWith("Sales overview"));
      expect(so).toHaveLength(2);
      expect(so.some((r) => r.endsWith("Shop orders · 4 Dec, 14:30"))).toBe(true);
      expect(so.some((r) => r.endsWith("Shop orders · 4 Dec, 16:05"))).toBe(true);
      expect(rows.find((r) => r.startsWith("Ops daily"))).toMatch(/Shop orders · 4 Dec$/);
      await f.options.filter({ hasText: "14:30" }).first().click();
      expect(norm(await f.trigger.innerText())).toBe("Sales overview · Shop orders · 4 Dec, 14:30");
      await f.context.close();
    });

    it("search matches the time of a row that shows it ('14:30')", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.search.fill("14:30");
      await f.page.waitForTimeout(300);
      const rows = await rowTexts(f);
      expect(rows, rows.join("|")).toHaveLength(1);
      expect(rows[0]).toMatch(/^Sales overview/);
      await f.context.close();
    });

    it("identical rows of another year show the year and the time", async () => {
      const f = await newReport();
      await openMenu(f);
      const rows = (await rowTexts(f)).filter((r) => r.startsWith("Old pair"));
      expect(rows).toHaveLength(2);
      expect(
        rows.some((r) => r.endsWith(`Shop DB · 4 Dec ${Y - 1}, 13:15`)),
        rows.join("|"),
      ).toBe(true);
      expect(rows.some((r) => r.endsWith(`Shop DB · 4 Dec ${Y - 1}, 16:40`))).toBe(true);
      await f.context.close();
    });

    for (const [what, qy, n] of [
      ["the title", "Ops daily", 1],
      ["the source name", "Shop DB", 17],
      ["the date text", "20 Nov", 1],
    ] as const)
      it(`search matches ${what} ("${qy}")`, async () => {
        const f = await newReport();
        await openMenu(f);
        await f.search.fill(qy);
        await f.page.waitForTimeout(300);
        const rows = await rowTexts(f);
        expect(rows.length, rows.join("|")).toBeGreaterThanOrEqual(1);
        if (n === 1) expect(rows).toHaveLength(1);
        await f.context.close();
      });

    it("the pinned note does not scroll with the list and sits under the search field", async () => {
      const f = await newReport();
      await openMenu(f);
      const note = f.page.getByText(NOTE, { exact: true });
      expect(await note.count()).toBe(1);
      const list = f.page.getByRole("listbox");
      expect(await list.locator(`text=${NOTE}`).count()).toBe(0);
      const before = await note.boundingBox();
      const s0 = await f.search.boundingBox();
      expect(before!.y).toBeGreaterThan(s0!.y);
      await list.evaluate((e: HTMLElement) => (e.scrollTop = e.scrollHeight));
      expect(await list.evaluate((e: HTMLElement) => e.scrollTop)).toBeGreaterThan(0);
      const after = await note.boundingBox();
      expect(after!.y).toBe(before!.y);
      expect(await note.isVisible()).toBe(true);
      const st = await note.evaluate((e: HTMLElement) => {
        const c = getComputedStyle(e);
        return [c.fontSize, c.color];
      });
      const body = await f.dlg
        .getByText("Name", { exact: true })
        .first()
        .evaluate((e: HTMLElement) => getComputedStyle(e).fontSize);
      expect(parseFloat(st[0]!)).toBeLessThanOrEqual(parseFloat(body));
      await f.context.close();
    });

    it("no match: the message with the query, the pinned note stays, the value is unchanged", async () => {
      const f = await newReport();
      const was = norm(await f.trigger.innerText());
      await openMenu(f);
      await f.search.fill("zzz");
      await f.page.getByText("No dashboard with KPI cards matches “zzz”.").waitFor();
      expect(await f.page.getByText(NOTE, { exact: true }).isVisible()).toBe(true);
      expect(await f.options.count()).toBe(0);
      await f.page.keyboard.press("Escape");
      expect(norm(await f.trigger.innerText())).toBe(was);
      await f.context.close();
    });

    it("opening from New report sends no GET /dashboards/{id} for any row", async () => {
      const f = await newReport();
      const n0 = f.reqs.length;
      await openMenu(f);
      await f.page.waitForTimeout(300);
      const gets = f.reqs.slice(f.mark).filter((r: Req) => r.method === "GET");
      const one = gets.filter((r: Req) => /\/dashboards\/[0-9a-f-]{36}$/.test(path(r)));
      // at most the one chosen (preselected) dashboard, never one per row
      expect(
        one.map((r: Req) => r.url),
        "per-row reads",
      ).toHaveLength(Math.min(one.length, 1));
      expect(gets.filter((r: Req) => path(r) === "/api/v1/dashboards").length).toBeLessThanOrEqual(
        1,
      );
      expect(gets.filter((r: Req) => path(r) === "/api/v1/sources").length).toBeLessThanOrEqual(1);
      void n0;
      await f.context.close();
    });

    it("the dialog does not jump while it fills: the height and the trigger text settle at once", async () => {
      const o = await open("/alerts/reports", "E");
      await o.page.getByRole("button", { name: "New report" }).waitFor();
      await o.page.evaluate(() => {
        const w = window as Any;
        w.__log = [];
        const tick = () => {
          const d = document.querySelector('[role="dialog"]');
          if (d) {
            const b = [...d.querySelectorAll("button")].find((x) =>
              /^Dashboard\b/.test(x.getAttribute("aria-label") ?? x.textContent ?? ""),
            );
            w.__log.push(
              `${Math.round(d.getBoundingClientRect().height)}|${(b?.textContent ?? "").trim()}`,
            );
          }
          requestAnimationFrame(tick);
        };
        tick();
      });
      await o.page.getByRole("button", { name: "New report" }).click();
      await o.page.getByRole("dialog", { name: "Email report" }).waitFor();
      await o.page.waitForTimeout(1200);
      const log: string[] = await o.page.evaluate(() => (window as Any).__log);
      const distinct = [...new Set(log)];
      expect(distinct.length, distinct.join(" // ")).toBeLessThanOrEqual(1);
      await o.context.close();
    });

    it("from a dashboard's ⋯ → Email report… the Dashboard is read-only and shows the title", async () => {
      const o = await open(`/dashboards/${ids.sales}`, "E");
      await o.page.getByRole("heading", { level: 1 }).waitFor();
      await settle(o.page);
      await o.page.getByRole("button", { name: "Dashboard actions" }).click();
      await o.page.getByRole("menuitem", { name: "Email report…" }).click();
      const dlg = o.page.getByRole("dialog", { name: "Email report" });
      await dlg.waitFor();
      const dash = dlg.getByRole("textbox", { name: "Dashboard" });
      expect(await dash.inputValue()).toBe("Sales");
      expect(await dlg.getByRole("button", { name: /^Dashboard\b/ }).count()).toBe(0);
      await dash.click();
      await dash.press("Enter");
      await dash.press("ArrowDown");
      expect(await o.page.getByRole("listbox").count()).toBe(0);
      await o.context.close();
    });
  });

  describe("The cards of a dashboard with a KPI card", () => {
    it("Choose cards lists the KpiCards only", async () => {
      const f = await newReport();
      await openMenu(f);
      await f.options
        .filter({ hasText: /^Shop sales/ })
        .first()
        .click();
      await f.dlg.getByRole("radio", { name: "Choose cards" }).check();
      expect(await f.dlg.getByRole("checkbox").count()).toBe(2);
      await f.context.close();
    });

    it("a saved report whose dashboard lost its last KPI card: the line, Save works, no stale card id is sent", async () => {
      const o = await open("/alerts/reports", "E");
      await o.page.getByRole("button", { name: "pt lost", exact: true }).click();
      const dlg = o.page.getByRole("dialog", { name: "Edit report" });
      await dlg.waitFor();
      await dlg
        .getByText("This dashboard has no KPI cards. Add one to email this dashboard.")
        .waitFor();
      expect(await dlg.getByRole("radio", { name: "Choose cards" }).count()).toBe(0);
      expect(
        await dlg.getByText("This dashboard has no KPI cards left for the report.").count(),
      ).toBe(0);
      await dlg.getByRole("textbox", { name: "Name" }).fill("pt lost renamed");
      const save = dlg.getByRole("button", { name: "Save" });
      expect(await save.isEnabled()).toBe(true);
      await save.click();
      await dlg.waitFor({ state: "detached" });
      const p = o.reqs.filter(
        (r: Req) => r.method === "PATCH" && path(r).endsWith(`/reports/${ids.lostReport}`),
      );
      expect(p).toHaveLength(1);
      expect(p[0]!.status).toBeLessThan(300);
      expect(JSON.parse(p[0]!.body!).widgetIds ?? []).not.toContain("leads-total");
      await o.context.close();
    });

    it("the no_widgets error shows only the error Notice, not the line", async () => {
      const o = await open("/alerts/reports", "E");
      await o.page.getByRole("button", { name: "pt no_widgets", exact: true }).click();
      const dlg = o.page.getByRole("dialog", { name: "Edit report" });
      await dlg.waitFor();
      await dlg.getByText("This dashboard has no KPI cards left for the report.").first().waitFor();
      expect(
        await dlg
          .getByText("This dashboard has no KPI cards. Add one to email this dashboard.")
          .count(),
      ).toBe(0);
      await o.context.close();
    });

    it("the deleted-card bug: choosing cards after one was deleted sends only valid ids, no 422", async () => {
      const o = await open("/alerts/reports", "E");
      await o.page.getByRole("button", { name: "pt deleted card", exact: true }).click();
      const dlg = o.page.getByRole("dialog", { name: "Edit report" });
      await dlg.waitFor();
      expect(await dlg.getByRole("radio", { name: "Choose cards" }).isChecked()).toBe(true);
      expect(await dlg.getByRole("checkbox", { name: "Revenue" }).count()).toBe(0);
      expect(await dlg.getByRole("checkbox", { name: "Orders today" }).isChecked()).toBe(true);
      await dlg.getByRole("checkbox", { name: "Refund rate" }).check();
      await dlg.getByRole("button", { name: "Save" }).click();
      await dlg.waitFor({ state: "detached" });
      const p = o.reqs.filter(
        (r: Req) => r.method === "PATCH" && path(r).endsWith(`/reports/${ids.delReport}`),
      );
      expect(p).toHaveLength(1);
      expect(p[0]!.status).not.toBe(422);
      expect(p[0]!.status).toBeLessThan(300);
      expect([...JSON.parse(p[0]!.body!).widgetIds].sort()).toEqual(["leads-total", "refund-rate"]);
      await o.context.close();
    });
  });

  describe("Layout and accessibility", () => {
    for (const [label, opts] of [
      ["light 1440", {}],
      ["dark 375", { dark: true, width: 375 }],
    ] as const)
      it(`the open menu has no axe violations and no horizontal overflow (${label})`, async () => {
        const f = await newReport("E", opts);
        await openMenu(f);
        await f.page.waitForTimeout(1000);
        const res = await new AxeBuilder({ page: f.page }).withTags(TAGS).analyze();
        expect(
          res.violations.map(
            (v: Any) =>
              `${v.id}: ${v.nodes[0]?.html?.slice(0, 120)} ${JSON.stringify(v.nodes[0]?.any?.[0]?.data)}`,
          ),
        ).toEqual([]);
        expect(
          await f.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        expect(await f.page.getByText(NOTE, { exact: true }).isVisible()).toBe(true);
        await f.context.close();
      });
  });

  describe("Control: the Time zone menu in the same dialog", () => {
    it("the open Time zone menu (selected row included) has no axe violations, as the Dashboard menu must not", async () => {
      const f = await newReport();
      await f.dlg.getByRole("button", { name: /^Time zone / }).click();
      await f.page.getByRole("combobox", { name: /^Search/ }).waitFor();
      await f.page.waitForTimeout(1000);
      const res = await new AxeBuilder({ page: f.page }).withTags(TAGS).analyze();
      expect(res.violations.map((v: Any) => v.id)).toEqual([]);
      await f.context.close();
    });
  });

  describe("When nothing can send the report (email off, no webhook)", () => {
    beforeAll(async () => {
      if (!ready) return;
      await startB();
      // the saved reports: one paused (not manual) and one in error, both with an address (a channel warning)
      await q(
        "UPDATE jobs SET enabled=false, disabled_reason='creator_token_revoked' WHERE id = $1",
        [ids.shopReport],
      );
      await parkJobs();
    }, 120_000);

    for (const [who, body, link] of [
      [
        "admin",
        "Email isn't set up on this server and there are no webhooks. Set up email on the server, or add a webhook in Settings → Webhooks.",
        true,
      ],
      [
        "E",
        "Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook.",
        false,
      ],
    ] as const)
      it(`${who === "E" ? "editor" : "admin"}, new report: the Notice first, no Email or Webhooks, ${link ? "with" : "no"} link`, async () => {
        const f = await newReport(who);
        const t = f.dlg.getByText("A report can't be sent yet");
        await t.waitFor();
        expect(norm(await f.dlg.innerText())).toContain(body);
        const ny = (await t.boundingBox())!.y;
        expect(ny).toBeLessThan((await f.name.boundingBox())!.y);
        expect(await f.dlg.getByRole("textbox", { name: "Email" }).count()).toBe(0);
        expect(await f.dlg.getByText("Webhooks", { exact: true }).count()).toBe(0);
        const a = f.dlg.getByRole("link", { name: "Settings → Webhooks" });
        if (link) expect(await a.getAttribute("href")).toMatch(/#\/settings\/webhooks$/);
        else expect(await f.dlg.getByRole("link").count()).toBe(0);
        await f.context.close();
      });

    it("Create report says why by hover and by keyboard, is aria-disabled, and sends nothing", async () => {
      const f = await newReport();
      await f.name.fill("pt nothing");
      expect(await f.create.getAttribute("aria-disabled")).toBe("true");
      expect(await f.create.getAttribute("disabled")).toBeNull();
      await f.create.hover();
      await f.page.getByText("Nothing can send this report").first().waitFor();
      await f.name.focus();
      await f.page.mouse.move(0, 0);
      await f.page.getByText("Nothing can send this report").first().waitFor({ state: "hidden" });
      await f.page.keyboard.press("Tab");
      await f.page.keyboard.press("Tab").catch(() => undefined);
      await f.create.focus();
      await f.page.getByText("Nothing can send this report").first().waitFor();
      await f.create.click({ force: true });
      await f.create.press("Enter");
      await f.page.waitForTimeout(300);
      expect(
        f.reqs.filter((r: Req) => r.method === "POST" && path(r).endsWith("/reports")),
      ).toHaveLength(0);
      await f.context.close();
    });

    it("saved report: 'This report can't be sent' first, then the paused Notice, no per-channel warning; Send test and Save disabled, Preview enabled", async () => {
      const r = await s.api("GET", `/api/v1/reports/${ids.shopReport}`, undefined, {
        token: tok.E,
      });
      expect(r.body.warnings?.length, "the stored address is unavailable now").toBeGreaterThan(0);
      const o = await open("/alerts/reports", "E");
      await o.page.getByRole("button", { name: "pt shop", exact: true }).click();
      const dlg = o.page.getByRole("dialog", { name: "Edit report" });
      await dlg.waitFor();
      await dlg.getByText("This report can't be sent", { exact: true }).waitFor();
      const text = norm(await dlg.innerText());
      expect(text).toContain(
        "Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook.",
      );
      const first = text.indexOf("This report can't be sent");
      const paused = text.search(/paused|revoked|token/i);
      expect(paused, text).toBeGreaterThan(first);
      expect(await dlg.getByRole("link").count()).toBe(0);
      // the notices of the dialog, in order: first the can't-be-sent one, then the paused one, nothing else
      const notices = await dlg
        .locator('[role="status"], [role="alert"], [class*="otice"]')
        .allInnerTexts();
      const flat = notices.map((x: string) => norm(x)).filter(Boolean);
      expect(flat[0], flat.join(" || ")).toContain("This report can't be sent");
      expect(
        flat.filter(
          (t: string) =>
            /unavailable|not available|isn't available|channel/i.test(t) &&
            !t.includes("Email isn't set up"),
        ),
      ).toEqual([]);
      const send = dlg.getByRole("button", { name: "Send test" });
      const save = dlg.getByRole("button", { name: "Save" });
      for (const b of [send, save]) {
        expect(await b.getAttribute("aria-disabled")).toBe("true");
        await b.hover();
        await o.page.getByText("Nothing can send this report").first().waitFor();
        await o.page.mouse.move(0, 0);
        await b.focus();
        await o.page.getByText("Nothing can send this report").first().waitFor();
      }
      await send.click({ force: true });
      await save.click({ force: true });
      await o.page.waitForTimeout(300);
      expect(
        o.reqs.filter(
          (x: Req) =>
            x.method !== "GET" &&
            /\/test$|\/reports\/[0-9a-f-]+$/.test(path(x)) &&
            x.method !== "GET",
        ),
      ).toHaveLength(0);
      const preview = dlg.getByRole("button", { name: "Preview email" });
      expect(await preview.getAttribute("aria-disabled")).not.toBe("true");
      await preview.click();
      await dlg.getByText(/^Subject:/).waitFor();
      expect(
        o.reqs.filter((x: Req) => x.method === "POST" && path(x).endsWith("/run")),
      ).toHaveLength(1);
      await o.context.close();
    });

    it("a report in error keeps its error Notice under the first Notice", async () => {
      const o = await open("/alerts/reports", "E");
      await o.page.getByRole("button", { name: "pt no_widgets", exact: true }).click();
      const dlg = o.page.getByRole("dialog", { name: "Edit report" });
      await dlg.waitFor();
      await dlg.getByText("This dashboard has no KPI cards left for the report.").first().waitFor();
      const t = norm(await dlg.innerText());
      expect(t.indexOf("This report can't be sent")).toBeGreaterThanOrEqual(0);
      expect(t.indexOf("This dashboard has no KPI cards left for the report.")).toBeGreaterThan(
        t.indexOf("This report can't be sent"),
      );
      await o.context.close();
    });

    it("the row menu still offers Pause/Resume and Delete report", async () => {
      const o = await open("/alerts/reports", "E");
      await o.page.getByRole("button", { name: "Actions for pt deleted card" }).click();
      expect(await o.page.getByRole("menuitem", { name: /^(Pause|Resume)/ }).count()).toBe(1);
      expect(await o.page.getByRole("menuitem", { name: "Delete report" }).count()).toBe(1);
      await o.context.close();
    });

    it("one channel exists (a webhook): no Notice, the webhooks list, Create report follows the name only", async () => {
      const w = await s.api(
        "POST",
        "/api/v1/webhooks",
        { name: "pt hook", url: `https://localhost:${hookPort}/h` },
        { token: tok.admin },
      );
      expect(w.status, JSON.stringify(w.body)).toBeLessThan(300);
      const f = await newReport();
      await f.dlg.getByText("Webhooks", { exact: true }).first().waitFor();
      expect(await f.dlg.getByText("A report can't be sent yet").count()).toBe(0);
      expect(await f.create.getAttribute("aria-disabled")).not.toBe("true");
      await f.name.fill("x");
      expect(await f.create.isEnabled()).toBe(true);
      await f.context.close();
      await s.api("DELETE", `/api/v1/webhooks/${w.body.id}`, undefined, { token: tok.admin });
    });
  });

  describe("No dashboard has a KPI card", () => {
    beforeAll(async () => {
      if (!ready) return;
      for (const d of (await api("GET", "/dashboards")).dashboards as Any[])
        if (!["Charts only", "Board"].includes(d.title)) await api("DELETE", `/dashboards/${d.id}`);
    }, 60_000);

    it("Dashboard is read-only 'No dashboards with KPI cards': no menu by click, Enter or ArrowDown; the line; Create disabled", async () => {
      const f = await newReport();
      const dash = f.dlg.getByRole("textbox", { name: "Dashboard" });
      expect(await dash.inputValue()).toBe("No dashboards with KPI cards");
      expect(await dash.isEditable()).toBe(false);
      expect(await f.dlg.getByRole("button", { name: /^Dashboard\b/ }).count()).toBe(0);
      await dash.click();
      await dash.press("Enter");
      await dash.press("ArrowDown");
      expect(await f.page.getByRole("listbox").count()).toBe(0);
      expect(await f.page.getByRole("combobox", { name: /^Search/ }).count()).toBe(0);
      await f.dlg
        .getByText(
          "None of the dashboards you can edit has a KPI card. Add one to a dashboard first.",
        )
        .waitFor();
      expect(await f.dlg.getByRole("radio", { name: "Choose cards" }).count()).toBe(0);
      await f.name.fill("pt named");
      expect(await f.create.isDisabled()).toBe(true);
      await f.context.close();
    });

    it("the Reports page button says nothing about it", async () => {
      const o = await open("/alerts/reports", "E");
      const b = o.page.getByRole("button", { name: "New report" });
      await b.waitFor();
      expect(await b.getAttribute("aria-disabled")).not.toBe("true");
      expect(await b.isEnabled()).toBe(true);
      await b.hover();
      await o.page.waitForTimeout(500);
      expect(await o.page.getByRole("tooltip").count()).toBe(0);
      await o.context.close();
    });

    it("from a dashboard with no KPI card: the menu item stays enabled; the dialog explains; Create disabled", async () => {
      const id = (await api("GET", "/dashboards")).dashboards.find(
        (d: Any) => d.title === "Charts only",
      ).id;
      const o = await open(`/dashboards/${id}`, "E");
      await o.page.getByRole("heading", { level: 1 }).waitFor();
      await settle(o.page);
      await o.page.getByRole("button", { name: "Dashboard actions" }).click();
      const item = o.page.getByRole("menuitem", { name: "Email report…" });
      expect(await item.getAttribute("aria-disabled")).not.toBe("true");
      expect(await item.isEnabled()).toBe(true);
      await item.click();
      const dlg = o.page.getByRole("dialog", { name: "Email report" });
      await dlg.waitFor();
      await dlg
        .getByText("This dashboard has no KPI cards. Add one to email this dashboard.")
        .waitFor();
      expect(await dlg.getByRole("radio", { name: "All KPI cards" }).count()).toBe(0);
      await dlg.getByRole("textbox", { name: "Name" }).fill("pt x");
      expect(await dlg.getByRole("button", { name: "Create report" }).isDisabled()).toBe(true);
      await o.context.close();
    });
  });
});
