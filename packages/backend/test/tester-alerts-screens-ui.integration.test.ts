import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { DATABASE_URL, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of alerts-ui group 5.3, written by the tester from openspec/changes/alerts-ui and its
 * corrections (openspec/changes/alerts-ui-corrections: the designer's texts, who may resume, a row's result, deletes):
 * alerts-screens, app-navigation "The Alerts section", widget-inspector "The Alerts tab of the inspector" and
 * settings-screen "The Webhooks tab". The real backend serves the built app; a viewer, an editor without a grant on a
 * restricted dashboard (E), an editor with an edit grant on it (G) and an admin sign in with API tokens. States that a
 * real source cannot give on demand (triggered, error) are set with SQL on `jobs`; answers that cannot be made on demand
 * (a 429, a report's past runs, email off, a 400 at a field) are answered by Playwright's routing. Both themes, axe-core
 * (WCAG 2.2 AA). Skipped without a build or a browser.
 *
 * Assumed:
 * - Only the case of "no alert but a report" was an open question; alerts-ui-corrections gives its texts, so every text
 *   here is the spec's own.
 * - A 400 body is `{ error: "invalid_request", message, issues: [{ path, message }] }`, as the API answers today.
 * - The not-found screen reads "Page not found" (docs/ui.md).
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
let ready = false;
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const q = (sql: string, args: unknown[] = []) =>
  withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const KPI = "leads-total";
const REFUND = "refund-rate";
const LINE = "leads-per-month";
const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const shopDoc = () => {
  const ws = base.map((w) =>
    w.id === KPI
      ? { ...w, props: { title: "Orders today", format: "number" } }
      : w.id === LINE
        ? { ...w, props: { ...w.props, title: "New leads per week" } }
        : w,
  );
  const kpi = ws.find((w) => w.id === KPI)!;
  ws.push({
    ...structuredClone(kpi),
    id: REFUND,
    props: { title: "Refund rate", format: "percent" },
    layout: { ...kpi.layout, row: 30 },
  });
  return { ...D, title: "Shop sales", widgets: ws };
};
const api = async (method: string, path: string, body?: unknown, who = "admin") => {
  const r = await s.api(
    method,
    `/api/v1${path}`,
    body,
    who === "static" ? {} : { token: tok[who] },
  );
  expect(r.status, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`).toBeLessThan(300);
  return r.body;
};
const alert = async (name: string, widgetId: string, o: Any = {}, dashboardId = ids.shop!) =>
  (
    await api("POST", "/alerts", {
      name,
      dashboardId,
      widgetId,
      condition: { operator: "lt", threshold: 100 },
      schedule: { everyMinutes: 15 },
      recipients: ["ops@example.test"],
      ...o,
    })
  ).id as string;

// Seeded states are set with SQL, so no check may run behind them: a replica of the scheduler that reaches the store (the
// flake: "Alerts: 2 triggered") would turn the due "ok" alerts, such as Refund ok (lt 100 is met), into triggered. Every job is
// parked far out of the due window, here and before each test (a created, resumed or patched job gets a new slot).
const parkJobs = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");
beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn("tester-alerts-screens-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-alerts-screens-ui: skipped, no browser (${String(e).split("\n")[0]})`,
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
  for (const [name, role] of [
    ["viewer", "viewer"],
    ["E", "editor"],
    ["G", "editor"],
    ["admin", "admin"],
  ] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = t.body.token;
    ids[`tok-${name}`] = t.body.id;
  }
  ids.shop = (await api("POST", "/dashboards", { sourceId: src.body.id, dashboard: shopDoc() })).id;
  ids.hidden = (
    await api("POST", "/dashboards", {
      sourceId: src.body.id,
      dashboard: { ...shopDoc(), title: "pt restricted" },
    })
  ).id;
  await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [ids.hidden]);
  await q(
    "INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'edit')",
    [ids.hidden, ids["tok-G"]],
  );
  // the mockup's four states, and a second (ok) alert on Refund rate for the worst-state rule
  ids.triggered = await alert("Refund rate high", REFUND, {
    condition: { operator: "gt", threshold: 0.03 },
    webhookIds: [],
  });
  ids.refundOk = await alert("Refund ok", REFUND);
  ids.error = await alert("Revenue dropped", KPI, {
    condition: { operator: "lt", threshold: 5000 },
  });
  ids.ok = await alert("Orders below 100", KPI);
  ids.paused = await alert("Signups slow", LINE, {
    point: "previous",
    measure: "lead_count",
    condition: { operator: "lt", threshold: 20 },
  });
  ids.hiddenAlert = await alert("Hidden alert", KPI, {}, ids.hidden);
  await q(
    "UPDATE jobs SET state = 'triggered', state_since = now(), last_value = 0.042, last_checked_at = now() WHERE id = $1",
    [ids.triggered],
  );
  await q(
    "UPDATE jobs SET state = 'error', state_since = now(), failures = 3, last_error_class = 'source_unreachable', last_checked_at = now() WHERE id = $1",
    [ids.error],
  );
  await q(
    "UPDATE jobs SET last_value = 1240, last_checked_at = now() - interval '4 minutes' WHERE id = $1",
    [ids.ok],
  );
  await api("PATCH", `/alerts/${ids.paused}`, { enabled: false });
  // pauses the scheduler would write: the reasons are set with SQL (the API has no route for them)
  ids.lost = await alert("pt lost access", KPI);
  ids.badSchedule = await alert("pt bad schedule", KPI);
  await q("UPDATE jobs SET enabled = false, disabled_reason = 'access_lost' WHERE id = $1", [
    ids.lost,
  ]);
  await q("UPDATE jobs SET enabled = false, disabled_reason = 'invalid_schedule' WHERE id = $1", [
    ids.badSchedule,
  ]);
  ids.report = (
    await api("POST", "/reports", {
      name: "Monday KPIs",
      dashboardId: ids.shop,
      schedule: { frequency: "weekly", weekdays: [1], time: "08:30" },
      timezone: "UTC",
      recipients: ["ops@example.test"],
    })
  ).id;
  await parkJobs();
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
  hooks?.close();
});

type Req = { method: string; url: string; body: string | null };
async function open(path: string, who: string, opts: { width?: number; dark?: boolean } = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1280, height: 900 },
    colorScheme: opts.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, who === "static" ? TOKEN : tok[who]);
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/"))
      reqs.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context, reqs };
}
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
const text = async (loc: Any) =>
  ((await loc.evaluate((e: HTMLElement) => e.innerText)) ?? "").replace(/\s+/g, " ").trim();
const jobCalls = (reqs: Req[]) =>
  reqs.filter((r) => /\/api\/v1\/(alerts|reports|webhooks)/.test(r.url));
const runOrTest = (reqs: Req[]) =>
  reqs.filter(
    (r) =>
      r.method === "POST" &&
      /\/api\/v1\/(alerts|reports)\/[^/]+\/(run|test)$/.test(new URL(r.url).pathname),
  );
const posted = (reqs: Req[], path: RegExp) =>
  reqs
    .filter((r) => r.method === "POST" && path.test(new URL(r.url).pathname))
    .map((r) => JSON.parse(r.body ?? "null"));
async function openDash(
  who: string,
  opts: { width?: number; dark?: boolean } = {},
  dash = ids.shop!,
) {
  const o = await open(`/dashboards/${dash}`, who, opts);
  await o.page.getByRole("heading", { level: 1 }).waitFor();
  await settle(o.page);
  return o;
}
const panel = (page: Any) => page.getByRole("tabpanel", { name: "Alerts" });
async function axe(page: Any, label: string, include?: string) {
  // an entering dialog or panel is mid-fade for a moment, and axe would measure the blended colours
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  let b = new AxeBuilder({ page }).withTags(TAGS);
  if (include) b = b.include(include);
  const r = await b.analyze();
  expect(
    r.violations.map(
      (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
    ),
    label,
  ).toEqual([]);
}

describe("alerts-ui screens", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    await parkJobs();
  });

  describe("Who sees alerts and reports", () => {
    it("A viewer: no bell, no Alerts tab, no call to /alerts, /reports or /webhooks, no Alerts nav item, and the three addresses are Page not found", async () => {
      const { page, context, reqs } = await openDash("viewer");
      expect(await page.getByRole("button", { name: /^Alerts:/ }).count(), "no bell").toBe(0);
      await page.getByRole("button", { name: "Show query for Orders today" }).click();
      const tabs = await page
        .getByRole("tablist", { name: /inspector/ })
        .getByRole("tab")
        .allTextContents();
      expect(tabs.map((t: string) => t.trim())).not.toContain("Alerts");
      expect(
        await page
          .getByRole("navigation", { name: "Main" })
          .getByRole("link", { name: "Alerts" })
          .count(),
      ).toBe(0);
      for (const p of ["/alerts", "/alerts/reports", "/settings/webhooks"]) {
        await page.goto(`http://127.0.0.1:${s.port}/#${p}`);
        await page.getByText("Page not found").first().waitFor({ timeout: 10_000 });
      }
      await settle(page);
      expect(
        jobCalls(reqs).map((r) => `${r.method} ${r.url}`),
        "no job call",
      ).toEqual([]);
      await context.close();
    });

    it("An editor: the bar shows Dashboards, Sources and Monitoring, Monitoring is current on #/alerts/reports, and the Reports tab is selected", async () => {
      const { page, context } = await open("/alerts/reports", "E");
      await page.getByRole("tab", { name: "Reports", selected: true }).waitFor();
      const nav = page.getByRole("navigation", { name: "Main" });
      // nav-count-badge: the Monitoring name may be "Monitoring, <n> need(s) attention" (the badge digit is aria-hidden), so match the accessible name, in bar order
      const links = nav.getByRole("link");
      expect(await links.count()).toBe(3);
      expect(
        (await links.allTextContents()).map(
          (t: string) => /^(Dashboards|Sources|Monitoring)/.exec(t.trim())?.[1],
        ),
      ).toEqual(["Dashboards", "Sources", "Monitoring"]);
      expect(
        await nav
          .getByRole("link", { name: /^Monitoring(, (1 needs|\d+ need) attention)?$/ })
          .count(),
      ).toBe(1);
      expect(await nav.getByRole("link", { name: "Dashboards", exact: true }).count()).toBe(1);
      expect(await nav.getByRole("link", { name: "Sources", exact: true }).count()).toBe(1);
      expect(
        await nav.getByRole("link", { name: /^Monitoring/ }).getAttribute("aria-current"),
      ).toBe("page");
      expect(await page.getByRole("heading", { level: 1 }).textContent()).toBe("Monitoring");
      await page.getByRole("tab", { name: "Alerts" }).click();
      await page.waitForURL(/#\/alerts$/);
      expect(
        await nav.getByRole("link", { name: /^Monitoring/ }).getAttribute("aria-current"),
        "current on #/alerts too",
      ).toBe("page");
      await context.close();
    });

    it("jobs on a dashboard hidden from the editor are not listed; an editor with an edit grant sees them", async () => {
      for (const [who, n] of [
        ["E", 0],
        ["G", 1],
      ] as const) {
        const { page, context } = await open("/alerts", who);
        await page.getByRole("table", { name: "Alerts" }).waitFor();
        await settle(page);
        expect(await page.getByRole("link", { name: "Hidden alert" }).count(), who).toBe(n);
        await context.close();
      }
    });
  });

  describe("The AlertBell and the inspector's Alerts tab", () => {
    it("Worst state: the bells say triggered, can't be checked and all OK; none on the bar chart or the table", async () => {
      const { page, context } = await openDash("E");
      const bell = (w: string) =>
        page.getByRole("region", { name: w }).getByRole("button", { name: /^Alerts:/ });
      expect(
        await bell("Refund rate")
          .getAttribute("aria-label")
          .then((x: string | null) => x ?? bell("Refund rate").textContent()),
      ).toBe("Alerts: 1 triggered");
      expect(
        await page
          .getByRole("region", { name: "Orders today" })
          .getByRole("button", { name: "Alerts: 1 can't be checked" })
          .count(),
        "error over ok",
      ).toBe(1);
      expect(
        await page
          .getByRole("region", { name: "New leads per week" })
          .getByRole("button", { name: "Alerts: all OK" })
          .count(),
        "only a paused alert: ok",
      ).toBe(1);
      for (const w of ["Leads by stage", "Recent leads"]) expect(await bell(w).count(), w).toBe(0);
      await context.close();
    });

    it("pressing the bell opens the Alerts tab with the bell expanded; Closing returns focus: Esc closes, the bell is not expanded and has focus", async () => {
      const { page, context } = await openDash("E");
      const bell = page.getByRole("button", { name: "Alerts: 1 triggered" });
      await bell.click();
      await page.getByRole("tab", { name: "Alerts", selected: true }).waitFor();
      expect(await bell.getAttribute("aria-expanded")).toBe("true");
      await page.keyboard.press("Escape");
      await page.getByRole("complementary", { name: "Refund rate" }).waitFor({ state: "detached" });
      expect(await bell.getAttribute("aria-expanded")).toBe("false");
      expect(
        await bell.evaluate((b: Element) => b === document.activeElement),
        "the bell has focus",
      ).toBe(true);
      await context.close();
    });

    it("A KPI card: the tabs are Query, Edit and Alerts, and ArrowRight from Edit selects Alerts; the list is sorted triggered, error, ok, paused, then by name", async () => {
      const { page, context } = await openDash("E");
      await page.getByRole("button", { name: "Show query for Refund rate" }).click();
      const tabs = page.getByRole("tablist", { name: /Refund rate/ }).getByRole("tab");
      expect((await tabs.allTextContents()).map((t: string) => t.trim())).toEqual([
        "Query",
        "Edit",
        "Alerts",
      ]);
      await page.getByRole("tab", { name: "Edit" }).click();
      await page.getByRole("tab", { name: "Edit" }).focus();
      await page.keyboard.press("ArrowRight");
      await page.getByRole("tab", { name: "Alerts", selected: true }).waitFor();
      await panel(page).getByRole("listitem").first().waitFor();
      const items = (
        await panel(page).getByRole("listitem").getByRole("button").allTextContents()
      ).filter((t: string) => t.trim() !== "" && !/^Actions/.test(t.trim()));
      expect(items.map((t: string) => t.trim().split(" ")[0])).toEqual(["Triggered", "OK"]);
      expect(items[0]).toContain("Refund rate high");
      expect(await text(panel(page))).toContain(
        "Checked on the server every few minutes, without dashboard filters.",
      );
      await context.close();
    });

    it("A bar chart: selecting it while a KPI card's Alerts tab is open shows its Query tab and no Alerts tab; another KPI keeps the Alerts tab", async () => {
      const { page, context } = await openDash("E");
      await page.getByRole("button", { name: "Alerts: 1 triggered" }).click();
      await page.getByRole("tab", { name: "Alerts", selected: true }).waitFor();
      await page
        .getByRole("region", { name: "Orders today" })
        .getByRole("heading", { name: "Orders today" })
        .click();
      await page.getByRole("complementary", { name: "Orders today" }).waitFor();
      expect(
        await page.getByRole("tab", { name: "Alerts", selected: true }).count(),
        "a KPI keeps the Alerts tab",
      ).toBe(1);
      await page
        .getByRole("region", { name: "Leads by stage" })
        .getByRole("heading", { name: "Leads by stage" })
        .click();
      await page.getByRole("complementary", { name: "Leads by stage" }).waitFor();
      const tabs = (
        await page
          .getByRole("tablist", { name: /Leads by stage/ })
          .getByRole("tab")
          .allTextContents()
      ).map((t: string) => t.trim());
      expect(tabs).not.toContain("Alerts");
      expect(await page.getByRole("tab", { name: "Query", selected: true }).count()).toBe(1);
      await context.close();
    });
  });

  describe("The alert form", () => {
    it("Create a KPI alert: the body, no Webhooks section and no Run now; opening the form ran nothing; the list shows the new item with OK", async () => {
      const { page, context, reqs } = await openDash("E");
      await page.getByRole("button", { name: "Alerts: 1 can't be checked" }).click();
      await panel(page).getByRole("button", { name: "New alert" }).click();
      const form = panel(page);
      await form.getByRole("heading", { name: "New alert" }).waitFor();
      expect(runOrTest(reqs), "opening a form runs nothing").toEqual([]);
      expect(await form.getByRole("button", { name: "Run now" }).count()).toBe(0);
      expect(await form.getByRole("button", { name: "Send test" }).count()).toBe(0);
      expect(
        await form.getByText("Webhooks", { exact: true }).count(),
        "no destination: no Webhooks section",
      ).toBe(0);
      expect(await text(form)).toContain(
        "on the card. The server reads the widget without dashboard filters, so its number can differ.",
      );
      await form.getByRole("textbox", { name: "Name" }).fill("pt orders under 100");
      await pickOption(page, form, "Operator", "is below");
      await form.getByRole("textbox", { name: "Threshold" }).fill("100");
      expect(
        await form.getByRole("button", { name: /^Check every/ }).textContent(),
      ).toContain("15 minutes");
      await form.getByRole("textbox", { name: "Email" }).fill("ops@example.test");
      await page.keyboard.press("Enter");
      expect(
        (await form.getByRole("button").allTextContents()).map((t: string) => t.trim()).slice(-2),
      ).toEqual(["Cancel", "Create alert"]);
      await form.getByRole("button", { name: "Create alert" }).click();
      await form.getByRole("button", { name: /^OK pt orders under 100/ }).waitFor();
      const body = posted(reqs, /\/api\/v1\/alerts$/)[0];
      expect(body).toMatchObject({
        dashboardId: ids.shop,
        widgetId: KPI,
        condition: { operator: "lt", threshold: 100 },
        schedule: { everyMinutes: 15 },
        recipients: ["ops@example.test"],
      });
      expect(body).not.toHaveProperty("measure");
      expect(body).not.toHaveProperty("point");
      expect(
        (await text(form.getByRole("button", { name: /^OK pt orders under 100/ }))).startsWith(
          "OK",
        ),
      ).toBe(true);
      expect(runOrTest(reqs)).toEqual([]);
      await context.close();
    });

    it("Check every leaves out the options below JOBS_MIN_PERIOD (5): the six options", async () => {
      const { page, context } = await openDash("E");
      await page.getByRole("button", { name: "Alerts: 1 can't be checked" }).click();
      await panel(page).getByRole("button", { name: "New alert" }).click();
      const opts = (await menuRows(page, panel(page), "Check every")).map((r) => r.t);
      expect(opts).toEqual(["5 minutes", "15 minutes", "30 minutes", "1 hour", "6 hours", "1 day"]);
      const ops = (await menuRows(page, panel(page), "Operator")).map((r) => r.t);
      expect(ops).toEqual([
        "is above",
        "is at or above",
        "is below",
        "is at or below",
        "equals",
        "doesn't equal",
      ]);
      await context.close();
    });

    it("Percent: 3 typed for a percent KPI is sent as 0.03, and the item reads Above 3% · …", async () => {
      const { page, context, reqs } = await openDash("E");
      await page.getByRole("button", { name: "Alerts: 1 triggered" }).click();
      await panel(page).getByRole("button", { name: "New alert" }).click();
      await panel(page).getByRole("textbox", { name: "Name" }).fill("pt refund above 3");
      await pickOption(page, panel(page), "Operator", "is above");
      await panel(page).getByRole("textbox", { name: "Threshold" }).fill("3");
      await panel(page).getByRole("textbox", { name: "Email" }).fill("ops@example.test");
      await page.keyboard.press("Enter");
      await panel(page).getByRole("button", { name: "Create alert" }).click();
      const item = panel(page).getByRole("button", { name: /^OK pt refund above 3/ });
      await item.waitFor();
      expect(posted(reqs, /\/api\/v1\/alerts$/)[0].condition).toEqual({
        operator: "gt",
        threshold: 0.03,
      });
      expect(await text(item)).toContain("Above 3% ·");
      await context.close();
    });

    it("A line chart alert: Previous point and is above 24: the label, the threshold preview, the body; the preview goes when the form closes", async () => {
      const { page, context, reqs } = await openDash("E");
      await page.getByRole("button", { name: "Alerts: all OK" }).click();
      await panel(page).getByRole("button", { name: "New alert" }).click();
      const form = panel(page);
      await form.getByRole("radio", { name: "Previous point" }).check();
      expect(await text(form)).toContain(
        "The last point can still be filling up. The previous point is the last complete one.",
      );
      expect(await text(form)).toMatch(/When .+ \(previous point\)/);
      await pickOption(page, form, "Operator", "is above");
      await form.getByRole("textbox", { name: "Threshold" }).fill("24");
      const chart = page.getByRole("region", { name: "New leads per week" });
      await chart.getByText("Alert: above 24").waitFor({ timeout: 5_000 });
      await form.getByRole("textbox", { name: "Name" }).fill("pt leads above 24");
      await form.getByRole("textbox", { name: "Email" }).fill("ops@example.test");
      await page.keyboard.press("Enter");
      await form.getByRole("button", { name: "Create alert" }).click();
      await form.getByRole("button", { name: /^OK pt leads above 24/ }).waitFor();
      const body = posted(reqs, /\/api\/v1\/alerts$/)[0];
      expect(body).toMatchObject({
        widgetId: LINE,
        point: "previous",
        measure: "lead_count",
        condition: { operator: "gt", threshold: 24 },
      });
      expect(
        await chart.getByText("Alert: above 24").count(),
        "the threshold goes when the form closes",
      ).toBe(0);
      await context.close();
    });

    it("A server error under its field: a 400 at /renotifyMinutes opens Advanced and marks Remind while triggered with a message of its own", async () => {
      const { page, context } = await openDash("E");
      await page.route("**/api/v1/alerts", (route: Any) =>
        route.request().method() === "POST"
          ? route.fulfill({
              status: 400,
              contentType: "application/json",
              body: JSON.stringify({
                error: "invalid_request",
                message: "The request is not valid.",
                issues: [{ path: "/renotifyMinutes", message: "PT remind is wrong." }],
              }),
            })
          : route.continue(),
      );
      await page.getByRole("button", { name: "Alerts: 1 can't be checked" }).click();
      await panel(page).getByRole("button", { name: "New alert" }).click();
      const form = panel(page);
      await form.getByRole("textbox", { name: "Threshold" }).fill("5");
      await form.getByRole("textbox", { name: "Email" }).fill("ops@example.test");
      await page.keyboard.press("Enter");
      await form.getByRole("button", { name: "Create alert" }).click();
      const remind = form.getByRole("button", { name: /^Remind while triggered/ });
      await page.waitForFunction(
        () => document.querySelector('[role="tabpanel"] button[aria-haspopup="listbox"][aria-invalid="true"]') !== null,
        undefined,
        { timeout: 10_000 },
      );
      expect(
        await form.getByRole("button", { name: /^Advanced/ }).getAttribute("aria-expanded"),
      ).toBe("true");
      expect(await remind.getAttribute("aria-invalid")).toBe("true");
      // the field shows a message of its own for the path (the server's message text is not required to be shown)
      const said = await remind.evaluate((el: Element) =>
        (el.getAttribute("aria-describedby") ?? "")
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ")
          .trim(),
      );
      expect(said.length, "the message is tied to Remind while triggered").toBeGreaterThan(0);
      for (const other of ["Trigger after", "Quiet time after a notice"])
        expect(
          await form.getByRole("button", { name: new RegExp(`^${other}`) }).getAttribute("aria-invalid"),
          other,
        ).not.toBe("true");
      await context.close();
    });

    it("Remind shorter than quiet: with Quiet time 1 day, Every hour and Every 6 hours are disabled", async () => {
      const { page, context } = await openDash("E");
      await page.getByRole("button", { name: "Alerts: 1 can't be checked" }).click();
      await panel(page).getByRole("button", { name: "New alert" }).click();
      const adv = panel(page).getByRole("button", { name: /^Advanced/ });
      expect(await adv.getAttribute("aria-expanded"), "collapsed on a new alert").toBe("false");
      expect(await adv.textContent()).toContain("1 check · quiet for 1 h · no data is an error");
      await adv.click();
      expect((await menuRows(page, panel(page), "Quiet time after a notice")).map((r) => r.t)).toEqual([
        "Off",
        "15 minutes",
        "1 hour",
        "6 hours",
        "1 day",
        "1 week",
      ]);
      await pickOption(page, panel(page), "Quiet time after a notice", "1 day");
      const state = (await menuRows(page, panel(page), "Remind while triggered")).map(
        (r) => `${r.t}:${r.disabled}`,
      );
      expect(state).toEqual([
        "Off:false",
        "Every hour:true",
        "Every 6 hours:true",
        "Every day:false",
      ]);
      await context.close();
    });

    it("Email is off: the Email field is the Notice", async () => {
      const { page, context } = await open(`/dashboards/${ids.shop}`, "E");
      await page.route("**/api/v1/settings", async (route: Any) => {
        const res = await route.fetch();
        const b = await res.json();
        b.jobs = { ...b.jobs, email: { available: false, allowedDomains: [] } };
        await route.fulfill({ response: res, body: JSON.stringify(b) });
      });
      await page.reload();
      await page.getByRole("button", { name: "Alerts: 1 can't be checked" }).click();
      await panel(page).getByRole("button", { name: "New alert" }).click();
      await panel(page)
        .getByText("Email isn't set up on this server. An admin can turn it on.")
        .waitFor();
      expect(await panel(page).getByRole("textbox", { name: "Email" }).count()).toBe(0);
      await context.close();
    });

    it("Run now on a saved alert: 429 with retry-after shows a warning Notice that says when, and the form keeps its values", async () => {
      const { page, context, reqs } = await openDash("E");
      let n = 0;
      await page.route("**/api/v1/alerts/*/run", (route: Any) =>
        ++n === 1
          ? route.continue()
          : route.fulfill({
              status: 429,
              headers: { "retry-after": "30", "content-type": "application/json" },
              body: JSON.stringify({ error: "rate_limited" }),
            }),
      );
      await page.getByRole("button", { name: "Alerts: 1 can't be checked" }).click();
      await panel(page)
        .getByRole("button", { name: /Orders below 100/ })
        .first()
        .click();
      const form = panel(page);
      await form.getByRole("button", { name: "Run now" }).waitFor();
      expect(runOrTest(reqs), "opening an existing alert runs nothing").toEqual([]);
      expect(await text(form)).toContain(
        "Changing the value, point or condition resets the state to OK.",
      );
      const name0 = await form.getByRole("textbox", { name: "Name" }).inputValue();
      await form.getByRole("textbox", { name: "Threshold" }).fill("123");
      await form.getByRole("button", { name: "Run now" }).click();
      // the saved alert is "is below 100" and the card reads 30: met, a warning
      await form
        .getByText(
          "Orders today is 30. The condition is met. Nothing was sent: this was a dry run.",
        )
        .waitFor();
      await form.getByRole("button", { name: "Run now" }).click();
      await form
        .getByText("Too many actions in a minute. Try again in 30 seconds.")
        .waitFor({ timeout: 5_000 });
      expect(await form.getByRole("textbox", { name: "Name" }).inputValue()).toBe(name0);
      expect(await form.getByRole("textbox", { name: "Threshold" }).inputValue()).toBe("123");
      expect(runOrTest(reqs).length).toBe(2);
      await context.close();
    });

    it("A short wait: a 429 with retry-after 4 reads Try again in a moment.", async () => {
      const { page, context } = await openDash("E");
      await page.route("**/api/v1/alerts/*/run", (route: Any) =>
        route.fulfill({
          status: 429,
          headers: { "retry-after": "4", "content-type": "application/json" },
          body: JSON.stringify({ error: "rate_limited" }),
        }),
      );
      await page.getByRole("button", { name: "Alerts: 1 can't be checked" }).click();
      await panel(page)
        .getByRole("button", { name: /^OK Orders below 100/ })
        .click();
      await panel(page).getByRole("button", { name: "Run now" }).click();
      await panel(page)
        .getByText("Too many actions in a minute. Try again in a moment.")
        .waitFor({ timeout: 5_000 });
      await context.close();
    });

    it("Why it is paused: the form's Notice warning by role for access_lost; a failing alert's Notice error for its class", async () => {
      const E = await open(`/dashboards/${ids.shop}/alerts/${KPI}/${ids.lost}`, "E");
      await panel(E.page)
        .getByText(
          "Paused because the person who created it can no longer edit this dashboard. It can run again once they have edit access, or an admin takes it over.",
        )
        .waitFor();
      await E.context.close();
      const A = await open(`/dashboards/${ids.shop}/alerts/${KPI}/${ids.lost}`, "admin");
      await panel(A.page)
        .getByText(
          "Paused because the person who created it can no longer edit this dashboard. Resume it to run it as you.",
        )
        .waitFor();
      await A.context.close();
      const err = await open(`/dashboards/${ids.shop}/alerts/${KPI}/${ids.error}`, "E");
      await panel(err.page)
        .getByText("Paneloom couldn't reach the data source. It will try again at the next check.")
        .waitFor();
      await err.context.close();
      const man = await open(`/dashboards/${ids.shop}/alerts/${LINE}/${ids.paused}`, "E");
      await panel(man.page).getByRole("button", { name: "Save" }).waitFor();
      expect(
        await panel(man.page)
          .getByText(/^Paused because/)
          .count(),
        "a manual pause shows nothing more",
      ).toBe(0);
      await man.context.close();
    });
  });

  describe("The Alerts page", () => {
    it("The rows of the mockup: sorted triggered, error, ok, paused, then by name; the error row and the paused row", async () => {
      const { page, context } = await open("/alerts", "E");
      const table = page.getByRole("table", { name: "Alerts" });
      await table.waitFor();
      await settle(page);
      expect(
        (await table.getByRole("columnheader").allTextContents())
          .map((t: string) => t.trim())
          .filter(Boolean),
      ).toEqual(["State", "Alert", "Condition", "Last value", "Checks", "Sends to"]);
      const rows = table.getByRole("row");
      const body: { state: string; name: string; row: Any }[] = [];
      for (let i = 1; i < (await rows.count()); i++) {
        const cells = rows.nth(i).getByRole("cell");
        body.push({
          state: await text(cells.nth(0)),
          name: await text(cells.nth(1).getByRole("link")),
          row: rows.nth(i),
        });
      }
      const rank = (st: string) => ["Triggered", "Error", "OK", "Paused"].indexOf(st);
      for (let i = 1; i < body.length; i++) {
        const [a, b] = [body[i - 1]!, body[i]!];
        expect(
          rank(a.state) < rank(b.state) ||
            (rank(a.state) === rank(b.state) && a.name.localeCompare(b.name) <= 0),
          `${a.state} ${a.name} before ${b.state} ${b.name}`,
        ).toBe(true);
      }
      expect(body[0]!.name).toBe("Refund rate high");
      const err = body.find((b) => b.name === "Revenue dropped")!;
      const lastValue = await text(err.row.getByRole("cell").nth(3));
      expect(lastValue).toBe("Couldn't check Source unreachable (3×)");
      expect(await text(err.row.getByRole("cell").nth(1))).toContain("Shop sales · Orders today");
      const paused = body.find((b) => b.name === "Signups slow")!;
      expect(paused.state).toBe("Paused");
      expect(
        await text(paused.row.getByRole("cell").nth(3)),
        "a manual pause: nothing below the dash",
      ).toBe("—");
      expect(
        await text(
          body
            .find((b) => b.name === "pt lost access")!
            .row.getByRole("cell")
            .nth(3),
        ),
      ).toBe("— Creator lost access");
      expect(
        await text(
          body
            .find((b) => b.name === "pt bad schedule")!
            .row.getByRole("cell")
            .nth(3),
        ),
      ).toBe("— Schedule can't be read");
      expect(await text(paused.row.getByRole("cell").nth(2))).toContain("(previous point) <");
      // the colour of the element that holds the Condition text
      const color = (r: Any) =>
        r
          .getByRole("cell")
          .nth(2)
          .evaluate(
            (c: Element) =>
              getComputedStyle(
                [...c.querySelectorAll("*"), c].find((e) =>
                  [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()),
                )!,
              ).color,
          );
      expect(await color(paused.row), "the paused row is muted").not.toBe(
        await color(body.find((b) => b.state === "OK")!.row),
      );
      expect(
        await text(
          body
            .find((b) => b.name === "Orders below 100")!
            .row.getByRole("cell")
            .nth(4),
        ),
      ).toBe("Every 15 min");
      expect(
        await page.getByRole("button", { name: "New alert" }).count(),
        "no New alert on this page",
      ).toBe(0);
      await context.close();
    });

    it("A row opens the widget: the address, the card selected, the inspector on Alerts with that alert's form", async () => {
      const { page, context } = await open("/alerts", "E");
      await page.getByRole("link", { name: "Refund rate high" }).click();
      await page.waitForURL(
        new RegExp(`#/dashboards/${ids.shop}/alerts/${REFUND}/${ids.triggered}$`),
      );
      const insp = page.getByRole("complementary", { name: "Refund rate" });
      await insp.waitFor();
      expect(await page.getByRole("tab", { name: "Alerts", selected: true }).count()).toBe(1);
      await insp.getByRole("button", { name: "Save" }).waitFor();
      expect(await insp.getByRole("textbox", { name: "Name" }).inputValue()).toBe(
        "Refund rate high",
      );
      await page.goBack();
      await page.waitForURL(/#\/alerts$/);
      await context.close();
    });

    it("An alert id that does not open: unknown, of another widget, or hidden: the card's list, no form", async () => {
      for (const bad of ["00000000-0000-4000-8000-0000000000aa", ids.ok!, ids.hiddenAlert!]) {
        const { page, context } = await open(
          `/dashboards/${ids.shop}/alerts/${REFUND}/${bad}`,
          "E",
        );
        const insp = page.getByRole("complementary", { name: "Refund rate" });
        await insp.waitFor();
        await panel(page).getByRole("button", { name: "New alert" }).waitFor();
        expect(await insp.getByRole("button", { name: "Save" }).count(), bad).toBe(0);
        await context.close();
      }
      const { page, context } = await open(`/dashboards/${ids.shop}/alerts/${REFUND}`, "E");
      await panel(page).getByRole("button", { name: "New alert" }).waitFor();
      await context.close();
      const u = await open(`/dashboards/${ids.shop}/alerts/no-such-widget`, "E");
      await u.page.getByRole("heading", { name: "Shop sales", level: 1 }).waitFor();
      await settle(u.page);
      expect(
        await u.page.getByRole("complementary", { name: /Orders|Refund|leads/i }).count(),
        "nothing selected",
      ).toBe(0);
      await u.context.close();
    });

    it("no alert and no report: the EmptyState page=alerts with its texts, and Open dashboards goes to #/dashboards", async () => {
      const { page, context } = await open("/alerts", "E");
      await page.route(/\/api\/v1\/alerts(\?|$)/, (route: Any) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ alerts: [], next: null }),
        }),
      );
      await page.route(/\/api\/v1\/reports(\?|$)/, (route: Any) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ reports: [], next: null }),
        }),
      );
      await page.reload();
      await page.getByRole("heading", { name: "No alerts yet" }).waitFor();
      expect(await text(page.locator("main"))).toContain(
        "Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab.",
      );
      await page.getByRole("button", { name: "Open dashboards" }).click();
      await page.waitForURL(/#\/dashboards$/);
      await context.close();
    });

    it("Reports but no alerts: the same single state, with Open dashboards to #/dashboards", async () => {
      const { page, context } = await open("/alerts", "E");
      await page.route(/\/api\/v1\/alerts(\?|$)/, (route: Any) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ alerts: [], next: null }),
        }),
      );
      await page.reload();
      const tab = page.getByRole("tabpanel", { name: "Alerts" });
      await tab.getByRole("heading", { name: "No alerts yet" }).waitFor();
      expect(await text(tab)).toBe(
        "No alerts yet Alerts start from a widget: open a dashboard, select a KPI card or a line chart, and add an alert in its Alerts tab. Open dashboards",
      );
      expect(await tab.getByRole("button").allTextContents(), "one secondary button").toEqual([
        "Open dashboards",
      ]);
      await tab.getByRole("button", { name: "Open dashboards" }).click();
      await page.waitForURL(/#\/dashboards$/);
      await context.close();
    });

    it("Resume: an editor is not offered Resume for access_lost, in the row's ⋯ or the item's ⋯; an admin is; manual and invalid_schedule offer it to both", async () => {
      const menu = async (page: Any, scope: Any, name: string) => {
        await scope.getByRole("button", { name: `Actions for ${name}` }).click();
        const items = (await page.getByRole("menuitem").allTextContents()).map((x: string) =>
          x.trim(),
        );
        await page.keyboard.press("Escape");
        return items;
      };
      const E = await open("/alerts", "E");
      await E.page.getByRole("table", { name: "Alerts" }).waitFor();
      expect(await menu(E.page, E.page, "pt lost access")).not.toContain("Resume");
      expect(await menu(E.page, E.page, "pt bad schedule")).toContain("Resume");
      expect(await menu(E.page, E.page, "Signups slow")).toContain("Resume");
      await E.context.close();
      const Ei = await open(`/dashboards/${ids.shop}/alerts/${KPI}`, "E");
      await panel(Ei.page).getByRole("button", { name: "New alert" }).waitFor();
      expect(await menu(Ei.page, panel(Ei.page), "pt lost access"), "the item's ⋯").not.toContain(
        "Resume",
      );
      await Ei.context.close();
      const A = await open("/alerts", "admin");
      await A.page.getByRole("table", { name: "Alerts" }).waitFor();
      expect(await menu(A.page, A.page, "pt lost access")).toContain("Resume");
      await A.context.close();
    });

    it("The result of a row's action: Run now from a row's ⋯ is a Notice above the table that starts with the name (met is a warning, role=alert); focus stays on the ⋯", async () => {
      const { page, context } = await open("/alerts", "E");
      await page.getByRole("table", { name: "Alerts" }).waitFor();
      const dots = page.getByRole("button", { name: "Actions for Orders below 100" });
      await dots.click();
      await page.getByRole("menuitem", { name: "Run now" }).click();
      const note = page.getByRole("alert").filter({ hasText: /^Orders below 100: / });
      await note.waitFor();
      expect(await text(note)).toContain(
        "Orders below 100: the condition is met. Nothing was sent: this was a dry run.",
      );
      const above = await note.evaluate(
        (n: Element) =>
          !!(
            n.compareDocumentPosition(
              document.querySelector('table[aria-label="Alerts"], [role="table"]')!,
            ) & Node.DOCUMENT_POSITION_FOLLOWING
          ),
      );
      expect(above, "above the table").toBe(true);
      expect(
        await dots.evaluate((b: Element) => b === document.activeElement),
        "focus stays on the ⋯",
      ).toBe(true);
      await context.close();
    });

    it("Delete alert asks first: the danger dialog, Cancel focused, no DELETE until Delete alert", async () => {
      const { page, context, reqs } = await open("/alerts", "E");
      await page.getByRole("button", { name: "Actions for Orders below 100" }).click();
      await page.getByRole("menuitem", { name: "Delete alert" }).click();
      const d = page.getByRole("alertdialog", { name: "Delete “Orders below 100”?" });
      await d.waitFor();
      expect(await text(d)).toContain(
        "It stops checking, and its recipients get no more notices. This can’t be undone.",
      );
      expect(
        await d
          .getByRole("button", { name: "Cancel" })
          .evaluate((b: Element) => b === document.activeElement),
      ).toBe(true);
      expect(await d.getByRole("button", { name: "Delete alert" }).count()).toBe(1);
      await d.getByRole("button", { name: "Cancel" }).click();
      expect(reqs.filter((x) => x.method === "DELETE")).toEqual([]);
      await context.close();
    });

    it("Condition formats the threshold like the widget: a percent card's threshold 100 reads 10,000%, as 0.03 reads 3%", async () => {
      const { page, context } = await open("/alerts", "E");
      const cond = async (name: string) =>
        text(
          page
            .getByRole("row", { name: new RegExp(name) })
            .getByRole("cell")
            .nth(2),
        );
      await page.getByRole("link", { name: "Refund ok" }).waitFor();
      expect(await cond("Refund rate high")).toBe("Refund rate > 3%");
      expect(await cond("Refund ok")).toBe("Refund rate < 10,000%");
      await context.close();
    });
  });

  describe("The Reports page and the report dialog", () => {
    it("New report has no preview: Email report, Cancel and Create report, no Preview, Preview email or Send test", async () => {
      const { page, context } = await open("/alerts/reports", "E");
      await page.getByRole("button", { name: "New report" }).click();
      const dlg = page.getByRole("dialog", { name: "Email report" });
      await dlg.waitFor();
      const buttons = (await dlg.getByRole("button").allTextContents()).map((t: string) =>
        t.trim(),
      );
      expect(buttons.slice(-2)).toEqual(["Cancel", "Create report"]);
      for (const b of ["Preview email", "Send test"]) expect(buttons, b).not.toContain(b);
      expect(await text(dlg)).not.toContain("What the next email will say");
      expect(await text(dlg)).toContain(
        "Up to 12 cards. Charts and tables can't be in a report yet.",
      );
      await context.close();
    });

    it("From the dashboard menu: Email report… opens Email report with the dashboard chosen and its KPI cards listed; nothing runs", async () => {
      const { page, context, reqs } = await openDash("E");
      await page.getByRole("button", { name: "Dashboard actions" }).click();
      await page.getByRole("menuitem", { name: "Email report…" }).click();
      const dlg = page.getByRole("dialog", { name: "Email report" });
      await dlg.waitFor();
      expect(await dlg.getByRole("textbox", { name: "Dashboard" }).inputValue()).toBe("Shop sales");
      await dlg.getByRole("radio", { name: "Choose cards" }).check();
      for (const c of ["Orders today", "Refund rate"])
        expect(await dlg.getByRole("checkbox", { name: c }).count(), c).toBe(1);
      await settle(page);
      expect(runOrTest(reqs)).toEqual([]);
      expect(posted(reqs, /\/api\/v1\/reports$/), "nothing is sent until Create report").toEqual(
        [],
      );
      await context.close();
    });

    it("The report row's ⋯: a leading icon on Preview email, Send test, Run history and Pause or Resume (designer-answers-1280)", async () => {
      const { page, context } = await open("/alerts/reports", "E");
      await page.getByRole("button", { name: "Actions for Monday KPIs" }).click();
      const items = await page.getByRole("menuitem").evaluateAll((els: Element[]) =>
        els.map((e) => {
          const svg = e.querySelector("svg")!;
          const range = document.createRange();
          const textNode = document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode()!;
          range.selectNodeContents(textNode);
          return {
            name: e.textContent!.trim(),
            icon: svg?.getAttribute("class") ?? "",
            leading: svg ? svg.getBoundingClientRect().right <= range.getBoundingClientRect().left : false,
          };
        }),
      );
      const by = Object.fromEntries(items.map((i: Any) => [i.name, i]));
      const toggle = by["Pause"] ? (["Pause", "pause"] as const) : (["Resume", "play"] as const);
      for (const [name, icon] of [["Preview email", "mail"], ["Send test", "send"], ["Run history", "rotate-ccw"], toggle]) {
        expect(by[name!], name).toMatchObject({ leading: true, icon: expect.stringMatching(new RegExp(`(^|[-_ ])${icon}($| )`)) });
      }
      expect(by["Delete report"], "trash stays at the right").toMatchObject({ leading: false, icon: expect.stringMatching(/trash/) });
      await context.close();
    });

    it("No report yet: No reports yet, its body, and New report opens the dialog", async () => {
      const { page, context } = await open("/alerts/reports", "E");
      await page.route(/\/api\/v1\/reports(\?|$)/, (route: Any) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ reports: [], next: null }),
        }),
      );
      await page.reload();
      const tab = page.getByRole("tabpanel", { name: "Reports" });
      await tab.getByRole("heading", { name: "No reports yet" }).waitFor();
      expect(await text(tab)).toContain(
        "A report emails a dashboard's KPI cards on a schedule. Start one here or from a dashboard: ⋯ → Email report.",
      );
      await tab.getByRole("button", { name: "New report" }).click();
      await page.getByRole("dialog", { name: "Email report" }).waitFor();
      await context.close();
    });

    it("A weekly report: Choose cards with two, Weekly Mon–Fri, 08:30, Europe/Kyiv, one address: the body and the row", async () => {
      const { page, context, reqs } = await open("/alerts/reports", "E");
      await page.getByRole("button", { name: "New report" }).click();
      const dlg = page.getByRole("dialog", { name: "Email report" });
      await dlg.getByRole("textbox", { name: "Name" }).fill("pt weekday KPIs");
      await dlg.getByRole("button", { name: /^Dashboard\b/ }).click();
      await page.getByRole("combobox", { name: /^Search/ }).fill("Shop sales");
      await page
        .getByRole("option", { name: /^Shop sales/ })
        .first()
        .click();
      await dlg.getByRole("radio", { name: "Choose cards" }).check();
      for (const c of ["Orders today", "Refund rate"])
        await dlg.getByRole("checkbox", { name: c }).check();
      await dlg.getByRole("radio", { name: "Weekly" }).check();
      const days = dlg.getByRole("group", { name: "Days" });
      for (const d of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) {
        const b = days.getByRole("button", { name: d, exact: true });
        if ((await b.getAttribute("aria-pressed")) !== "true") await b.click();
      }
      for (const d of ["Saturday", "Sunday"]) {
        const b = days.getByRole("button", { name: d, exact: true });
        if ((await b.getAttribute("aria-pressed")) === "true") await b.click();
      }
      await dlg.getByRole("textbox", { name: "Time" }).fill("08:30");
      // Time zone is the searchable select (searchable-select): a button, a search field, rows of "<city> UTC±h".
      await dlg.getByRole("button", { name: /^Time zone / }).click();
      await page.getByRole("combobox", { name: "Search time zones" }).pressSequentially("kyiv");
      await page.keyboard.press("Enter");
      expect(await dlg.getByRole("button", { name: /^Time zone Kyiv · UTC\+[23]$/ }).count()).toBe(
        1,
      );
      await dlg.getByRole("textbox", { name: "Email" }).fill("ops@example.test");
      await page.keyboard.press("Enter");
      await dlg.getByRole("button", { name: "Create report" }).click();
      await dlg.waitFor({ state: "detached" });
      const body = posted(reqs, /\/api\/v1\/reports$/)[0];
      expect(body).toMatchObject({
        name: "pt weekday KPIs",
        dashboardId: ids.shop,
        widgetIds: [KPI, REFUND],
        schedule: { frequency: "weekly", time: "08:30", weekdays: [1, 2, 3, 4, 5] },
      });
      expect(body.timezone).toBe("Europe/Kyiv");
      const row = page.getByRole("row", { name: /pt weekday KPIs/ });
      await row.waitFor();
      expect(await text(row.getByRole("cell").nth(2))).toMatch(
        /^Mon–Fri at 08:30 Europe\/(Kyiv|Kiev)$/,
      );
      await context.close();
    });

    it("Opening the dialog runs nothing: Edit report opened and closed, then New report: no run or test, no statement, no budget unit, no manual run", async () => {
      const scans = async () => {
        const u = new URL(DATABASE_URL);
        u.pathname = "/pa_src";
        const c = new pg.Client({ connectionString: u.toString() });
        await c.connect();
        try {
          await c.query(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'pa_src' AND pid <> pg_backend_pid() AND usename = 'pa_reader' AND state = 'idle'",
          );
          await new Promise((r) => setTimeout(r, 300));
          await c.query("SELECT pg_stat_force_next_flush()");
          return Number(
            (
              await c.query(
                "SELECT coalesce(sum(coalesce(seq_scan, 0) + coalesce(idx_scan, 0)), 0) AS n FROM pg_stat_user_tables WHERE schemaname = 'crm'",
              )
            ).rows[0].n,
          );
        } finally {
          await c.end();
        }
      };
      const usage = async () => JSON.stringify(await q("SELECT * FROM usage ORDER BY kind, key, bucket_start"));
      const manual = async () =>
        ((await api("GET", `/reports/${ids.report}/runs`)).runs as Any[]).filter(
          (r) => r.trigger === "manual",
        ).length;
      const { page, context, reqs } = await open("/alerts/reports", "E");
      await page.getByRole("table", { name: "Reports" }).waitFor();
      await settle(page);
      const [s0, u0, m0] = [await scans(), await usage(), await manual()];
      await page
        .getByRole("row", { name: /Monday KPIs/ })
        .getByRole("button", { name: "Monday KPIs", exact: true })
        .click();
      const edit = page.getByRole("dialog", { name: "Edit report" });
      await edit.waitFor();
      await settle(page);
      expect(
        (await edit.getByRole("button").allTextContents()).map((t: string) => t.trim()).slice(-4),
      ).toEqual(["Preview email", "Send test", "Cancel", "Save"]);
      expect(
        await edit.getByRole("textbox", { name: "Dashboard" }).isEditable(),
        "the dashboard is fixed (read-only)",
      ).toBe(false);
      await edit.getByRole("button", { name: "Cancel" }).click();
      await edit.waitFor({ state: "detached" });
      await page.getByRole("button", { name: "New report" }).click();
      await page.getByRole("dialog", { name: "Email report" }).waitFor();
      await settle(page);
      expect(runOrTest(reqs)).toEqual([]);
      expect(await scans(), "no statement on the source").toBe(s0);
      expect(await usage(), "no budget unit").toBe(u0);
      expect(await manual(), "no manual run").toBe(m0);
      await context.close();
    });

    it("Preview: Preview email sends one run and shows Subject: [Paneloom] Report: Monday KPIs, the text and the hint", async () => {
      const { page, context, reqs } = await open("/alerts/reports", "E");
      await page.getByRole("button", { name: "Monday KPIs", exact: true }).click();
      const edit = page.getByRole("dialog", { name: "Edit report" });
      await edit.getByRole("button", { name: "Preview email" }).click();
      await edit.getByText("What the next email will say, read now. Nothing was sent.").waitFor();
      // "in code on surface-sunken": the type style; the text starts with the subject line, then the returned text
      const preview = edit.getByText(/^\s*Subject: \[Paneloom\] Report: Monday KPIs/);
      expect(await preview.count()).toBe(1);
      expect(await preview.evaluate((e: HTMLElement) => e.innerText)).toMatch(
        /^Subject: \[Paneloom\] Report: Monday KPIs\n\n\S/,
      );
      expect(runOrTest(reqs).map((r) => new URL(r.url).pathname)).toEqual([
        `/api/v1/reports/${ids.report}/run`,
      ]);
      await context.close();
    });

    it("Last sent: partial 11 of 12, failed first in the Error row, the run's own total (3 of 3 with 4 cards now), and a missed slot", async () => {
      const { page, context } = await open("/alerts/reports", "E");
      await page.route(/\/api\/v1\/reports(\?|$)/, async (route: Any) => {
        const res = await route.fetch();
        const b = await res.json();
        const r0 = b.reports.find((r: Any) => r.name === "Monday KPIs");
        const at = "2026-11-16T08:30:00.000Z";
        const mk = (id: string, name: string, o: Any) => ({ ...r0, id, name, ...o });
        b.reports = [
          mk("00000000-0000-4000-8000-000000000001", "pt partial", {
            cards: 12,
            lastRun: {
              status: "partial",
              scheduledFor: at,
              finishedAt: at,
              cards: { ok: 11, noData: 0, unavailable: 1 },
              skipReason: null,
            },
          }),
          mk("00000000-0000-4000-8000-000000000002", "pt failed", {
            state: "error",
            cards: 2,
            lastRun: {
              status: "error",
              scheduledFor: at,
              finishedAt: at,
              cards: null,
              skipReason: null,
            },
          }),
          mk("00000000-0000-4000-8000-000000000003", "pt own total", {
            cards: 4,
            lastRun: {
              status: "ok",
              scheduledFor: at,
              finishedAt: at,
              cards: { ok: 3, noData: 0, unavailable: 0 },
              skipReason: null,
            },
          }),
          mk("00000000-0000-4000-8000-000000000004", "pt missed", {
            cards: 2,
            lastRun: {
              status: "skipped",
              scheduledFor: at,
              finishedAt: at,
              cards: null,
              skipReason: "missed",
            },
          }),
        ];
        b.next = null;
        await route.fulfill({ response: res, body: JSON.stringify(b) });
      });
      await page.reload();
      const table = page.getByRole("table", { name: "Reports" });
      await table.getByRole("row", { name: /pt partial/ }).waitFor();
      const last = async (n: string) =>
        text(
          table
            .getByRole("row", { name: new RegExp(n) })
            .getByRole("cell")
            .nth(3),
        );
      expect(await last("pt partial")).toContain("11 of 12 cards");
      expect(await last("pt failed")).toMatch(/^Failed .+ No card could be read$/);
      expect(await last("pt own total")).toContain("3 of 3 cards");
      expect(
        await text(
          table
            .getByRole("row", { name: /pt own total/ })
            .getByRole("cell")
            .nth(1),
        ),
      ).toContain("Shop sales · 4 cards");
      expect(await last("pt missed")).toBe("Skipped: the service was down");
      const firstBody = await text(table.getByRole("row").nth(1).getByRole("cell").nth(1));
      expect(firstBody.startsWith("pt failed"), "the Error row first").toBe(true);
      await context.close();
    });
  });

  describe("The Webhooks tab", () => {
    it("An admin adds a destination: the secret is shown once, Esc does not close it, and after Done the row reads name, host, Not used, Created <today>", async () => {
      const { page, context, reqs } = await open("/settings/webhooks", "admin");
      const region = page.getByRole("region", { name: "Webhooks" });
      await region.waitFor();
      expect(await text(region)).toContain(
        `Only these hosts are allowed on this server: localhost:${hookPort}.`,
      );
      await page.getByRole("button", { name: "Add webhook" }).click();
      const add = page.getByRole("dialog", { name: "Add webhook" });
      expect(await text(add)).toContain(
        "Editors see this name when they pick where an alert goes.",
      );
      await add.getByRole("textbox", { name: "Name" }).fill("Ops channel");
      await add.getByRole("textbox", { name: "URL" }).fill(`https://localhost:${hookPort}/in/ops`);
      await add.getByRole("button", { name: "Add webhook" }).click();
      const secret = page.getByRole("dialog", { name: "Webhook added" });
      await secret.waitFor();
      expect(posted(reqs, /\/api\/v1\/webhooks$/)).toHaveLength(1);
      expect(await text(secret)).toContain("Ops channel · localhost");
      await page.keyboard.press("Escape");
      expect(await secret.isVisible(), "Esc does not close it").toBe(true);
      await secret.getByRole("button", { name: "Done" }).click();
      await secret.waitFor({ state: "detached" });
      const row = page.getByRole("row", { name: /Ops channel/ });
      await row.waitFor();
      const t = await text(row);
      expect(t).toContain(`localhost:${hookPort}`);
      expect(t).toContain("Not used");
      expect(t).toMatch(/Created \S/);
      expect(t, "never the path").not.toContain("/in/ops");
      await context.close();
    });

    it("A refused URL: 422 webhook_blocked host_not_allowed is shown under URL and the dialog stays open", async () => {
      const { page, context } = await open("/settings/webhooks", "admin");
      await page.getByRole("button", { name: "Add webhook" }).click();
      const add = page.getByRole("dialog", { name: "Add webhook" });
      await add.getByRole("textbox", { name: "Name" }).fill("pt blocked");
      await add.getByRole("textbox", { name: "URL" }).fill("https://elsewhere.example.test/in");
      await add.getByRole("button", { name: "Add webhook" }).click();
      const url = add.getByRole("textbox", { name: "URL" });
      await page.waitForFunction(
        () => document.querySelector('[role="dialog"] input[aria-invalid="true"]') !== null,
        undefined,
        { timeout: 5_000 },
      );
      expect(await url.getAttribute("aria-invalid")).toBe("true");
      await add
        .getByText(`Only these hosts are allowed on this server: localhost:${hookPort}.`)
        .waitFor();
      expect(await add.isVisible()).toBe(true);
      await context.close();
    });

    it("An editor: rows with Used by and Secret, no Add webhook, no ⋯, and no URL anywhere on the page; Used by counts", async () => {
      const w =
        (await api("GET", "/webhooks")).webhooks?.find((x: Any) => x.name === "Ops channel") ??
        (await api("GET", "/webhooks")).find?.((x: Any) => x.name === "Ops channel");
      ids.hook = w.id;
      await api("PATCH", `/alerts/${ids.ok}`, { webhookIds: [ids.hook] });
      await api("PATCH", `/alerts/${ids.error}`, { webhookIds: [ids.hook] });
      await api("PATCH", `/reports/${ids.report}`, { webhookIds: [ids.hook] });
      const { page, context } = await open("/settings/webhooks", "E");
      const row = page.getByRole("row", { name: /Ops channel/ });
      await row.waitFor();
      expect(await text(row)).toContain("2 alerts, 1 report");
      expect(await page.getByRole("button", { name: "Add webhook" }).count()).toBe(0);
      expect(await row.getByRole("button").count(), "no ⋯").toBe(0);
      expect(
        await page.locator("body").evaluate((b: Element) => b.innerHTML.includes("https://")),
      ).toBe(false);
      await context.close();
    });

    it("Delete one in use: the is-in-use dialog opens straight away with the alerts then the report, only Close (focused), and no DELETE", async () => {
      const { page, context, reqs } = await open("/settings/webhooks", "admin");
      const row = page.getByRole("row", { name: /Ops channel/ });
      await row.getByRole("button", { name: "Actions for Ops channel" }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      const d = page.getByRole("alertdialog", { name: "“Ops channel” is in use" });
      await d.waitFor();
      const body = (
        (await d
          .locator("p")
          .filter({ hasText: "Remove it from these alerts and reports first:" })
          .textContent()) ?? ""
      ).trim();
      const m = /^Remove it from these alerts and reports first: (.+)\.$/.exec(body);
      expect(m, body).not.toBeNull();
      const names = m![1]!.split(", ");
      expect([...names.slice(0, 2)].sort()).toEqual(["Orders below 100", "Revenue dropped"]);
      expect(names[2], "the reports after the alerts").toBe("Monday KPIs");
      expect((await d.locator("strong").allTextContents()).map((x: string) => x.trim())).toEqual(
        names,
      );
      expect(
        (await d.getByRole("button").allTextContents())
          .map((x: string) => x.trim())
          .filter(Boolean),
        "only Close besides the header ×",
      ).toEqual(["Close"]);
      expect(
        await d
          .getByRole("button", { name: "Close" })
          .last()
          .evaluate((b: Element) => b === document.activeElement),
      ).toBe(true);
      expect(await text(d)).not.toContain("This can’t be undone.");
      expect(
        reqs.filter((x) => x.method === "DELETE"),
        "no DELETE",
      ).toEqual([]);
      expect((await api("GET", `/webhooks/${ids.hook}`)).id, "not deleted").toBe(ids.hook);
      await context.close();
    });

    it('The is-in-use names read as one sentence (innerText), joined by ", "', async () => {
      const { page, context } = await open("/settings/webhooks", "admin");
      await page.getByRole("button", { name: "Actions for Ops channel" }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      const d = page.getByRole("alertdialog", { name: "“Ops channel” is in use" });
      await d.waitFor();
      const body = await text(
        d.locator("p").filter({ hasText: "Remove it from these alerts and reports first:" }),
      );
      await context.close();
      expect(body).toMatch(
        /^Remove it from these alerts and reports first: [^,\n]*[^\s,], [^,\n]*[^\s,], [^,\n]*[^\s,.]\.$/,
      );
    });

    it("Delete one not in use: Delete “<name>”?, the host, Cancel focused, and only Delete webhook sends DELETE", async () => {
      await api("POST", "/webhooks", {
        name: "pt unused",
        url: `https://localhost:${hookPort}/in/unused`,
      });
      const { page, context, reqs } = await open("/settings/webhooks", "admin");
      await page.getByRole("button", { name: "Actions for pt unused" }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      const d = page.getByRole("alertdialog", { name: "Delete “pt unused”?" });
      await d.waitFor();
      expect(await text(d)).toContain(
        `Paneloom stops sending to localhost:${hookPort}. This can’t be undone.`,
      );
      expect(
        await d
          .getByRole("button", { name: "Cancel" })
          .evaluate((b: Element) => b === document.activeElement),
      ).toBe(true);
      expect(reqs.filter((x) => x.method === "DELETE")).toEqual([]);
      await d.getByRole("button", { name: "Delete webhook" }).click();
      await d.waitFor({ state: "detached" });
      expect(reqs.filter((x) => x.method === "DELETE")).toHaveLength(1);
      await context.close();
    });
  });

  describe("narrow layouts and axe", () => {
    for (const width of [640, 320])
      it(`at ${width} px the Alerts and Reports pages and the Alerts tab have no horizontal page scroll`, async () => {
        for (const path of [
          "/alerts",
          "/alerts/reports",
          `/dashboards/${ids.shop}/alerts/${REFUND}`,
        ]) {
          const { page, context } = await open(path, "E", { width });
          await page.getByRole("heading", { level: 1 }).waitFor();
          await settle(page);
          const [sw, cw] = await page.evaluate(() => [
            document.scrollingElement!.scrollWidth,
            document.scrollingElement!.clientWidth,
          ]);
          expect(sw, `${path} at ${width}`).toBeLessThanOrEqual(cw);
          await context.close();
        }
      });

    for (const dark of [false, true])
      it(`axe-core finds nothing on the screens (${dark ? "dark" : "light"})`, async () => {
        const theme = dark ? "dark" : "light";
        const a = await open("/alerts", "E", { dark });
        await a.page.getByRole("table", { name: "Alerts" }).waitFor();
        await settle(a.page);
        await axe(a.page, `#/alerts ${theme}`);
        await a.context.close();
        const r = await open("/alerts/reports", "E", { dark });
        await r.page.getByRole("table", { name: "Reports" }).waitFor();
        await axe(r.page, `#/alerts/reports ${theme}`);
        await r.page.getByRole("button", { name: "New report" }).click();
        await r.page.getByRole("dialog", { name: "Email report" }).waitFor();
        await axe(r.page, `report dialog ${theme}`, '[role="dialog"]');
        await r.context.close();
        const d = await openDash("E", { dark });
        await d.page.getByRole("button", { name: "Alerts: 1 triggered" }).click();
        await panel(d.page).getByRole("button", { name: "New alert" }).waitFor();
        await axe(d.page, `Alerts tab list ${theme}`, '[role="complementary"]');
        await panel(d.page).getByRole("button", { name: "New alert" }).click();
        await panel(d.page)
          .getByRole("button", { name: /^Advanced/ })
          .click();
        await axe(d.page, `Alerts tab form ${theme}`, '[role="complementary"]');
        await d.context.close();
        const w = await open("/settings/webhooks", "admin", { dark });
        await w.page.getByRole("region", { name: "Webhooks" }).waitFor();
        await settle(w.page);
        await axe(w.page, `#/settings/webhooks ${theme}`);
        await w.context.close();
      }, 120_000);
  });
});

// select-plain-menu (#1029): a Select is a button (aria-haspopup=listbox) that opens a custom menu; pick an option by clicking
const pickOption = async (page: Any, scope: Any, label: string, option: string) => {
  await scope.getByRole("button", { name: new RegExp(`^${label}`) }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
};
// opens a Select's menu, reads its rows (text, disabled), closes it with Escape
const menuRows = async (page: Any, scope: Any, label: string) => {
  await scope.getByRole("button", { name: new RegExp(`^${label}`) }).click();
  const lb = page.getByRole("listbox");
  await lb.waitFor();
  const rows: { t: string; disabled: boolean }[] = await lb
    .getByRole("option")
    .evaluateAll((os: HTMLElement[]) =>
      os.map((o) => ({
        t: (o.innerText ?? "").replace(/\s+/g, " ").trim(),
        disabled: o.getAttribute("aria-disabled") === "true",
      })),
    );
  await page.keyboard.press("Escape");
  await lb.waitFor({ state: "detached" });
  return rows;
};
