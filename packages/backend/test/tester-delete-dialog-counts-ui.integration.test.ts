import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of delete-dialog-counts (dialog-notice "The danger dialog", source-delete-cascade "Deletion
 * dialog"), written by the tester from openspec/changes/delete-dialog-counts only. The real backend serves the built app;
 * the counts request is delayed or failed with page.route. Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let smtp: FakeSmtp;
let ready = false;
const AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-delete-dialog-counts-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-delete-dialog-counts-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    STATIC_DIR: dist, SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "false", JOBS_MAX: "500",
  });
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
});

let n = 0;
const uniq = (base: string) => `${base} ${++n}`;
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard").id as string;
const pgSource = async (name: string) => {
  const r = await s.api("POST", "/api/v1/sources", { name, key: `pg_${++n}`, type: "postgres", url: SRC_URL, schema: "crm" });
  expect(r.status).toBe(201);
  return r.body;
};
const csvSource = async (name: string) => {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: "id,amount\n1,2\n", headers: { "content-type": "text/csv" } });
  expect(r.status).toBe(201);
  return r.body;
};
const dash = async (src: Any, title: string) => {
  const doc = src.type === "csv"
    ? { version: 2, title, widgets: [{ id: "k", component: "KpiCard", props: { title: "Rows" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 }, query: { source: src.key, table: src.dataset.table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } }] }
    : { ...D, title, widgets: D.widgets.map((w: Any) => ({ ...w, query: { ...w.query, source: src.key } })) };
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: doc });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
};
const mkAlerts = async (d: Any, count: number, widgetId = KPI) => {
  for (let i = 0; i < count; i++) {
    const r = await s.api("POST", "/api/v1/alerts", { name: `a${++n}`, dashboardId: d.id, widgetId, condition: { operator: "lt", threshold: -1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...(i % 2 ? { enabled: false } : {}) });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  }
};
const mkReports = async (d: Any, count: number) => {
  for (let i = 0; i < count; i++) {
    const r = await s.api("POST", "/api/v1/reports", { name: `r${++n}`, dashboardId: d.id, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "Europe/Kyiv", recipients: ["ops@example.test"] });
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  }
};
/** A dashboard on its own source with the given numbers of alerts and reports. */
const withJobs = async (title: string, alerts: number, reports: number) => {
  const d = await dash(await pgSource(uniq("Src")), title);
  await mkAlerts(d, alerts);
  await mkReports(d, reports);
  return d;
};

type Counts = { delay?: number; fail?: boolean };
async function openPage(hash: string, counts: Counts = {}, dark = false) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: dark ? "dark" : "light", reducedMotion: "reduce" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  const log: { counts: number[]; deletes: number } = { counts: [], deletes: 0 };
  const t0 = Date.now();
  page.on("request", (r: Any) => {
    if (/job-counts/.test(r.url())) log.counts.push(Date.now() - t0);
    if (r.method() === "DELETE" && r.url().includes("/api/v1/")) log.deletes++;
  });
  await page.route("**/job-counts", async (route: Any) => {
    if (counts.fail) return route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"internal_error"}' });
    if (counts.delay) await new Promise((r) => setTimeout(r, counts.delay));
    return route.continue().catch(() => undefined);
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, log, t0 };
}
const norm = (t: string) => t.replace(/\s+/g, " ").trim();
const settle = (page: Any) => page.waitForTimeout(450);
const dialogOf = (page: Any, title: string) => page.getByRole("alertdialog", { name: `Delete “${title}”?`, exact: true });
const dialogText = async (d: Any) => norm((await d.textContent()) ?? "");
/** Opens ⋯ on a dashboard card and chooses Delete; returns the dialog and the ms from the click on Delete to the dialog. */
async function deleteFromCard(page: Any, title: string) {
  await page.getByRole("button", { name: `Actions for ${title}` }).click();
  const item = page.getByRole("menuitem", { name: /Delete/ });
  await item.waitFor();
  const t = Date.now();
  await item.click();
  const d = dialogOf(page, title);
  await d.waitFor();
  return { d, ms: Date.now() - t };
}
/** The text of the dashboard dialog: the paragraph only. */
const para = async (d: Any) => norm((await d.locator("p").first().textContent()) ?? "");
const TAIL = "This can’t be undone.";

describe("dashboard dialog: counts and plurals", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("2 alerts and 1 report; the counts are read when the menu opens, before Delete is chosen", async () => {
    const title = uniq("Both");
    await withJobs(title, 2, 1);
    const { page, context, log } = await openPage("#/dashboards");
    await page.getByRole("button", { name: `Actions for ${title}` }).click();
    await page.getByRole("menuitem", { name: /Delete/ }).waitFor();
    await page.waitForTimeout(300);
    expect(log.counts.length, "a job-counts request before the click on Delete").toBeGreaterThanOrEqual(1);
    await page.getByRole("menuitem", { name: /Delete/ }).click();
    const d = dialogOf(page, title);
    await d.waitFor();
    expect(await para(d)).toBe(`The dashboard, its version history, 2 alerts and 1 report will be deleted. ${TAIL}`);
    expect(await d.locator("strong").count(), "no name in the sentence, so no strong").toBe(0);
    const descr = await d.evaluate((el: HTMLElement) => document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent ?? "");
    expect(norm(descr)).toBe(`The dashboard, its version history, 2 alerts and 1 report will be deleted. ${TAIL}`);
    await context.close();
  });

  const plurals: [number, number, string][] = [
    [1, 1, "The dashboard, its version history, 1 alert and 1 report will be deleted."],
    [1, 0, "The dashboard, its version history and 1 alert will be deleted."],
    [2, 0, "The dashboard, its version history and 2 alerts will be deleted."],
    [0, 1, "The dashboard, its version history and 1 report will be deleted."],
    [0, 3, "The dashboard, its version history and 3 reports will be deleted."],
    [3, 2, "The dashboard, its version history, 3 alerts and 2 reports will be deleted."],
    [0, 0, "The dashboard and its version history will be deleted."],
  ];
  for (const [a, r, text] of plurals)
    it(`${a} alert(s) and ${r} report(s): ${text}`, async () => {
      const title = uniq(`P${a}-${r}`);
      await withJobs(title, a, r);
      const { page, context } = await openPage("#/dashboards");
      const { d } = await deleteFromCard(page, title);
      expect(await para(d)).toBe(`${text} ${TAIL}`);
      expect(await dialogText(d)).not.toMatch(/\b0 (alerts?|reports?)/);
      await context.close();
    });

  it("the dashboard page menu says the same", async () => {
    const title = uniq("Page");
    const d0 = await withJobs(title, 2, 1);
    const { page, context } = await openPage(`#/dashboards/${d0.id}`);
    await page.getByRole("button", { name: "Dashboard actions" }).click();
    await page.getByRole("menuitem", { name: "Delete dashboard" }).click();
    const d = dialogOf(page, title);
    await d.waitFor();
    expect(await para(d)).toBe(`The dashboard, its version history, 2 alerts and 1 report will be deleted. ${TAIL}`);
    await context.close();
  });

  it("counts that answer within the wait are in the text", async () => {
    const title = uniq("Quick");
    await withJobs(title, 1, 1);
    const { page, context } = await openPage("#/dashboards", { delay: 200 });
    const { d } = await deleteFromCard(page, title);
    expect(await para(d)).toBe(`The dashboard, its version history, 1 alert and 1 report will be deleted. ${TAIL}`);
    await context.close();
  });

  it("slow counts: the dialog opens by about 500 ms after the click with today's text, the text never changes, Delete works", async () => {
    const title = uniq("Slow");
    await withJobs(title, 2, 1);
    const { page, context, log } = await openPage("#/dashboards", { delay: 2000 });
    const { d, ms } = await deleteFromCard(page, title);
    expect(ms, "the dialog is not held for the counts").toBeLessThan(1300);
    const text0 = await dialogText(d);
    expect(await para(d)).toBe(`The dashboard and its version history will be deleted. ${TAIL}`);
    // watch the dialog text while the late answer arrives
    const seen = await d.evaluate(async (el: HTMLElement) => {
      const values = new Set<string>([el.textContent ?? ""]);
      const mo = new MutationObserver(() => values.add(el.textContent ?? ""));
      mo.observe(el, { subtree: true, childList: true, characterData: true });
      await new Promise((r) => setTimeout(r, 2800));
      mo.disconnect();
      values.add(el.textContent ?? "");
      return [...values];
    });
    expect(seen).toHaveLength(1);
    expect(await dialogText(d)).toBe(text0);
    await d.getByRole("button", { name: "Delete dashboard" }).click();
    await settle(page);
    expect(log.deletes).toBe(1);
    await context.close();
  });

  it("a failed count: today's text and the delete works", async () => {
    const title = uniq("Fail");
    await withJobs(title, 1, 1);
    const { page, context, log } = await openPage("#/dashboards", { fail: true });
    const { d } = await deleteFromCard(page, title);
    expect(await para(d)).toBe(`The dashboard and its version history will be deleted. ${TAIL}`);
    expect(await d.getByRole("alert").count()).toBe(0);
    await d.getByRole("button", { name: "Delete dashboard" }).click();
    await settle(page);
    expect(log.deletes).toBe(1);
    await context.close();
  });

  for (const dark of [false, true])
    it(`axe: the dialog with counts (${dark ? "dark" : "light"})`, async () => {
      const title = uniq("Axe");
      await withJobs(title, 2, 1);
      const { page, context } = await openPage("#/dashboards", {}, dark);
      const { d } = await deleteFromCard(page, title);
      await settle(page);
      expect(await para(d)).toContain("2 alerts and 1 report");
      const r = await new AxeBuilder({ page }).withTags(AXE).analyze();
      expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      await context.close();
    });
});

describe("source dialog: the job sentence", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });
  const openDelete = async (page: Any, name: string, wait = true) => {
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    const item = page.getByRole("menuitem", { name: "Delete source" });
    await item.waitFor();
    const t = Date.now();
    await item.click();
    const d = dialogOf(page, name);
    await d.waitFor();
    if (wait) await page.waitForFunction((el: Element) => !/Loading/.test(el.textContent ?? ""), await d.elementHandle(), { timeout: 10_000 });
    await settle(page);
    return { d, ms: Date.now() - t };
  };
  /** A source with two dashboards holding the given jobs (the first dashboard the alerts, the second the reports). */
  const srcWith = async (name: string, alerts: number, reports: number, csv = false) => {
    const src = csv ? await csvSource(name) : await pgSource(name);
    const a = await dash(src, "Alpha");
    const b = await dash(src, "Beta");
    await mkAlerts(a, alerts, csv ? "k" : KPI);
    await mkReports(b, reports);
    return src;
  };

  it("2 alerts and 1 report: the sentence follows the titles and precedes the connection sentence", async () => {
    const name = uniq("S21");
    await srcWith(name, 2, 1);
    const { page, context, log } = await openPage("#/sources");
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete source" }).waitFor();
    await page.waitForTimeout(300);
    expect(log.counts.length, "read at menu open").toBeGreaterThanOrEqual(1);
    await page.keyboard.press("Escape");
    await settle(page);
    const { d } = await openDelete(page, name);
    expect(await dialogText(d)).toMatch(/2 dashboards use this source and will be deleted too: (Alpha, Beta|Beta, Alpha)\. Their 2 alerts and 1 report will be deleted too\. This removes the connection\. This can’t be undone\./);
    const descr = await d.evaluate((el: HTMLElement) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? "").join(" "));
    expect(norm(descr)).toContain("Their 2 alerts and 1 report will be deleted too.");
    expect((await d.locator("strong").allTextContents()).join(" ")).toMatch(/Alpha.*Beta|Beta.*Alpha/);
    expect(await d.locator("strong").evaluateAll((els: HTMLElement[]) => els.some((e) => /Their|alert|report/.test(e.textContent ?? "")))).toBe(false);
    await context.close();
  });

  const cases: [number, number, string][] = [
    [1, 0, "Their 1 alert will be deleted too."],
    [2, 0, "Their 2 alerts will be deleted too."],
    [0, 1, "Their 1 report will be deleted too."],
    [0, 2, "Their 2 reports will be deleted too."],
    [1, 1, "Their 1 alert and 1 report will be deleted too."],
  ];
  for (const [a, r, text] of cases)
    it(`${a} alert(s), ${r} report(s): ${text}`, async () => {
      const name = uniq(`S${a}${r}`);
      await srcWith(name, a, r);
      const { page, context } = await openPage("#/sources");
      const { d } = await openDelete(page, name);
      const t = await dialogText(d);
      expect(t).toContain(` ${text} This removes the connection. This can’t be undone.`);
      expect(t).not.toMatch(/\b0 (alerts?|reports?)/);
      await context.close();
    });

  it("no jobs: no job sentence, the text is as before", async () => {
    const name = uniq("S00");
    await srcWith(name, 0, 0);
    const { page, context } = await openPage("#/sources");
    const { d } = await openDelete(page, name);
    const t = await dialogText(d);
    expect(t).not.toContain("Their");
    expect(t).toMatch(/will be deleted too: (Alpha, Beta|Beta, Alpha)\. This removes the connection\. This can’t be undone\./);
    await context.close();
  });

  it("a CSV source: the job sentence precedes 'The uploaded data is removed too.'", async () => {
    const name = uniq("Scsv");
    await srcWith(name, 1, 1, true);
    const { page, context } = await openPage("#/sources");
    const { d } = await openDelete(page, name);
    expect(await dialogText(d)).toContain("Their 1 alert and 1 report will be deleted too. The uploaded data is removed too. This can’t be undone.");
    await context.close();
  });

  it("six dashboards are a list; the job sentence follows the list, before the connection sentence", async () => {
    const name = uniq("S6");
    const src = await pgSource(name);
    let first: Any;
    for (let i = 1; i <= 6; i++) {
      const dd = await dash(src, `D${i}`);
      first ??= dd;
    }
    await mkAlerts(first, 2);
    await mkReports(first, 1);
    const { page, context } = await openPage("#/sources");
    const { d } = await openDelete(page, name);
    const t = await dialogText(d);
    expect(t.indexOf("D6")).toBeGreaterThan(-1);
    expect(t.indexOf("Their 2 alerts and 1 report will be deleted too.")).toBeGreaterThan(t.lastIndexOf("D6"));
    expect(t.indexOf("This removes the connection.")).toBeGreaterThan(t.indexOf("Their 2 alerts"));
    expect((await d.getByRole("button", { name: /^Delete source/ }).textContent())?.trim()).toBe("Delete source and 6 dashboards");
    await context.close();
  });

  it("a failed count: no job sentence, the dialog and the delete work", async () => {
    const name = uniq("Sfail");
    await srcWith(name, 2, 1);
    const { page, context, log } = await openPage("#/sources", { fail: true });
    const { d } = await openDelete(page, name);
    expect(await dialogText(d)).not.toContain("Their");
    await d.getByRole("button", { name: /^Delete source/ }).click();
    await settle(page);
    expect(log.deletes).toBe(1);
    await context.close();
  });

  it("late counts: the dialog opens without the job sentence and the text never changes", async () => {
    const name = uniq("Slate");
    await srcWith(name, 2, 1);
    const { page, context } = await openPage("#/sources", { delay: 2500 });
    const { d } = await openDelete(page, name);
    const t0 = await dialogText(d);
    expect(t0).not.toContain("Their");
    await page.waitForTimeout(3000);
    expect(await dialogText(d)).toBe(t0);
    await context.close();
  });

  for (const dark of [false, true])
    it(`axe: the dialog with the job sentence (${dark ? "dark" : "light"})`, async () => {
      const name = uniq("Saxe");
      await srcWith(name, 2, 1);
      const { page, context } = await openPage("#/sources", {}, dark);
      const { d } = await openDelete(page, name);
      expect(await dialogText(d)).toContain("Their 2 alerts and 1 report");
      const r = await new AxeBuilder({ page }).withTags(AXE).analyze();
      expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      await context.close();
    });
});
