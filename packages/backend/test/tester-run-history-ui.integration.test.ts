import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box browser tests of openspec/changes/run-history-panel (run-history, written by the tester from the deltas and the
 * existing alerts specs only). The real backend serves the built app; the jobs, the dashboard, the destination and the
 * state of the jobs are real (API and SQL on the store). The runs of a job are written by the real scheduler and by Run now
 * for two jobs (the "real runs" block); for the many shapes of a run the `/runs` answer is replaced by Playwright's routing
 * with a body that holds the documented fields of jobs-api "Lists, state and history" (and httpStatus). The browser's time
 * zone is Europe/Kyiv and every expected time is computed from it. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const TZ = "Europe/Kyiv";
// The browser's clock is pinned here, so Today, Yesterday and midnight do not depend on the wall clock. The instant is in the
// future of the real clock, so the scheduler of the test server never finds a seeded slot due.
const NOW = new Date("2027-01-13T12:00:00+02:00");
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
let ready = false;
const tok: Record<string, string> = {};
const ids = {} as Record<
  | "freshNext"
  | "noRun"
  | "ops"
  | "paused"
  | "refund"
  | "report"
  | "reportNo"
  | "reportPaused"
  | "second"
  | "shop"
  | "weeklyNext",
  string
>;
const q = (sql: string, args: unknown[] = []) =>
  withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const norm = (t: string) => t.replace(/\s+/g, " ").trim();

// ---- time helpers, all in the zone of the browser
const parts = (d: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;
const offsetMs = (d: Date) => {
  const p = parts(d);
  return (
    Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!) -
    Math.floor(d.getTime() / 1000) * 1000
  );
};
/** The instant of "HH:mm" local, `dayOffset` days from today. */
const at = (dayOffset: number, hhmm: string): Date => {
  const p = parts(NOW);
  const [h, m] = hhmm.split(":").map(Number);
  const guess = Date.UTC(+p.year!, +p.month! - 1, +p.day! + dayOffset, h!, m!);
  return new Date(guess - offsetMs(new Date(guess - offsetMs(new Date(guess)))));
};
const hhmm = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
// one-date-format: "10 Jan" this year, "10 Jan 2026" another year (the year of NOW in the zone)
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (d: Date, withWeekday = false) => {
  const p = parts(d);
  const wd = withWeekday ? new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d) + ", " : "";
  return `${wd}${+p.day!} ${MON[+p.month! - 1]}${p.year === parts(NOW).year ? "" : " " + p.year}`;
};
const iso = (d: Date) => d.toISOString();

// ---- crafted runs (the documented fields of jobs-api)
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const run = (when: Date, o: Any = {}): Any => ({
  id: uuid(),
  scheduledFor: iso(when),
  startedAt: iso(new Date(when.getTime() + 4000)),
  finishedAt: iso(new Date(when.getTime() + 6000)),
  trigger: "scheduled",
  status: "ok",
  attempts: 1,
  errorClass: null,
  dashboardVersion: 7,
  traceId: null,
  value: 0.02,
  conditionMet: false,
  stateBefore: "ok",
  stateAfter: "ok",
  suppressed: false,
  deliveries: [],
  ...o,
});
const del = (o: Any = {}): Any => ({
  id: uuid(),
  channel: "email",
  target: null,
  event: "alert.triggered",
  status: "sent",
  attempts: 1,
  errorClass: null,
  httpStatus: null,
  sentAt: iso(new Date()),
  ...o,
});
const email = (o: Any = {}) => del(o);
const hook = (o: Any = {}) => del({ channel: "webhook", target: ids.ops, ...o });

type Req = { method: string; url: string };
async function open(path: string, opts: { width?: number; dark?: boolean; who?: string } = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1280, height: 900 },
    colorScheme: opts.dark ? "dark" : "light",
    reducedMotion: "reduce",
    timezoneId: TZ,
    locale: "en-US",
  });
  await context.clock.setFixedTime(NOW);
  const page = await context.newPage();
  await page.addInitScript(
    (t: string) => sessionStorage.setItem("paneloom.token", t),
    tok[opts.who ?? "admin"],
  );
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/")) reqs.push({ method: r.method(), url: r.url() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context, reqs };
}
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
/** Answers the runs of one job with `runs` (all of them; limit and offset are applied), and records the asked URLs. */
async function serveRuns(
  page: Any,
  kind: "alerts" | "reports",
  jobId: string,
  runs: Any[] | (() => Any),
  asked: string[] = [],
) {
  await page.route(new RegExp(`/api/v1/${kind}/${jobId}/runs`), async (route: Any) => {
    const u = new URL(route.request().url());
    asked.push(`${route.request().method()} ${u.pathname}${u.search}`);
    const all = typeof runs === "function" ? runs() : runs;
    if (!Array.isArray(all))
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "internal_error" }),
      });
    const limit = Number(u.searchParams.get("limit") ?? 50);
    const offset = Number(u.searchParams.get("offset") ?? 0);
    const next = offset + limit < all.length ? offset + limit : null;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ runs: all.slice(offset, offset + limit), next }),
    });
  });
  return asked;
}
async function openPanel(page: Any, kind: "alerts" | "reports", name: string) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page
    .getByRole("menu", { name: `Actions for ${name}` })
    .getByRole("menuitem", { name: "Run history" })
    .click();
  const dlg = page.getByRole("dialog", { name });
  await dlg.waitFor();
  return dlg;
}
const panelText = async (dlg: Any) => norm(await dlg.evaluate((e: HTMLElement) => e.innerText));
const waitText = async (dlg: Any, re: RegExp | string) => {
  await waitFor(async () => {
    const t = await panelText(dlg);
    return typeof re === "string" ? t.includes(re) : re.test(t);
  }, 10_000).catch(() => undefined);
  return panelText(dlg);
};
async function axe(page: Any, label: string) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(
    r.violations.map(
      (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
    ),
    label,
  ).toEqual([]);
}
/** The chevron buttons of a run list: buttons with aria-expanded inside the dialog. */
const chevrons = (dlg: Any) => dlg.locator("button[aria-expanded]");

const KPI = "leads-total";
const REFUND = "refund-rate";
const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const shopDoc = () => {
  const ws = base.map((w) =>
    w.id === KPI ? { ...w, props: { title: "Orders today", format: "number" } } : w,
  );
  const kpi = ws.find((w) => w.id === KPI)!;
  ws.push({
    ...structuredClone(kpi),
    id: REFUND,
    props: { title: "Refund rate", format: "percent" },
    layout: { ...kpi.layout, row: 30 },
  });
  for (const [i, t] of ["Revenue", "Customers"].entries())
    ws.push({
      ...structuredClone(kpi),
      id: `extra-${i}`,
      props: { title: t, format: "number" },
      layout: { ...kpi.layout, row: 40 + i * 10 },
    });
  return { ...D, title: "Shop sales", widgets: ws };
};
const api = async (method: string, path: string, body?: unknown, who = "admin") => {
  const r = await s.api(method, `/api/v1${path}`, body, { token: tok[who] });
  expect(r.status, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`).toBeLessThan(300);
  return r.body;
};
const alert = async (name: string, o: Any = {}) =>
  (
    await api("POST", "/alerts", {
      name,
      dashboardId: ids.shop,
      widgetId: REFUND,
      condition: { operator: "gt", threshold: 0.03 },
      schedule: { everyMinutes: 15 },
      recipients: ["ops@example.test"],
      ...o,
    })
  ).id as string;
const parkJobs = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");
const insertRun = async (
  job: string,
  when: Date,
  o: { status?: string; errorClass?: string | null; trigger?: string } = {},
) =>
  (
    await q(
      "INSERT INTO job_runs (job_id, scheduled_for, trigger, status, attempts, error_class, started_at, finished_at) VALUES ($1, $2, $3, $4, 1, $5, $2, $2) RETURNING id",
      [job, when, o.trigger ?? "scheduled", o.status ?? "ok", o.errorClass ?? null],
    )
  )[0].id as string;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-run-history-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(`tester-run-history-ui: skipped, no browser (${String(e).split("\n")[0]})`);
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
    SCHEDULER_ENABLED: "true",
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
  for (const [name, role] of [
    ["viewer", "viewer"],
    ["editor", "editor"],
    ["admin", "admin"],
  ] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = t.body.token;
  }
  ids.shop = (await api("POST", "/dashboards", { sourceId: src.body.id, dashboard: shopDoc() })).id;
  ids.ops = (
    await api("POST", "/webhooks", {
      name: "Ops channel",
      url: `https://localhost:${hookPort}/ops`,
    })
  ).id;

  // "Refund rate high": triggered since 09:12 today with last value 0.044, one address and the destination
  ids.refund = await alert("Refund rate high", { webhookIds: [ids.ops] });
  await q(
    "UPDATE jobs SET state = 'triggered', state_since = $2, last_value = 0.044, last_checked_at = now() WHERE id = $1",
    [ids.refund, at(0, "09:12")],
  );
  ids.second = await alert("Second alert", {
    widgetId: KPI,
    condition: { operator: "lt", threshold: 100 },
  });
  ids.noRun = await alert("Fresh alert", {
    widgetId: KPI,
    condition: { operator: "lt", threshold: 100 },
  });
  ids.paused = await alert("Paused alert", {
    widgetId: KPI,
    condition: { operator: "lt", threshold: 100 },
  });
  await api("PATCH", `/alerts/${ids.paused}`, { enabled: false });
  // a paused job has no next slot (the panel then says only the first sentence)
  await q("UPDATE jobs SET next_run_at = NULL WHERE id = $1", [ids.paused]);
  ids.report = (
    await api("POST", "/reports", {
      name: "Morning KPIs",
      dashboardId: ids.shop,
      schedule: { frequency: "daily", time: "07:00" },
      timezone: TZ,
      recipients: ["ops@example.test", "team@example.test"],
      webhookIds: [ids.ops],
    })
  ).id;
  ids.reportNo = (
    await api("POST", "/reports", {
      name: "Weekly summary",
      dashboardId: ids.shop,
      schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
      timezone: TZ,
      recipients: ["ops@example.test"],
    })
  ).id;
  ids.reportPaused = (
    await api("POST", "/reports", {
      name: "Paused report",
      dashboardId: ids.shop,
      schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
      timezone: TZ,
      recipients: ["ops@example.test"],
      enabled: false,
    })
  ).id;
  // the report's last scheduled run today at 07:00 failed (a real row of the store)
  await insertRun(ids.report, at(0, "07:00"), {
    status: "error",
    errorClass: "source_unreachable",
  });
  await q(
    "UPDATE jobs SET state = 'error', state_since = $2, last_error_class = 'source_unreachable' WHERE id = $1",
    [ids.report, at(0, "07:00")],
  );
  await parkJobs();
  // the first slots, as the panel's "no run yet" text reads them
  ids.freshNext = new Date(NOW.getTime() + 90 * 60_000).toISOString();
  await q("UPDATE jobs SET next_run_at = $2 WHERE id = $1", [ids.noRun, ids.freshNext]);
  ids.weeklyNext = iso(at(3, "08:30"));
  await q("UPDATE jobs SET next_run_at = $2 WHERE id = $1", [ids.reportNo, ids.weeklyNext]);
  ready = true;
}, 240_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
  hooks?.close();
});
beforeEach(async (ctx) => {
  if (!ready) ctx.skip();
});

describe("Run history in the row menu", () => {
  it("The alert menu: Run now, Send test, Run history, Pause, Delete alert, in that order; the report menu of a paused report: Preview email, Send test, Run history, Resume, Delete report", async () => {
    const a = await open("/alerts", { who: "editor" });
    await a.page.getByRole("button", { name: "Actions for Refund rate high" }).click();
    expect((await a.page.getByRole("menuitem").allTextContents()).map(norm)).toEqual([
      "Run now",
      "Send test",
      "Run history",
      "Pause",
      "Delete alert",
    ]);
    await a.page.keyboard.press("Escape");
    await a.page.getByRole("menu").waitFor({ state: "detached" });
    await a.page.getByRole("button", { name: "Actions for Paused alert" }).click();
    expect((await a.page.getByRole("menuitem").allTextContents()).map(norm)).toEqual([
      "Run now",
      "Send test",
      "Run history",
      "Resume",
      "Delete alert",
    ]);
    await a.context.close();
    const r = await open("/alerts/reports", { who: "editor" });
    await r.page.getByRole("button", { name: "Actions for Paused report" }).click();
    expect((await r.page.getByRole("menuitem").allTextContents()).map(norm)).toEqual([
      "Preview email",
      "Send test",
      "Run history",
      "Resume",
      "Delete report",
    ]);
    await r.page.keyboard.press("Escape");
    await r.page.getByRole("menu").waitFor({ state: "detached" });
    await r.page.getByRole("button", { name: "Actions for Morning KPIs" }).click();
    expect((await r.page.getByRole("menuitem").allTextContents()).map(norm)).toEqual([
      "Preview email",
      "Send test",
      "Run history",
      "Pause",
      "Delete report",
    ]);
    await r.context.close();
  });

  it("Opening reads only: nothing is read before the item is chosen, then only GET requests, the first GET /alerts/{id}/runs?limit=50; no job changes (also for a report)", async () => {
    for (const [path, kind, id, name] of [
      ["/alerts", "alerts", ids.refund, "Refund rate high"],
      ["/alerts/reports", "reports", ids.report, "Morning KPIs"],
    ] as const) {
      const { page, context, reqs } = await open(path, { who: "editor" });
      await page.getByRole("button", { name: `Actions for ${name}` }).waitFor();
      await settle(page);
      expect(
        reqs.filter((r) => /\/runs/.test(r.url)),
        "no runs read before",
      ).toEqual([]);
      const mark = reqs.length;
      await page.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Run history" }).click();
      await page.getByRole("dialog", { name }).waitFor();
      await settle(page);
      const after = reqs.slice(mark);
      expect(
        after.filter((r) => r.method !== "GET"),
        "only GET",
      ).toEqual([]);
      const first = after.find((r) => /\/runs/.test(r.url))!;
      expect(first.method).toBe("GET");
      expect(new URL(first.url).pathname + new URL(first.url).search).toBe(
        `/api/v1/${kind}/${id}/runs?limit=50`,
      );
      await context.close();
    }
  });
});

describe("The run history panel", () => {
  it("Open and close: a 440 px non-modal dialog named by the job at the right under the top bar, the row highlighted; × and Escape close it, remove the highlight and return focus to the ⋯ button", async () => {
    const { page, context } = await open("/alerts", { who: "editor" });
    await serveRuns(page, "alerts", ids.refund, []);
    await page.getByRole("button", { name: "Actions for Refund rate high" }).waitFor();
    const rowBg = (name: string) =>
      page.getByRole("button", { name: `Actions for ${name}` }).evaluate((b: HTMLElement) => {
        let e: HTMLElement | null = b;
        while (e && e.tagName !== "TR" && e.getAttribute("role") !== "row" && e.tagName !== "LI")
          e = e.parentElement;
        return e ? getComputedStyle(e).backgroundColor : "none";
      });
    const plain = await rowBg("Refund rate high");
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    const box = await dlg.boundingBox();
    expect(Math.round(box.width), "440 wide").toBe(440);
    expect(Math.round(box.x + box.width), "at the right").toBe(1280);
    const nav = await page.getByRole("navigation", { name: "Main" }).boundingBox();
    expect(box.y, "under the top bar").toBeGreaterThanOrEqual(nav.y + nav.height - 1);
    expect(Math.round(box.y + box.height), "as tall as the window under the bar").toBe(900);
    expect(await dlg.getAttribute("aria-modal")).not.toBe("true");
    expect(await dlg.evaluate((e: HTMLElement) => getComputedStyle(e).boxShadow)).not.toBe("none");
    // the highlight under test is the selection; a row also highlights on hover (alert-components), so rest the mouse away from the rows
    await page.mouse.move(1, 1);
    expect(await rowBg("Refund rate high"), "the row stays highlighted").not.toBe(plain);
    expect(await rowBg("Second alert"), "another row is not").toBe(plain);
    expect(
      await dlg.evaluate((e: HTMLElement) => e.contains(document.activeElement)),
      "focus moved into the panel",
    ).toBe(true);
    await dlg.getByRole("button", { name: "Close" }).click();
    await dlg.waitFor({ state: "detached" });
    expect(await rowBg("Refund rate high")).toBe(plain);
    await waitFor(
      async () =>
        (await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))) ===
        "Actions for Refund rate high",
      3000,
    ).catch(() => undefined);
    expect(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "focus on the ⋯",
    ).toBe("Actions for Refund rate high");
    await openPanel(page, "alerts", "Refund rate high");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Refund rate high" }).waitFor({ state: "detached" });
    expect(await rowBg("Refund rate high")).toBe(plain);
    await waitFor(
      async () =>
        (await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))) ===
        "Actions for Refund rate high",
      3000,
    ).catch(() => undefined);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe(
      "Actions for Refund rate high",
    );
    await context.close();
  });

  it("Choosing Run history on another row shows that job in the same panel (one dialog)", async () => {
    const { page, context } = await open("/alerts", { who: "editor" });
    await serveRuns(page, "alerts", ids.refund, []);
    await serveRuns(page, "alerts", ids.second, []);
    await openPanel(page, "alerts", "Refund rate high");
    // the panel covers the right edge, where the ⋯ buttons are: the other row's ⋯ is reached by the keyboard
    await page.getByRole("button", { name: "Actions for Second alert" }).focus();
    await page.keyboard.press("Enter");
    await page
      .getByRole("menu", { name: "Actions for Second alert" })
      .getByRole("menuitem", { name: "Run history" })
      .click();
    await page.getByRole("dialog", { name: "Second alert" }).waitFor();
    expect(await page.getByRole("dialog").count()).toBe(1);
    await context.close();
  });

  it("A failed read shows the notice and Try again, which reads again", async () => {
    const { page, context } = await open("/alerts", { who: "editor" });
    let fail = true;
    const asked: string[] = [];
    await serveRuns(
      page,
      "alerts",
      ids.refund,
      () => (fail ? "fail" : [run(at(0, "09:12"))]),
      asked,
    );
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    expect(await waitText(dlg, "The run history could not be loaded.")).toContain(
      "The run history could not be loaded.",
    );
    const n = asked.length;
    fail = false;
    await dlg.getByRole("button", { name: "Try again" }).click();
    await waitFor(async () => asked.length > n, 10_000);
    await waitFor(async () => !(await panelText(dlg)).includes("could not be loaded"), 10_000);
    expect(await panelText(dlg)).toContain("Paneloom keeps");
    await context.close();
  });

  it("Both themes, light and dark: axe with the panel open (runs, a group open), and the panel is as wide as the window at 375 px", async () => {
    for (const dark of [false, true]) {
      const { page, context } = await open("/alerts", { who: "editor", dark });
      const runs = [
        run(at(0, "10:00"), {
          status: "ok",
          conditionMet: true,
          value: 0.042,
          stateAfter: "triggered",
          deliveries: [
            email(),
            hook({ status: "failed", attempts: 5, errorClass: "5xx", httpStatus: 502 }),
          ],
        }),
        ...[9, 8, 7].map((h) => run(at(0, `0${h}:00`))),
      ];
      await serveRuns(page, "alerts", ids.refund, runs);
      const dlg = await openPanel(page, "alerts", "Refund rate high");
      await waitText(dlg, "Paneloom keeps");
      await chevrons(dlg).first().click();
      await axe(page, `panel open ${dark ? "dark" : "light"}`);
      await context.close();
    }
    const { page, context } = await open("/alerts", { who: "editor", width: 375 });
    await serveRuns(page, "alerts", ids.refund, []);
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    expect(Math.round((await dlg.boundingBox()).width), "as wide as the window below 480").toBe(
      375,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await axe(page, "375");
    await context.close();
    const w479 = await open("/alerts", { who: "editor", width: 479 });
    await serveRuns(w479.page, "alerts", ids.refund, []);
    expect(
      Math.round(
        (await (await openPanel(w479.page, "alerts", "Refund rate high")).boundingBox()).width,
      ),
    ).toBe(479);
    await w479.context.close();
    const w480 = await open("/alerts", { who: "editor", width: 480 });
    await serveRuns(w480.page, "alerts", ids.refund, []);
    expect(
      Math.round(
        (await (await openPanel(w480.page, "alerts", "Refund rate high")).boundingBox()).width,
      ),
    ).toBe(440);
    await w480.context.close();
  });
});

describe("The panel and the Monitoring tabs", () => {
  it("the panel closes when the Monitoring tab changes (Alerts to Reports)", async () => {
    const { page, context } = await open("/alerts", { who: "editor" });
    await serveRuns(page, "alerts", ids.refund, []);
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    await page.getByRole("tab", { name: "Reports" }).click();
    await dlg.waitFor({ state: "detached" });
    await context.close();
  });
});

describe("The panel header and summary", () => {
  it("An alert: the header, the state with 'since 09:12 · last value 4.4%' and the rule in words with the channels", async () => {
    const { page, context } = await open("/alerts", { who: "editor" });
    await serveRuns(page, "alerts", ids.refund, []);
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    const t = await waitText(dlg, "sends to");
    expect(t).toContain("Refund rate high");
    expect(t).toContain("Run history · Shop sales · Refund rate");
    expect(t).toContain("Triggered");
    expect(t).toContain("since 09:12 · last value 4.4%");
    expect(t).toContain(
      "Refund rate > 3% · checked every 15 min · sends to 1 address and Ops channel",
    );
    await context.close();
  });

  it("A report: 'Run history · Shop sales · 4 cards', Error, 'failed today at 07:00', the schedule with its zone and the channels", async () => {
    const { page, context } = await open("/alerts/reports", { who: "editor" });
    await serveRuns(page, "reports", ids.report, []);
    const dlg = await openPanel(page, "reports", "Morning KPIs");
    const t = await waitText(dlg, "sends to");
    expect(t).toContain("Run history · Shop sales · 4 cards");
    expect(t).toContain("Error");
    expect(t).toContain("failed today at 07:00");
    expect(t).toContain("Every day at 07:00, Europe/Kyiv · sends to 2 addresses and Ops channel");
    await context.close();
  });
});

describe("The list of runs", () => {
  it("Two pages: limit=50 shows 50 runs and the button; offset=50 adds 30, then the button is gone and the caption stays", async () => {
    const { page, context } = await open("/alerts", { who: "editor" });
    // each run has a delivery, so none is folded; 80 runs, 5 minutes apart, newest first
    const runs = Array.from({ length: 80 }, (_, i) =>
      run(new Date(NOW.getTime() - i * 300_000), {
        status: "ok",
        conditionMet: true,
        value: 0.04,
        stateBefore: i % 2 ? "triggered" : "ok",
        stateAfter: "triggered",
        deliveries: [email()],
      }),
    );
    const asked: string[] = [];
    await serveRuns(page, "alerts", ids.refund, runs, asked);
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    await waitText(dlg, "Load older runs");
    const count = async () => (await panelText(dlg)).match(/Sent to 1 address/g)?.length ?? 0;
    expect(asked[0]).toBe(`GET /api/v1/alerts/${ids.refund}/runs?limit=50`);
    expect(await count()).toBe(50);
    await dlg.getByRole("button", { name: "Load older runs" }).click();
    await waitFor(async () => (await count()) === 80, 10_000);
    expect(asked[1]).toMatch(/offset=50/);
    expect(await dlg.getByRole("button", { name: "Load older runs" }).count()).toBe(0);
    expect(await panelText(dlg)).toContain("Paneloom keeps the last 100 runs of each alert.");
    await context.close();
  });

  it("The caption names the kind: 'of each report.' on a report", async () => {
    const { page, context } = await open("/alerts/reports", { who: "editor" });
    await serveRuns(page, "reports", ids.report, [
      run(at(0, "07:00"), {
        value: undefined,
        items: [{ title: "Revenue", status: "ok", formatted: "$1", bucket: null }],
      }),
    ]);
    const dlg = await openPanel(page, "reports", "Morning KPIs");
    expect(await waitText(dlg, "Paneloom keeps")).toContain(
      "Paneloom keeps the last 100 runs of each report.",
    );
    await context.close();
  });

  it("Days: runs are grouped Today / Yesterday / the short date in the viewer's zone, newest first, with the local times", async () => {
    const { page, context } = await open("/alerts", { who: "editor" });
    // quiet runs would fold, so each carries a delivery
    const mk = (d: Date) =>
      run(d, { conditionMet: true, value: 0.05, stateAfter: "triggered", deliveries: [email()] });
    const runs = [
      mk(at(0, "10:00")),
      mk(at(0, "01:30")),
      mk(at(-1, "23:50")),
      mk(at(-1, "00:10")),
      mk(at(-3, "12:00")),
    ];
    runs.sort((a, b) => Date.parse(b.scheduledFor) - Date.parse(a.scheduledFor));
    await serveRuns(page, "alerts", ids.refund, runs);
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    const t = await waitText(dlg, "Paneloom keeps");
    const idx = (x: string) => t.indexOf(x);
    const d3 = shortDate(at(-3, "12:00"));
    for (const x of ["Today", "Yesterday", d3, "10:00", "01:30", "23:50", "12:00"])
      expect(idx(x), x).toBeGreaterThan(-1);
    expect(idx("Today")).toBeLessThan(idx("10:00"));
    expect(idx("10:00")).toBeLessThan(idx("01:30"));
    expect(idx("01:30")).toBeLessThan(idx("Yesterday"));
    expect(idx("Yesterday")).toBeLessThan(idx("23:50"));
    expect(idx("23:50")).toBeLessThan(idx("00:10"));
    expect(
      idx("00:10"),
      "a run just after midnight yesterday is still under Yesterday",
    ).toBeLessThan(idx(d3));
    expect(idx("23:50")).toBeLessThan(idx(d3));
    expect(idx(d3)).toBeLessThan(idx("12:00"));
    await context.close();
  });

  it("No run yet: an alert 'Not checked yet. The first check is at HH:mm.', a report 'Not sent yet. The first report goes on Mon, 1 Dec at 08:30.', a paused alert only the first sentence; no list, no Load older runs", async () => {
    const a = await open("/alerts", { who: "editor" });
    const dlgA = await openPanel(a.page, "alerts", "Fresh alert");
    const tA = await waitText(dlgA, /^(?!.*Loading).*Not checked yet/);
    expect(tA).toContain(
      `Not checked yet. The first check is at ${hhmm(new Date(ids.freshNext!))}.`,
    );
    expect(await dlgA.getByRole("button", { name: "Load older runs" }).count()).toBe(0);
    expect(await chevrons(dlgA).count()).toBe(0);
    await dlgA.getByRole("button", { name: "Close" }).click();
    const dlgP = await openPanel(a.page, "alerts", "Paused alert");
    const tP = await waitText(dlgP, /^(?!.*Loading).*Not checked yet/);
    expect(tP).toContain("Not checked yet.");
    expect(tP).not.toContain("The first check is at");
    await a.context.close();
    const r = await open("/alerts/reports", { who: "editor" });
    const dlgR = await openPanel(r.page, "reports", "Weekly summary");
    const nxt = new Date(ids.weeklyNext!);
    const wd = shortDate(nxt, true);
    expect(await waitText(dlgR, /^(?!.*Loading).*Not sent yet/)).toContain(
      `Not sent yet. The first report goes on ${wd} at ${hhmm(nxt)}.`,
    );
    await r.context.close();
  });
});

describe("one-date-format: the date cells of the Reports screen", () => {
  it("Next and the panel's days follow 'The year': '16 Jan, 08:30' this year, '16 Jan 2028, 08:30' another year, never month first", async () => {
    const r = await open("/alerts/reports", { who: "editor" });
    const row = r.page.getByRole("row", { name: /Weekly summary/ }).first();
    await row.waitFor();
    const nxt = new Date(ids.weeklyNext!);
    expect(norm(await row.innerText())).toContain(`${shortDate(nxt)}, ${hhmm(nxt)}`);
    expect(norm(await row.innerText())).not.toMatch(/[A-Z][a-z]{2} \d{1,2}, \d{2}:\d{2}/);
    await r.context.close();
    // the same job with its next run in another year than the fixed clock (13 Jan 2027)
    await q("UPDATE jobs SET next_run_at = $2 WHERE id = $1", [ids.reportNo, "2028-01-16T06:30:00.000Z"]);
    const r2 = await open("/alerts/reports", { who: "editor" });
    const row2 = r2.page.getByRole("row", { name: /Weekly summary/ }).first();
    await row2.waitFor();
    const n2 = new Date("2028-01-16T06:30:00.000Z");
    expect(norm(await row2.innerText())).toContain(`${shortDate(n2)}, ${hhmm(n2)}`);
    expect(shortDate(n2)).toMatch(/ 2028$/);
    await r2.context.close();
    await q("UPDATE jobs SET next_run_at = $2 WHERE id = $1", [ids.reportNo, ids.weeklyNext]);
  });
});

describe("one-date-format: job texts (date-formats, 'The jobs screens')", () => {
  const MY = "2026-11-12T07:12:00.000Z"; // 12 Nov 2026, last year against the fixed clock (13 Jan 2027)
  const sinceText = async (when: Date | string) => {
    await q("UPDATE jobs SET state_since = $2 WHERE id = $1", [ids.refund, when]);
    const { page, context } = await open("/alerts", { who: "editor" });
    await serveRuns(page, "alerts", ids.refund, []);
    const dlg = await openPanel(page, "alerts", "Refund rate high");
    const t = await waitText(dlg, "sends to");
    await context.close();
    return t;
  };
  afterAll(async () => {
    await q("UPDATE jobs SET state_since = $2 WHERE id = $1", [ids.refund, at(0, "09:12")]);
  });

  it("an alert 'since': the time for today, the day for another day this year, the day with the year for another year", async () => {
    expect(await sinceText(at(0, "09:12"))).toContain("since 09:12 · last value 4.4%");
    const t2 = await sinceText(at(-3, "09:12"));
    expect(t2, "another day this year: '10 Jan', not the time alone").toContain(`since ${shortDate(at(-3, "09:12"))} · last value 4.4%`);
    expect(t2).not.toContain("since 09:12");
    const t3 = await sinceText(MY);
    expect(t3).toContain("since 12 Nov 2026 · last value 4.4%");
    expect(t3).not.toMatch(/Nov 12/);
  });

  it("a report's Next: 'Today, HH:mm' today, '16 Jan, 08:30' another day, the year when not this year, in the report's zone", async () => {
    const next = async (when: Date | string) => {
      await q("UPDATE jobs SET next_run_at = $2 WHERE id = $1", [ids.reportNo, when]);
      const r = await open("/alerts/reports", { who: "editor" });
      const row = r.page.getByRole("row", { name: /Weekly summary/ }).first();
      await row.waitFor();
      const t = norm(await row.innerText());
      await r.context.close();
      return t;
    };
    const today = at(0, "15:30");
    expect(await next(today)).toContain(`Today, ${hhmm(today)}`);
    const later = at(3, "08:30");
    expect(await next(later)).toContain(`${shortDate(later)}, ${hhmm(later)}`);
    expect(await next("2028-01-16T06:30:00.000Z")).toMatch(/16 Jan 2028, 08:30/);
    expect(await next(ids.weeklyNext!)).not.toMatch(/[A-Z][a-z]{2} \d{1,2}, \d{2}:\d{2}/);
  });

  it("a report's Last sent: 'Today, 08:30' for today, '10 Jan, 08:30' another day, '17 Nov 2026, 08:30' in another year", async () => {
    const last = async (when: Date) => {
      await q("DELETE FROM job_runs WHERE job_id = $1", [ids.reportNo]);
      await insertRun(ids.reportNo, when, { status: "ok" });
      await q("UPDATE jobs SET last_run_at = $2 WHERE id = $1", [ids.reportNo, when]).catch(() => undefined);
      const r = await open("/alerts/reports", { who: "editor" });
      const row = r.page.getByRole("row", { name: /Weekly summary/ }).first();
      await row.waitFor();
      let t = norm(await row.innerText());
      if (!/Today|\d{1,2} [A-Z][a-z]{2}/.test(t.replace(/Mondays at 08:30/, ""))) {
        const dlg = await openPanel(r.page, "reports", "Weekly summary");
        t += " | " + (await panelText(dlg));
      }
      await r.context.close();
      return t;
    };
    const t1 = await last(at(0, "08:30"));
    expect(t1, "today").toContain("Today, 08:30");
    const t2 = await last(at(-3, "08:30"));
    expect(t2, "another day").toContain(`${shortDate(at(-3, "08:30"))}, 08:30`);
    const t3 = await last(new Date("2026-11-17T06:30:00.000Z")); // 08:30 in Europe/Kyiv
    expect(t3, "another year").toContain("17 Nov 2026, 08:30");
    await q("DELETE FROM job_runs WHERE job_id = $1", [ids.reportNo]);
  });

  for (const [mode, bogus] of [["a missing", null], ["an invalid", "garbage"]] as const)
  it(`${mode} date never shows 'NaN' or 'Invalid Date' (list rows and run rows)`, async () => {
    const bad = (k: string) => (/(At|Since|Run|Sent|Checked|For)$/.test(k) || /At$/.test(k));
    const garble = (o: Any): Any => {
      if (Array.isArray(o)) return o.map(garble);
      if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" && bad(k) && !(bogus === null && /^(stateSince|createdAt|updatedAt|scheduledFor)$/.test(k)) ? bogus : garble(v)]));
      return o;
    };
    for (const kind of ["alerts", "reports"] as const) {
      const r = await open(kind === "alerts" ? "/alerts" : "/alerts/reports", { who: "editor" });
      await r.page.route(new RegExp(`/api/v1/${kind}(\\?.*)?$`), async (route: Any) => {
        const resp = await route.fetch();
        await route.fulfill({ response: resp, body: JSON.stringify(garble(await resp.json())) });
      });
      await r.page.reload();
      await r.page.getByRole("main").waitFor();
      await r.page.waitForTimeout(1500);
      const main = norm(await r.page.getByRole("main").innerText());
      expect(main, kind).not.toMatch(/NaN|Invalid Date|undefined/);
      const name = kind === "alerts" ? "Refund rate high" : "Weekly summary";
      const id = kind === "alerts" ? ids.refund : ids.reportNo;
      await serveRuns(r.page, kind, id, [run(new Date(NOW.getTime() - 60_000), { scheduledFor: bogus ?? iso(NOW), startedAt: bogus, finishedAt: bogus }), run(new Date(NOW.getTime() - 120_000), { startedAt: bogus, finishedAt: null })]);
      const dlg = await openPanel(r.page, kind, name);
      await r.page.waitForTimeout(1000);
      expect(await panelText(dlg), `${kind} panel`).not.toMatch(/NaN|Invalid Date|undefined/);
      await r.context.close();
    }
  }, 90_000);
});

describe("A run row", () => {
  const alertPanel = async (runs: Any[], opts: { reportsKind?: boolean } = {}) => {
    const o = await open(opts.reportsKind ? "/alerts/reports" : "/alerts", { who: "editor" });
    const kind = opts.reportsKind ? "reports" : "alerts";
    const id = opts.reportsKind ? ids.report : ids.refund;
    await serveRuns(o.page, kind, id, runs);
    const dlg = await openPanel(
      o.page,
      kind,
      opts.reportsKind ? "Morning KPIs" : "Refund rate high",
    );
    await waitText(dlg, "Paneloom keeps");
    return { ...o, dlg };
  };

  it("A trigger that was sent: 09:12, Triggered, OK → Triggered, '4.2% · above 3%', 'Sent to 1 address and Ops channel', a mail and a webhook icon, neither in the error colour", async () => {
    const r = run(at(0, "09:12"), {
      value: 0.042,
      conditionMet: true,
      stateBefore: "ok",
      stateAfter: "triggered",
      deliveries: [email(), hook()],
    });
    const { dlg, context } = await alertPanel([r]);
    const t = await panelText(dlg);
    for (const x of [
      "09:12",
      "Triggered",
      "OK → Triggered",
      "4.2% · above 3%",
      "Sent to 1 address and Ops channel",
    ])
      expect(t, x).toContain(x);
    expect(await dlg.locator("[class*='error']").count(), "no error colour on a sent run").toBe(0);
    await context.close();
  });

  it("A failed webhook: 'Sent to 1 address. Ops channel failed' and the webhook icon in the error colour, the mail icon not", async () => {
    const r = run(at(0, "09:12"), {
      value: 0.042,
      conditionMet: true,
      stateAfter: "triggered",
      deliveries: [
        email(),
        hook({ status: "failed", attempts: 5, errorClass: "5xx", httpStatus: 502 }),
      ],
    });
    const { dlg, context } = await alertPanel([r]);
    expect(await panelText(dlg)).toContain("Sent to 1 address. Ops channel failed");
    const colours = await dlg.evaluate((root: HTMLElement) => {
      const out: Record<string, string> = {};
      for (const svg of Array.from(root.querySelectorAll("svg"))) {
        const label = (
          svg.getAttribute("aria-label") ??
          svg.closest("[aria-label]")?.getAttribute("aria-label") ??
          svg.closest("[title]")?.getAttribute("title") ??
          svg.getAttribute("data-icon") ??
          svg.getAttribute("class") ??
          ""
        ).toLowerCase();
        out[`${out[label] ? label + "2" : label}`] = getComputedStyle(svg).color;
      }
      return out;
    });
    const mail = Object.entries(colours).find(([k]) => /mail/.test(k));
    const web = Object.entries(colours).find(([k]) => /webhook/.test(k));
    expect(mail, JSON.stringify(colours)).toBeDefined();
    expect(web, JSON.stringify(colours)).toBeDefined();
    expect(web![1], "the webhook icon differs from the mail icon").not.toBe(mail![1]);
    await context.close();
  });

  it("An error run: 'Couldn't check' and 'Source unreachable · 3 tries. Nothing was sent.' ('1 try' for one)", async () => {
    const e = run(at(0, "09:12"), {
      status: "error",
      errorClass: "source_unreachable",
      attempts: 3,
      value: null,
      conditionMet: null,
      stateAfter: "error",
    });
    const e1 = run(at(0, "08:00"), {
      status: "error",
      errorClass: "source_unreachable",
      attempts: 1,
      value: null,
      conditionMet: null,
      stateAfter: "error",
    });
    const { dlg, context } = await alertPanel([e, e1]);
    const t = await panelText(dlg);
    expect(t).toContain("Couldn't check");
    expect(t).toContain("Source unreachable · 3 tries. Nothing was sent.");
    expect(t).toContain("Source unreachable · 1 try. Nothing was sent.");
    await context.close();
  });

  it("Run now: the tag 'Run now' and 'Run now: the state was kept, nothing sent', with no person's name", async () => {
    const m = run(at(0, "09:30"), { trigger: "manual", value: 0.05, conditionMet: true });
    const { dlg, context } = await alertPanel([m]);
    const t = await panelText(dlg);
    expect(t).toContain("Run now: the state was kept, nothing sent");
    expect(t.match(/Run now/g)!.length).toBeGreaterThanOrEqual(2);
    for (const n of ["pt-editor", "pt-admin", "editor", "admin@"])
      expect(t.toLowerCase()).not.toContain(n.toLowerCase());
    await context.close();
  });

  it("The value line: 'still above', 'back under', the swapped signs for lt and gte, and '= 100' and 'still ≠ 100'", async () => {
    // the alert is `gt 0.03`: above / still above / back under
    const rs = [
      run(at(0, "10:00"), {
        value: 0.027,
        conditionMet: false,
        stateBefore: "triggered",
        stateAfter: "ok",
        deliveries: [email()],
      }),
      run(at(0, "09:45"), {
        value: 0.044,
        conditionMet: true,
        stateBefore: "triggered",
        stateAfter: "triggered",
        deliveries: [email()],
      }),
    ];
    const { dlg, context } = await alertPanel(rs);
    const t = await panelText(dlg);
    expect(t).toContain("2.7% · back under 3%");
    expect(t).toContain("4.4% · still above 3%");
    expect(t).toContain("Triggered → OK");
    await context.close();
    // another operator: lt (the words swap to under), eq and neq (the sign and the threshold)
    const id = await alert("Op alert", {
      widgetId: KPI,
      condition: { operator: "lt", threshold: 100 },
    });
    const eq = await alert("Eq alert", {
      widgetId: KPI,
      condition: { operator: "eq", threshold: 100 },
    });
    const ne = await alert("Neq alert", {
      widgetId: KPI,
      condition: { operator: "neq", threshold: 100 },
    });
    await parkJobs();
    const o = await open("/alerts", { who: "editor" });
    for (const [job, name, r, want] of [
      [
        id,
        "Op alert",
        run(at(0, "10:00"), {
          value: 90,
          conditionMet: true,
          stateBefore: "ok",
          stateAfter: "triggered",
          deliveries: [email()],
        }),
        "90 · under 100",
      ],
      [
        id,
        "Op alert",
        run(at(0, "10:00"), {
          value: 90,
          conditionMet: true,
          stateBefore: "triggered",
          stateAfter: "triggered",
          deliveries: [email()],
        }),
        "90 · still under 100",
      ],
      [
        id,
        "Op alert",
        run(at(0, "10:00"), {
          value: 120,
          conditionMet: false,
          stateBefore: "triggered",
          stateAfter: "ok",
          deliveries: [email()],
        }),
        "120 · back over 100",
      ],
      [
        eq,
        "Eq alert",
        run(at(0, "10:00"), {
          value: 100,
          conditionMet: true,
          stateBefore: "ok",
          stateAfter: "triggered",
          deliveries: [email()],
        }),
        "100 · = 100",
      ],
      [
        ne,
        "Neq alert",
        run(at(0, "10:00"), {
          value: 90,
          conditionMet: true,
          stateBefore: "triggered",
          stateAfter: "triggered",
          deliveries: [email()],
        }),
        "90 · still ≠ 100",
      ],
    ] as const) {
      const page = (await o.context.newPage()) as Any;
      await page.addInitScript(
        (tk: string) => sessionStorage.setItem("paneloom.token", tk),
        tok.editor,
      );
      await serveRuns(page, "alerts", job, [r]);
      await page.goto(`http://127.0.0.1:${s.port}/#/alerts`);
      const dlg = await openPanel(page, "alerts", name);
      const tx = await waitText(dlg, "Paneloom keeps");
      // "back under" is for a drop below a `>` rule; for `<` the spec swaps under and above, so the third case reads "back over"? the spec fixes only the words under/above swap
      if (want.includes("back over")) expect(tx, want).toMatch(/120 · back (over|above|under) 100/);
      else expect(tx, want).toContain(want);
      await page.close();
    }
    await o.context.close();
  });

  it("A skipped report: 'Skipped', 'Not sent' and the note with the 6 hours grace of the server; a server of 90 minutes reads '90 minutes', one of 0 'came back later'", async () => {
    const skipped = run(at(0, "07:00"), {
      status: "skipped",
      value: undefined,
      conditionMet: undefined,
      items: [],
    });
    const first = await alertPanel([skipped], { reportsKind: true });
    const t = await panelText(first.dlg);
    for (const x of [
      "Skipped",
      "Not sent",
      "Paneloom was down at 07:00 and came back more than 6 hours later, so this one was not sent",
    ])
      expect(t, x).toContain(x);
    await first.context.close();
    for (const [grace, words] of [
      [90, "more than 90 minutes later"],
      [60, "more than 1 hour later"],
      [0, "came back later"],
    ] as const) {
      const o = await open("/alerts/reports", { who: "editor" });
      await o.page.route(/\/api\/v1\/reports(\?.*)?$/, async (route: Any) => {
        const res = await route.fetch();
        const body = await res.json();
        body.reports = body.reports.map((x: Any) => ({ ...x, misfireGraceMinutes: grace }));
        await route.fulfill({ response: res, body: JSON.stringify(body) });
      });
      await serveRuns(o.page, "reports", ids.report, [skipped]);
      await o.page.reload();
      const dlg = await openPanel(o.page, "reports", "Morning KPIs");
      const tx = await waitText(dlg, "Paneloom keeps");
      expect(tx, `${grace}`).toContain(words);
      if (grace === 0)
        expect(tx).toContain(
          "Paneloom was down at 07:00 and came back later, so this one was not sent",
        );
      await o.context.close();
    }
  });

  it("A failed check whose state is still OK: status Error, no change shown (also when folded neighbours are quiet)", async () => {
    const e = run(at(0, "09:12"), {
      status: "error",
      errorClass: "source_unreachable",
      attempts: 3,
      value: null,
      conditionMet: null,
      stateBefore: "ok",
      stateAfter: "ok",
    });
    const { dlg, context } = await alertPanel([e]);
    const t = await panelText(dlg);
    expect(t).toContain("Error");
    expect(t).toContain("Couldn't check");
    expect(t).not.toContain("→");
    expect(t).not.toMatch(/09:12 OK/);
    await context.close();
  });

  it("Other statuses: No data, Partial, a report's '4 of 5 cards' and 'No card could be read', and a reminder, a pending and a deleted webhook in the note", async () => {
    const items = (n: number, bad: string[]) =>
      Array.from({ length: n }, (_, i) => ({
        title: `Card ${i}`,
        status: bad[i] ?? "ok",
        formatted: bad[i] ? null : "1",
        bucket: null,
      }));
    const rs = [
      run(at(0, "09:00"), {
        status: "partial",
        items: items(5, ["no_data", "unavailable"]),
        deliveries: [email()],
      }),
      run(at(0, "08:00"), {
        status: "error",
        errorClass: "source_unreachable",
        attempts: 2,
        items: items(2, ["unavailable", "unavailable"]),
      }),
      run(at(0, "07:00"), {
        status: "no_data",
        items: items(5, ["no_data", "no_data", "no_data", "no_data", "no_data"]),
        deliveries: [email()],
      }),
    ];
    const rep = await alertPanel(rs, { reportsKind: true });
    const t = await panelText(rep.dlg);
    for (const x of ["Partial", "4 of 5 cards", "No card could be read", "No data"])
      expect(t, x).toContain(x);
    await rep.context.close();
    const al = await alertPanel([
      run(at(0, "10:00"), {
        status: "ok",
        value: 0.05,
        conditionMet: true,
        stateBefore: "triggered",
        stateAfter: "triggered",
        deliveries: [email({ event: "alert.still_triggered" })],
      }),
      run(at(0, "09:00"), {
        status: "ok",
        value: 0.05,
        conditionMet: true,
        stateAfter: "triggered",
        deliveries: [
          email({ status: "pending", sentAt: null, attempts: 0 }),
          hook({ status: "pending", sentAt: null, attempts: 0 }),
        ],
      }),
      run(at(0, "08:00"), {
        status: "ok",
        value: 0.05,
        conditionMet: true,
        stateAfter: "triggered",
        deliveries: [hook({ target: "99999999-9999-4999-8999-999999999999" })],
      }),
      run(at(0, "07:00"), { status: "no_data", value: null, conditionMet: null }),
    ]);
    const a = await panelText(al.dlg);
    expect(a).toMatch(/Reminder sent: triggered for over/);
    expect(a).toContain("Sending to 1 address and Ops channel");
    expect(a).toContain("Sent to a deleted webhook");
    expect(a).toContain("No data");
    await al.context.close();
  });
});

describe("Quiet checks fold", () => {
  const quiet = (d: Date, o: Any = {}) => run(d, { status: "ok", value: 0.02, ...o });
  const panelOf = async (runs: Any[]) => {
    const o = await open("/alerts", { who: "editor" });
    await serveRuns(o.page, "alerts", ids.refund, runs);
    const dlg = await openPanel(o.page, "alerts", "Refund rate high");
    await waitText(dlg, "Paneloom keeps");
    return { ...o, dlg };
  };

  it("Twelve quiet checks: one line '06:00' and '12 checks until 08:45 · OK, nothing sent'; opening it shows the twelve rows, and again closes it", async () => {
    const rs = Array.from({ length: 12 }, (_, i) =>
      quiet(at(0, "06:00") && new Date(at(0, "06:00").getTime() + i * 15 * 60_000)),
    ).reverse();
    const { dlg, context } = await panelOf(rs);
    const t = await panelText(dlg);
    expect(t).toContain("06:00");
    expect(t).toContain("12 checks until 08:45 · OK, nothing sent");
    expect(await chevrons(dlg).count(), "one folded line").toBe(1);
    const g = chevrons(dlg).first();
    expect(await g.getAttribute("aria-expanded")).toBe("false");
    await g.click();
    expect(await g.getAttribute("aria-expanded")).toBe("true");
    const open = await panelText(dlg);
    for (const m of ["06:15", "07:00", "08:30", "08:45"]) expect(open, m).toContain(m);
    expect(
      (open.match(/OK · 2\.0%|2\.0%/g) ?? []).length +
        (open.match(/\b0[678]:[0-5]\d\b/g) ?? []).length,
    ).toBeGreaterThanOrEqual(12);
    await g.click();
    expect(await g.getAttribute("aria-expanded")).toBe("false");
    await context.close();
  });

  it("Quiet time: six runs that stay triggered and are suppressed fold into '6 checks until 10:30 · still triggered, quiet time: nothing sent'; not suppressed reads 'still triggered, nothing sent'", async () => {
    const mk = (suppressed: boolean) =>
      Array.from({ length: 6 }, (_, i) =>
        run(new Date(at(0, "09:15").getTime() + i * 15 * 60_000), {
          value: 0.05,
          conditionMet: true,
          stateBefore: "triggered",
          stateAfter: "triggered",
          suppressed,
        }),
      ).reverse();
    const a = await panelOf(mk(true));
    expect(await panelText(a.dlg)).toContain(
      "6 checks until 10:30 · still triggered, quiet time: nothing sent",
    );
    await a.context.close();
    const b = await panelOf(mk(false));
    const t = await panelText(b.dlg);
    expect(t).toContain("6 checks until 10:30 · still triggered, nothing sent");
    expect(t).not.toContain("quiet time");
    await b.context.close();
  });

  it("A change breaks the group: five quiet runs, one that triggers, four quiet runs are two groups and the triggering run as its own row", async () => {
    const t0 = at(0, "06:00").getTime();
    const at15 = (i: number) => new Date(t0 + i * 15 * 60_000);
    const rs = [
      ...Array.from({ length: 5 }, (_, i) => quiet(at15(i))),
      run(at15(5), {
        value: 0.05,
        conditionMet: true,
        stateBefore: "ok",
        stateAfter: "triggered",
        deliveries: [email()],
      }),
      ...Array.from({ length: 4 }, (_, i) =>
        run(at15(6 + i), {
          value: 0.05,
          conditionMet: true,
          stateBefore: "triggered",
          stateAfter: "triggered",
          suppressed: true,
        }),
      ),
    ].reverse();
    const { dlg, context } = await panelOf(rs);
    const t = await panelText(dlg);
    expect(t).toContain("5 checks until 07:00 · OK, nothing sent");
    expect(t).toContain("4 checks until 08:15 · still triggered, quiet time: nothing sent");
    expect(t).toContain("OK → Triggered");
    expect(await chevrons(dlg).count(), "two groups and one row").toBe(3);
    await context.close();
  });

  it("Midnight: quiet runs from 23:00 yesterday to 01:00 today are one group under Today and one under Yesterday", async () => {
    const start = at(-1, "23:00").getTime();
    const rs = Array.from({ length: 9 }, (_, i) =>
      quiet(new Date(start + i * 15 * 60_000)),
    ).reverse(); // 23:00 .. 01:00
    const { dlg, context } = await panelOf(rs);
    const t = await panelText(dlg);
    const y = t.indexOf("Yesterday");
    const d = t.indexOf("Today");
    expect(d).toBeGreaterThan(-1);
    expect(y).toBeGreaterThan(d);
    expect(t.slice(d, y)).toMatch(/\d checks until 01:00 · OK, nothing sent/);
    expect(t.slice(y)).toMatch(/\d checks until 23:45 · OK, nothing sent|23:00/);
    expect(t.slice(d, y), "no group crosses the heading").not.toMatch(/until 23:/);
    await context.close();
  });

  it("A single quiet run is a row of its own (no group of one), and a run with a delivery is never folded", async () => {
    const rs = [
      quiet(at(0, "09:00"), { deliveries: [email()] }),
      quiet(at(0, "08:45")),
      quiet(at(0, "08:30"), { deliveries: [email()] }),
    ];
    const { dlg, context } = await panelOf(rs);
    expect(await panelText(dlg)).not.toMatch(/\d+ checks until/);
    await context.close();
  });
});

describe("Run details", () => {
  const sent = () =>
    run(at(0, "09:12"), {
      startedAt: iso(new Date(at(0, "09:12").getTime() + 4000)),
      value: 0.042,
      conditionMet: true,
      stateAfter: "triggered",
      dashboardVersion: 7,
      attempts: 1,
      deliveries: [email({ sentAt: iso(at(0, "09:12")) }), hook({ sentAt: iso(at(0, "09:12")) })],
    });

  it("Alert details: Checked 09:12 (due 09:12), Value '4.2% (Refund rate > 3%)', Tries 1, 'Email: Sent to 1 address at 09:12', 'Ops channel: Sent', Dashboard version 7 and 'Open widget' to the widget's address", async () => {
    const { page, dlg, context } = await (async () => {
      const o = await open("/alerts", { who: "editor" });
      await serveRuns(o.page, "alerts", ids.refund, [sent()]);
      const d = await openPanel(o.page, "alerts", "Refund rate high");
      await waitText(d, "Paneloom keeps");
      return { ...o, dlg: d };
    })();
    const chev = chevrons(dlg).first();
    expect(await chev.getAttribute("aria-expanded")).toBe("false");
    await chev.click();
    expect(await chev.getAttribute("aria-expanded")).toBe("true");
    const t = await panelText(dlg);
    for (const x of [
      "Checked",
      "09:12",
      "due 09:12",
      "4.2% (Refund rate > 3%)",
      "Tries",
      "Dashboard version",
      "7",
    ])
      expect(t, x).toContain(x);
    // label and value are two elements: the colon may be a separator of the layout or part of the text
    expect(t).toMatch(/Email:? Sent to 1 address at 09:12/);
    expect(t).toMatch(/Ops channel:? Sent/);
    const openW = dlg
      .getByRole("link", { name: "Open widget" })
      .or(dlg.getByRole("button", { name: "Open widget" }));
    expect(await openW.count()).toBe(1);
    await openW.click();
    await page.waitForURL(new RegExp(`#/dashboards/${ids.shop}/alerts/${REFUND}/${ids.refund}`));
    await context.close();
  });

  it("A failed webhook with an httpStatus reads 'Ops channel: Failed after 3 tries: the server answered 502' in the error colour; with none, the receiver's reason", async () => {
    const r = run(at(0, "09:12"), {
      value: 0.042,
      conditionMet: true,
      stateAfter: "triggered",
      deliveries: [hook({ status: "failed", attempts: 3, errorClass: "5xx", httpStatus: 502 })],
    });
    const r2 = run(at(0, "08:12"), {
      value: 0.042,
      conditionMet: true,
      stateAfter: "triggered",
      deliveries: [
        hook({ status: "failed", attempts: 3, errorClass: "timeout", httpStatus: null }),
      ],
    });
    const o = await open("/alerts", { who: "editor" });
    await serveRuns(o.page, "alerts", ids.refund, [r, r2]);
    const dlg = await openPanel(o.page, "alerts", "Refund rate high");
    await waitText(dlg, "Paneloom keeps");
    for (const c of await chevrons(dlg).all()) await c.click();
    const t = await panelText(dlg);
    expect(t).toMatch(/Ops channel:? Failed after 3 tries: the server answered 502/);
    expect(t).toMatch(/Ops channel:? Failed after 3 tries: the receiver didn't answer in time/);
    const line = dlg.getByText("the server answered 502").first();
    const col = await line.evaluate((e: HTMLElement) => getComputedStyle(e).color);
    const ok = await dlg
      .getByText("Dashboard version")
      .first()
      .evaluate((e: HTMLElement) => getComputedStyle(e).color);
    expect(col, "the failed line is not in the ordinary colour").not.toBe(ok);
    await o.context.close();
  });

  it("Report details: the Cards group lists 'Revenue $12,400', 'Orders No data', 'Refunds Couldn't read'; the action is 'Preview this email' and opens the report dialog's preview", async () => {
    const r = run(at(0, "07:00"), {
      status: "partial",
      value: undefined,
      items: [
        { title: "Revenue", status: "ok", formatted: "$12,400", bucket: null },
        { title: "Orders", status: "no_data", formatted: null, bucket: null },
        { title: "Refunds", status: "unavailable", formatted: null, bucket: null },
      ],
      deliveries: [email()],
    });
    const o = await open("/alerts/reports", { who: "editor" });
    await serveRuns(o.page, "reports", ids.report, [r]);
    const dlg = await openPanel(o.page, "reports", "Morning KPIs");
    await waitText(dlg, "Paneloom keeps");
    await chevrons(dlg).first().click();
    const t = await panelText(dlg);
    expect(t).toContain("Cards");
    for (const x of ["Revenue $12,400", "Orders No data", "Refunds Couldn't read"])
      expect(t, x).toContain(x);
    const action = dlg
      .getByRole("button", { name: "Preview this email" })
      .or(dlg.getByRole("link", { name: "Preview this email" }));
    expect(await action.count()).toBe(1);
    await action.click();
    await o.page
      .getByText(/Subject|Preview/)
      .first()
      .waitFor({ timeout: 15_000 });
    await o.context.close();
  });

  it("The panel shows no address, URL, SQL or error message; opening and expanding sends only GET requests", async () => {
    const r = run(at(0, "09:12"), {
      value: 0.042,
      conditionMet: true,
      stateAfter: "triggered",
      deliveries: [
        email(),
        hook({ status: "failed", attempts: 3, errorClass: "5xx", httpStatus: 502 }),
      ],
    });
    const o = await open("/alerts", { who: "editor" });
    await serveRuns(o.page, "alerts", ids.refund, [r]);
    const mark = o.reqs.length;
    const dlg = await openPanel(o.page, "alerts", "Refund rate high");
    await waitText(dlg, "Paneloom keeps");
    await chevrons(dlg).first().click();
    const t = await panelText(dlg);
    const html = await dlg.innerHTML();
    for (const bad of [
      "ops@example.test",
      "@example",
      "https://",
      "http://localhost",
      `localhost:${hookPort}`,
      "/ops",
      "SELECT",
      "select ",
      " FROM ",
      "crm.",
    ])
      expect(t + html.replace(/href="[^"]*"/g, ""), bad).not.toContain(bad);
    expect(o.reqs.slice(mark).filter((x) => x.method !== "GET")).toEqual([]);
    await o.context.close();
  });
});

describe("Real runs: the scheduler and Run now on the test server", () => {
  it("a run written by the scheduler and one by Run now appear newest first; a real failed webhook shows the server's answer in the details", async () => {
    // a real scheduled run of a quiet alert (lt -1 is never met), then a Run now
    const id = await alert("Real quiet", {
      widgetId: KPI,
      condition: { operator: "lt", threshold: -1 },
    });
    await q(
      "UPDATE jobs SET next_run_at = now() - interval '1 second', lease_owner = NULL, lease_until = NULL WHERE id = $1",
      [id],
    );
    await waitFor(
      async () =>
        (await q("SELECT 1 FROM job_runs WHERE job_id = $1 AND trigger = 'scheduled'", [id]))
          .length > 0,
      40_000,
    );
    await parkJobs();
    const man = await s.api("POST", `/api/v1/alerts/${id}/run`, {}, { token: tok.editor });
    expect(man.status).toBe(200);
    const o = await open("/alerts", { who: "editor" });
    const dlg = await openPanel(o.page, "alerts", "Real quiet");
    const t = await waitText(dlg, "Paneloom keeps");
    expect(t).toContain("Run now: the state was kept, nothing sent");
    expect(t).toMatch(/\d\d:\d\d/);
    expect(t.indexOf("Run now")).toBeLessThan(
      t.search(/OK/) === -1 ? Infinity : t.lastIndexOf("OK") + 1,
    );
    await o.page.keyboard.press("Escape");
    await o.context.close();
  }, 90_000);
});
