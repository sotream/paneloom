import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of group 4 of openspec/changes/designer-review-5 (widget-shell "Peek", chat-panel "The conversation",
 * app-navigation "Empty pages", "Account menu" and "Relative time", source-screens "The empty Sources page"), written by the
 * tester from those delta specs only. The real backend serves the built app; the model is the harness's scripted fake (no billed
 * call). Skipped without a build or a browser. The time is moved with the browser's fixed clock.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let ready = false;
let sourceId = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-designer-review-5-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-designer-review-5-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

let n = 0;
const newDash = async (title = `Board ${++n}`) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title, widgets: D.widgets } });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const KPI = (id: string, title: string) => ({ id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row: 20, w: 3, h: 2 }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } });

async function open(hash: string, o: { width?: number; dark?: boolean; role?: string; empty?: ("sources" | "dashboards")[]; offsetMs?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: o.width ?? 1440, height: 900 }, colorScheme: o.dark ? "dark" : "light" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  if (o.offsetMs !== undefined) await page.clock.setFixedTime(new Date(Date.now() + o.offsetMs));
  if (o.role)
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: o.role };
      await route.fulfill({ response: res, json: body });
    });
  for (const what of o.empty ?? [])
    await page.route(new RegExp(`/api/v1/${what}(\\?.*)?$`), async (route: Any) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(what === "sources" ? { sources: [] } : { dashboards: [], next: null }) });
    });
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  await page.locator("main h1").first().waitFor();
  return { page, context };
}
const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
const box = (page: Any) => page.getByRole("textbox", { name: "Message to Ask AI" });
const widget = (page: Any, title: string) => page.getByRole("group", { name: title, exact: true });
const summaryRow = (page: Any, title: string) => panel(page).getByRole("list", { name: "Changes" }).getByRole("listitem").filter({ hasText: title });
const tokBg = (page: Any, v: string) =>
  page.evaluate((name: string) => {
    const d = document.createElement("div");
    d.style.backgroundColor = `var(${name})`;
    document.body.append(d);
    const c = getComputedStyle(d).backgroundColor;
    d.remove();
    return c;
  }, v);
const text = (loc: Any) => loc.textContent().then((t: string | null) => (t ?? "").replace(/\s+/g, " ").trim());
const tok = (page: Any, v: string) =>
  page.evaluate((name: string) => {
    const d = document.createElement("div");
    d.style.color = `var(${name})`;
    document.body.append(d);
    const c = getComputedStyle(d).color;
    d.remove();
    return c;
  }, v);
// the drawn border: the 1 px border plus a 1 px inset shadow is 2 px (spec: "2 px, drawn inside")
const edge = (loc: Any) =>
  loc.evaluate((el: HTMLElement) => {
    const cs = getComputedStyle(el);
    const inset = cs.boxShadow.split(/,(?![^(]*\))/).map((x) => x.trim()).filter((x) => x.includes("inset") && !x.startsWith("none"));
    const sh = inset.map((x) => ({ color: (x.match(/rgba?\([^)]*\)/) ?? [""])[0], spread: Number((x.match(/(-?[\d.]+)px/g) ?? []).map((p) => parseFloat(p))[3] ?? 0) })).find((x) => x.spread > 0);
    const r = el.getBoundingClientRect();
    return { width: parseFloat(cs.borderTopWidth) + (sh?.spread ?? 0), color: sh ? sh.color : cs.borderTopColor, w: Math.round(r.width), h: Math.round(r.height) };
  });
const answer = async (page: Any, reply: Any) => {
  s.script([json(reply)]);
  await box(page).fill("add one");
  await box(page).press("Enter");
  await summaryRow(page, "UI count").waitFor();
};
const CHANGE = { outcome: "changes", text: "Added a lead count.", widgets: [KPI("ui-count", "UI count")] }; // only what changed: an echoed widget counts as changed (canvas scroll and wash)
const settle = (page: Any, ms = 450) => page.waitForTimeout(ms);

describe("designer-review-5 group 4", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  describe("4.1 peek", () => {
    it("hover on a summary row: 2 px border-strong, no wash, same size, row fill surface-hover; leaving removes it; the row's action word is text-muted", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await answer(page, CHANGE);
      await page.waitForTimeout(3500); // the change's wash is over
      const w = widget(page, "UI count");
      await w.scrollIntoViewIfNeeded();
      const before = await edge(w);
      expect(before.width).toBe(1);
      const row = summaryRow(page, "UI count");
      expect(await text(row.locator(".pl-summary__action"))).toBe("added"); // ask-ai-panel-answers: lower case
      expect(await row.locator(".pl-summary__action").evaluate((e: HTMLElement) => getComputedStyle(e).color)).toBe(await tok(page, "--color-text-muted"));
      await row.hover();
      await settle(page);
      expect(await row.evaluate((e: HTMLElement) => getComputedStyle(e).backgroundColor)).toBe(await tokBg(page, "--color-surface-hover"));
      const on = await edge(w);
      expect(on.width).toBe(2);
      expect(on.color).toBe(await tok(page, "--color-border-default"));
      expect([on.w, on.h]).toEqual([before.w, before.h]);
      expect(await w.locator(".pl-shell__wash").count()).toBe(0);
      expect(await w.getAttribute("data-selected")).toBe("false");
      await page.mouse.move(700, 5);
      await settle(page);
      expect((await edge(w)).width).toBe(1);
      expect(await w.locator(".pl-shell__wash").count()).toBe(0);
      await context.close();
    });

    it("keyboard focus in a summary row peeks the widget, focus stays on the row, and leaving the row removes it", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await answer(page, CHANGE);
      await page.waitForTimeout(3500);
      const w = widget(page, "UI count");
      const row = summaryRow(page, "UI count");
      await row.getByRole("button").focus(); // ask-ai-panel-answers: an active row holds a button
      await settle(page);
      const on = await edge(w);
      expect([on.width, on.color]).toEqual([2, await tok(page, "--color-border-default")]);
      expect(await row.getByRole("button").evaluate((e: HTMLElement) => e === document.activeElement)).toBe(true);
      expect(await w.locator(".pl-shell__wash").count()).toBe(0);
      await box(page).focus();
      await settle(page);
      expect((await edge(w)).width).toBe(1);
      await context.close();
    });

    it("a selected widget keeps its text-default border while its row is hovered", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await answer(page, CHANGE);
      await page.waitForTimeout(3500);
      const w = widget(page, "UI count");
      await page.getByRole("button", { name: "Edit UI count", exact: true }).click();
      expect(await w.getAttribute("data-selected")).toBe("true");
      await page.mouse.move(700, 5);
      await settle(page);
      const sel = await edge(w);
      expect([sel.width, sel.color]).toEqual([2, await tok(page, "--color-text-default")]);
      await summaryRow(page, "UI count").hover();
      await settle(page);
      expect(await edge(w)).toEqual(sel);
      await context.close();
    });

    it("after a chat change the wash plays once (in, held, out), whether or not the row is hovered", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`);
      await page.evaluate(() => {
        const log: { t: number; has: boolean }[] = [];
        (window as Any).__wash = log;
        new MutationObserver(() => {
          const sec = document.querySelector("section[aria-label='UI count']");
          if (!sec) return;
          const has = !!sec.querySelector(".pl-shell__wash");
          if (!log.length || log[log.length - 1]!.has !== has) log.push({ t: performance.now(), has });
        }).observe(document.body, { subtree: true, childList: true, attributes: true });
      });
      await answer(page, CHANGE);
      await summaryRow(page, "UI count").hover(); // a hovered row must not hold or repeat the wash
      await page.waitForTimeout(4500);
      const log: { t: number; has: boolean }[] = await page.evaluate(() => (window as Any).__wash);
      const ons = log.filter((x) => x.has);
      expect(ons, JSON.stringify(log)).toHaveLength(1);
      const off = log.find((x, i) => !x.has && i > log.indexOf(ons[0]!));
      expect(off, "the wash ends").toBeTruthy();
      expect(off!.t - ons[0]!.t).toBeGreaterThanOrEqual(1200);
      expect(off!.t - ons[0]!.t).toBeLessThan(3500);
      await context.close();
    });
  });

  describe("4.2 the empty pages of a role", () => {
    const state = async (page: Any, heading: string) => {
      const h = page.getByRole("main").getByRole("heading", { name: heading, exact: true, level: 2 });
      await h.waitFor();
      return h;
    };
    // empty-state-illustrations: the state is the nearest ancestor of the heading that holds an illustration (an aria-hidden svg); no tile any more
    const tile = (h: Any) =>
      h.evaluate((el: HTMLElement) => {
        let st: HTMLElement | null = el;
        while (st && !st.querySelector("svg[aria-hidden='true']")) st = st.parentElement;
        const svgs = Array.from(st?.querySelectorAll("svg") ?? []);
        const ill = svgs.find((v) => v.getAttribute("aria-hidden") === "true" && v.getBoundingClientRect().width >= 200)?.getBoundingClientRect();
        const lucide = svgs.filter((v) => /lucide-(database|layout-grid)/.test(v.getAttribute("class") ?? "")).length;
        return { text: (st?.textContent ?? "").replace(/\s+/g, " ").trim(), lucide, ill: ill ? [Math.round(ill.width), Math.round(ill.height)] : null, buttons: st?.querySelectorAll("button, a").length ?? 0 };
      });
    const animated = (page: Any) =>
      page.getByRole("main").evaluate((m: HTMLElement) => ({ p: m.querySelectorAll("#paneloom-p").length, anim: Array.from(m.querySelectorAll("*")).filter((e) => getComputedStyle(e).animationName !== "none").length }));

    it("Dashboards: an editor with no source gets the illustration, No data yet and no button, no tile", async () => {
      const { page, context } = await open("#/dashboards", { role: "editor", empty: ["sources", "dashboards"] });
      const st = await state(page, "No data yet");
      const t = await tile(st);
      expect(t.text).toContain("Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here.");
      expect(t).toMatchObject({ lucide: 0, ill: [440, 240], buttons: 0 });
      await context.close();
    });

    it("Dashboards: a viewer gets the illustration, No dashboards yet and no button, no tile", async () => {
      const { page, context } = await open("#/dashboards", { role: "viewer", empty: ["dashboards"] });
      const st = await state(page, "No dashboards yet");
      const t = await tile(st);
      expect(t.text).toContain("Dashboards your team creates will appear here.");
      expect(t).toMatchObject({ lucide: 0, ill: [440, 240], buttons: 0 });
      await context.close();
    });

    it("Sources: a non-admin gets the illustration, No sources yet, no button and no animated P; an editor and a viewer alike", async () => {
      for (const role of ["editor", "viewer"]) {
        const { page, context } = await open("#/sources", { role, empty: ["sources"] });
        const st = await state(page, "No sources yet");
        const t = await tile(st);
        expect(t.text).toContain("Ask an admin to connect a database or upload a CSV file.");
        expect(t.text).not.toContain("Then you can");
        expect(t, role).toMatchObject({ lucide: 0, ill: [440, 240], buttons: 0 });
        expect(await page.getByRole("main").getByRole("button").count()).toBe(0);
        expect(await animated(page), role).toEqual({ p: 0, anim: 0 });
        expect(await page.getByRole("main").locator("svg").count(), "only the illustration").toBe(1);
        await context.close();
      }
    });

    it("the admin's pages: Add your data with Connect Postgres and Upload CSV, the illustration and no tile or animated P; Build your first dashboard with its illustration", async () => {
      const a = await open("#/sources", { empty: ["sources"] });
      await state(a.page, "Add your data");
      const main = a.page.getByRole("main");
      expect(await main.getByRole("button", { name: "Connect Postgres", exact: true }).count()).toBe(1);
      expect(await main.getByRole("button", { name: "Upload CSV", exact: true }).count()).toBe(1);
      expect(await main.locator("svg[class*=lucide-database]").count(), "no tile for the admin").toBe(0);
      expect(await animated(a.page)).toEqual({ p: 0, anim: 0 });
      await a.context.close();
      const d = await open("#/dashboards", { empty: ["dashboards"] });
      const st2 = await state(d.page, "Build your first dashboard");
      expect(await tile(st2)).toMatchObject({ lucide: 0, ill: [440, 240] });
      expect(await d.page.getByRole("main").getByRole("button", { name: "New dashboard" }).or(d.page.getByRole("main").getByRole("link", { name: "New dashboard" })).count()).toBeGreaterThan(0);
      await d.context.close();
      const n0 = await open("#/dashboards", { empty: ["sources", "dashboards"] });
      await state(n0.page, "Add your data");
      expect(await n0.page.getByRole("main").getByRole("button", { name: "Add your data" }).or(n0.page.getByRole("main").getByRole("link", { name: "Add your data" })).count()).toBe(1);
      await n0.context.close();
    });
  });

  describe("4.3 account control and relative time", () => {
    for (const dark of [false, true])
      for (const width of [1440, 320])
        it(`the account button is 28 px high with a 24 px circle on surface-sunken in text-muted (${dark ? "dark" : "light"}, ${width} px)`, async () => {
          const { page, context } = await open("#/dashboards", { dark, width });
          const btn = page.getByRole("button", { name: "Account menu", exact: true });
          if (!(await btn.isVisible())) await page.getByRole("button", { name: /^Menu(,|$)/ }).click(); // the narrow bar folds its links
          await btn.waitFor();
          expect(Math.round((await btn.boundingBox()).height)).toBe(28);
          const av = btn.locator("xpath=*[1]");
          const b = await av.boundingBox();
          expect([Math.round(b.width), Math.round(b.height)]).toEqual([24, 24]);
          const st = await av.evaluate((e: HTMLElement) => {
            const c = getComputedStyle(e);
            return { bg: c.backgroundColor, fg: c.color, r: parseFloat(c.borderTopLeftRadius), pct: c.borderTopLeftRadius.includes("%") };
          });
          expect(st.bg).toBe(await tok(page, "--color-surface-sunken").then(() => page.evaluate(() => { const d = document.createElement("div"); d.style.backgroundColor = "var(--color-surface-sunken)"; document.body.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; })));
          expect(st.fg).toBe(await tok(page, "--color-text-muted"));
          expect(st.pct || st.r >= 12).toBe(true);
          expect(Math.round((await btn.locator("svg").boundingBox()).width)).toBe(16);
          await context.close();
        });

    const AGO = (label: string) => new RegExp(`${label} (25|26) min ago`);
    it("cards and the dashboard header read by the rule: just now, min ago, days ago, a date, and the future", async () => {
      const updatedYear = new Date().getFullYear(); // read before the update, which may precede New Year
      const d = await newDash(`Rel ${++n}`);
      const meta = async (o: { offsetMs: number }, hash = "#/dashboards") => {
        const { page, context } = await open(hash, o);
        await page.waitForTimeout(600);
        // what is on screen only: a card's hidden description carries the full time, year included
        const t = (await page.getByRole("main").innerText()).replace(/\s+/g, " ").trim();
        await context.close();
        return t;
      };
      expect(await meta({ offsetMs: 0 })).toContain(`Rel ${n}`);
      const cardText = async (offsetMs: number) => {
        const t = await meta({ offsetMs });
        return /Updated [^·]*?(?=\s*(?:Rel |Board |$))/.exec(t)?.[0] ?? t;
      };
      expect(await meta({ offsetMs: 0 })).toMatch(/Updated just now/);
      expect(await meta({ offsetMs: -3 * 60_000 }), "the future").toMatch(/Updated just now/);
      expect(await meta({ offsetMs: 25 * 60_000 })).toMatch(AGO("Updated"));
      expect(await meta({ offsetMs: 3 * 86_400_000 })).toMatch(/Updated 3 days ago/);
      const old = await meta({ offsetMs: 40 * 86_400_000 });
      expect(old).toMatch(/Updated [1-9]\d? [A-Z][a-z]{2}( \d{4})?(?!\d)/);
      // one-date-format: the year only when it is not this year (the test's own dates decide)
      // the page's clock runs 40 days ahead of the update time
      const viewerNow = new Date(Date.now() + 40 * 86_400_000);
      expect(/Updated \d{1,2} [A-Z][a-z]{2} \d{4}(?!\d)/.test(old), old).toBe(viewerNow.getFullYear() !== updatedYear);
      expect(await meta({ offsetMs: 25 * 60_000 }, `#/dashboards/${d.id}`), "the header").toMatch(AGO("Updated"));
      expect(await meta({ offsetMs: 0 }, `#/dashboards/${d.id}`)).toMatch(/Updated just now/);
      void cardText;
      for (const o of [0, 25 * 60_000, 3 * 86_400_000]) {
        const t = await meta({ offsetMs: o });
        expect(t).not.toMatch(/Updated now\b|\b\d+ d ago/);
      }
    });

    it("a source card reads Uploaded and Connected by the rule", async () => {
      const up = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent("Rel shop")}&currency=UAH`, undefined, { raw: "id,a\n1,2\n", headers: { "content-type": "text/csv", "x-paneloom-filename": "rel_shop.csv" } });
      expect(up.status).toBe(201);
      const now = await open("#/sources", { offsetMs: 0 });
      await now.page.waitForTimeout(600);
      const t0 = await text(now.page.getByRole("main"));
      expect(t0).toMatch(/Uploaded just now/);
      expect(t0).toMatch(/Connected (just now|\d+ min ago)/);
      await now.context.close();
      const later = await open("#/sources", { offsetMs: 25 * 60_000 });
      await later.page.waitForTimeout(600);
      const t1 = await text(later.page.getByRole("main"));
      expect(t1).toMatch(AGO("Uploaded"));
      expect(t1).toMatch(/Connected (\d+ min|\d+ h) ago/);
      await later.context.close();
    });

    it("a History entry and the Version history dialog read by the rule", async () => {
      const d = await newDash();
      const { page, context } = await open(`#/dashboards/${d.id}`, { offsetMs: 25 * 60_000 });
      await page.getByRole("button", { name: "Dashboard actions" }).click();
      await page.getByRole("menuitem", { name: /history/i }).click();
      const dlg = page.getByRole("dialog", { name: "Version history" });
      await dlg.getByText("Loading").waitFor({ state: "detached", timeout: 15_000 }).catch(() => undefined);
      await page.waitForTimeout(500);
      const dt = await text(dlg);
      // version-history-list: day groups and clock times (HH:mm) in the meta, never relative times
      // the browser runs 25 min ahead, so within 25 min before its midnight the new version belongs to Yesterday
      const { versions } = (await s.api("GET", `/api/v1/dashboards/${d.id}/versions`)).body;
      const createdAt = versions[0].createdAt as string;
      const today = await page.evaluate((iso: string) => new Date(iso).toDateString() === new Date().toDateString(), createdAt);
      expect(dt, dt).toContain(today ? "Today" : "Yesterday");
      expect(dt, dt).not.toContain(today ? "Yesterday" : "Today");
      expect(dt, dt).toMatch(/([01]\d|2[0-3]):[0-5]\d/);
      expect(dt).not.toMatch(/just now|\d+ (min|h|d) ago|\d+ days ago|\bnow\b/);
      await dlg.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByRole("button", { name: "Edit Leads", exact: true }).click();
      await page.getByRole("button", { name: "Pin Title" }).click();
      const hist = page.getByRole("region", { name: "History" });
      await hist.getByText('Pinned "Title"').waitFor();
      const ht = await text(hist);
      expect(ht, ht).toMatch(/You · (just now|\d+ min ago)/);
      await context.close();
    });
  });
});
