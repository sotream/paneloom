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
 * Black-box browser tests of report-dialog-prefilled (spec: openspec/changes/report-dialog-prefilled, alerts-screens "The
 * report dialog" and form-components "The read-only select"), from the specs only. Skipped without a build or a browser
 * (set A11Y_BROWSER). Assumed: a read-only field is a textbox named by its label; Edit report saves with PATCH /reports/{id}.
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
// Seeded states are set with SQL, so no check may run behind them: a replica of the scheduler that reaches the store (the
// flake: "Alerts: 2 triggered") would turn the due "ok" alerts, such as Refund ok (lt 100 is met), into triggered. Every job is
// parked far out of the due window, here and before each test (a created, resumed or patched job gets a new slot).
const parkJobs = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");
beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html")))
    return console.warn(
      "tester-report-dialog-prefilled: skipped, packages/frontend/dist is not built",
    );
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(
      process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {},
    );
  } catch (e) {
    return console.warn(
      `tester-report-dialog-prefilled: skipped, no browser (${String(e).split("\n")[0]})`,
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
async function open(path: string, who: string, opts: { dark?: boolean } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    colorScheme: opts.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, tok[who]);
  const reqs: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/"))
      reqs.push({ method: r.method(), url: r.url(), body: r.postData() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context, reqs };
}
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
const reportCalls = (reqs: Req[]) =>
  reqs.filter((r) => /\/api\/v1\/reports(\/|\?|$)/.test(r.url) && !(r.method === "GET"));
const HINT = "e.g. Weekly sales summary";
const noPreview = async (dlg: Any) => {
  const buttons = (await dlg.getByRole("button").allTextContents()).map((t: string) => t.trim());
  for (const b of ["Preview", "Preview email", "Send test"]) expect(buttons, b).not.toContain(b);
};
async function fromMenu(dark = false) {
  const o = await open(`/dashboards/${ids.shop}`, "E", { dark });
  await o.page.getByRole("heading", { level: 1 }).waitFor();
  await settle(o.page);
  await o.page.getByRole("button", { name: "Dashboard actions" }).click();
  await o.page.getByRole("menuitem", { name: "Email report…" }).click();
  const dlg = o.page.getByRole("dialog", { name: "Email report" });
  await dlg.waitFor();
  return {
    ...o,
    dlg,
    dash: dlg.getByRole("textbox", { name: "Dashboard" }),
    name: dlg.getByRole("textbox", { name: "Name" }),
    create: dlg.getByRole("button", { name: "Create report" }),
  };
}
async function chevronFree(dash: Any, dlg: Any) {
  expect(await dlg.getByRole("combobox", { name: "Dashboard" }).count(), "no select").toBe(0);
  expect(await dash.evaluate((e: HTMLElement) => e.tagName), "an input").toBe("INPUT");
  expect(
    await dash.evaluate((e: HTMLElement) => e.parentElement!.querySelectorAll("svg").length),
    "no chevron",
  ).toBe(0);
}

describe("report dialog prefilled", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("From the dashboard menu", () => {
    it("opens with a read-only Dashboard, empty Name with the hint, All KPI cards, disabled Create report, no Preview, no /reports request", async () => {
      const { page, context, reqs, dlg, dash, name, create } = await fromMenu();
      expect(await dash.inputValue()).toBe("Shop sales");
      expect(await dash.getAttribute("readonly")).not.toBeNull();
      expect(await dash.isDisabled(), "not disabled").toBe(false);
      expect(await dash.isEditable(), "not editable").toBe(false);
      await chevronFree(dash, dlg);
      expect(await name.inputValue()).toBe("");
      expect(await name.getAttribute("placeholder")).toBe(HINT);
      expect(await dlg.getByRole("radio", { name: "All KPI cards" }).isChecked()).toBe(true);
      expect(await dlg.getByRole("checkbox").count(), "no card list").toBe(0);
      expect(
        (await dlg.getByRole("button").allTextContents()).map((t: string) => t.trim()).slice(-2),
      ).toEqual(["Cancel", "Create report"]);
      expect(await create.isDisabled()).toBe(true);
      await noPreview(dlg);
      expect(await dlg.innerText()).not.toContain("What the next email will say");
      await settle(page);
      expect(reportCalls(reqs)).toEqual([]);
      await context.close();
    });

    it("Dashboard is in the Tab order (Name, then Dashboard) and is read by its name", async () => {
      const { page, context, dlg, dash, name } = await fromMenu();
      await name.focus();
      await page.keyboard.press("Tab");
      expect(await dash.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      expect(await dlg.getByRole("textbox", { name: "Dashboard" }).count()).toBe(1);
      await context.close();
    });

    it("keyboard: Space, Enter, Alt+Down and a letter open nothing and change nothing; pointer: click and hover too", async () => {
      const { page, context, dlg, dash, name, create } = await fromMenu();
      await dash.focus();
      for (const k of ["Space", "Enter", "Alt+ArrowDown", "x"]) await page.keyboard.press(k);
      expect(await dash.inputValue()).toBe("Shop sales");
      expect(await dash.evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      expect(await page.getByRole("listbox").count()).toBe(0);
      expect(await dlg.waitFor().then(() => true), "dialog stays").toBe(true);
      expect(await create.isDisabled(), "Enter in the read-only field did not submit").toBe(true);
      const bg = () => dash.evaluate((e: HTMLElement) => getComputedStyle(e).backgroundColor);
      const before = await bg();
      await dash.hover();
      await dash.click();
      expect(await bg()).toBe(before);
      expect(await page.getByRole("listbox").count()).toBe(0);
      expect(await dash.inputValue()).toBe("Shop sales");
      // look: border 0, height 32, fill differs from an editable field
      expect(
        await dash.evaluate((e: HTMLElement) => {
          const c = getComputedStyle(e);
          return [c.borderTopWidth, c.borderLeftWidth, c.height];
        }),
      ).toEqual(["0px", "0px", "32px"]);
      expect(before).not.toBe(
        await name.evaluate((e: HTMLElement) => getComputedStyle(e).backgroundColor),
      );
      await context.close();
    });

    it("the hint stays while Name is focused and goes on typing; Create report enables", async () => {
      const { context, dlg, name, create } = await fromMenu();
      await name.focus();
      expect(await name.getAttribute("placeholder")).toBe(HINT);
      expect(await name.inputValue()).toBe("");
      await name.pressSequentially("M");
      expect(await name.inputValue()).toBe("M");
      expect(
        await name.evaluate((e: HTMLInputElement) => e.matches(":placeholder-shown")),
        "hint gone",
      ).toBe(false);
      expect(await create.isEnabled()).toBe(true);
      expect(await dlg.isVisible()).toBe(true);
      await context.close();
    });

    it("a name of spaces only: Create report disabled, Enter and click send no POST /reports", async () => {
      const { page, context, reqs, name, create } = await fromMenu();
      await name.fill("   ");
      expect(await create.isDisabled()).toBe(true);
      await name.press("Enter");
      await create.click({ force: true, timeout: 2000 }).catch(() => undefined);
      await settle(page);
      expect(reportCalls(reqs)).toEqual([]);
      await name.fill("a");
      expect(await create.isEnabled()).toBe(true);
      await context.close();
    });

    it("creating sends POST /reports once with the dashboardId, the name and widgetIds null", async () => {
      const { page, context, reqs, name, create, dlg } = await fromMenu();
      await name.fill("Weekly sales summary");
      await dlg.getByRole("textbox", { name: "Email" }).fill("ops@example.test");
      await create.click();
      await dlg.waitFor({ state: "detached" });
      await settle(page);
      const posts = reqs.filter(
        (r) => r.method === "POST" && new URL(r.url).pathname === "/api/v1/reports",
      );
      expect(posts).toHaveLength(1);
      expect(JSON.parse(posts[0]!.body!)).toMatchObject({
        dashboardId: ids.shop,
        name: "Weekly sales summary",
        widgetIds: null,
      });
      await context.close();
    });

    for (const dark of [false, true]) {
      it(`axe (WCAG 2.2 AA) with the read-only field focused by keyboard, ${dark ? "dark" : "light"} theme, focus ring drawn`, async () => {
        const { page, context, dash, name } = await fromMenu(dark);
        await name.focus();
        await page.keyboard.press("Tab");
        await page.evaluate(() =>
          Promise.all(
            document
              .getAnimations()
              .filter((a) => a.effect?.getTiming().iterations !== Infinity)
              .map((a) => a.finished.catch(() => undefined)),
          ),
        );
        const ring = await dash.evaluate((e: HTMLElement) => {
          const c = getComputedStyle(e);
          return `${c.outlineStyle} ${c.outlineWidth} ${c.boxShadow}`;
        });
        expect(ring, "a focus ring").not.toMatch(/^none 0px none$/);
        const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
        expect(
          r.violations.map(
            (v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`,
          ),
        ).toEqual([]);
        await context.close();
      });
    }
  });

  describe("New report from the Reports page", () => {
    it("Dashboard is an editable select; Name has the hint; All KPI cards; Create report disabled until a real name", async () => {
      const { page, context, reqs } = await open("/alerts/reports", "E");
      await page.getByRole("button", { name: "New report" }).click();
      const dlg = page.getByRole("dialog", { name: "Email report" });
      await dlg.waitFor();
      const dash = dlg.getByRole("button", { name: /^Dashboard\b/ });
      expect(await dash.isEnabled()).toBe(true);
      await dash.click();
      await page.getByRole("combobox", { name: /^Search/ }).fill("Shop sales");
      await page
        .getByRole("option", { name: /^Shop sales/ })
        .first()
        .click();
      expect(await dash.innerText()).toMatch(/^Shop sales/);
      const name = dlg.getByRole("textbox", { name: "Name" });
      expect(await name.getAttribute("placeholder")).toBe(HINT);
      expect(await dlg.getByRole("radio", { name: "All KPI cards" }).isChecked()).toBe(true);
      const create = dlg.getByRole("button", { name: "Create report" });
      expect(await create.isDisabled()).toBe(true);
      await name.fill("   ");
      expect(await create.isDisabled()).toBe(true);
      await name.fill("x");
      expect(await create.isEnabled()).toBe(true);
      await noPreview(dlg);
      expect(reqs.filter((r) => r.method === "POST")).toEqual([]);
      await context.close();
    });
  });

  describe("Edit report", () => {
    it("shows Dashboard read-only (not disabled, in the tab order); a save sends no dashboardId", async () => {
      const { page, context, reqs } = await open("/alerts/reports", "E");
      await page.getByRole("button", { name: "Monday KPIs", exact: true }).click();
      const dlg = page.getByRole("dialog", { name: "Edit report" });
      await dlg.waitFor();
      const dash = dlg.getByRole("textbox", { name: "Dashboard" });
      expect(await dash.inputValue()).toBe("Shop sales");
      expect(await dash.getAttribute("readonly")).not.toBeNull();
      expect(await dash.isDisabled()).toBe(false);
      expect(await dash.isEditable()).toBe(false);
      await chevronFree(dash, dlg);
      const name = dlg.getByRole("textbox", { name: "Name" });
      await name.focus();
      await page.keyboard.press("Tab");
      expect(
        await dash.evaluate((e: HTMLElement) => e === document.activeElement),
        "in the tab order",
      ).toBe(true);
      await name.fill("Monday KPIs pt");
      await dlg.getByRole("button", { name: "Save" }).click();
      await dlg.waitFor({ state: "detached" });
      const saves = reqs.filter(
        (r) =>
          ["PATCH", "PUT"].includes(r.method) &&
          new URL(r.url).pathname === `/api/v1/reports/${ids.report}`,
      );
      expect(saves).toHaveLength(1);
      const body = JSON.parse(saves[0]!.body!);
      expect(body.name).toBe("Monday KPIs pt");
      expect(body).not.toHaveProperty("dashboardId");
      await api("PATCH", `/reports/${ids.report}`, { name: "Monday KPIs" });
      await context.close();
    });
  });
});
