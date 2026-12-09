import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { admin, createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box browser tests of alerts-review-448 group 7 (7.3, 7.4 and 7.5 as far as the built app shows them, 7.6 to 7.11),
 * written by the tester from openspec/changes/alerts-review-448 only. The real backend serves the built app; editor and
 * admin sign in with API tokens. Seeded states are set with SQL and every job is parked out of the due window. Skipped
 * without a build or a browser (check the skipped count: A11Y_BROWSER must point at Chrome).
 *
 * Assumed:
 * - Storybook is not driven here (the stories are not read): the 7.4 hover checks run on the dashboard's own bar chart and
 *   table widgets, the 7.5 points and motion checks on its line chart; `Frame` being 336 px high (7.4) is not covered.
 * - Token values are read by a probe element that uses the token variable, so the checks hold in both themes.
 * - A blocked webhook in a Send test result carries the rule in `class` (alerts-ui-corrections "The words of the job screens").
 * - The widget body is 250 px for a 6x4 widget and 162 px for a 6x3 (the spec's own numbers).
 * - On main every expectation the feature must meet is `it("...)`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let browser: Any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
let ready = false;
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const parkJobs = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days' WHERE enabled");

const KPI = "leads-total";
const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const byId = (id: string) => structuredClone(base.find((w) => w.id === id)!);
const barWidget = (id: string, title: string, table: string, layout: Any, props: Any = {}) => {
  const w = byId("leads-by-stage");
  return { ...w, id, props: { title, ...props }, query: { ...w.query, table, dimensions: [{ field: "k", alias: "k" }], filters: [], limit: 20 }, layout };
};
const mixedDoc = () => {
  const table = byId("recent-leads");
  const line = byId("leads-per-month");
  const kpi = byId(KPI);
  return {
    ...D,
    title: "pt448 widgets",
    widgets: [
      barWidget("b12", "pt bars 12", "pt448_c12", { col: 0, row: 0, w: 6, h: 4 }, { summable: true }),
      barWidget("b8", "pt bars 8", "pt448_c8", { col: 6, row: 0, w: 6, h: 4 }, { summable: true }),
      barWidget("b6", "pt bars 6", "pt448_c6", { col: 0, row: 4, w: 6, h: 3 }, { summable: true }),
      { ...table, layout: { col: 6, row: 4, w: 6, h: 4 } },
      { ...line, layout: { col: 0, row: 8, w: 9, h: 4 } },
      { ...kpi, layout: { col: 9, row: 8, w: 3, h: 2 } },
    ],
  };
};
const api = async (method: string, path: string, body?: unknown, who = "admin") => {
  const r = await s.api(method, `/api/v1${path}`, body, { token: tok[who] });
  expect(r.status, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 300)}`).toBeLessThan(300);
  return r.body;
};
const alert = async (name: string, o: Any = {}) =>
  (await api("POST", "/alerts", { name, dashboardId: ids.dash, widgetId: KPI, condition: { operator: "gt", threshold: 1000000 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...o })).id as string;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-alerts-review-448-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-alerts-review-448-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  for (const n of [12, 8, 6]) await admin(`CREATE TABLE crm.pt448_c${n} (k text); INSERT INTO crm.pt448_c${n} SELECT 'cat' || lpad(g::text, 2, '0') FROM generate_series(1, ${n}) g; GRANT SELECT ON crm.pt448_c${n} TO pa_reader;`, "pa_src");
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
  // no WEBHOOK_ALLOWED_NETWORKS: the host "localhost" resolves to a loopback address, so a send is blocked (address_blocked)
  s = await startService({
    STATIC_DIR: dist, SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort}`, NODE_EXTRA_CA_CERTS: caFile,
    JOBS_MIN_PERIOD: "5", SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "0", SOURCE_QUERY_BUDGET: "100000",
  });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  for (const [name, role] of [["E", "editor"], ["admin", "admin"]] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = t.body.token;
  }
  ids.dash = (await api("POST", "/dashboards", { sourceId: src.body.id, dashboard: mixedDoc() })).id;
  // 7.9: the Checks words, a held and a sent trigger, an error row, and paused ones
  for (const [name, m] of [["chk five", 5], ["chk fifteen", 15], ["chk ninety", 90], ["chk hour", 60], ["chk six", 360], ["chk day", 1440]] as const) ids[name] = await alert(`pt ${name}`, { schedule: { everyMinutes: m } });
  ids.held = await alert("pt held alert", { condition: { operator: "gt", threshold: 1 } });
  ids.sent = await alert("pt sent alert", { condition: { operator: "gt", threshold: 1 } });
  ids.err = await alert("pt error alert");
  ids.paused = await alert("pt paused alert");
  for (let i = 1; i <= 4; i++) await alert(`pt filler ${i}`);
  await q("UPDATE jobs SET state = 'triggered', state_since = now(), last_value = 30, last_checked_at = now(), notified_trigger = false, last_notice_at = NULL WHERE id = $1", [ids.held]);
  await q("UPDATE jobs SET state = 'triggered', state_since = now(), last_value = 30, last_checked_at = now(), notified_trigger = true, last_notice_at = now() WHERE id = $1", [ids.sent]);
  await q("UPDATE jobs SET state = 'error', state_since = now(), failures = 3, last_error_class = 'source_unreachable', last_checked_at = now() WHERE id = $1", [ids.err]);
  await api("PATCH", `/alerts/${ids.paused}`, { enabled: false });
  const rep = (name: string) => api("POST", "/reports", { name, dashboardId: ids.dash, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "UTC", recipients: ["ops@example.test"] });
  ids.repManual = (await rep("pt report manual")).id;
  ids.repReason = (await rep("pt report reason")).id;
  await api("PATCH", `/reports/${ids.repManual}`, { enabled: false });
  await q("UPDATE jobs SET enabled = false, disabled_reason = 'creator_token_revoked' WHERE id = $1", [ids.repReason]);
  ids.hook = (await api("POST", "/webhooks", { name: "pt hook", url: `https://localhost:${hookPort}/in/ops` })).id;
  ids.hookAlert = await alert("pt hook alert", { recipients: [], webhookIds: [ids.hook] });
  await parkJobs();
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  smtp?.close();
  hooks?.close();
});

type Opts = { width?: number; height?: number; dark?: boolean; reduced?: boolean };
async function open(path: string, who: string, o: Opts = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1280, height: o.height ?? 1500 }, colorScheme: o.dark ? "dark" : "light", reducedMotion: o.reduced ? "reduce" : "no-preference" });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), tok[who]);
  await page.goto(`http://127.0.0.1:${s.port}/#${path}`);
  return { page, context };
}
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
const text = async (loc: Any) => ((await loc.evaluate((e: HTMLElement) => e.innerText)) ?? "").replace(/\s+/g, " ").trim();
async function openDash(o: Opts = {}) {
  const r = await open(`/dashboards/${ids.dash}`, "E", o);
  await r.page.getByRole("heading", { level: 1 }).waitFor();
  await settle(r.page);
  return r;
}
/** A token read as the browser computes it: a probe element styled with the CSS given. */
const probe = (page: Any, css: string): Promise<Record<string, string>> =>
  page.evaluate((c: string) => {
    const d = document.createElement("div");
    d.style.cssText = c;
    document.body.appendChild(d);
    const cs = getComputedStyle(d);
    const r = { bg: cs.backgroundColor, color: cs.color, radius: cs.borderTopLeftRadius, width: cs.width, dur: cs.transitionDuration, border: cs.borderTopColor };
    d.remove();
    return r;
  }, css);
const widget = (page: Any, title: string) => page.getByRole("region", { name: title, exact: true });
const rowsOf = (page: Any, title: string) => widget(page, title).locator(".pl-bar-row");
const box = async (loc: Any) => (await loc.boundingBox()) as { x: number; y: number; width: number; height: number };

describe("alerts-review-448 browser", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    await parkJobs();
  });

  describe("7.3 bar chart rows that fit (at 1800 px, where the canvas is at least 1024 px wide)", () => {
    it("at 1280 px a 6x4 widget is 336 px high (the canvas is 892 px wide beside the panels: 6 columns, same height by canvas-row-height)", async () => {
      const { page, context } = await openDash({ width: 1280, height: 900 });
      await rowsOf(page, "pt bars 12").first().waitFor();
      expect(Math.round((await box(widget(page, "pt bars 12"))).height)).toBe(336);
      await context.close();
    });

    it("6x4, 12 summable categories: 6 rows and Other, the note, the last row above the 20 px padding, rows 28 px apart", async () => {
      const { page, context } = await openDash({ width: 1800 });
      const rows = rowsOf(page, "pt bars 12");
      await rows.first().waitFor();
      expect(await rows.count(), "6 rows and Other").toBe(7);
      expect(await text(rows.last())).toContain("Other (6)");
      expect(await text(widget(page, "pt bars 12"))).toContain("Top 6 of 12 categories; the rest summed as Other");
      const frame = await box(widget(page, "pt bars 12"));
      const last = await box(rows.last());
      expect(last.y + last.height, "above the widget's bottom padding").toBeLessThanOrEqual(frame.y + frame.height - 20);
      const a = await box(rows.nth(0));
      const b = await box(rows.nth(1));
      expect(Math.round(b.y - a.y), "row step").toBe(28);
      await context.close();
    });

    it("6x4, 8 categories: 8 rows and no note", async () => {
      const { page, context } = await openDash({ width: 1800 });
      const rows = rowsOf(page, "pt bars 8");
      await rows.first().waitFor();
      expect(await rows.count()).toBe(8);
      expect(await text(widget(page, "pt bars 8"))).not.toMatch(/Top \d+ of|Other \(/);
      const frame = await box(widget(page, "pt bars 8"));
      const last = await box(rows.last());
      expect(last.y + last.height).toBeLessThanOrEqual(frame.y + frame.height - 20);
      await context.close();
    });

    it("a stored 6x3 widget in a row with a table is 424 px high (the row takes the largest default height of its types, the stored size is not used): 6 summable categories all fit, no Other, no note", async () => {
      const { page, context } = await openDash({ width: 1800 });
      const rows = rowsOf(page, "pt bars 6");
      await rows.first().waitFor();
      expect(Math.round((await box(widget(page, "pt bars 6"))).height)).toBe(424);
      expect(await rows.count(), "all 6 rows").toBe(6);
      expect(await text(widget(page, "pt bars 6"))).not.toContain("Other");
      const frame = await box(widget(page, "pt bars 6"));
      const last = await box(rows.last());
      expect(last.y + last.height).toBeLessThanOrEqual(frame.y + frame.height - 20);
      await context.close();
    });
  });

  describe("7.4 row hover (the dashboard's own bar chart and table)", () => {
    for (const dark of [false, true]) {
      it(`BarRow hover is surface-hover with radius-control and a text-default label, other rows unchanged (${dark ? "dark" : "light"})`, async () => {
        const { page, context } = await openDash({ dark });
        const rows = rowsOf(page, "pt bars 12");
        await rows.first().waitFor();
        const sunken = await probe(page, "background: var(--color-surface-hover); border-radius: var(--radius-control); color: var(--color-text-default)");
        const style = (loc: Any) => loc.evaluate((e: HTMLElement) => ({ bg: getComputedStyle(e).backgroundColor, radius: getComputedStyle(e).borderTopLeftRadius, label: getComputedStyle(e.querySelector(".pl-bar-row__label")!).color }));
        const before = await style(rows.nth(2));
        await rows.nth(1).hover();
        await page.waitForTimeout(500);
        const hovered = await style(rows.nth(1));
        expect(hovered.bg).toBe(sunken.bg);
        expect(hovered.radius).toBe(sunken.radius);
        expect(hovered.label).toBe(sunken.color);
        expect(await style(rows.nth(0))).toEqual(await style(rows.nth(0)));
        const other = await style(rows.nth(2));
        expect(other.bg, "neighbour keeps its fill").toBe(before.bg);
        expect(other.bg).not.toBe(sunken.bg);
        await rows.last().hover(); // an `other` row: the label is text-default as well
        await page.waitForTimeout(500);
        expect((await style(rows.last())).label).toBe(sunken.color);
        await context.close();
      });

      it(`DataTable row hover fills every cell with surface-hover, rounds the first cell left and the last right (${dark ? "dark" : "light"})`, async () => {
        const { page, context } = await openDash({ dark });
        const trs = widget(page, "Recent leads").locator("tbody tr");
        await trs.first().waitFor();
        const sunken = await probe(page, "background: var(--color-surface-hover); border-radius: var(--radius-control)");
        await trs.nth(1).hover();
        await page.waitForTimeout(500);
        const cells = await trs.nth(1).locator("td").evaluateAll((els: HTMLElement[]) => els.map((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, tl: c.borderTopLeftRadius, bl: c.borderBottomLeftRadius, tr: c.borderTopRightRadius, br: c.borderBottomRightRadius }; }));
        expect(cells.length).toBeGreaterThan(1);
        for (const c of cells) expect(c.bg).toBe(sunken.bg);
        expect([cells[0]!.tl, cells[0]!.bl]).toEqual([sunken.radius, sunken.radius]);
        expect([cells.at(-1)!.tr, cells.at(-1)!.br]).toEqual([sunken.radius, sunken.radius]);
        const first = await trs.nth(0).locator("td").evaluateAll((els: HTMLElement[]) => els.map((e) => getComputedStyle(e).backgroundColor));
        for (const bg of first) expect(bg).not.toBe(sunken.bg);
        await context.close();
      });
    }
  });

  describe("7.5 line chart points and tooltip motion", () => {
    const plot = (page: Any) => widget(page, "Leads per month").getByRole("group").first();
    async function hoverAt(page: Any, fx: number) {
      const b = await box(plot(page));
      await page.mouse.move(b.x + b.width * fx, b.y + b.height * 0.5, { steps: 4 });
    }

    it("a point on the line at the active index: an 8 px disc with a 2 px surface-default ring, at the crosshair's x", async () => {
      const { page, context } = await openDash();
      await plot(page).waitFor();
      await hoverAt(page, 0.6);
      const pt = widget(page, "Leads per month").locator("circle.pl-lc__point");
      await pt.first().waitFor({ timeout: 3000 });
      expect(await pt.count(), "one series, one point").toBe(1);
      const ring = await probe(page, "color: var(--color-surface-default)");
      const a = await pt.first().evaluate((e: SVGElement) => ({ r: e.getAttribute("r"), sw: getComputedStyle(e).strokeWidth, stroke: getComputedStyle(e).stroke, fill: getComputedStyle(e).fill }));
      expect(a.r).toBe("5");
      expect(a.sw).toBe("2px");
      expect(a.stroke).toBe(ring.color);
      expect(a.fill).not.toBe("none");
      await context.close();
    });

    it("the card and the crosshair move by a transform transition of motion-duration-fast", async () => {
      const { page, context } = await openDash();
      await plot(page).waitFor();
      await hoverAt(page, 0.3);
      const card = widget(page, "Leads per month").locator(".pl-lc__card");
      await card.waitFor({ timeout: 3000 });
      await page.waitForTimeout(600);
      const fast = await probe(page, "transition-duration: var(--motion-duration-fast)");
      const t1 = await card.evaluate((e: HTMLElement) => e.style.transform);
      expect(t1).toContain("translate");
      const cs = await card.evaluate((e: HTMLElement) => ({ prop: getComputedStyle(e).transitionProperty, dur: getComputedStyle(e).transitionDuration }));
      expect(cs.prop).toContain("transform");
      expect(cs.dur).toContain(fast.dur);
      await hoverAt(page, 0.4);
      await page.waitForTimeout(600);
      expect(await card.evaluate((e: HTMLElement) => e.style.transform), "the card moved").not.toBe(t1);
      await context.close();
    });

    it("reduced motion: the card and the crosshair are placed at once, no transform transition", async () => {
      const { page, context } = await openDash({ reduced: true });
      await plot(page).waitFor();
      await hoverAt(page, 0.3);
      const card = widget(page, "Leads per month").locator(".pl-lc__card");
      await card.waitFor({ timeout: 3000 });
      const cs = await card.evaluate((e: HTMLElement) => ({ prop: getComputedStyle(e).transitionProperty, dur: getComputedStyle(e).transitionDuration, tf: e.style.transform }));
      expect(cs.tf).toContain("translate");
      expect(cs.prop.includes("transform") && cs.dur !== "0s", `transform transition: ${cs.prop} ${cs.dur}`).toBe(false);
      await context.close();
    });

    it("leaving the plot removes the card, the crosshair and the points after the wait and the fade", async () => {
      const { page, context } = await openDash();
      await plot(page).waitFor();
      await hoverAt(page, 0.5);
      const card = widget(page, "Leads per month").locator(".pl-lc__card");
      await card.waitFor({ timeout: 3000 });
      await page.mouse.move(5, 5, { steps: 3 });
      await card.waitFor({ state: "detached", timeout: 3000 });
      expect(await widget(page, "Leads per month").locator("circle.pl-lc__point").count()).toBe(0);
      await context.close();
    });
  });

  describe("7.6 the native select", () => {
    async function formOf(page: Any) {
      await page.getByRole("button", { name: "Show query for Leads", exact: true }).click();
      await page.getByRole("tab", { name: "Alerts" }).click();
      const panel = page.getByRole("tabpanel", { name: "Alerts" });
      await panel.getByRole("button", { name: "New alert" }).click();
      return panel;
    }

    it("no browser arrow, a 16 px chevron space-3 from the right edge, right padding space-3 + 16 + space-2, the chevron does not catch the click", async () => {
      const { page, context } = await openDash();
      const form = await formOf(page);
      const sel = form.getByRole("combobox", { name: "Operator" });
      await sel.waitFor();
      const wrap = await sel.evaluate((e: HTMLElement) => ({ parent: e.parentElement?.className ?? "", next: e.nextElementSibling?.tagName.toLowerCase() ?? "", hidden: e.nextElementSibling?.getAttribute("aria-hidden"), appearance: getComputedStyle(e).appearance, pr: getComputedStyle(e).paddingRight }));
      expect(wrap.parent).toContain("pl-select");
      expect(wrap.next).toBe("svg");
      expect(wrap.hidden).toBe("true");
      expect(wrap.appearance, "none, or base-select where supported").toMatch(/^(none|base-select)$/);
      const t = await probe(page, "width: calc(var(--space-3) + 16px + var(--space-2))");
      expect(wrap.pr).toBe(t.width);
      const chev = sel.locator("xpath=following-sibling::*[1]");
      const sb = await box(sel);
      const cb = await box(chev);
      const gap = await probe(page, "width: var(--space-3)");
      expect(Math.round(cb.width)).toBe(16);
      expect(`${Math.round(sb.x + sb.width - (cb.x + cb.width))}px`, "space-3 from the right edge").toBe(gap.width);
      expect(await chev.evaluate((e: Element) => getComputedStyle(e).color)).toBe((await probe(page, "color: var(--color-icon-subtle)")).color);
      expect(await chev.evaluate((e: Element) => getComputedStyle(e).pointerEvents)).toBe("none");
      const hit = await page.evaluate(([x, y]: number[]) => document.elementFromPoint(x!, y!)?.tagName.toLowerCase(), [cb.x + cb.width / 2, cb.y + cb.height / 2]);
      expect(hit, "the select receives the click").toBe("select");
      await context.close();
    });

    it("choosing an option sets the value (native list, or the styled one where base-select is supported)", async () => {
      const { page, context } = await openDash();
      const form = await formOf(page);
      const sel = form.getByRole("combobox", { name: "Operator" });
      await sel.selectOption({ label: "is below" });
      expect(await sel.evaluate((e: HTMLSelectElement) => e.selectedOptions[0]?.textContent)).toBe("is below");
      await context.close();
    });

    it("where base-select is supported the picker looks like the Menu; elsewhere nothing to check", async (ctx) => {
      const { page, context } = await openDash();
      const form = await formOf(page);
      const sel = form.getByRole("combobox", { name: "Operator" });
      await sel.waitFor();
      if (!(await page.evaluate(() => CSS.supports("appearance", "base-select")))) {
        await context.close();
        return ctx.skip();
      }
      const pop = await probe(page, "background: var(--color-surface-popover); border-radius: var(--radius-widget); border-top-color: var(--color-border-strong)");
      const got = await sel.evaluate((e: HTMLSelectElement) => {
        const c = getComputedStyle(e, "::picker(select)");
        const o = getComputedStyle(e.options[0]!);
        return { ap: getComputedStyle(e).appearance, bg: c.backgroundColor, radius: c.borderTopLeftRadius, shadow: c.boxShadow, optH: o.height, picker: c.appearance };
      });
      expect(got.ap).toBe("base-select");
      expect(got.bg).toBe(pop.bg);
      expect(got.radius).toBe(pop.radius);
      expect(got.shadow).not.toBe("none");
      expect(got.optH).toBe((await probe(page, "width: var(--size-control-m)")).width);
      await context.close();
    });
  });

  describe("7.7 dialogs scroll their body only", () => {
    const boxOf = (page: Any) => page.locator('[role="dialog"], [role="alertdialog"]').first();
    async function metrics(page: Any, vh: number) {
      return boxOf(page).evaluate((d: HTMLElement, h: number) => {
        const cs = getComputedStyle(d);
        const body = d.querySelector<HTMLElement>(".pl-dialog__body");
        const footer = d.querySelector<HTMLElement>(".pl-dialog__footer");
        const r = d.getBoundingClientRect();
        const fr = footer?.getBoundingClientRect();
        return {
          boxOverflowY: cs.overflowY, boxScrolls: d.scrollHeight > d.clientHeight + 1, boxHeight: r.height, vh: h,
          footerInView: !!fr && fr.bottom <= h + 1 && fr.top >= 0, headerInView: d.getBoundingClientRect().top >= 0,
          bodyScrolls: !!body && body.scrollHeight > body.clientHeight + 1, bodyOverflowY: body ? getComputedStyle(body).overflowY : "",
          line: footer ? getComputedStyle(footer).borderTopWidth : "none", lineColor: footer ? getComputedStyle(footer).borderTopColor : "", overflowAttr: body?.getAttribute("data-overflow") ?? null,
        };
      }, vh);
    }
    const expectTall = async (page: Any, vh: number, label: string) => {
      await page.waitForTimeout(500);
      const m = await metrics(page, vh);
      expect(m.boxOverflowY, `${label}: the box does not scroll`).not.toMatch(/auto|scroll/);
      expect(m.boxScrolls, `${label}: the box does not overflow`).toBe(false);
      expect(m.boxHeight, label).toBeLessThanOrEqual(vh);
      expect(m.footerInView && m.headerInView, `${label}: header and footer in view`).toBe(true);
      expect(m.bodyScrolls, `${label}: the body scrolls`).toBe(true);
      expect(m.bodyOverflowY).toMatch(/auto|scroll/);
      expect(m.line, `${label}: the line above the footer`).toBe("1px");
      expect(m.lineColor).toBe((await probe(page, "border-top-color: var(--color-border-default)")).border);
    };

    it("danger (Delete alert) in a 190 px high window", async () => {
      const { page, context } = await open("/alerts", "E", { height: 900 });
      await page.getByRole("button", { name: "Actions for pt filler 1" }).click();
      await page.getByRole("menuitem", { name: "Delete alert" }).click();
      await page.getByRole("alertdialog").waitFor();
      await page.setViewportSize({ width: 1280, height: 190 });
      await expectTall(page, 190, "danger");
      await context.close();
    });

    it("connect (Connect PostgreSQL) in a 400 px high window", async () => {
      const { page, context } = await open("/sources", "admin", { height: 400 });
      const direct = page.getByRole("button", { name: "Connect database", exact: true });
      const add = page.getByRole("button", { name: "Add source" });
      await direct.or(add).first().waitFor();
      if (await direct.count()) await direct.first().click();
      else {
        await add.click();
        await page.getByRole("menuitem", { name: "PostgreSQL", exact: true }).click();
      }
      await page.getByRole("dialog", { name: "Connect PostgreSQL" }).waitFor();
      await expectTall(page, 400, "connect");
      await context.close();
    });

    it("report (New report) in a 400 px high window", async () => {
      const { page, context } = await open("/alerts/reports", "E", { height: 400 });
      await page.getByRole("button", { name: "New report" }).first().click();
      await page.getByRole("dialog").waitFor();
      await expectTall(page, 400, "report");
      await context.close();
    });

    it("a short dialog has no line above its footer and nothing scrolls", async () => {
      const { page, context } = await open("/alerts", "E", { height: 900 });
      await page.getByRole("button", { name: "Actions for pt filler 1" }).click();
      await page.getByRole("menuitem", { name: "Delete alert" }).click();
      await page.getByRole("alertdialog").waitFor();
      await page.waitForTimeout(500);
      const m = await metrics(page, 900);
      expect(m.boxScrolls).toBe(false);
      expect(m.bodyScrolls).toBe(false);
      expect(m.line, "no line").toBe("0px");
      expect(m.overflowAttr).not.toBe("true");
      await context.close();
    });
  });

  describe("7.8 the ⋯ menu in the top layer", () => {
    it("the first row's menu is :popover-open, every item is clickable and the rows below do not show through", async () => {
      const { page, context } = await open("/alerts", "E", { height: 900 });
      const dots = page.getByRole("button", { name: /^Actions for / });
      await dots.first().waitFor();
      expect(await dots.count()).toBeGreaterThanOrEqual(5);
      await dots.first().click();
      const menu = page.getByRole("menu");
      await menu.waitFor();
      expect(await menu.evaluate((e: Element) => !!e.closest("[popover]")?.matches(":popover-open"))).toBe(true);
      const hits = await menu.getByRole("menuitem").evaluateAll((els: HTMLElement[]) =>
        els.map((e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (t === e || e.contains(t)); }));
      expect(hits.length).toBeGreaterThan(2);
      expect(hits.every(Boolean), `items reachable: ${hits}`).toBe(true);
      await context.close();
    });

    it("the last row's menu opens above its trigger when it does not fit below", async () => {
      const { page, context } = await open("/alerts", "E", { height: 420 });
      const dots = page.getByRole("button", { name: /^Actions for / });
      await dots.first().waitFor();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const last = dots.last();
      await last.scrollIntoViewIfNeeded();
      await last.click();
      const menu = page.getByRole("menu");
      await menu.waitFor();
      expect(await menu.evaluate((e: Element) => !!e.closest("[popover]")?.matches(":popover-open"))).toBe(true);
      await page.waitForTimeout(400);
      const m = await box(menu);
      const t = await box(last);
      expect(m.y, "inside the viewport").toBeGreaterThanOrEqual(0);
      expect(m.y + m.height).toBeLessThanOrEqual(420);
      if (420 - (t.y + t.height) < m.height + 4) expect(m.y + m.height, "above the trigger").toBeLessThanOrEqual(t.y);
      await context.close();
    });
  });

  describe("7.9 the words and marks of #/alerts", () => {
    const row = (page: Any, name: string) => page.getByRole("row").filter({ hasText: name });

    it("Checks in words: 5, 15, 90, 60, 360 and 1440 minutes", async () => {
      const { page, context } = await open("/alerts", "E", { height: 1100 });
      await row(page, "pt chk five").waitFor();
      const want: Record<string, string> = { "pt chk five": "Every 5 min", "pt chk fifteen": "Every 15 min", "pt chk ninety": "Every 90 min", "pt chk hour": "Every hour", "pt chk six": "Every 6 hours", "pt chk day": "Every day" };
      for (const [name, words] of Object.entries(want)) expect(await text(row(page, name)), name).toContain(words);
      await context.close();
    });

    it("a held trigger reads Not sent: quiet time in text-muted, with no since line; a sent one keeps since in text-subtle", async () => {
      const { page, context } = await open("/alerts", "E", { height: 1100 });
      const held = row(page, "pt held alert");
      await held.waitFor();
      expect(await text(held)).toContain("Not sent: quiet time");
      expect(await text(held)).not.toContain("since");
      const color = (r: Any, t: string | RegExp) => r.getByText(t).first().evaluate((e: HTMLElement) => getComputedStyle(e).color);
      expect(await color(held, "Not sent: quiet time")).toBe((await probe(page, "color: var(--color-text-muted)")).color);
      const sent = row(page, "pt sent alert");
      expect(await text(sent)).toMatch(/since \d/);
      expect(await text(sent)).not.toContain("Not sent: quiet time");
      expect(await color(sent, /^since /)).toBe((await probe(page, "color: var(--color-text-subtle)")).color);
      await context.close();
    });

    it("a paused report reads — over its reason in text-muted; a manual pause has only the —", async () => {
      const { page, context } = await open("/alerts/reports", "E", { height: 1100 });
      const withReason = row(page, "pt report reason");
      await withReason.waitFor();
      expect(await text(withReason)).toMatch(/Creator.s token revoked/);
      const c = await withReason.getByText(/Creator.s token revoked/).first().evaluate((e: HTMLElement) => getComputedStyle(e).color);
      expect(c).toBe((await probe(page, "color: var(--color-text-muted)")).color);
      const manual = await text(row(page, "pt report manual"));
      expect(manual).toContain("—");
      expect(manual).not.toMatch(/Creator|revoked|lost access|Schedule can/);
      await context.close();
    });

    it("JobState icons: triangle-alert 12 px for Triggered, circle-alert 12 px for Error, dots for OK and Paused", async () => {
      const { page, context } = await open("/alerts", "E", { height: 1100 });
      await row(page, "pt held alert").waitFor();
      const chip = async (kind: string) =>
        page.locator(`.pl-job-state--${kind}`).first().evaluate((e: HTMLElement) => {
          const svg = e.querySelector("svg");
          return { icon: !!svg, w: svg ? Math.round(svg.getBoundingClientRect().width) : 0, hidden: svg?.getAttribute("aria-hidden") ?? e.firstElementChild?.getAttribute("aria-hidden"), color: svg ? getComputedStyle(svg).color : "", h: Math.round(e.getBoundingClientRect().height) };
        });
      const trig = await chip("triggered");
      const err = await chip("error");
      expect([trig.icon, trig.w, trig.hidden, trig.h]).toEqual([true, 12, "true", 20]);
      expect([err.icon, err.w, err.hidden, err.h]).toEqual([true, 12, "true", 20]);
      expect(trig.color).toBe((await probe(page, "color: var(--data-semantic-threshold)")).color);
      expect(err.color).toBe((await probe(page, "color: var(--color-status-error)")).color);
      for (const k of ["ok", "paused"]) expect((await chip(k)).icon, k).toBe(false);
      await context.close();
    });
  });

  describe("7.10 RecipientsField live region", () => {
    async function field(page: Any) {
      await page.getByRole("button", { name: "Show query for Leads", exact: true }).click();
      await page.getByRole("tab", { name: "Alerts" }).click();
      const panel = page.getByRole("tabpanel", { name: "Alerts" });
      await panel.getByRole("button", { name: "New alert" }).click();
      const email = panel.getByRole("textbox", { name: "Email" });
      await email.pressSequentially("anna@example.test,");
      await email.pressSequentially("ops@example.test,");
      return { panel, email };
    }
    const said = (page: Any) => page.locator('[role="status"]').allInnerTexts().then((a: string[]) => a.join(" ").replace(/\s+/g, " ").trim());

    it("one Backspace says Press Backspace again to remove <address>.; the second removes it and says <address> removed.", async () => {
      const { page, context } = await openDash();
      const { panel, email } = await field(page);
      expect(await panel.getByRole("button", { name: "Remove ops@example.test" }).count()).toBe(1);
      await email.press("Backspace");
      await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some((e) => /Press Backspace again to remove ops@example.test\./.test(e.textContent ?? "")), null, { timeout: 3000 });
      expect(await panel.getByRole("button", { name: "Remove ops@example.test" }).count(), "not removed yet").toBe(1);
      await email.press("Backspace");
      await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some((e) => /ops@example.test removed\./.test(e.textContent ?? "")), null, { timeout: 3000 });
      expect(await panel.getByRole("button", { name: "Remove ops@example.test" }).count()).toBe(0);
      expect(await panel.getByRole("button", { name: "Remove anna@example.test" }).count()).toBe(1);
      await context.close();
    });

    it("one Backspace and then a typed letter: the live region is empty again", async () => {
      const { page, context } = await openDash();
      const { email } = await field(page);
      await email.press("Backspace");
      await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some((e) => /Press Backspace again/.test(e.textContent ?? "")), null, { timeout: 3000 });
      await email.press("a");
      await page.waitForTimeout(300);
      expect(await said(page)).not.toContain("Backspace");
      await context.close();
    });
  });

  describe("7.11 Send test lines for blocked webhooks", () => {
    async function sendTest(page: Any) {
      const dots = page.getByRole("button", { name: /^Actions for pt hook/ });
      await dots.waitFor();
      await dots.click();
      await page.getByRole("menuitem", { name: "Send test" }).click();
    }

    it("a host that resolves to a blocked address reads Blocked: This address points to a private or blocked network.", async () => {
      const { page, context } = await open("/settings/webhooks", "admin", { height: 900 });
      await sendTest(page);
      await page.getByText(/pt hook.*Blocked/).first().waitFor({ timeout: 10_000 });
      expect(await text(page.locator("main"))).toContain("pt hook — Blocked: This address points to a private or blocked network.");
      await context.close();
    });

    it("a row Send test shows the address_blocked text", async () => {
      const { page, context } = await open("/alerts", "E", { height: 900 });
      await page.getByRole("button", { name: "Actions for pt hook alert" }).click();
      await page.getByRole("menuitem", { name: "Send test" }).click();
      await page.getByText(/pt hook.*Blocked/).first().waitFor({ timeout: 10_000 });
      expect(await text(page.locator("main"))).toContain("Blocked: This address points to a private or blocked network.");
      await context.close();
    });

    it("blocked · body_too_large reads Blocked: The message is too large to send to this webhook.", async () => {
      const { page, context } = await open("/settings/webhooks", "admin", { height: 900 });
      await page.route("**/api/v1/webhooks/*/test", (route: Any) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "blocked", class: "body_too_large", reason: "body_too_large" }) }),
      );
      await sendTest(page);
      await page.getByText(/pt hook.*Blocked/).first().waitFor({ timeout: 10_000 });
      expect(await text(page.locator("body"))).toContain("pt hook — Blocked: The message is too large to send to this webhook.");
      await context.close();
    });
  });
});
