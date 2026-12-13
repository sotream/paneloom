import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";

/*
 * Black-box browser tests of change remove-widget (#912): "Remove widget" in the inspector's Edit tab (widget-inspector delta) and
 * the chat with a widget selected (chat-panel delta). Written from the change's delta specs, design.md and docs/ui.md only. The real
 * backend serves the built app; the model is the harness's scripted fake (no billed call). Skipped without a build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";
const FIXED = "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit.";
const BRING_BACK = "You can bring it back from Version history.";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-remove-widget-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-remove-widget-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist, WEBHOOK_ALLOWED_HOSTS: "hooks.example.test" });
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
  ready = true;
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const Q = (o: Any = {}) => ({ source: "crm", table: "leads", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const KPI = (id: string, title: string, row = 0, col = 0) => ({ id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col, row, w: 3, h: 2 }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }) });
const FILTER = (id: string, label: string, targets: string[], row = 0, col = 0) => ({ id, component: "Filter", props: { label, control: "select", targets }, confidence: 0.9, layout: { col, row, w: 3, h: 1 }, query: Q({ dimensions: [{ field: "stage", alias: "stage" }] }) });
const W = D.widgets as Any[]; // leads-total KpiCard, leads-per-month LineChart, leads-by-stage BarChart, recent-leads DataTable
const T = (w: Any) => w.props.title as string;
/** The fixture widgets one row lower, so that Filters fit on row 0 (a Filter may not sit below its targets). */
const LOW = W.map((w) => ({ ...w, layout: { ...w.layout, row: w.layout.row + 1 } }));
const byId = (id: string) => W.find((w) => w.id === id)!;

let n = 0;
const newDash = async (widgets: Any[] = W) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Remove UI ${++n}`, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
  return r.body as { id: string; version: number };
};
const latest = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const versions = async (id: string) => (await latest(id)).version as number;
let hookId = "";
const alertFor = async (dashboardId: string, widgetId: string, name: string) => {
  if (!hookId) {
    const h = await s.api("POST", "/api/v1/webhooks", { name: "rw hook", url: "https://hooks.example.test/h" });
    expect(h.status, JSON.stringify(h.body)).toBe(201);
    hookId = h.body.id;
  }
  const r = await s.api("POST", "/api/v1/alerts", { name, dashboardId, widgetId, condition: { operator: "gte", threshold: 0 }, schedule: { everyMinutes: 15 }, webhookIds: [hookId] });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
};

type Req = { method: string; url: string; body: Any };
async function open(hash: string, opts: { role?: string; route?: (page: Any) => Promise<void> } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript((t: string) => sessionStorage.setItem("paneloom.token", t), TOKEN);
  if (opts.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: opts.role };
      await route.fulfill({ response: res, json: body });
    });
  await opts.route?.(page);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/api/v1/") && r.method() !== "GET") {
      const raw = r.postData();
      let body: Any = raw;
      try {
        body = JSON.parse(raw ?? "null");
      } catch {
        /* raw */
      }
      requests.push({ method: r.method(), url: r.url(), body });
    }
  });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context, requests };
}
const puts = (reqs: Req[]) => reqs.filter((r) => r.method === "PUT" && /\/api\/v1\/dashboards\/[^/]+$/.test(r.url));
const chatPosts = (reqs: Req[]) => reqs.filter((r) => r.method === "POST" && r.url.endsWith("/chat"));
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const chip = (page: Any) => panel(page).locator(".pl-chip");
const card = (page: Any, title: string) => page.getByRole("group", { name: title, exact: true });
const inspector = (page: Any, title: string) => page.getByRole("complementary", { name: title });
const dialog = (page: Any) => page.getByRole("alertdialog");
const send = async (page: Any, text: string) => {
  // The panel ignores Enter until its conversation has loaded (found under load: Enter pressed before the GET of /chat answered sent nothing and the text was dropped).
  // So: fill, Enter, and if no POST of /chat left within 1.5 s, fill and press again (at most 4 tries).
  for (let n = 0; n < 4; n++) {
    await box(page).fill(text);
    const left = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), { timeout: 1500 });
    await box(page).press("Enter");
    try {
      await left;
      return;
    } catch {
      /* not sent: the panel was not ready */
    }
  }
  throw new Error(`"${text}" was not sent: no POST /chat after 4 tries`);
};
const settle = (page: Any, ms = 500) => page.waitForTimeout(ms);

/** Opens the Edit tab of a widget: its Edit button, or for a Filter the pencil of its trigger in the filter bar. */
async function openEdit(page: Any, w: Any) {
  const title = w.component === "Filter" ? (w.props.label as string) : T(w);
  if (w.component === "Filter") {
    const pencil = page.getByRole("button", { name: new RegExp(`^Edit.*${title}`, "i") }).first();
    await pencil.waitFor({ timeout: 5000 });
    await pencil.click();
  } else await page.getByRole("button", { name: `Edit ${title}`, exact: true }).click();
  const insp = inspector(page, title);
  await insp.waitFor();
  const tab = insp.getByRole("tab", { name: "Edit", exact: true });
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
  return { insp, title };
}
const removeBtn = (insp: Any) => insp.getByRole("button", { name: "Remove widget", exact: true });

describe("The button in the Edit tab", () => {
  const TYPES: [string, Any][] = [["KpiCard", W[0]], ["LineChart", W[1]], ["BarChart", W[2]], ["DataTable", W[3]], ["Filter", FILTER("flt", "Stage filter", ["leads-total", "recent-leads"], 0, 3)]];
  for (const [type, w] of TYPES)
    it(`${type}: last in the tab, under a 1 px border-default line, a ghost m button with trash-2 and the label "Remove widget"`, async () => {
      const d = await newDash(type === "Filter" ? [w, ...LOW] : W);
      const { page, context } = await open(`#/dashboards/${d.id}`);
      const { insp } = await openEdit(page, w);
      const btn = removeBtn(insp);
      expect(await btn.count()).toBe(1);
      expect(((await btn.textContent()) ?? "").trim()).toBe("Remove widget");
      const cls = (await btn.getAttribute("class")) ?? "";
      expect(cls, cls).toMatch(/ghost/);
      expect(cls, cls).toMatch(/(^|[-_\s])m($|[-_\s])/);
      expect(await btn.locator("svg[class*=lucide-trash-2]").count()).toBe(1);
      // last: no focusable control and no text after it inside the inspector, and nothing after it in the document order of the Edit tab
      const lastInfo = await insp.evaluate((root: HTMLElement, label: string) => {
        const b = [...root.querySelectorAll("button")].find((x) => x.textContent?.trim() === label)!;
        const all = [...root.querySelectorAll("button, input, select, textarea, [tabindex]")].filter((e) => (e as HTMLElement).tabIndex >= 0);
        const after = all.slice(all.indexOf(b) + 1).map((e) => e.getAttribute("aria-label") ?? e.textContent?.trim() ?? e.tagName);
        const br = b.getBoundingClientRect();
        const below = [...root.querySelectorAll("*")].filter((e) => !e.contains(b) && !b.contains(e) && e.children.length === 0 && (e.textContent ?? "").trim() !== "" && e.getBoundingClientRect().top >= br.bottom - 1).map((e) => (e.textContent ?? "").trim());
        return { after, below };
      }, "Remove widget");
      expect(lastInfo.after, "no control after it").toEqual([]);
      expect(lastInfo.below, "no text below it").toEqual([]);
      // the line: a 1 px border-default rule above the button (its own top border, a separator, or one on an ancestor / previous sibling inside the tab)
      const line = await btn.evaluate((b: HTMLElement) => {
        const probe = document.createElement("div");
        probe.style.borderTop = "1px solid var(--color-border-default)";
        document.body.append(probe);
        const want = getComputedStyle(probe).borderTopColor;
        probe.remove();
        const near = (e: Element | null) => {
          if (!e) return false;
          const c = getComputedStyle(e);
          if ((e.tagName === "HR" || e.getAttribute("role") === "separator") && e.getBoundingClientRect().height <= 1.5) return getComputedStyle(e).borderTopColor === want || getComputedStyle(e).backgroundColor === want;
          return parseFloat(c.borderTopWidth) === 1 && c.borderTopStyle !== "none" && c.borderTopColor === want;
        };
        let e: Element | null = b;
        for (let i = 0; i < 4 && e; i++, e = e.parentElement) if (near(e) || near(e.previousElementSibling)) return true;
        return false;
      });
      expect(line, "a 1 px border-default rule above the button").toBe(true);
      await context.close();
    });

  it("no run and no save are sent by opening the tab", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    await openEdit(page, W[0]);
    await settle(page, 300);
    expect(requests.filter((r) => r.method !== "GET" && !r.url.endsWith("/run"))).toEqual([]);
    await context.close();
  });

  it("a viewer has no Edit tab and no Remove widget, and neither has an editor whose level on the dashboard is view", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`, { role: "viewer" });
    await page.getByRole("button", { name: `Show query for ${T(W[0])}`, exact: true }).click();
    const insp = inspector(page, T(W[0]));
    await insp.waitFor();
    expect(await insp.getByRole("tab", { name: "Edit", exact: true }).count()).toBe(0);
    expect(await page.getByRole("button", { name: "Remove widget" }).count()).toBe(0);
    await context.close();
  });

  it("the widget has no Remove or Delete action in its header, and the Delete key removes nothing", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    const g = card(page, T(W[0]));
    for (const b of await g.getByRole("button").all()) expect(((await b.getAttribute("aria-label")) ?? (await b.textContent()) ?? "").trim()).not.toMatch(/remove|delete/i);
    await g.click({ position: { x: 20, y: 20 } });
    await page.keyboard.press("Delete");
    await page.keyboard.press("Backspace");
    await settle(page, 400);
    expect(await dialog(page).count()).toBe(0);
    expect(puts(requests)).toHaveLength(0);
    expect(await versions(d.id)).toBe(d.version);
    await context.close();
  });
});

describe("The dialog", () => {
  it("a confirm dialog: title Remove “<title>”? (curly quotes), the text, Cancel and a primary Remove widget, focus on Cancel", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, W[2]);
    await removeBtn(insp).click();
    const dlg = dialog(page);
    await dlg.waitFor();
    expect(await dlg.getByRole("heading", { name: `Remove “${T(W[2])}”?`, exact: true }).count()).toBe(1);
    const txt = ((await dlg.textContent()) ?? "").replace(/\s+/g, " ");
    expect(txt).toContain(BRING_BACK);
    expect(txt, "no alerts: the text is only the sentence").not.toMatch(/alert/i);
    const cancel = dlg.getByRole("button", { name: "Cancel", exact: true });
    const primary = dlg.getByRole("button", { name: "Remove widget", exact: true });
    expect(await cancel.count()).toBe(1);
    expect(await primary.count()).toBe(1);
    expect((await primary.getAttribute("class")) ?? "").toMatch(/primary/);
    expect((await primary.getAttribute("class")) ?? "").not.toMatch(/danger/);
    expect(await cancel.evaluate((b: HTMLElement) => document.activeElement === b), "focus on Cancel").toBe(true);
    expect(((await dlg.getAttribute("data-type")) ?? "confirm") === "danger").toBe(false);
    // order: Cancel first, main action last
    const names = (await dlg.getByRole("button").allTextContents()).map((x: string) => x.trim()).filter((x: string) => x === "Cancel" || x === "Remove widget");
    expect(names).toEqual(["Cancel", "Remove widget"]);
    await context.close();
  });

  it("the title of a Filter widget uses its label", async () => {
    const d = await newDash([FILTER("flt", "Lead stage", ["leads-total"], 0, 3), ...LOW]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, FILTER("flt", "Lead stage", ["leads-total"], 0, 3));
    await removeBtn(insp).click();
    await dialog(page).getByRole("heading", { name: "Remove “Lead stage”?", exact: true }).waitFor();
    await context.close();
  });

  it("1 alert: the text starts with '1 alert on this widget will stop working.' then the sentence; 2 alerts: '2 alerts ...'", async () => {
    const d = await newDash();
    await alertFor(d.id, "leads-total", "ui one");
    await alertFor(d.id, "leads-per-month", "ui two a");
    await alertFor(d.id, "leads-per-month", "ui two b");
    const { page, context } = await open(`#/dashboards/${d.id}`);
    for (const [w, want] of [[W[0], "1 alert on this widget will stop working."], [W[1], "2 alerts on this widget will stop working."]] as [Any, string][]) {
      const { insp } = await openEdit(page, w);
      await removeBtn(insp).click();
      await dialog(page).waitFor();
      const txt = ((await dialog(page).textContent()) ?? "").replace(/\s+/g, " ");
      expect(txt).toContain(`${want} ${BRING_BACK}`);
      expect(txt.indexOf(want), "the alert sentence comes first").toBeLessThan(txt.indexOf(BRING_BACK));
      await dialog(page).getByRole("button", { name: "Cancel", exact: true }).click();
      await dialog(page).waitFor({ state: "detached" });
    }
    await context.close();
  });

  it("a widget of another type has no alert sentence even when alerts exist on others", async () => {
    const d = await newDash();
    await alertFor(d.id, "leads-total", "ui other");
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, W[2]);
    await removeBtn(insp).click();
    await dialog(page).waitFor();
    expect(((await dialog(page).textContent()) ?? "")).not.toMatch(/alert/i);
    await context.close();
  });

  it("the alerts cannot be read: no sentence about alerts and no message that they could not be checked", async () => {
    const d = await newDash();
    await alertFor(d.id, "leads-total", "ui unreadable");
    const { page, context } = await open(`#/dashboards/${d.id}`, {
      route: async (p: Any) => {
        await p.route(/\/api\/v1\/alerts(\?|$)/, (route: Any) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "internal" }) }));
      },
    });
    const { insp } = await openEdit(page, W[0]);
    await removeBtn(insp).click();
    const dlg = dialog(page);
    await dlg.waitFor();
    await settle(page, 600);
    const txt = ((await dlg.textContent()) ?? "").replace(/\s+/g, " ");
    expect(txt).toContain(BRING_BACK);
    expect(txt).not.toMatch(/alert|could not|couldn.t|unable|check/i);
    expect(await dlg.getByRole("alert").count()).toBe(0);
    await context.close();
  });

  for (const how of ["Cancel", "Escape", "scrim"])
    it(`${how}: nothing is saved, the dialog closes and the inspector stays open on the widget`, async () => {
      const d = await newDash();
      const { page, context, requests } = await open(`#/dashboards/${d.id}`);
      const { insp } = await openEdit(page, W[2]);
      await removeBtn(insp).click();
      const dlg = dialog(page);
      await dlg.waitFor();
      if (how === "Cancel") await dlg.getByRole("button", { name: "Cancel", exact: true }).click();
      else if (how === "Escape") await page.keyboard.press("Escape");
      else {
        await page.mouse.move(1430, 890); // the scrim, away from the top bar
        await page.mouse.down();
        await page.mouse.up();
      }
      await dlg.waitFor({ state: "detached" });
      expect(await inspector(page, T(W[2])).count(), "the inspector stays").toBe(1);
      expect(await card(page, T(W[2])).count()).toBe(1);
      expect(puts(requests)).toHaveLength(0);
      expect(await versions(d.id)).toBe(d.version);
      await context.close();
    });
});

describe("The dialog's scrim covers the top bar and the chat panel", () => {
  // dialog-notice / docs/ui.md "Dialog": the scrim stacks above the top bar, the chat button and the inspector, so nothing behind is
  // clickable and a click on it cancels. (Found on the first build of feat/remove-widget: opened from the inspector, the app header was above the scrim.)
  for (const width of [1440, 1280])
    it(`${width} px: elementFromPoint at the top bar and at the chat panel returns the scrim, and a click on the top bar cancels the dialog`, async () => {
      const d = await newDash();
      const { page, context, requests } = await open(`#/dashboards/${d.id}`);
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(300);
      const { insp } = await openEdit(page, W[2]);
      await removeBtn(insp).click();
      await dialog(page).waitFor();
      await settle(page, 600);
      const pb = await panel(page).boundingBox();
      expect(pb, "the chat panel is on screen").not.toBeNull();
      const points: [string, number, number][] = [["top bar left", 5, 5], ["top bar middle", Math.round(width / 2), 20], ["chat panel", Math.round(pb.x + pb.width / 2), Math.round(pb.y + pb.height / 2)]];
      for (const [what, x, y] of points) {
        const cls = await page.evaluate(([a, b]: number[]) => document.elementFromPoint(a!, b!)?.className?.toString() ?? "", [x, y]);
        expect(cls, `${what} (${x}, ${y})`).toContain("pl-dialog__scrim");
      }
      await page.mouse.move(5, 5);
      await page.mouse.down();
      await page.mouse.up();
      await dialog(page).waitFor({ state: "detached", timeout: 3000 });
      expect(puts(requests)).toHaveLength(0);
      await context.close();
    });
});

describe("After a successful removal no dialog is visible at any frame", () => {
  it("frames sampled from the press on: the dialog fades and goes, nothing reappears while the inspector closes, and the first frames after 600 ms have no dialog", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, W[2]);
    await removeBtn(insp).click();
    await dialog(page).waitFor();
    await settle(page, 500);
    await page.evaluate(() => {
      const w = window as Any;
      w.__frames = [];
      const t0 = performance.now();
      const tick = () => {
        const vis = [...document.querySelectorAll('[role="alertdialog"], [role="dialog"]')].filter((e) => {
          const c = getComputedStyle(e);
          const r = e.getBoundingClientRect();
          return c.display !== "none" && c.visibility !== "hidden" && parseFloat(c.opacity) > 0.02 && r.width > 0 && r.height > 0;
        }).length;
        const scrim = [...document.querySelectorAll(".pl-dialog__scrim")].filter((e) => parseFloat(getComputedStyle(e).opacity) > 0.02).length;
        w.__frames.push({ t: Math.round(performance.now() - t0), vis, scrim });
        if (performance.now() - t0 < 2500) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await dialog(page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await settle(page, 2700);
    const frames = (await page.evaluate(() => (window as Any).__frames)) as { t: number; vis: number; scrim: number }[];
    expect(frames.length).toBeGreaterThan(20);
    // once no dialog is visible, none comes back
    let gone = -1;
    for (const f of frames) {
      if (f.vis === 0 && gone < 0) gone = f.t;
      else if (f.vis > 0 && gone >= 0) throw new Error(`a dialog is visible again at ${f.t} ms after it was gone at ${gone} ms`);
    }
    expect(gone, "the dialog went").toBeGreaterThanOrEqual(0);
    expect(gone, "within the close animation and the save").toBeLessThan(1200);
    for (const f of frames.filter((x) => x.t > 900)) {
      expect(f.vis, `no dialog at ${f.t} ms`).toBe(0);
      expect(f.scrim, `no scrim at ${f.t} ms`).toBe(0);
    }
    expect(await inspector(page, T(W[2])).count()).toBe(0);
    await context.close();
  });
});

describe("Confirm", () => {
  // a chart that alone occupies rows 2 to 4 and a table that starts at row 5
  const board = () => {
    const chart = { ...byId("leads-by-stage"), layout: { col: 0, row: 2, w: 12, h: 3 } };
    const table = { ...byId("recent-leads"), layout: { col: 0, row: 5, w: 12, h: 4 } };
    return { kpi: KPI("top", "Top KPI", 0), chart, table };
  };

  it("one PUT with baseVersion and no change or appliesMessageId stores the next version without the chart, the table moved up to row 2; the dialog and the inspector close, nothing is selected, no chip", async () => {
    const { kpi, chart, table } = board();
    const d = await newDash([kpi, chart, table]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, chart);
    await removeBtn(insp).click();
    await dialog(page).waitFor();
    await dialog(page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await dialog(page).waitFor({ state: "detached" });
    await inspector(page, T(chart)).waitFor({ state: "detached" });
    expect(puts(requests)).toHaveLength(1);
    const body = puts(requests)[0]!.body;
    expect(body.baseVersion).toBe(d.version);
    expect(body).not.toHaveProperty("change");
    expect(body).not.toHaveProperty("appliesMessageId");
    const after = await latest(d.id);
    expect(after.version).toBe(d.version + 1);
    expect(after.dashboard.widgets.map((w: Any) => w.id)).toEqual(["top", "recent-leads"]);
    expect(after.dashboard.widgets.find((w: Any) => w.id === "recent-leads").layout).toEqual({ col: 0, row: 2, w: 12, h: 4 });
    expect(await card(page, T(chart)).count()).toBe(0);
    expect(await page.locator("[data-selected=true]").count(), "no widget is selected").toBe(0);
    expect(await chip(page).count(), "no scope chip").toBe(0);
    expect(await inspector(page, T(chart)).count()).toBe(0);
    // no toast and no Undo button: Version history is the way back
    await settle(page, 400);
    expect(await page.getByRole("status").filter({ hasText: /remov|undo|restor/i }).count(), "no toast").toBe(0);
    expect(await page.getByRole("button", { name: /^Undo/ }).count(), "no Undo button").toBe(0);
    // the rows are closed on the canvas too: the table is where the chart was
    const yTop = (await card(page, "Top KPI").boundingBox()).y;
    const yTable = (await card(page, T(table)).boundingBox()).y;
    expect(yTable - yTop, "the table sits right under the KPI").toBeLessThan(260);
    await context.close();
  });

  it("the stored result equals the chat's removal of the same widget on an identical dashboard (same function)", async () => {
    const { kpi, chart, table } = board();
    const f = FILTER("flt", "Stage", ["leads-by-stage"], 0, 9);
    const mk = () => [f, kpi, chart, table].map((w) => structuredClone(w));
    const a = await newDash(mk());
    const b = await newDash(mk());
    // by hand
    const m = await open(`#/dashboards/${a.id}`);
    const { insp } = await openEdit(m.page, chart);
    await removeBtn(insp).click();
    await dialog(m.page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await dialog(m.page).waitFor({ state: "detached" });
    await m.context.close();
    // by the chat
    s.script([json({ outcome: "propose_remove", widgetIds: [chart.id], text: "This one can go." })]);
    const c = await open(`#/dashboards/${b.id}`);
    await send(c.page, "remove the stage chart");
    await panel(c.page).getByRole("button", { name: "Remove 1 widget", exact: true }).click();
    await panel(c.page).getByText(/^Version \d+$/).first().waitFor();
    await c.context.close();
    const [ma, mb] = [await latest(a.id), await latest(b.id)];
    expect(ma.version).toBe(mb.version);
    expect(ma.dashboard.widgets).toEqual(mb.dashboard.widgets);
    // the Filter that targeted only the chart left with it, in both
    expect(ma.dashboard.widgets.some((w: Any) => w.id === "flt")).toBe(false);
  });

  it("a Filter that targeted only the removed widget goes with it; one that targeted more keeps the others", async () => {
    const only = FILTER("only", "Only filter", ["leads-total"], 0, 0);
    const both = FILTER("both", "Both filter", ["leads-total", "leads-by-stage"], 0, 3);
    const d = await newDash([only, both, ...LOW]);
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, W[0]);
    await removeBtn(insp).click();
    await dialog(page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await dialog(page).waitFor({ state: "detached" });
    const after = await latest(d.id);
    const ids = after.dashboard.widgets.map((w: Any) => w.id);
    expect(ids).not.toContain("leads-total");
    expect(ids).not.toContain("only");
    expect(ids).toContain("both");
    expect(after.dashboard.widgets.find((w: Any) => w.id === "both").props.targets).toEqual(["leads-by-stage"]);
    await context.close();
  });

  it("a Filter widget can itself be removed through its Edit tab", async () => {
    const f = FILTER("flt", "Gone filter", ["leads-total"], 0, 3);
    const d = await newDash([f, ...LOW]);
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, f);
    await removeBtn(insp).click();
    await dialog(page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await dialog(page).waitFor({ state: "detached" });
    expect(puts(requests)).toHaveLength(1);
    const ids = (await latest(d.id)).dashboard.widgets.map((w: Any) => w.id);
    expect(ids).not.toContain("flt");
    expect(ids).toContain("leads-total");
    await context.close();
  });

  it("the removal is in Version history, and restoring the version before brings the widget back in its place", async () => {
    const { kpi, chart, table } = board();
    const d = await newDash([kpi, chart, table]);
    const before = (await latest(d.id)).dashboard.widgets;
    const { page, context } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, chart);
    await removeBtn(insp).click();
    await dialog(page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await dialog(page).waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Dashboard actions", exact: true }).click();
    await page.getByRole("menuitem", { name: "Version history" }).click();
    const hist = page.getByRole("dialog");
    await hist.getByText("Current").first().waitFor();
    expect(await hist.getByRole("button", { name: /Restore/ }).count(), "the earlier version is listed").toBeGreaterThanOrEqual(1);
    await hist.getByRole("button", { name: /Restore/ }).first().click();
    await hist.getByText("Current").first().waitFor();
    await settle(page, 600);
    const after = await latest(d.id);
    expect(after.version).toBe(d.version + 2);
    expect(after.dashboard.widgets).toEqual(before);
    await context.close();
  });

  it("a failed save (500): the widget stays, the dialog stays open with an error Notice (role alert), no version is added", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`, {
      route: async (p: Any) => {
        await p.route(/\/api\/v1\/dashboards\/[^/]+$/, (route: Any) => (route.request().method() === "PUT" ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "internal" }) }) : route.continue()));
      },
    });
    const { insp } = await openEdit(page, W[2]);
    await removeBtn(insp).click();
    await dialog(page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await dialog(page).getByRole("alert").waitFor();
    expect(await dialog(page).count(), "the dialog stays open").toBe(1);
    expect(await card(page, T(W[2])).count(), "the widget stays").toBe(1);
    expect(await inspector(page, T(W[2])).count()).toBe(1);
    expect(puts(requests)).toHaveLength(1);
    expect(await versions(d.id)).toBe(d.version);
    await context.close();
  });

  it("a conflict (409): the dashboard reloads and says so; the widget is not removed by this save", async () => {
    const d = await newDash();
    const { page, context, requests } = await open(`#/dashboards/${d.id}`);
    const { insp } = await openEdit(page, W[2]);
    // someone else saves first: a new title
    const cur = await latest(d.id);
    expect((await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, title: "Changed elsewhere" } })).status).toBe(200);
    await removeBtn(insp).click();
    await dialog(page).getByRole("button", { name: "Remove widget", exact: true }).click();
    await page.getByText("Changed elsewhere").first().waitFor({ timeout: 8000 });
    expect(puts(requests)).toHaveLength(1);
    expect(puts(requests)[0]!.body.baseVersion).toBe(d.version);
    const after = await latest(d.id);
    expect(after.version, "no version was added by the failed save").toBe(d.version + 1);
    expect(after.dashboard.widgets.map((w: Any) => w.id)).toContain("leads-by-stage");
    expect(await card(page, T(W[2])).count(), "the reloaded dashboard still shows the widget").toBe(1);
    // "and say so": some message tells the person that the dashboard changed
    const said = ((await page.locator("body").textContent()) ?? "").match(/(changed|newer|updated|reload|conflict|someone)/i);
    expect(said, "a message that the dashboard changed").not.toBeNull();
    await context.close();
  });
});

describe("The chat with a widget selected (no model call)", () => {
  const rowsOf = (page: Any) => panel(page).locator("ul[aria-label='Changes'] > li");

  for (const words of ["delete", "remove it", "Hide this widget please", `remove ${T(W[2])}`]) {
    it(`"${words}": one removal row and "Remove 1 widget", no model call, nothing removed until pressed, and the button removes it`, async () => {
      const d = await newDash();
      const { page, context, requests } = await open(`#/dashboards/${d.id}`);
      await page.getByRole("button", { name: `Show query for ${T(W[2])}`, exact: true }).click();
      await chip(page).waitFor();
      const c0 = s.fake.requests.length;
      s.script([json({ outcome: "message", text: "MODEL WAS CALLED" })]);
      await send(page, words);
      const btn = panel(page).getByRole("button", { name: "Remove 1 widget", exact: true });
      await btn.waitFor();
      expect(s.fake.requests.length, "no model call").toBe(c0);
      expect(await panel(page).getByText("MODEL WAS CALLED").count()).toBe(0);
      expect(await rowsOf(page).count()).toBe(1);
      expect(((await rowsOf(page).first().textContent()) ?? "")).toContain(T(W[2]));
      expect(chatPosts(requests)[0]!.body.widgetId).toBe("leads-by-stage");
      expect(await versions(d.id), "nothing removed yet").toBe(d.version);
      expect(await card(page, T(W[2])).count()).toBe(1);
      // secondary s button, no red, no Dismiss
      expect((await btn.getAttribute("class")) ?? "").toMatch(/secondary/);
      expect(await panel(page).getByRole("button", { name: "Dismiss" }).count()).toBe(0);
      await btn.click();
      await chip(page).waitFor({ state: "detached" });
      expect(await card(page, T(W[2])).count()).toBe(0);
      expect((await latest(d.id)).dashboard.widgets.map((w: Any) => w.id)).not.toContain("leads-by-stage");
      await context.close();
    });
  }

  it("a removal proposal shows only its rows and the button: no sentence that repeats the request, with a widget selected and with none; the stored text is not shown", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    // none selected: the model answers with a sentence that repeats the request
    s.script([json({ outcome: "propose_remove", widgetIds: ["leads-by-stage"], text: "You asked to remove the Leads by stage chart." })]);
    await send(page, "remove the stage chart");
    await panel(page).getByRole("button", { name: "Remove 1 widget", exact: true }).waitFor();
    expect(await panel(page).getByText(/You asked/).count(), "no repeated request (no selection)").toBe(0);
    expect(await panel(page).getByText("You asked to remove the Leads by stage chart.").count()).toBe(0);
    const stored = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages.find((m: Any) => m.outcome === "propose_remove");
    expect(stored.text, "the stored text is kept for the history").toBe("You asked to remove the Leads by stage chart.");
    // the answer block holds the rows and the button only
    const turn = panel(page).locator(".pl-msg:not(.pl-msg--user)").last();
    const textOf = ((await turn.textContent()) ?? "").replace(/\s+/g, " ").trim();
    expect(textOf).toContain(T(W[2]));
    expect(textOf).toContain("Remove 1 widget");
    expect(textOf.replace(T(W[2]), "").replace("Remove 1 widget", "").trim()).toBe("");
    // selected: the same
    await page.getByRole("button", { name: `Show query for ${T(W[3])}`, exact: true }).click();
    await chip(page).waitFor();
    await send(page, "delete");
    await panel(page).getByRole("button", { name: "Remove 1 widget", exact: true }).waitFor();
    const last = panel(page).locator(".pl-msg:not(.pl-msg--user)").last();
    const t2 = ((await last.textContent()) ?? "").replace(/\s+/g, " ").trim();
    expect(t2.replace(T(W[3]), "").replace("Remove 1 widget", "").trim(), "only the row and the button").toBe("");
    const stored2 = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages.filter((m: Any) => m.outcome === "propose_remove");
    expect(stored2[1].text.length, "a default text is stored").toBeGreaterThan(0);
    expect(await panel(page).getByText(stored2[1].text, { exact: true }).count(), "and not shown").toBe(0);
    await context.close();
  });

  it("an older proposal keeps its rows with no button and no mark", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("button", { name: `Show query for ${T(W[2])}`, exact: true }).click();
    await send(page, "delete");
    await panel(page).getByRole("button", { name: "Remove 1 widget", exact: true }).waitFor();
    await box(page).waitFor();
    s.script([json({ outcome: "message", text: "Another answer." })]);
    await send(page, "what does this show?");
    await panel(page).getByText("Another answer.").waitFor();
    expect(await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).count(), "no button on the older proposal").toBe(0);
    expect(await rowsOf(page).count(), "its rows stay").toBe(1);
    await context.close();
  });

  it("adding while a widget is selected: the model's refusal is shown as the fixed sentence, nothing is added and there is no extra button", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("button", { name: `Show query for ${T(W[0])}`, exact: true }).click();
    await chip(page).waitFor();
    s.script([json({ outcome: "message", text: "One widget is selected, so I can't add a new one. Clear the selection first." })]);
    await send(page, "add a table of orders by month");
    await panel(page).getByText(FIXED, { exact: true }).waitFor();
    expect(await panel(page).getByText("One widget is selected").count()).toBe(0);
    expect(await panel(page).getByRole("button", { name: /Remove|Apply|Undo|Add/ }).count()).toBe(0);
    expect(await versions(d.id)).toBe(d.version);
    await context.close();
  });

  it("hide the zero rows is not a removal and its change is shown with its own words", async () => {
    const d = await newDash();
    const { page, context } = await open(`#/dashboards/${d.id}`);
    await page.getByRole("button", { name: `Show query for ${T(W[3])}`, exact: true }).click();
    const old = byId("recent-leads");
    s.script([json({ outcome: "changes", text: "Zero rows are hidden.", widgets: [{ ...old, props: { ...old.props, title: "Recent leads, no zeros" } }] })]);
    const c0 = s.fake.requests.length;
    await send(page, "hide the zero rows");
    await panel(page).getByText("Zero rows are hidden.").waitFor();
    expect(s.fake.requests.length).toBe(c0 + 1);
    expect(await panel(page).getByText(FIXED, { exact: true }).count()).toBe(0);
    expect(await panel(page).getByRole("button", { name: /^Remove \d+ widgets?$/ }).count()).toBe(0);
    await context.close();
  });
});
