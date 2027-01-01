import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box browser tests of kpi-notes-under-value (#1280) and unasked-filter-notes (#1305), from the delta specs only.
 * Data: 40 rows without VAT (Jan to 25 Aug 2026, 2 with no amount) and 12 with VAT (Sep to Dec); one row is in region "Solo".
 * Assumed: the dashboards API stores an `unasked` it is given; the popover is the element that is `:popover-open` or a dialog.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;

const rows = ["region,amount,vat_included,issued_on"];
for (let i = 0; i < 40; i++) {
  const month = 1 + Math.floor(i / 5);
  const day = i % 5 === 4 ? 25 : 5 + (i % 5);
  rows.push(`${i === 0 ? "Solo" : "North"},${i === 7 || i === 13 ? "" : 100 + i},false,2026-0${month}-${String(day).padStart(2, "0")}`);
}
for (let i = 0; i < 12; i++) rows.push(`North,${500 + i},true,2026-${String(9 + Math.floor(i / 3)).padStart(2, "0")}-${i % 3 === 2 ? "31" : "10"}`.replace(/-(09|11)-31/, "-$1-30"));
const CSV = `${rows.join("\n")}\n`;

const ALL = "No period is named, so all dates are covered.";
const MIXED = "Sales is the sum of amount over all dates.";
const LONG = "The amounts in this file are written both with and without VAT and the file has no tax rate, so they cannot be converted and are added as they are written.";
const NOT_COUNTED = "12 of 52 rows are not counted · data until 25 Aug · only rows where vat included is false";

let pw: Any;
let browser: Any;
let page: Any;
let s: Service;
let ready = false;

beforeAll(async () => {
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-kpi-notes-unasked-ui: skipped, packages/frontend/dist is not built");
  try {
    pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    return console.warn(`tester-kpi-notes-unasked-ui: skipped, no browser (${String(e).split("\n")[0]})`);
  }
  await createFixtures();
  s = await startService({ STATIC_DIR: dist });
  const r0 = await s.api("POST", "/api/v1/sources/csv?name=basis_invoices", undefined, { raw: CSV, headers: { "content-type": "text/csv" } });
  expect(r0.status, JSON.stringify(r0.body).slice(0, 200)).toBe(201);
  const src = r0.body;
  const q = (o: Any) => ({ source: src.key, table: src.dataset.table, measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
  const noVat = { field: "vat_included", op: "eq", value: false };
  const count = { measures: [{ agg: "count", alias: "n" }] };
  let row = 0;
  const kpi = (id: string, col: number, query: Any, o: Any = {}) => ({ id: id.replaceAll(" ", "-"), component: "KpiCard", props: { title: id }, confidence: 0.9, layout: { col, row, w: 3, h: 2 }, query, ...o });
  const widgets: Any[] = [
    kpi("kpi three", 0, q({ filters: [noVat] }), { confidence: 0.5, unasked: [0], assumptions: [ALL, MIXED] }),
    kpi("kpi two", 3, q({}), { confidence: 0.5, assumptions: ["Refunds are added too"] }),
    kpi("kpi one", 6, q({}), { assumptions: [ALL] }),
    kpi("kpi long", 9, q(count), { confidence: 0.5, assumptions: [LONG] }),
  ];
  row = 2;
  widgets.push(
    kpi("kpi none", 0, q({ ...count, filters: [{ field: "region", op: "neq", value: "Nowhere" }] }), { unasked: [0] }),
    kpi("kpi singular", 3, q({ ...count, filters: [{ field: "region", op: "neq", value: "Solo" }] }), { unasked: [0] }),
    kpi("kpi asked", 6, q({ filters: [noVat] })),
    kpi("kpi plain", 9, q(count)),
  );
  widgets.push(
    { id: "bars", component: "BarChart", props: { title: "bars" }, confidence: 0.9, layout: { col: 0, row: 4, w: 6, h: 4 }, unasked: [0], query: q({ filters: [noVat], dimensions: [{ field: "region", alias: "region" }] }) },
    { id: "line", component: "LineChart", props: { title: "line" }, confidence: 0.9, layout: { col: 6, row: 4, w: 6, h: 4 }, unasked: [0], query: q({ filters: [noVat], dimensions: [{ field: "issued_on", bucket: "month", alias: "month" }], orderBy: [{ by: "month", dir: "asc" }] }) },
  );
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { ...D, title: "Notes", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
  const context = await browser.newContext({ viewport: { width: 1428, height: 2000 } });
  page = await context.newPage();
  await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
  await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${r.body.id}`);
  await page.locator("section.widget[data-widget-id]").first().waitFor();
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(2000);
  ready = true;
}, 120_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});
beforeEach((ctx) => {
  if (!ready) ctx.skip();
});

const card = (title: string) => page.getByRole("region", { name: title, exact: true });
const text = async (title: string) => ((await card(title).innerText()) as string).replace(/\s+/g, " ");
const button = (title: string) => card(title).getByRole("button", { name: /^(\+\d+ notes?|Full note)$/ });
const height = async (title: string) => Math.round((await card(title).boundingBox()).height);
/** The open popover: its width and its lines. */
const popover = (): Promise<{ width: number; lines: string[] } | null> =>
  page.evaluate(() => {
    const el = [...document.querySelectorAll("[popover], [role=dialog]")].find((e) => e.getBoundingClientRect().width > 1 && getComputedStyle(e).visibility !== "hidden") as HTMLElement | undefined;
    return el ? { width: Math.round(el.getBoundingClientRect().width), lines: el.innerText.split("\n").map((l) => l.trim()).filter(Boolean) } : null;
  });

describe("KPI notes under the change (#1280)", () => {
  it("every KPI 2 rows high stays 160 px, whatever its notes", async () => {
    for (const t of ["kpi three", "kpi two", "kpi one", "kpi long", "kpi none", "kpi singular", "kpi plain"]) expect(await height(t), t).toBe(160);
  });

  it("the button says how many notes are not shown, or Full note; one note that fits has none", async () => {
    await expect.poll(() => button("kpi three").innerText()).toBe("+2 notes");
    expect(await button("kpi two").innerText()).toBe("+1 note");
    expect(await button("kpi long").innerText()).toBe("Full note");
    expect(await button("kpi one").count()).toBe(0);
    expect(await button("kpi plain").count()).toBe(0);
    expect(await text("kpi one")).toContain("2 of 52 rows have no amount");
    // the target may be larger than the text box: how far above and below the middle a press still lands on the button
    const target = await button("kpi three").evaluate((e: Element) => {
      const r = e.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      let n = 0;
      for (let d = -20; d <= 20; d++) if (e.contains(document.elementFromPoint(x, y + d))) n++;
      return n;
    });
    expect(target).toBeGreaterThanOrEqual(24);
    expect(await button("kpi three").getAttribute("aria-expanded")).toBe("false");
  });

  it("rows left out come first: the card shows the not-counted note, not the low confidence", async () => {
    const t = await text("kpi three");
    expect(t).toContain(NOT_COUNTED);
    expect(t).not.toContain("Low confidence");
    expect(t).not.toContain("Check the query before relying");
    expect(await text("kpi two")).toContain("Low confidence · Refunds are added too");
  });

  it("Enter opens all notes in order, one per line, 248 px wide; Esc closes it with the focus on the button", async () => {
    await button("kpi three").focus();
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await popover())?.lines.length ?? 0).toBeGreaterThan(0);
    const p = (await popover())!;
    expect(p.width).toBe(248);
    expect(p.lines).toHaveLength(3);
    expect(p.lines[0]).toBe(NOT_COUNTED);
    expect(p.lines[1]).toMatch(/^Low confidence · /);
    expect(p.lines[1]).toContain(MIXED);
    expect(p.lines[2]).toMatch(/of 40 rows have no amount/);
    expect(await button("kpi three").getAttribute("aria-expanded")).toBe("true");
    await page.keyboard.press("Escape");
    await expect.poll(popover).toBeNull();
    expect(await button("kpi three").evaluate((e: Element) => e === document.activeElement)).toBe(true);
    expect(await height("kpi three")).toBe(160);
  });

  it("Space opens it, a second press closes it, and so does a press outside; hover does not open it", async () => {
    const b = button("kpi long");
    await b.hover();
    await page.waitForTimeout(800);
    expect(await popover()).toBeNull();
    await b.focus();
    await page.keyboard.press("Space");
    await expect.poll(async () => (await popover())?.lines.join(" ")).toContain(LONG);
    await b.click();
    await expect.poll(popover).toBeNull();
    await b.click();
    await expect.poll(popover).not.toBeNull();
    await page.mouse.click(5, 1900);
    await expect.poll(popover).toBeNull();
  });

  it("a press on the button or inside the popover does not select the widget", async () => {
    await button("kpi two").click();
    await expect.poll(popover).not.toBeNull();
    await page.getByText("Refunds are added too").last().click();
    expect((await popover())?.lines).toHaveLength(2);
    expect(await page.getByRole("complementary", { name: "kpi two" }).count()).toBe(0);
    await page.keyboard.press("Escape");
  });
});

describe("the note for rows that are not counted (#1305)", () => {
  it("one row reads 'is not counted'; nothing left out and an asked filter have no note", async () => {
    expect(await text("kpi singular")).toContain("1 of 52 rows is not counted");
    expect(await text("kpi none")).not.toMatch(/not counted/);
    expect(await text("kpi asked")).not.toMatch(/not counted/);
  });

  it("on a chart it stands before the other notes", async () => {
    const t = await text("bars");
    expect(t).toContain(NOT_COUNTED);
    expect(t.indexOf("are not counted")).toBeLessThan(t.indexOf("rows have no amount"));
  });

  it("before the partial note, and without the date the partial note gives", async () => {
    const t = await text("line");
    expect(t).toContain("data 5 Jan – 25 Aug");
    expect(t).toContain("12 of 52 rows are not counted · only rows where vat included is false");
    expect(t.indexOf("are not counted")).toBeLessThan(t.indexOf("are partial"));
    expect(t.match(/25 Aug/g)).toHaveLength(1);
  });
});

describe("no line says all dates when the query filters rows", () => {
  const choices = async (title: string) => {
    await page.getByRole("button", { name: `Show query for ${title}`, exact: true }).click();
    const panel = page.getByRole("complementary", { name: title });
    await panel.getByText("Choices", { exact: true }).waitFor();
    return (await panel.innerText()) as string;
  };

  it("hidden with a filter; a sentence that says more stays", async () => {
    const t = await choices("kpi three");
    expect(t).not.toContain(ALL);
    expect(t).toContain(MIXED);
  });

  it("shown as written without a filter", async () => {
    expect(await choices("kpi one")).toContain(ALL);
  });
});
