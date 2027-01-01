import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of openspec/changes/replace-file-clarity (#883): the result Notice, the broken widget, the link to a widget, the card
 * marker, "a yes/no value", and that no hidden column name shows in the UI. Written from the spec, the issue and docs/api.md; the built frontend is
 * served by the real backend. Skipped (and says so) with no build or no browser (`A11Y_BROWSER`). The replaced CSV is Paneloom's own store.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let ready = false;
let viewerToken = "";

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-replace-file-clarity-ui: skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-replace-file-clarity-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const t = await s.api("POST", "/api/v1/tokens", { name: "pt-clarity-ui-viewer", role: "viewer", expiresInDays: 1 });
  viewerToken = t.body.token;
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const CSV = { "content-type": "text/csv" };
let n = 0;
const uniq = (b: string) => `${b}_${++n}`;
const BASE = "id,region,amount,delivery_days\n1,north,10,3\n2,south,20,4\n";
const upload = async (name: string, body = BASE) => {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: CSV });
  expect(r.status).toBe(201);
  return r.body as Any;
};
let row = 0;
const widget = (src: Any, id: string, title: string, o: Record<string, unknown>, component = "KpiCard") => ({
  id, component, props: { title }, confidence: 0.9, layout: { col: 0, row: (row += 4), w: component === "KpiCard" ? 3 : 6, h: component === "KpiCard" ? 2 : 4 },
  query: { source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o },
});
const SUM = (field: string) => ({ measures: [{ agg: "sum", field, alias: "t" }], limit: 1 });
const COUNT = { measures: [{ agg: "count", alias: "n" }], limit: 1 };
const dash = async (src: Any, title: string, widgets: Any[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title, widgets: widgets.map((w, i) => ({ ...w, layout: { ...w.layout, row: i * 4 } })) } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body as Any;
};
const replaceApi = async (src: Any, body: string, affected: number) => {
  const r = await s.api("PUT", `/api/v1/sources/${src.id}/csv?affected=${affected}`, undefined, { raw: body, headers: CSV });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
  return r.body as Any;
};
async function openPage(hash: string, opts: { width?: number; height?: number; token?: string } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1280, height: opts.height ?? 900 } });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, opts.token ?? TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/${hash}`);
  return { page, context };
}
const file = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const step2Name = (name: string) => `Replace the file of “${name}”?`;
async function toStep2(page: Any, name: string, f: Any) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menu", { name: `Actions for ${name}` }).getByRole("menuitem", { name: "Replace file" }).click();
  const d1 = page.getByRole("dialog", { name: `Replace the file of “${name}”`, exact: true });
  await d1.waitFor();
  await d1.locator("input[type=file]").setInputFiles(f);
  const d2 = page.getByRole("alertdialog", { name: step2Name(name), exact: true });
  await d2.waitFor();
  return d2;
}
const sources = async (opts: Parameters<typeof openPage>[1] = {}) => {
  const o = await openPage("#/sources", opts);
  await o.page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
  return o;
};
const flat = (t: string | null) => (t ?? "").replace(/\s+/g, " ");
const resultNotice = (page: Any, hasText: string | RegExp) => page.getByRole("status").filter({ hasText });
const hash = async (page: Any) => new URL(page.url()).hash;

describe("replace-file-clarity in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  it("step 2 is 480 px wide, keeps its order of parts, and writes a boolean as 'a yes/no value' in the reason", async () => {
    const name = uniq("yesno");
    const src = await upload(name, "id,amount\n1,10\n2,20\n");
    await dash(src, "Shop sales", [widget(src, "w1", "Revenue", SUM("amount"))]);
    const { page, context } = await sources();
    const d2 = await toStep2(page, name, file("flags.csv", "id,amount\n1,true\n2,false\n"));
    const text = flat(await d2.textContent());
    expect(text).toContain("“amount” is a yes/no value in the new file, it was a number");
    expect(text).not.toMatch(/boolean/i);
    await page.waitForTimeout(500); // the opening animation
    const widths = await d2.evaluate((el: HTMLElement) => { const o: number[] = []; for (let e: HTMLElement | null = el; e && o.length < 4; e = e.parentElement) o.push(Math.round(e.getBoundingClientRect().width)); return o; });
    const cs = await d2.evaluate((el: HTMLElement) => { const c = getComputedStyle(el); return `${c.width} ${c.boxSizing} pad ${c.paddingLeft}/${c.paddingRight} border ${c.borderLeftWidth} max ${c.maxWidth}`; });
    expect(widths[0], `the confirm dialog is 480 px wide (${widths}; ${cs})`).toBe(480);
    // order: file line, the warning Notice with the list, the deletion line, then the footer
    const iFile = text.indexOf("flags.csv"), iWarn = text.indexOf("1 widget will stop working"), iDel = text.indexOf("The current data will be deleted.");
    expect(iFile).toBeGreaterThan(-1);
    expect(iWarn).toBeGreaterThan(iFile);
    expect(iDel).toBeGreaterThan(iWarn);
    expect(text.indexOf("Choose another file")).toBeGreaterThan(iDel);
    // Escape closes the confirm and returns focus to the menu button
    await page.keyboard.press("Escape");
    await d2.waitFor({ state: "detached" });
    expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe(`Actions for ${name}`);
    await context.close();
  });

  describe("the result Notice", () => {
    it("success: role=status, the exact text, no close button, no file or column name, gone when the person leaves Sources", async () => {
      const name = uniq("ok_notice");
      await upload(name, "id,secret_col\n1,5\n");
      const { page, context } = await sources();
      const d2 = await toStep2(page, name, file("private_name_q4.csv", "id,secret_col\n1,5\n2,6\n3,7\n"));
      await d2.getByRole("button", { name: "Replace file", exact: true }).click();
      const notice = resultNotice(page, `Replaced the file of ${name}. 3 rows, 2 columns.`);
      await notice.waitFor();
      expect(await notice.getByRole("button").count()).toBe(0); // no close button
      expect(flat(await notice.textContent())).not.toMatch(/private_name_q4|secret_col/);
      expect(Math.round((await notice.boundingBox()).width)).toBeLessThanOrEqual(720);
      await page.evaluate(() => { location.hash = "#/dashboards"; });
      await page.getByRole("heading", { name: "Dashboards", level: 1 }).waitFor();
      await page.evaluate(() => { location.hash = "#/sources"; });
      await page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
      await page.getByText(name).first().waitFor();
      expect(await resultNotice(page, "Replaced the file of").count()).toBe(0);
      await context.close();
    });

    it("warning: title, text, one line per dashboard with a link ?widget=<first broken widget>, no close button, stays after a visit to a dashboard, gone after a reload", async () => {
      const name = uniq("warn_notice");
      const src = await upload(name);
      const shop = await dash(src, "Shop sales", [widget(src, "ok1", "Rows", COUNT), widget(src, "r1", "Revenue", SUM("delivery_days")), widget(src, "r2", "Revenue by category", SUM("delivery_days"))]);
      const dlv = await dash(src, "Delivery time", [widget(src, "d1", "Average days", SUM("delivery_days"))]);
      const { page, context } = await sources();
      const d2 = await toStep2(page, name, file("a.csv", "id,region,amount\n1,n,1\n"));
      await d2.getByRole("button", { name: "Replace file anyway" }).click();
      const notice = resultNotice(page, "File replaced. 3 widgets stopped working");
      await notice.waitFor();
      const text = flat(await notice.textContent());
      expect(text).toContain("Open a dashboard to fix them:");
      expect(text).toContain("Shop sales: Revenue, Revenue by category");
      expect(text).toContain("Delivery time: Average days");
      expect(text).not.toMatch(/delivery_days|a\.csv/);
      expect(await notice.getByRole("button").count()).toBe(0);
      const link = (title: string) => notice.getByRole("link", { name: title, exact: true });
      expect(await link("Shop sales").getAttribute("href")).toBe(`#/dashboards/${shop.id}?widget=r1`);
      expect(await link("Delivery time").getAttribute("href")).toBe(`#/dashboards/${dlv.id}?widget=d1`);
      // follow a link, come back with Back, then by the Sources link: still shown
      await link("Shop sales").click();
      await page.getByText("This column is missing").first().waitFor();
      await page.goBack();
      await page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
      await resultNotice(page, "File replaced. 3 widgets stopped working").waitFor();
      await page.evaluate(() => { location.hash = "#/dashboards"; });
      await page.getByRole("heading", { name: "Dashboards", level: 1 }).waitFor();
      await page.getByRole("link", { name: "Sources", exact: true }).first().click();
      await resultNotice(page, "File replaced. 3 widgets stopped working").waitFor();
      await page.reload();
      await page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
      await page.getByText(name).first().waitFor();
      expect(await resultNotice(page, "File replaced").count()).toBe(0);
      await context.close();
    });

    it("warning: 1 widget reads '1 widget stopped working'; the lines scroll past 240 px; the next result replaces it", async () => {
      const name = uniq("many_notice");
      const src = await upload(name);
      for (let i = 1; i <= 14; i++) await dash(src, `Board number ${i}`, [widget(src, "w", `Days ${i}`, SUM("delivery_days"))]);
      const other = uniq("other_notice");
      await upload(other);
      const { page, context } = await sources();
      let d2 = await toStep2(page, name, file("a.csv", "id,region,amount\n1,n,1\n"));
      await d2.getByRole("button", { name: "Replace file anyway" }).click();
      const notice = resultNotice(page, "File replaced. 14 widgets stopped working");
      await notice.waitFor();
      const scroller = await notice.evaluate((el: HTMLElement) => {
        const all = [el, ...el.querySelectorAll<HTMLElement>("*")];
        const sc = all.find((e) => e.scrollHeight > e.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(e).overflowY));
        return sc ? { client: sc.clientHeight, scroll: sc.scrollHeight } : null;
      });
      expect(scroller, "a scrolling area inside the Notice").not.toBeNull();
      expect(scroller!.client).toBeLessThanOrEqual(240);
      expect(scroller!.scroll).toBeGreaterThan(240);
      // the next result replaces it
      d2 = await toStep2(page, other, file("a.csv", "id,region,amount,delivery_days\n1,n,1,1\n"));
      await d2.getByRole("button", { name: "Replace file", exact: true }).click();
      await resultNotice(page, `Replaced the file of ${other}.`).waitFor();
      expect(await resultNotice(page, "File replaced").count()).toBe(0);
      await context.close();
    });

    it("warning with 1 widget: '1 widget stopped working'; at 360 px the Notice has no horizontal scroll", async () => {
      const name = uniq("one_notice");
      const src = await upload(name);
      await dash(src, "Only board", [widget(src, "w", "Days", SUM("delivery_days"))]);
      const { page, context } = await sources({ width: 360 });
      const d2 = await toStep2(page, name, file("a.csv", "id,region,amount\n1,n,1\n"));
      await d2.getByRole("button", { name: "Replace file anyway" }).click();
      const notice = resultNotice(page, "File replaced. 1 widget stopped working");
      await notice.waitFor();
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      expect(m.sw).toBeLessThanOrEqual(m.iw);
      const nb = await notice.boundingBox();
      const add = await page.getByRole("button", { name: /Add source/ }).first().boundingBox();
      expect(nb.y + nb.height).toBeLessThanOrEqual(add.y + 1); // below 640 px: on its own line above the toolbar row
      expect(nb.x + nb.width).toBeLessThanOrEqual(360);
      await context.close();
    });
  });

  describe("the broken widget and the link to it", () => {
    async function broken() {
      const src = await upload(uniq("bw"));
      const fill = Array.from({ length: 6 }, (_, i) => widget(src, `f${i}`, `Filler ${i}`, COUNT));
      const d = await dash(src, "Shop sales", [...fill, widget(src, "miss", "Days sum", SUM("delivery_days")), widget(src, "chg", "Amount sum", SUM("amount"))]);
      await replaceApi(src, "id,region,amount\n1,n,n/a\n2,s,x\n", 2);
      return { src, d };
    }

    it("missing and changed: the title, the text, 'Ask AI to fix' and no Retry or code; other widgets show data; a viewer has no action", async () => {
      const { d } = await broken();
      const { page, context } = await openPage(`#/dashboards/${d.id}`);
      const miss = page.locator("[data-widget-id=miss]");
      await miss.getByText("This column is missing").waitFor();
      expect(flat(await miss.textContent())).toContain("The source has no “delivery_days” column.");
      expect(await miss.getByRole("button", { name: "Ask AI to fix" }).count()).toBe(1);
      const chg = page.locator("[data-widget-id=chg]");
      await chg.getByText("This column changed").waitFor();
      expect(flat(await chg.textContent())).toContain("“amount” is now text, not a number.");
      for (const w of [miss, chg]) {
        const t = flat(await w.textContent());
        expect(t).not.toContain("E_QUERY_REJECTED");
        expect(t).not.toContain("This query can't be run on the source as it is");
        expect(await w.getByRole("button", { name: "Retry" }).count()).toBe(0);
      }
      expect(flat(await page.locator("[data-widget-id=f0]").textContent())).toContain("Filler 02");
      // Ask AI to fix selects the widget (and opens Ask AI, not the inspector)
      await miss.getByRole("button", { name: "Ask AI to fix" }).click();
      await page.waitForFunction(() => document.querySelector("[data-widget-id=miss] [data-selected=true], [data-widget-id=miss][data-selected=true]") !== null);
      await context.close();
      // a viewer (a real viewer token): the title and the text, no button
      const v = await openPage(`#/dashboards/${d.id}`, { token: viewerToken });
      const vm = v.page.locator("[data-widget-id=miss]");
      await vm.getByText("This column is missing").waitFor();
      expect(flat(await vm.textContent())).toContain("The source has no “delivery_days” column.");
      for (const b of ["Ask AI to fix", "Edit widget", "Retry"]) expect(await vm.getByRole("button", { name: b }).count(), b).toBe(0);
      expect(flat(await vm.textContent())).not.toContain("E_QUERY_REJECTED");
      await v.context.close();
    });

    it("a boolean column is 'a yes/no value' in the widget's text too", async () => {
      const src = await upload(uniq("bwbool"), "id,amount\n1,10\n");
      const d = await dash(src, "Bool", [widget(src, "w", "Amount sum", SUM("amount"))]);
      await replaceApi(src, "id,amount\n1,true\n2,false\n", 1);
      const { page, context } = await openPage(`#/dashboards/${d.id}`);
      const w = page.locator("[data-widget-id=w]");
      await w.getByText("This column changed").waitFor();
      const t = flat(await w.textContent());
      expect(t).toContain("“amount” is now a yes/no value, not a number.");
      expect(t).not.toMatch(/boolean/i);
      await context.close();
    });

    it("another rejection keeps the general sentence, its code and Retry (a column hidden since the save)", async () => {
      const src = await upload(uniq("bwother"));
      const wd = widget(src, "w", "Amount sum", SUM("amount"));
      wd.layout.h = 3; // 2 rows or fewer show no code line (ask-ai-to-fix)
      wd.layout.w = 12; // a row that does not add up to 12 is drawn at the default height (layout-rules)
      const d = await dash(src, "Other", [wd]);
      const cur = (await s.api("GET", "/api/v1/settings")).body;
      await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns: ["amount"] });
      try {
        const { page, context } = await openPage(`#/dashboards/${d.id}`);
        const w = page.locator("[data-widget-id=w]");
        await w.getByText(/This query can't be run on the source as it is/).waitFor();
        const t = flat(await w.textContent());
        expect(t).toContain("E_QUERY_REJECTED");
        expect(await w.getByRole("button", { name: "Retry" }).count()).toBe(1);
        expect(t).not.toContain("This column is missing");
        await context.close();
      } finally {
        await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns: [] });
      }
    });

    it("the link scrolls to the widget and peeks it for about 1 s, selects nothing, and drops ?widget from the address", async () => {
      const { d } = await broken();
      const { page, context } = await openPage(`#/dashboards/${d.id}?widget=chg`, { height: 420 });
      const w = page.locator("[data-widget-id=chg]");
      await w.getByText("This column changed").waitFor();
      await page.waitForFunction(() => document.querySelector("[data-widget-id=chg] .pl-shell--peek") !== null, undefined, { timeout: 3000 });
      await page.waitForTimeout(300);
      const box = await w.boundingBox();
      const sc = await page.evaluate(() => ({ win: scrollY, main: document.querySelector("main")?.scrollTop, all: [...document.querySelectorAll("*")].filter((e) => e.scrollTop > 0).map((e) => e.tagName + "." + e.className + ":" + e.scrollTop) }));
      expect(box.y, `scrolled into the window ${JSON.stringify(sc)}`).toBeGreaterThanOrEqual(-1);
      // a chart row is 336 px (layout-rules "Row rules") and the scroll is smooth: give it time to finish
      await expect.poll(async () => { const b = await w.boundingBox(); return b.y + b.height; }, { timeout: 700, message: `in the window ${JSON.stringify(sc)}` }).toBeLessThanOrEqual(420 + 1);
            expect(await w.locator("[data-selected]").first().getAttribute("data-selected")).toBe("false");
      expect(await hash(page)).toBe(`#/dashboards/${d.id}`);
      await page.waitForFunction(() => document.querySelector("[data-widget-id=chg] .pl-shell--peek") === null, undefined, { timeout: 3000 });
      await context.close();
    });

    it("a widget that is gone: the dashboard opens at its top, no peek, no error", async () => {
      const { d } = await broken();
      const { page, context } = await openPage(`#/dashboards/${d.id}?widget=nope`, { height: 420 });
      await page.getByText("This column changed").first().waitFor();
      await page.waitForTimeout(400);
      expect(await page.locator(".pl-shell--peek").count()).toBe(0);
      const top = await page.locator("[data-widget-id=f0]").boundingBox();
      expect(top.y, "the first widget is where an ordinary open puts it").toBeLessThan(300);
      expect(await page.getByText("Page not found").count()).toBe(0);
      await context.close();
    });
  });

  it("sign-out clears the warning Notice: the next person on the tab does not see the dashboard or widget titles", async () => {
    const name = uniq("signout");
    const src = await upload(name);
    await dash(src, "Private board title", [widget(src, "w", "Private widget title", SUM("delivery_days"))]);
    const { page, context } = await sources();
    const d2 = await toStep2(page, name, file("a.csv", "id,region,amount\n1,n,1\n"));
    await d2.getByRole("button", { name: "Replace file anyway" }).click();
    await resultNotice(page, "File replaced. 1 widget stopped working").waitFor();
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.getByRole("heading", { name: "Sign in", level: 1 }).waitFor();
    await page.getByLabel("Access token").fill(viewerToken);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("heading", { level: 1 }).filter({ hasNotText: "Sign in" }).first().waitFor();
    await page.evaluate(() => { location.hash = "#/sources"; });
    await page.waitForTimeout(800);
    const body = await page.locator("body").innerText();
    expect(body).not.toContain("Private board title");
    expect(body).not.toContain("Private widget title");
    expect(body).not.toContain("File replaced");
    await context.close();
  });

  describe("the card marker", () => {
    it("'2 of 3 need editing' / '1 widget needs editing' for an editor; none for a viewer or when nothing is broken; it goes when fixed", async () => {
      const src = await upload(uniq("marker"));
      const two = await dash(src, "Two broken", [widget(src, "a", "A", SUM("delivery_days")), widget(src, "b", "B", SUM("delivery_days")), widget(src, "c", "C", COUNT)]);
      const one = await dash(src, "One broken", [widget(src, "a", "A", SUM("delivery_days"))]);
      const fine = await dash(src, "Fine", [widget(src, "a", "A", COUNT)]);
      await replaceApi(src, "id,region,amount\n1,n,1\n", 3);
      const card = (page: Any, title: string) => page.locator("li, article").filter({ hasText: title }).filter({ has: page.getByRole("link") }).last();
      const { page, context } = await openPage("#/dashboards");
      await page.getByText("Two broken").first().waitFor();
      expect(flat(await card(page, "Two broken").textContent())).toContain("2 of 3 need editing");
      expect(flat(await card(page, "One broken").textContent())).toContain("1 widget needs editing");
      expect(flat(await card(page, "Fine").textContent())).not.toContain("need");
      // it is text, not a button: the card stays one link
      expect(await card(page, "Two broken").getByRole("link").first().getAttribute("href")).toBe(`#/dashboards/${two.id}`);
      await context.close();
      const v = await openPage("#/dashboards", { token: viewerToken });
      await v.page.getByText("Two broken").first().waitFor();
      expect(flat(await v.page.locator("body").textContent())).not.toMatch(/need(s)? editing/);
      await v.context.close();
      // fixed: the marker goes
      const cur = (await s.api("GET", `/api/v1/dashboards/${one.id}`)).body;
      const saved = await s.api("PUT", `/api/v1/dashboards/${one.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: [{ ...widget(src, "a", "A", COUNT), layout: { col: 0, row: 0, w: 3, h: 2 } }] } });
      expect(saved.status).toBe(200);
      const again = await openPage("#/dashboards");
      await again.page.getByText("Two broken").first().waitFor();
      expect(flat(await card(again.page, "One broken").textContent())).not.toContain("need");
      expect(flat(await card(again.page, "Two broken").textContent())).toContain("2 of 3 need editing");
      await again.context.close();
      void fine;
    });
  });

  describe("a hidden column is never named in the UI", () => {
    const HID = "zz_hidden_col";
    const setHidden = async (cols: string[]) => {
      const cur = (await s.api("GET", "/api/v1/settings")).body;
      expect((await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns: cols })).status).toBe(200);
    };
    afterAll(async () => {
      if (ready) await setHidden([]);
    });

    it("after a file that drops it, the dashboard names it for no role (admin and viewer)", async () => {
      await setHidden([]);
      const name = uniq("hiddenui");
      const src = await upload(name, `id,amount,${HID}\n1,10,5\n`);
      const d = await dash(src, "Hidden board", [widget(src, "w", "Uses hidden", SUM(HID)), widget(src, "v", "Visible", SUM("amount"))]);
      await setHidden([HID]);
      const { page, context } = await sources();
      const d2 = await toStep2(page, name, file("a.csv", "id,amount\n1,10\n"));
      // the confirm dialog and the result Notice are admin-only and may name it (admins manage the hidden list)
      await d2.getByRole("button", { name: "Replace file anyway" }).click();
      const notice = resultNotice(page, "File replaced");
      await notice.waitFor();
      await context.close();
      for (const [who, token] of [["admin", TOKEN], ["viewer", viewerToken]] as const) {
        const p = await openPage(`#/dashboards/${d.id}`, { token });
        await p.page.getByText("Visible").first().waitFor();
        await p.page.waitForTimeout(800);
        expect(await p.page.locator("body").innerText(), `${who} dashboard`).not.toContain(HID);
        await p.context.close();
      }
    });
  });

  describe("the source page (designer-answers-1280)", () => {
    const sourcePage = async (id: string, token?: string) => {
      const o = await openPage(`#/sources/${id}`, { token });
      await o.page.getByRole("heading", { level: 1 }).waitFor();
      await o.page.waitForLoadState("networkidle");
      return o;
    };

    it("Replace file from the ⋯: the page stays, the success Notice shows, the meta and the card say Updated", async () => {
      const name = uniq("page_replace");
      const src = await upload(name);
      expect(src.replacedAt).toBeUndefined();
      const { page, context } = await sourcePage(src.id);
      await page.getByText(/Uploaded just now/).waitFor();
      const address = await hash(page);
      await page.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Replace file" }).click();
      const d1 = page.getByRole("dialog", { name: `Replace the file of “${name}”`, exact: true });
      await d1.locator("input[type=file]").setInputFiles(file("new.csv", `${BASE}3,west,30,5\n`));
      const d2 = page.getByRole("alertdialog", { name: step2Name(name), exact: true });
      await d2.getByRole("button", { name: "Replace file", exact: true }).click();
      await resultNotice(page, `Replaced the file of ${name}. 3 rows, 4 columns.`).waitFor();
      await page.getByText(/Updated just now/).waitFor();
      expect(await page.getByText(/Uploaded/).count()).toBe(0);
      expect(await hash(page)).toBe(address);
      await page.evaluate(() => { location.hash = "#/sources"; });
      await page.locator("main .pl-scard").filter({ has: page.getByRole("link", { name: new RegExp(name) }) }).getByText(/^Updated just now/).waitFor();
      const listed = (await s.api("GET", "/api/v1/sources")).body.sources.find((x: Any) => x.id === src.id);
      expect(listed.replacedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
      expect(listed.createdAt).toBe(src.createdAt);
      await context.close();
    });

    it("a viewer has no ⋯; an admin's Delete source goes to Sources", async () => {
      const name = uniq("page_delete");
      const src = await upload(name);
      const v = await sourcePage(src.id, viewerToken);
      expect(await v.page.getByRole("button", { name: `Actions for ${name}` }).count()).toBe(0);
      await v.context.close();
      const { page, context } = await sourcePage(src.id);
      await page.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Delete source" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: /^Delete/ }).click();
      await page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
      expect(await hash(page)).toBe("#/sources");
      await context.close();
    });

    it("a file that is not a CSV: the error is inside the drop zone only, once, with Choose another file", async () => {
      const name = uniq("page_bad");
      const src = await upload(name);
      const { page, context } = await sourcePage(src.id);
      await page.getByRole("button", { name: `Actions for ${name}` }).click();
      await page.getByRole("menuitem", { name: "Replace file" }).click();
      const d1 = page.getByRole("dialog", { name: `Replace the file of “${name}”`, exact: true });
      await d1.locator("input[type=file]").setInputFiles({ name: "report.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
      await d1.getByText("Couldn’t read this file").waitFor();
      await d1.getByRole("button", { name: "Choose another file" }).waitFor();
      expect(await d1.getByRole("alert").count()).toBe(1);
      expect((await d1.innerText()).split("That is not a CSV or TSV file").length - 1, "the reason is nowhere else").toBe(1);
      await context.close();
    });
  });
});
