import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of the "Replace file" flow, written by the tester from openspec/changes/replace-csv-source and replace-file-clarity (#883)
 * (source-screens "Replace the file of a CSV source", source-delete-cascade "Source row menu", form-components). The built app
 * (packages/frontend/dist) is served by the real backend; Chromium comes from `A11Y_BROWSER` or Playwright's own cache. When no
 * browser or no build is there (the CI integration job has neither) the suite is skipped, and says so.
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

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-replace-csv-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    AxeBuilder = (await import(sb("@axe-core/playwright/dist/index.mjs"))).default;
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-replace-csv-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const CSV = { "content-type": "text/csv" };
let n = 0;
const uniq = (base: string) => `${base}_${++n}`;
const uploadSrc = async (name: string, body = "id,region,amount,status\n1,north,10,1\n2,south,20,2\n") => {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: CSV });
  expect(r.status).toBe(201);
  return r.body;
};
let row = 0;
const kpi = (src: Any, id: string, title: string, measure: Any) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row: (row += 3), w: 3, h: 2 },
  query: { source: src.key, table: src.dataset.table, measures: [measure], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
const SUM = { agg: "sum", field: "amount", alias: "total" };
const SUM_STATUS = { agg: "sum", field: "status", alias: "st" };
const COUNT = { agg: "count", alias: "n" };
const dash = async (src: Any, title: string, widgets: Any[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(201);
  return r.body;
};

type Req = { method: string; url: string; headers: Record<string, string> };
async function openPage(opts: { dark?: boolean; width?: number } = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width ?? 1280, height: 900 }, colorScheme: opts.dark ? "dark" : "light" });
  const page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  const requests: Req[] = [];
  page.on("request", (r: Any) => {
    if (r.url().includes("/csv")) requests.push({ method: r.method(), url: r.url(), headers: r.headers() });
  });
  await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
  await page.getByRole("heading", { name: "Sources", level: 1 }).waitFor();
  return { page, context, requests, puts: () => requests.filter((r) => r.method === "PUT"), previews: () => requests.filter((r) => r.url.endsWith("/csv/preview")) };
}
const file = (name: string, text: string, mimeType = "text/csv") => ({ name, mimeType, buffer: Buffer.from(text) });
const step1Name = (name: string) => `Replace the file of “${name}”`;
const step2Name = (name: string) => `Replace the file of “${name}”?`;
const focused = (page: Any) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement | null;
  return el ? (el.getAttribute("aria-label") ?? el.textContent ?? "").trim() : "";
});
async function openStep1(page: Any, name: string) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menu", { name: `Actions for ${name}` }).getByRole("menuitem", { name: "Replace file" }).click();
  const d = page.getByRole("dialog", { name: step1Name(name), exact: true });
  await d.waitFor();
  return d;
}
async function toStep2(page: Any, name: string, f: Any) {
  const d1 = await openStep1(page, name);
  await d1.locator("input[type=file]").setInputFiles(f);
  const d2 = page.getByRole("alertdialog", { name: step2Name(name), exact: true });
  await d2.waitFor();
  return d2;
}

describe("Replace file in the browser", () => {
  beforeEach((ctx) => {
    if (!ready) ctx.skip();
  });

  // review-fixes-1 ("View data" is the card's link only, not repeated in the menu) supersedes the replace-csv-source list; app-shell adds Currency
  it("the menu of a CSV source has Currency, Replace file, a divider, Delete source; a PostgreSQL source has no Replace file", async () => {
    const name = uniq("menu_csv");
    await uploadSrc(name);
    const pgr = await s.api("POST", "/api/v1/sources", { name: "Pg menu", key: "pg_menu", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(pgr.status).toBe(201);
    const { page, context } = await openPage();
    const items = async (who: string) => {
      await page.getByRole("button", { name: `Actions for ${who}` }).click();
      const menu = page.getByRole("menu");
      const out = await menu.locator(":scope > *").evaluateAll((els: Element[]) => els.map((e) => (e.getAttribute("role") === "separator" || e.tagName === "HR" ? "---" : (e.textContent ?? "").trim())));
      await page.keyboard.press("Escape");
      await page.getByRole("menu").waitFor({ state: "detached" });
      return out.filter(Boolean);
    };
    expect(await items(name)).toEqual(["Rename", "Currency…", "Replace file", "Activity", "---", "Delete source"]);
    expect(await items("Pg menu")).toEqual(["Rename", "Currency…", "Activity", "---", "Delete source"]);
    await context.close();
  });

  it("step 1: title, the paragraph, the zone, the hint, Cancel and a disabled Replace file, Close, focus on Choose file", async () => {
    const name = uniq("paneloom_shop_orders");
    const src = await uploadSrc(name);
    await dash(src, "Shop sales", [kpi(src, "a", "A", COUNT)]);
    await dash(src, "Delivery", [kpi(src, "b", "B", COUNT)]);
    const nodash = uniq("step1_nodash");
    await uploadSrc(nodash);
    const { page, context } = await openPage();
    const d = await openStep1(page, name);
    const text = ((await d.textContent()) ?? "").replace(/\s+/g, " ");
    expect(text).toContain("Upload a newer version of this data. The dashboards, alerts and reports stay and read the new file. Keep the column names the same.");
    await expect(d.getByText("CSV file", { exact: true }).first().isVisible()).resolves.toBe(true);
    await expect(d.getByText("Comma, semicolon or tab separated. Up to 50 MB, 1,000,000 rows and 200 columns.").isVisible()).resolves.toBe(true);
    expect(await d.getByRole("button").count()).toBe(4);
    for (const b of ["Cancel", "Close", "Replace file"]) expect(await d.getByRole("button", { name: b, exact: true }).count(), b).toBe(1);
    expect(await d.getByRole("button", { name: "Replace file", exact: true }).isDisabled()).toBe(true);
    const choose = d.getByRole("button", { name: /Choose file/ });
    expect(await choose.count()).toBe(1);
    expect(await choose.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
    const accept = await d.locator("input[type=file]").getAttribute("accept");
    for (const a of [".csv", ".tsv", "text/csv", "text/tab-separated-values"]) expect(accept).toContain(a);
    // Escape closes the upload dialog, focus returns to the menu button
    await page.keyboard.press("Escape");
    await d.waitFor({ state: "detached" });
    expect(await focused(page)).toBe(`Actions for ${name}`);
    // no dashboard: the short paragraph only
    const d0 = await openStep1(page, nodash);
    const t0 = ((await d0.textContent()) ?? "").replace(/\s+/g, " ");
    expect(t0).toContain("Upload a newer version of this data.");
    expect(t0).not.toContain("The dashboards, alerts and reports stay");
    expect(t0).not.toContain("Keep the column names the same.");
    await context.close();
  });

  it("analysing: the preview is called at once, the zone says Uploading, Replace file stays disabled, no PUT", async () => {
    const name = uniq("analysing");
    const src = await uploadSrc(name);
    const { page, context, puts, previews } = await openPage();
    await page.route(`**/api/v1/sources/${src.id}/csv/preview`, async (route: Any) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    const d = await openStep1(page, name);
    await d.locator("input[type=file]").setInputFiles(file("orders.tsv", "id\tregion\n1\tn\n", "text/tab-separated-values"));
    await d.getByText("Uploading orders.tsv").first().waitFor();
    expect(await d.getByRole("button", { name: "Replace file", exact: true }).isDisabled()).toBe(true);
    await page.getByRole("alertdialog").waitFor();
    expect(previews()).toHaveLength(1);
    expect(puts()).toHaveLength(0);
    await context.close();
  });

  it("no dashboard: preview with text/csv and the file name, the confirm text, focus on Cancel; Replace file sends affected=0 and updates the row", async () => {
    const name = uniq("nodash");
    const src = await uploadSrc(name);
    const { page, context, previews, puts } = await openPage();
    const d2 = await toStep2(page, name, file("orders.tsv", "id\tregion\tamount\tstatus\n1\tn\t1\t1\n2\ts\t2\t2\n3\te\t3\t3\n", "text/tab-separated-values"));
    expect(previews()).toHaveLength(1);
    expect(previews()[0]!.headers["content-type"]).toMatch(/^text\/csv/);
    expect(previews()[0]!.headers["x-paneloom-filename"]).toBe("orders.tsv");
    expect(puts()).toHaveLength(0);
    const text = (await d2.textContent()) ?? "";
    expect(text).toContain("No dashboard uses this source yet.");
    expect(text).toContain("orders.tsv");
    expect(text).toContain("3 rows (now 2) · 4 columns");
    expect(text).not.toContain("will stop working");
    expect(text.trim().endsWith("The current data will be deleted. This can't be undone.Choose another fileCancelReplace file")).toBe(true);
    const buttons = await d2.getByRole("button").evaluateAll((els: HTMLElement[]) => els.map((e) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim()));
    expect(buttons).toEqual(expect.arrayContaining(["Choose another file", "Cancel", "Replace file", "Close"]));
    expect(buttons).toHaveLength(4);
    expect(await focused(page)).toBe("Cancel");
    await d2.getByRole("button", { name: "Replace file" }).click();
    await page.getByRole("status").filter({ hasText: `Replaced the file of ${name}. 3 rows, 4 columns.` }).waitFor();
    expect(puts()).toHaveLength(1);
    expect(new URL(puts()[0]!.url).search).toBe("?affected=0");
    expect(puts()[0]!.headers["content-type"]).toMatch(/^text\/csv/);
    expect(puts()[0]!.headers["x-paneloom-filename"]).toBe("orders.tsv");
    expect(await page.getByRole("alertdialog").count()).toBe(0);
    await page.getByRole("listitem").filter({ hasText: name }).getByText("CSV · 3 rows · 4 columns").waitFor();
    expect(await focused(page)).toBe(`Actions for ${name}`);
    expect((await s.api("GET", `/api/v1/sources/${src.id}`)).body.dataset.rowCount).toBe(3);
    await context.close();
  });

  it("two dashboards, nothing affected: Both dashboards ... keep working, no list, primary Replace file, focus on Cancel", async () => {
    const name = uniq("twodash_ok");
    const src = await uploadSrc(name);
    await dash(src, "Shop sales", [kpi(src, "a", "A", COUNT)]);
    await dash(src, "Delivery time by city", [kpi(src, "c2", "Count", COUNT)]);
    const { page, context } = await openPage();
    const d2 = await toStep2(page, name, file("orders.csv", "id,region,amount,status\n1,a,1,1\n"));
    const text = ((await d2.textContent()) ?? "").replace(/\s+/g, " ");
    expect(text).toContain("Both dashboards on this source will keep working.");
    expect(text).toContain("The current data will be deleted. This can't be undone.");
    expect(text).not.toContain("Shop sales");
    expect(text).not.toContain("will stop working");
    expect(await d2.getByRole("list").count()).toBe(0);
    expect(await focused(page)).toBe("Cancel");
    // the main button is primary, not danger: its text is plain "Replace file"
    expect(await d2.getByRole("button", { name: "Replace file", exact: true }).count()).toBe(1);
    expect(await d2.getByRole("button", { name: "Replace file anyway" }).count()).toBe(0);
    await context.close();
  });

  it("affected widgets are named before the confirm, by dashboard, with the reason; the danger button; the PUT carries their number", async () => {
    const name = uniq("twodash");
    const src = await uploadSrc(name);
    // amount is gone, status is text now, notes is new; the boolean case is in its own test
    await dash(src, "Shop sales", [kpi(src, "rbr", "Revenue by region", SUM), kpi(src, "obs", "Orders by status", SUM_STATUS), kpi(src, "cnt", "Orders", COUNT)]);
    await dash(src, "Delivery time by city", [kpi(src, "c2", "Count", COUNT)]);
    const { page, context, puts } = await openPage();
    const d2 = await toStep2(page, name, file("new.csv", "id,region,status,notes\n1,n,open,x\n2,s,done,y\n"));
    const text = ((await d2.textContent()) ?? "").replace(/\s+/g, " ");
    expect(text).toContain("2 widgets will stop working");
    expect(text).toContain("Columns they use are missing or have another type in the new file. You can edit the widgets afterwards.");
    expect(text).toContain("2 rows · 4 columns");
    expect(text).toMatch(/Shop sales\s*Revenue by region\s*No “amount” column\s*Orders by status\s*“status” is text in the new file, it was a number/);
    expect(text).not.toContain("Delivery time by city"); // no affected widget: not listed
    expect(text).not.toContain("will keep working");
    expect(text.trim().endsWith("The current data will be deleted. This can't be undone.Choose another fileCancelReplace file anyway")).toBe(true);
    expect((await d2.locator("strong, b").allTextContents()).map((x: string) => x.trim())).toContain("Shop sales");
    expect(await d2.getByRole("button", { name: "Replace file anyway", exact: true }).count()).toBe(1);
    expect(await focused(page)).toBe("Cancel");
    // the Notice and the list are in the dialog's description
    const described = await d2.evaluate((el: HTMLElement) => {
      const ids = (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
      return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    });
    expect(described).toContain("Revenue by region");
    expect(described).toContain("No “amount” column");
    expect(described).toContain("2 widgets will stop working");
    // each row has an icon (the type's)
    const rows = d2.locator("li").filter({ hasText: "Revenue by region" });
    expect(await rows.first().locator("svg").count()).toBeGreaterThan(0);
    await d2.getByRole("button", { name: "Replace file anyway" }).click();
    await page.getByRole("status").filter({ hasText: "File replaced. 2 widgets stopped working" }).waitFor();
    expect(new URL(puts()[0]!.url).search).toBe("?affected=2");
    await context.close();
  });

  it("one widget: '1 widget will stop working'; one dashboard: 'The dashboard on this source will keep working.'; five: 'All 5 dashboards ...'", async () => {
    const one = uniq("onedash");
    const s1 = await uploadSrc(one);
    await dash(s1, "Shop sales", [kpi(s1, "a", "A", COUNT)]);
    const five = uniq("fivedash");
    const s5 = await uploadSrc(five);
    for (let i = 1; i <= 5; i++) await dash(s5, `Board ${i}`, [kpi(s5, "a", "A", COUNT)]);
    const w1 = uniq("onewidget");
    const sw = await uploadSrc(w1);
    await dash(sw, "Only", [kpi(sw, "a", "Uses amount", SUM)]);
    const { page, context } = await openPage();
    let d2 = await toStep2(page, one, file("a.csv", "id,region,amount,status\n1,a,1,1\n"));
    expect(((await d2.textContent()) ?? "").replace(/\s+/g, " ")).toContain("The dashboard on this source will keep working.");
    expect(await d2.getByRole("list").count()).toBe(0);
    await d2.getByRole("button", { name: "Cancel" }).click();
    d2 = await toStep2(page, five, file("a.csv", "id,region,amount,status\n1,a,1,1\n"));
    expect(((await d2.textContent()) ?? "").replace(/\s+/g, " ")).toContain("All 5 dashboards on this source will keep working.");
    expect(await d2.getByRole("list").count()).toBe(0);
    await d2.getByRole("button", { name: "Cancel" }).click();
    d2 = await toStep2(page, w1, file("a.csv", "id,region\n1,a\n"));
    const t = ((await d2.textContent()) ?? "").replace(/\s+/g, " ");
    expect(t).toContain("1 widget will stop working");
    expect(t).toContain("1 row (now 2) · 2 columns (now 4)");
    await context.close();
  });

  it("Choose another file goes back to step 1 with no file and no request", async () => {
    const name = uniq("another");
    await uploadSrc(name);
    const { page, context, requests, puts } = await openPage();
    const d2 = await toStep2(page, name, file("a.csv", "id,region,amount,status\n1,a,1,1\n"));
    const before = requests.length;
    await d2.getByRole("button", { name: "Choose another file" }).click();
    const d1 = page.getByRole("dialog", { name: step1Name(name), exact: true });
    await d1.waitFor();
    expect(requests.length).toBe(before);
    expect(puts()).toHaveLength(0);
    expect(await d1.getByRole("button", { name: "Replace file", exact: true }).isDisabled()).toBe(true);
    expect(await d1.getByRole("button", { name: /Choose file/ }).count()).toBe(1);
    await context.close();
  });

  it("Cancel, Close and Escape end the flow in either step with no PUT, and focus goes back to the ⋯ button", async () => {
    const name = uniq("cancel");
    await uploadSrc(name);
    const { page, context, puts } = await openPage();
    const f = file("a.csv", "id,region,amount,status\n1,a,1,1\n");
    const ends = async (how: (d: Any) => Promise<void>, step: 1 | 2) => {
      const d = step === 1 ? await openStep1(page, name) : await toStep2(page, name, f);
      await how(d);
      await page.waitForTimeout(400);
      expect(await page.getByRole("dialog").count() + (await page.getByRole("alertdialog").count())).toBe(0);
      expect(await focused(page)).toBe(`Actions for ${name}`);
    };
    for (const step of [1, 2] as const) {
      await ends((d) => d.getByRole("button", { name: "Cancel" }).click(), step);
      await ends((d) => d.getByRole("button", { name: "Close" }).click(), step);
      await ends(() => page.keyboard.press("Escape"), step);
    }
    expect(puts()).toHaveLength(0);
    await context.close();
  });

  it("a PDF is refused in step 1 with the spec's message and no request", async () => {
    const name = uniq("pdf");
    await uploadSrc(name);
    const { page, context, requests } = await openPage();
    const d = await openStep1(page, name);
    await d.locator("input[type=file]").setInputFiles(file("report.pdf", "%PDF-1.4", "application/pdf"));
    await d.getByText("That is not a CSV or TSV file. Choose a file that ends in .csv or .tsv. In a spreadsheet, use Save as and pick CSV.").first().waitFor();
    expect(requests).toHaveLength(0);
    await context.close();
  });

  it("a file the server refuses in step 1 is the zone's error, with no code", async () => {
    const name = uniq("bad");
    await uploadSrc(name);
    const { page, context } = await openPage();
    const d = await openStep1(page, name);
    await d.locator("input[type=file]").setInputFiles(file("bad.csv", "a,b\n1,2,3\n"));
    await d.getByText(/Row 2/).first().waitFor();
    const text = (await d.textContent()) ?? "";
    expect(text).not.toMatch(/csv_malformed|csv_invalid|422/);
    expect(await page.getByRole("alertdialog").count()).toBe(0);
    await context.close();
  });

  it("409 widgets_affected after the preview: the new list and a warning, nothing replaced", async () => {
    const name = uniq("changed");
    const src = await uploadSrc(name);
    await dash(src, "First", [kpi(src, "w1", "Uses amount", SUM)]);
    const { page, context } = await openPage();
    const d2 = await toStep2(page, name, file("a.csv", "id,region,status\n1,a,1\n"));
    expect((await d2.textContent()) ?? "").toContain("1 widget will stop working");
    await dash(src, "Second", [kpi(src, "w2", "Also uses amount", SUM)]);
    await d2.getByRole("button", { name: "Replace file anyway" }).click();
    await d2.getByText("The affected widgets changed. Check the list and confirm again.").waitFor();
    const t2 = ((await d2.textContent()) ?? "").replace(/\s+/g, " ");
    expect(t2).toContain("2 widgets will stop working");
    expect(t2).toMatch(/Second\s*Also uses amount\s*No “amount” column/);
    expect(await d2.getByRole("button", { name: "Replace file anyway" }).isEnabled()).toBe(true);
    expect((await s.api("GET", `/api/v1/sources/${src.id}`)).body.dataset.rowCount).toBe(2);
    await context.close();
  });

  it("a 422 of the PUT goes back to step 1 with the row of the zone's error and no code", async () => {
    const name = uniq("put422");
    const src = await uploadSrc(name);
    const { page, context } = await openPage();
    await page.route(`**/api/v1/sources/${src.id}/csv?**`, (route: Any) =>
      route.request().method() === "PUT"
        ? route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "csv_invalid", message: "The CSV file was rejected (csv_malformed).", reason: "csv_malformed", row: 5 }) })
        : route.continue(),
    );
    const d2 = await toStep2(page, name, file("a.csv", "id,region,amount,status\n1,a,1,1\n"));
    await d2.getByRole("button", { name: "Replace file", exact: true }).click();
    const d1 = page.getByRole("dialog", { name: step1Name(name), exact: true });
    await d1.getByText(/Row 5/).first().waitFor();
    expect((await d1.textContent()) ?? "").not.toMatch(/csv_malformed|csv_invalid/);
    await context.close();
  });

  it("while the PUT runs: main button reads Replacing… and is disabled, Cancel and Choose another file disabled, Close/Escape/scrim do nothing, the status says Replacing the file.", async () => {
    const name = uniq("slow");
    const src = await uploadSrc(name);
    const { page, context } = await openPage();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route(`**/api/v1/sources/${src.id}/csv?**`, async (route: Any) => {
      if (route.request().method() !== "PUT") return route.continue();
      await gate;
      await route.continue();
    });
    const d2 = await toStep2(page, name, file("a.csv", "id,region,amount,status\n1,a,1,1\n"));
    await d2.getByRole("button", { name: "Replace file", exact: true }).click();
    await page.getByText("Replacing the file.").waitFor({ state: "attached" });
    const main = d2.getByRole("button", { name: "Replacing…" });
    expect(await main.count()).toBe(1);
    expect(await main.isDisabled()).toBe(true);
    expect(await d2.getByRole("button", { name: "Cancel" }).isDisabled()).toBe(true);
    expect(await d2.getByRole("button", { name: "Choose another file" }).isDisabled()).toBe(true);
    await page.keyboard.press("Escape");
    await page.mouse.click(4, 4); // the scrim
    await d2.getByRole("button", { name: "Close" }).click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(300);
    expect(await page.getByRole("alertdialog").count()).toBe(1);
    release();
    await page.getByRole("status").filter({ hasText: `Replaced the file of ${name}.` }).waitFor();
    await context.close();
  });

  it("an editor sees no ⋯ menu", async () => {
    const name = uniq("editor_view");
    await uploadSrc(name);
    const context = await browser.newContext();
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
    await page.route("**/api/v1/session", async (route: Any) => {
      const res = await route.fetch();
      const body = await res.json();
      body.actor = { ...body.actor, role: "editor" };
      await route.fulfill({ response: res, json: body });
    });
    await page.goto(`http://127.0.0.1:${s.port}/#/sources`);
    await page.getByText(name).first().waitFor();
    expect(await page.getByRole("button", { name: `Actions for ${name}` }).count()).toBe(0);
    await context.close();
  });

  for (const dark of [false, true]) {
    it(`axe finds no violation in either dialog (${dark ? "dark" : "light"})`, async () => {
      const name = uniq(`axe_${dark ? "dark" : "light"}`);
      const src = await uploadSrc(name);
      await dash(src, "Shop sales", [kpi(src, "rbr", "Revenue by region", SUM)]);
      const { page, context } = await openPage({ dark });
      const scan = async () => {
        await page.waitForTimeout(400); // the opening animation
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        return r.violations.map((v: Any) => `${v.id}: ${v.nodes.map((x: Any) => x.target.join(" ")).join(", ")}`);
      };
      await openStep1(page, name);
      expect(await scan()).toEqual([]);
      await page.keyboard.press("Escape");
      await toStep2(page, name, file("a.csv", "id,region\n1,a\n"));
      expect(await scan()).toEqual([]);
      await context.close();
    });
  }

  for (const width of [360, 1280]) {
    it(`130 dashboards and 130 affected widgets at ${width} px: no horizontal scroll, buttons visible, lists scroll inside`, async () => {
      const name = uniq(`layout_${width}`);
      const src = await uploadSrc(name);
      const { page, context } = await openPage({ width });
      const dashboards = Array.from({ length: 130 }, (_, i) => ({
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, title: `A dashboard with a long title number ${i + 1}`,
        widgets: [{ id: `w${i}`, type: "KpiCard", title: `Widget with a long title ${i + 1}`, columns: [{ name: "a_rather_long_column_name", problem: "missing" }] }],
      }));
      await page.route(`**/api/v1/sources/${src.id}/csv/preview`, (route: Any) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ rows: 1200, previousRows: 2, columns: { kept: ["id"], retyped: [], added: [], removed: ["a_rather_long_column_name"] }, dashboards, affected: 130 }) }),
      );
      const d2 = await toStep2(page, name, file("a.csv", "id\n1\n"));
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, ih: window.innerHeight }));
      expect(m.sw).toBeLessThanOrEqual(m.iw);
      for (const b of ["Cancel", "Replace file"]) {
        const box = await d2.getByRole("button", { name: b }).boundingBox();
        expect(box, b).not.toBeNull();
        expect(box!.y + box!.height, b).toBeLessThanOrEqual(m.ih);
        expect(box!.x + box!.width, b).toBeLessThanOrEqual(m.iw);
      }
      const text = (await d2.textContent()) ?? "";
      expect(text).toContain("and 30 more");
      if (width === 360) {
        const box = await d2.boundingBox();
        expect(Math.round(box!.x)).toBe(16);
        expect(Math.round(m.iw - (box!.x + box!.width))).toBe(16);
      }
      await context.close();
    });
  }
});
