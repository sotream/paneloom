import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of settings-activity-log (activity-log), written by the tester from
 * openspec/changes/settings-activity-log only. The real backend serves the built app; the audit log is seeded through
 * the store's table (no billed model call). The viewer's time zone is UTC. Both themes, axe-core (WCAG 2.2 AA).
 * Skipped without a build or a browser.
 *
 * Assumed: the Selects are found by their accessible names "Event" and "Where"; a row's chevron is the only
 * button with aria-expanded in it; the not-found screen reads "Page not found" (docs/ui.md); a status or dashboard
 * cell is "red" or "muted" when its colour differs from the default colour of the same cell on an "OK" row.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let pw: Any;
let AxeBuilder: Any;
let browser: Any;
let s: Service;
let ready = false;
let shopId = "";
let T = "";
const tok: Record<string, string> = {};
const GONE = "11111111-2222-4333-8444-555555555555";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-activity-log-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-activity-log-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  for (const title of ["Shop sales", "Other dash"]) {
    const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { ...D, title } });
    expect(d.status).toBe(201);
    if (title === "Shop sales") shopId = d.body.id;
  }
  for (const role of ["viewer", "editor", "admin"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${role}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[role] = t.body.token;
  }
  const g = await s.api("POST", "/api/v1/tokens", { name: "Grafana sync", role: "viewer", expiresInDays: 1 });
  expect(g.status).toBe(201);
  T = g.body.token;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

type Row = { at: string; kind: string; status?: string; ms?: number; dash?: string | null; widget?: string; text?: string; sql?: string; params?: unknown[]; model?: string; prompts?: string[]; trace?: string; actor?: [string, string, string] | null; reason?: string };
/** A time of day UTC, `days` ago. */
const at = (days: number, hm: string) => `(date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '${days} days' + interval '${hm.split(":")[0]} hours ${hm.split(":")[1]} minutes')`;
async function seed(rows: Row[]) {
  await withClient(async (c) => {
    await c.query("DELETE FROM audit");
    for (const r of rows)
      await c.query(
        `INSERT INTO audit (at, kind, status, duration_ms, dashboard_id, widget_id, text, sql, params, model, prompt_ids, trace_id, actor_kind, actor_label, actor_id, reason)
         VALUES (${r.at}, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [r.kind, r.status ?? "ok", r.ms ?? 0, r.dash === undefined ? shopId : r.dash, r.widget ?? null, r.text ?? null, r.sql ?? null, r.params ? JSON.stringify(r.params) : null, r.model ?? null, r.prompts ? JSON.stringify(r.prompts) : null, r.trace ?? null, r.actor?.[0] ?? null, r.actor?.[1] ?? null, r.actor?.[2] ?? null, r.reason ?? null],
      );
  });
}
const user = (label: string): [string, string, string] => ["user", label, "ACTOR-ID-CANARY"];
const MIXED: Row[] = [
  { at: at(0, "09:12"), kind: "run", ms: 340, widget: "leads-total", sql: "SELECT count(*) FROM crm.leads WHERE stage = $1", params: ["won", "2026"], trace: "trace-xyz-1", actor: ["token", "Grafana sync", "ACTOR-ID-CANARY"] },
  { at: at(0, "09:00"), kind: "generate", ms: 6200, dash: null, model: "model-x", prompts: ["gen.v1"], actor: user("Ariel") },
  { at: at(0, "08:50"), kind: "alert", status: "timeout", actor: ["job", "alert-worker", "ACTOR-ID-CANARY"] },
  { at: at(0, "08:40"), kind: "run", status: "error", ms: 5, actor: user("Ariel") },
  { at: at(0, "08:30"), kind: "run", status: "failed", actor: user("Ariel") },
  { at: at(0, "08:20"), kind: "run", status: "unreachable", actor: user("Ariel") },
  { at: at(0, "08:10"), kind: "run", status: "refused", actor: user("Ariel") },
  { at: at(0, "08:05"), kind: "run", status: "partial", actor: user("Ariel") },
  { at: at(0, "08:00"), kind: "run", status: "rejected", reason: "budget_exceeded", actor: user("Ariel") },
  { at: at(0, "07:50"), kind: "run", status: "rejected", actor: null },
  { at: at(0, "07:40"), kind: "run", ms: 1500, dash: GONE, widget: "gone-widget", actor: user("Ariel") },
  { at: at(0, "07:30"), kind: "access", dash: null, text: "Shared with Bo", actor: user("Bo") },
  { at: at(0, "07:20"), kind: "run", actor: user("Ariel") },
  { at: at(0, "07:10"), kind: "run", widget: "leads-total", actor: user("Ariel") },
  { at: at(1, "12:00"), kind: "edit", text: "Moved a widget", actor: user("Ariel") },
  { at: at(10, "10:00"), kind: "replace", text: "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)", actor: user("Ariel") },
];

async function open(role: string, o: { dark?: boolean; hash?: string; width?: number; before?: (page: Any) => Promise<void> } = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: 900 }, colorScheme: o.dark ? "dark" : "light", reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  const page = await context.newPage();
  const reqs: string[] = [];
  page.on("request", (r: Any) => {
    if (/\/api\/v1\/runs(\?|$)/.test(r.url())) reqs.push(r.url());
  });
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, tok[role]);
  await o.before?.(page);
  await page.goto(`http://127.0.0.1:${s.port}/${o.hash ?? "#/alerts/activity"}`);
  return { page, context, reqs };
}
const settle = (page: Any) => page.waitForLoadState("networkidle").catch(() => undefined);
const norm = (t: string) => t.replace(/\s+/g, " ").trim();
const rows = (page: Any) => page.getByRole("row");
const rowOf = (page: Any, text: string) => rows(page).filter({ hasText: text }).first();
const rowText = async (page: Any, text: string) => norm(await rowOf(page, text).innerText());
const color = (loc: Any) => loc.evaluate((e: HTMLElement) => getComputedStyle(e).color);
const pick = async (page: Any, label: string, option: string) => {
  await page.getByLabel(label, { exact: true }).first().click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await settle(page);
};
async function waitList(page: Any) {
  await page.getByRole("row").nth(1).waitFor({ timeout: 15_000 });
}
const AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

describe("The Activity tab", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    else await seed(MIXED);
  });

  it("An admin: Monitoring's tabs are Alerts, Reports, Activity; choosing the last sets #/alerts/activity and reads /runs?limit=50", async () => {
    const { page, context, reqs } = await open("admin", { hash: "#/alerts" });
    const tabs = page.getByRole("tablist").first().getByRole("tab");
    await tabs.first().waitFor();
    const names = (await tabs.allTextContents()).map((t: string) => norm(t).replace(/\s*\d+$/, ""));
    expect(names).toEqual(["Alerts", "Reports", "Activity"]);
    await tabs.last().click();
    await page.waitForFunction(() => location.hash.startsWith("#/alerts/activity"));
    await waitList(page);
    expect(reqs.some((u) => new URL(u).search === "?limit=50")).toBe(true);
    await page.goto(`http://127.0.0.1:${s.port}/#/settings`);
    await page.getByRole("tab", { name: "General settings" }).waitFor();
    expect((await tabs.allTextContents()).map(norm)).not.toContain("Activity");
    await context.close();
  });

  for (const role of ["editor", "viewer"])
    it(`Not an admin (${role}): no Activity tab, #/alerts/activity is Page not found, no request to /runs`, async () => {
      const { page, context, reqs } = await open(role, { hash: "#/alerts" });
      await page.locator("main h1").first().waitFor();
      await settle(page);
      expect(await page.getByRole("tab", { name: "Activity" }).count()).toBe(0);
      await page.goto(`http://127.0.0.1:${s.port}/#/alerts/activity`);
      await page.getByText("Page not found").first().waitFor({ timeout: 10_000 });
      await settle(page);
      expect(reqs).toEqual([]);
      await context.close();
    });
});

describe("The Activity list", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    else await seed(MIXED);
  });

  // activity-follow-up: fixed columns in a 960 px frame
  const cols = (page: Any) =>
    page.evaluate(() => {
      const t = document.querySelector("main table") as HTMLElement;
      const ths = (Array.from(t.querySelector("thead tr")!.children) as HTMLElement[]).map((h) => h.getBoundingClientRect());
      let frame: HTMLElement = t.parentElement!;
      while (frame.parentElement && !/auto|scroll/.test(getComputedStyle(frame).overflowX)) frame = frame.parentElement;
      return {
        widths: ths.map((r) => Math.round(r.width)),
        lefts: ths.map((r) => Math.round(r.left)),
        frame: Math.round(frame.getBoundingClientRect().width),
        frameLeft: Math.round(frame.getBoundingClientRect().left),
        sideways: frame.scrollWidth - frame.clientWidth,
        page: document.documentElement.scrollWidth - window.innerWidth,
        chevronRight: ths.at(-1)!.right,
        frameRight: frame.getBoundingClientRect().right,
      };
    });
  /** Time, Event, By, Where, Status, Took, chevron (padding included). */
  const fixed = (w: number[], event: number, what: string) => {
    const want = [56, event, 128, 176, 112, 64, 52];
    expect(w.length, what).toBe(7);
    w.forEach((x, i) => expect(Math.abs(x - want[i]!), `${what}: column ${i} is ${x}, wanted ${want[i]} (${w})`).toBeLessThanOrEqual(i === 1 ? 3 : 1));
  };

  it("the header labels, a 960 px frame with fixed columns at 1440 and 1920 px, no sideways scroll, and the filters 200 px wide", async () => {
    for (const width of [1440, 1920]) {
      const { page, context } = await open("admin", { width });
      await waitList(page);
      const heads = page.getByRole("columnheader");
      expect((await heads.allTextContents()).map(norm).filter(Boolean)).toEqual(["Time", "Event", "By", "Where", "Status", "Took"]);
      const c = await cols(page);
      expect(c.frame).toBe(960);
      expect(c.frameLeft).toBe(40);
      expect(c.sideways).toBe(0);
      expect(c.chevronRight, "the chevron is in view").toBeLessThanOrEqual(c.frameRight);
      fixed(c.widths, 370, `${width}`);
      for (const label of ["Event", "Where"]) {
        const b = await page.getByLabel(label, { exact: true }).first().boundingBox();
        expect(Math.round(b.width), label).toBe(200);
      }
      await context.close();
    }
  });

  it("Event shrinks first (a 900 px frame: about 310, no scroll); at 700 px the table scrolls and the chevron stays pinned and opens its row", async () => {
    const a = await open("admin", { width: 948 }); // under 1024 px the page padding is 24
    await waitList(a.page);
    const ca = await cols(a.page);
    expect(ca.frame).toBe(900);
    expect(ca.sideways).toBe(0);
    fixed(ca.widths, 310, "900 px frame");
    await a.context.close();
    const { page, context } = await open("admin", { width: 700 });
    await waitList(page);
    const c = await cols(page);
    fixed(c.widths, 240, "700 px window");
    expect(c.sideways, "the table scrolls inside its frame").toBeGreaterThan(100);
    expect(c.page, "the page does not").toBeLessThanOrEqual(0);
    expect(c.chevronRight, "pinned at the right edge").toBeLessThanOrEqual(c.frameRight + 0.5);
    const chev = rowOf(page, "09:12").locator("button[aria-expanded]");
    const bb = await chev.boundingBox();
    expect(bb.x + bb.width).toBeLessThanOrEqual(c.frameRight);
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await expect.poll(() => chev.getAttribute("aria-expanded")).toBe("true");
    await context.close();
  });

  it("older events with longer names move no column", async () => {
    await withClient(async (c) => {
      await c.query("DELETE FROM audit");
      await c.query(`INSERT INTO audit (at, kind, status, duration_ms, text, actor_kind, actor_label) SELECT now() - (i || ' minutes')::interval, 'chat', 'ok', 0, 'Short ' || i, 'user', 'Ariel' FROM generate_series(1, 50) i`);
      await c.query(`INSERT INTO audit (at, kind, status, duration_ms, text, actor_kind, actor_label) SELECT now() - interval '3 days', 'chat', 'ok', 0, repeat('longer name ', 20), 'user', repeat('Bartholomew ', 8)`);
    });
    const { page, context } = await open("admin");
    await waitList(page);
    const before = await cols(page);
    await page.getByRole("button", { name: "Load older events" }).click();
    await page.getByText(/longer name/).first().waitFor();
    const after = await cols(page);
    expect([after.lefts, after.widths]).toEqual([before.lefts, before.widths]);
    await context.close();
  });

  it("a source added: 'Source added' over its type, Where its name; an 80 character name is two lines, then an ellipsis, with a tooltip", async () => {
    await seed([]);
    const name = "A warehouse of every order placed by any customer in every shop we run ".padEnd(80, "x");
    const src = await s.api("POST", "/api/v1/sources", { name, key: "longname", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(src.status, JSON.stringify(src.body)).toBe(201);
    const { page, context } = await open("admin");
    await waitList(page);
    const row = rowOf(page, "Source added");
    const t = norm(await row.innerText());
    expect(t).toMatch(/Source added PostgreSQL/);
    expect(t).not.toContain("Source changed");
    const where = row.locator(`[title="${name}"]`);
    expect(await where.count()).toBe(1);
    const m = await where.evaluate((e: HTMLElement) => ({ h: e.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(e).lineHeight), clipped: e.scrollHeight > e.clientHeight, text: e.textContent }));
    expect(Math.round(m.h / m.lh)).toBe(2);
    expect(m.clipped).toBe(true);
    expect(m.text).toBe(name);
    await context.close();
    expect((await s.api("DELETE", `/api/v1/sources/${src.body.id}`)).status).toBe(204);
  });

  it("line 2 of a removal: the count, and an older entry without it", async () => {
    await seed([
      { at: at(0, "09:00"), kind: "settings", dash: null, text: "Value rule removed (3 spellings) in “channel” (Shop orders)" },
      { at: at(0, "08:00"), kind: "settings", dash: null, text: "Value rule removed in “channel” (Shop orders)" },
    ]);
    const { page, context } = await open("admin");
    await waitList(page);
    expect(await rowText(page, "09:00")).toContain("Value rule removed (3 spellings) in “channel”");
    expect(await rowText(page, "08:00")).toContain("Value rule removed in “channel”");
    await context.close();
  });

  it("day groups Today, Yesterday and the short date; newest first; HH:mm times", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const body = norm(await page.locator("main").innerText());
    const d10 = new Date(Date.now() - 10 * 864e5);
    // one-date-format: "D Mon", plus the year when it is not this year
    const short = `${d10.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d10.getUTCMonth()]}${d10.getUTCFullYear() === new Date().getUTCFullYear() ? "" : " " + d10.getUTCFullYear()}`;
    const i = [body.indexOf("Today"), body.indexOf("Yesterday"), body.indexOf(short)];
    expect(i.every((x) => x >= 0), `${i} ${short}`).toBe(true);
    expect(i[0]).toBeLessThan(i[1]!);
    expect(i[1]).toBeLessThan(i[2]!);
    expect(body.indexOf("09:12")).toBeLessThan(body.indexOf("09:00"));
    expect(body.indexOf("09:00")).toBeLessThan(body.indexOf("07:10"));
    expect(body.indexOf("07:10")).toBeLessThan(body.indexOf("12:00"));
    await context.close();
  });

  it("the cells: a token's run and a person's generate", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const a = await rowText(page, "09:12");
    for (const x of ["Query", 'Token "Grafana sync"', "Shop sales", "OK", "340 ms"]) expect(a, x).toContain(x);
    const g = await rowText(page, "09:00");
    for (const x of ["Generated", "Ariel", "—", "6.2 s"]) expect(g, x).toContain(x);
    expect(await rowText(page, "07:40")).toContain("1.5 s");
    await context.close();
  });

  it("a job's entry: By reads scheduler and Status Timeout", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const t = await rowText(page, "08:50");
    expect(t).toContain("Alert check");
    expect(t).toContain("scheduler");
    expect(t).toContain("Timeout");
    expect(t).not.toContain("alert-worker");
    await context.close();
  });

  it("a deleted dashboard reads 'Deleted dashboard' in a muted colour; no dashboard reads '—'", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const del = rowOf(page, "07:40");
    expect(norm(await del.innerText())).toContain("Deleted dashboard");
    const none = rowOf(page, "07:30");
    expect(norm(await none.innerText())).toContain("—");
    expect(norm(await none.innerText())).not.toContain("Deleted dashboard");
    const shop = rowOf(page, "09:12").getByText("Shop sales", { exact: true }).first();
    expect(await color(del.getByText("Deleted dashboard", { exact: true }).first()), "muted differs from default").not.toBe(await color(shop));
    await context.close();
  });

  it("red statuses: Error, Failed, Timeout, Unreachable, Refused; not OK, Rejected, Partial", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const c = async (time: string, word: string) => color(rowOf(page, time).getByText(word, { exact: true }).first());
    const ok = await c("09:12", "OK");
    const red = [await c("08:50", "Timeout"), await c("08:40", "Error"), await c("08:30", "Failed"), await c("08:20", "Unreachable"), await c("08:10", "Refused")];
    expect(new Set(red).size, "one red").toBe(1);
    expect(red[0]).not.toBe(ok);
    expect(await c("08:05", "Partial")).toBe(ok);
    expect(await color(rowOf(page, "08:00").getByText(/^Rejected/).first())).toBe(ok);
    expect(await color(rowOf(page, "07:50").getByText(/^Rejected/).first())).toBe(ok);
    await context.close();
  });

  it("a rejected run names its reason in neutral text; one without a reason reads Rejected", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    expect(await rowText(page, "08:00")).toContain("Rejected: source budget used up");
    const old = await rowText(page, "07:50");
    expect(old).toContain("Rejected");
    expect(old).not.toContain("Rejected:");
    await context.close();
  });

  it("the Event cell: words, the text, else widgetTitle, else nothing", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const rep = await rowText(page, "File replaced");
    // activity-in-monitoring: line 2 drops what line 1 and Where already say
    expect(rep).toContain("3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets");
    expect(rep).not.toContain("Replaced the file of");
    // widgetTitle of leads-total (current version of Shop sales) is "Leads"
    expect(await rowText(page, "07:10")).toMatch(/Query Leads/);
    // activity-in-monitoring: no text, no widget: nothing, never the dashboard's title (it is in Where)
    expect((await rowText(page, "07:20")).split("Shop sales"), "the title once, in Where").toHaveLength(2);
    expect(await rowText(page, "12:00")).toMatch(/Edited Moved a widget/);
    expect(await rowText(page, "07:30")).toMatch(/Access Shared with Bo/);
    await context.close();
  });

  it("a renamed widget shows its new title", async () => {
    const d = await s.api("GET", `/api/v1/dashboards/${shopId}`);
    expect(d.status).toBe(200);
    const doc = d.body.dashboard ?? d.body.document;
    const widgets = doc.widgets.map((w: Any) => (w.id === "leads-total" ? { ...w, props: { ...w.props, title: "Leads renamed" } } : w));
    const put = await s.api("PUT", `/api/v1/dashboards/${shopId}`, { baseVersion: d.body.version, dashboard: { ...doc, widgets } });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    await seed(MIXED);
    const { page, context } = await open("admin");
    await waitList(page);
    expect(await rowText(page, "07:10")).toMatch(/Query Leads renamed/);
    await context.close();
    const back = widgets.map((w: Any) => (w.id === "leads-total" ? { ...w, props: { ...w.props, title: "Leads" } } : w));
    expect((await s.api("PUT", `/api/v1/dashboards/${shopId}`, { baseVersion: put.body.version, dashboard: { ...doc, widgets: back } })).status).toBe(200);
  });

  for (const dark of [false, true])
    it(`axe: the list and a row's details open (${dark ? "dark" : "light"})`, async () => {
      const { page, context } = await open("admin", { dark });
      await waitList(page);
      await rowOf(page, "09:12").locator("button[aria-expanded]").click();
      await page.getByRole("button", { name: "Copy SQL" }).waitFor();
      const r = await new AxeBuilder({ page }).withTags(AXE).analyze();
      expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`)).toEqual([]);
      await context.close();
    });
});

describe("Activity details", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    else await seed(MIXED);
  });

  it("a query's details: SQL, Parameters, Widget title and Trace id; Copy SQL copies the displayed SQL", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const row = rowOf(page, "09:12");
    const chev = row.locator("button[aria-expanded]");
    expect(await chev.getAttribute("aria-expanded")).toBe("false");
    await chev.click();
    expect(await chev.getAttribute("aria-expanded")).toBe("true");
    const body = norm(await page.locator("main").innerText());
    for (const x of ["Parameters", "$1 = won", "$2 = 2026", "Widget", "Leads", "Trace id", "trace-xyz-1", "Copy SQL"]) expect(body, x).toContain(x);
    expect(body).not.toContain("ACTOR-ID-CANARY");
    const shown = (await page.locator("main code").first().innerText()).trim();
    expect(shown).toContain("FROM");
    await page.getByRole("button", { name: "Copy SQL" }).click();
    // activity-readable: Copy SQL copies copySql, the query with the values filled in
    const copy = ((await s.api("GET", "/api/v1/runs?limit=200")).body.runs as Any[]).find((e) => e.traceId === "trace-xyz-1")!.copySql as string;
    expect((await page.evaluate(() => navigator.clipboard.readText())).trim()).toBe(copy.trim());
    await context.close();
  });

  it("a generate entry shows Model and Prompt ids; fields the entry lacks are not shown", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    await rowOf(page, "09:00").locator("button[aria-expanded]").click();
    const body = norm(await page.locator("main").innerText());
    for (const x of ["Model", "model-x", "Prompt ids", "gen.v1"]) expect(body, x).toContain(x);
    for (const x of ["Copy SQL", "Trace id", "Parameters"]) expect(body, x).not.toContain(x);
    await context.close();
  });

  it("Nothing secret: with every row open the page holds 'Grafana sync' but not the token value, no actor id", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    const chevs = page.locator("button[aria-expanded]");
    const n = await chevs.count();
    for (let i = 0; i < n; i++) if ((await chevs.nth(i).getAttribute("aria-expanded")) === "false") await chevs.nth(i).click();
    const body = await page.locator("body").innerText();
    expect(body).toContain("Grafana sync");
    expect(body).not.toContain(T);
    expect(body).not.toContain("ACTOR-ID-CANARY");
    expect(await page.content()).not.toContain(T);
    await context.close();
  });
});

describe("The Activity filters", () => {
  beforeEach(async (ctx) => {
    if (!ready) ctx.skip();
    else await seed(MIXED);
  });

  it("the Event Select offers All events and the kinds in order; the Where Select Everywhere, the dashboards and the sources", async () => {
    const { page, context } = await open("admin");
    await waitList(page);
    await page.getByLabel("Event", { exact: true }).first().click();
    // the page may keep both lists in the DOM: split at "Everywhere"
    const opts = async () => (await page.getByRole("option").allTextContents()).map(norm);
    const all = await opts();
    const kinds = all.indexOf("Everywhere") < 0 ? all : all.slice(0, all.indexOf("Everywhere"));
    expect(kinds).toEqual(["All events", "Generated", "Edited", "Query", "Deleted", "Chat", "File replaced", "Exported", "Alert check", "Report", "Notification", "Alert or report changed", "Access", "Settings changed"]);
    await page.keyboard.press("Escape");
    await page.getByLabel("Where", { exact: true }).first().click();
    const after = await opts();
    const where = after.slice(after.indexOf("Everywhere"));
    expect(where[0]).toBe("Everywhere");
    expect(where).toEqual(expect.arrayContaining(["Shop sales", "Other dash", "CRM"]));
    const list = norm(await page.getByRole("listbox").filter({ hasText: "Everywhere" }).last().innerText());
    const lower = list.toLowerCase();
    expect(lower.indexOf("dashboards"), list).toBeGreaterThanOrEqual(0);
    expect(lower.lastIndexOf("sources"), "the Sources group after the dashboards").toBeGreaterThan(lower.indexOf("shop sales"));
    await context.close();
  });

  it("Filter by kind: kind=run is sent and only Query rows are listed", async () => {
    const { page, context, reqs } = await open("admin");
    await waitList(page);
    await pick(page, "Event", "Query");
    const u = new URL(reqs.at(-1)!);
    expect(u.searchParams.get("kind")).toBe("run");
    expect(u.searchParams.get("limit")).toBe("50");
    expect(u.searchParams.get("dashboardId")).toBeNull();
    const text = norm(await page.getByRole("table").innerText());
    for (const x of ["Generated", "Edited", "Access", "Alert check", "File replaced"]) expect(text, x).not.toContain(x);
    expect(text).toContain("Query");
    await context.close();
  });

  it("Both filters: kind=alert and dashboardId of Shop sales", async () => {
    const { page, context, reqs } = await open("admin");
    await waitList(page);
    await pick(page, "Event", "Alert check");
    await pick(page, "Where", "Shop sales");
    const u = new URL(reqs.at(-1)!);
    expect(u.searchParams.get("kind")).toBe("alert");
    expect(u.searchParams.get("dashboardId")).toBe(shopId);
    await context.close();
  });

  it("Nothing matches: the message and Clear filters, which reads the list with no filter", async () => {
    const { page, context, reqs } = await open("admin");
    await waitList(page);
    await pick(page, "Event", "Exported");
    await page.getByText("No events match these filters").waitFor();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await waitList(page);
    const u = new URL(reqs.at(-1)!);
    expect(u.searchParams.get("kind")).toBeNull();
    expect(u.searchParams.get("dashboardId")).toBeNull();
    expect(await page.getByText("No events match these filters").count()).toBe(0);
    await context.close();
  });
});

describe("Empty, error and paging", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("No events at all: 'No events yet.' and no Clear filters", async () => {
    await seed([]);
    const { page, context } = await open("admin");
    await page.getByText("No events yet.").waitFor({ timeout: 15_000 });
    expect(await page.getByRole("button", { name: "Clear filters" }).count()).toBe(0);
    expect(await page.getByText("No events match these filters").count()).toBe(0);
    await context.close();
  });

  for (const dark of [false, true])
    it(`A failed read: the error Notice and Try again, which reads again (${dark ? "dark" : "light"}, axe)`, async () => {
      await seed(MIXED);
      let fail = true;
      const { page, context } = await open("admin", {
        dark,
        before: (p) =>
          p.route(/\/api\/v1\/runs(\?|$)/, async (route: Any) => {
            if (fail) await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "internal" }) });
            else await route.continue();
          }),
      });
      await page.getByText("The activity could not be loaded.").waitFor({ timeout: 15_000 });
      const r = await new AxeBuilder({ page }).withTags(AXE).analyze();
      expect(r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`)).toEqual([]);
      fail = false;
      await page.getByRole("button", { name: "Try again" }).click();
      await waitList(page);
      expect(await page.getByText("The activity could not be loaded.").count()).toBe(0);
      await context.close();
    });

  it("Paging: 120 entries, limit=50 then before=<next> twice, newest first, no duplicate, the button is gone", async () => {
    await withClient(async (c) => {
      await c.query("DELETE FROM audit");
      await c.query(`INSERT INTO audit (at, kind, status, duration_ms, text) SELECT now() - (i || ' minutes')::interval, 'chat', 'ok', 0, 'Entry ' || lpad(i::text, 3, '0') FROM generate_series(1, 120) i`);
    });
    const { page, context, reqs } = await open("admin");
    await waitList(page);
    const more = page.getByRole("button", { name: "Load older events" });
    await more.click();
    await page.getByText("Entry 051").waitFor();
    await more.click();
    await page.getByText("Entry 120").waitFor();
    await settle(page);
    expect(await more.count()).toBe(0);
    expect(reqs.length).toBe(3);
    const q = reqs.map((u) => new URL(u).searchParams);
    expect(q[0]!.get("limit")).toBe("50");
    expect(q[0]!.get("before")).toBeNull();
    expect(q[1]!.get("before")).toBeTruthy();
    expect(q[2]!.get("before")).toBeTruthy();
    expect(q[2]!.get("before")).not.toBe(q[1]!.get("before"));
    const texts = (await page.locator("main").innerText()).match(/Entry \d{3}/g)!;
    expect(texts.length).toBe(120);
    expect(new Set(texts).size).toBe(120);
    expect(texts).toEqual([...texts].sort());
    await context.close();
  });
});
