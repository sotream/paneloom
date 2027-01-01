import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { admin, createFixtures, D, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of change answer-coverage (#1305), from its delta specs only: what each answer of a question covers, and the
 * ChatOption buttons that show it. Real backend and source, scripted fake model (no billed call). The browser part is skipped
 * without a frontend build or a browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
const sb = (p: string) => pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules", p)).href;
let browser: Any;
let s: Service;
let sourceId = "";

beforeAll(async () => {
  await createFixtures();
  // 3,044 bills of 2026: 2,096 without VAT from January to August, 948 with VAT from September to December
  await admin(
    `CREATE SCHEMA cov;
     CREATE TABLE cov.bills (id integer PRIMARY KEY, vat_included boolean, amount numeric, issued_on date);
     INSERT INTO cov.bills
       SELECT g, g > 2096, 10, CASE WHEN g > 2096 THEN date '2026-09-01' + (g % 122) ELSE date '2026-01-01' + (g % 243) END FROM generate_series(1, 3044) g;
     -- 10 rows from July 2025 to April 2026, and a table with two date columns
     CREATE TABLE cov.spans (id integer PRIMARY KEY, paid boolean, paid_on date);
     INSERT INTO cov.spans SELECT g, g <= 4, date '2025-07-01' + (g - 1) * 30 FROM generate_series(1, 10) g;
     CREATE TABLE cov.two (id integer PRIMARY KEY, paid boolean, issued_on date, paid_on date);
     INSERT INTO cov.two SELECT g, g <= 4, date '2026-01-01' + g * 30, date '2026-01-02' + g * 30 FROM generate_series(1, 10) g;
     GRANT USAGE ON SCHEMA cov TO pa_reader;
     GRANT SELECT ON ALL TABLES IN SCHEMA cov TO pa_reader;`,
    "pa_src",
  );
  s = await startService({ STATIC_DIR: dist });
  const src = await s.api("POST", "/api/v1/sources", { name: "Billing", key: "billing", type: "postgres", url: SRC_URL, schema: "cov" });
  expect(src.status, JSON.stringify(src.body).slice(0, 300)).toBe(201);
  sourceId = src.body.id;
  if (!existsSync(resolve(dist, "index.html"))) return console.warn("tester-answer-coverage-ui: browser part skipped, packages/frontend/dist is not built");
  try {
    const pw = await import(sb("playwright-core/index.mjs"));
    browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    console.warn(`tester-answer-coverage-ui: browser part skipped (${String(e).split("\n")[0]})`);
  }
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
});

const OPTIONS = ["Only amounts without VAT", "Only amounts with VAT", "Add them as stored"];
const vat = (value: boolean) => [{ field: "vat_included", op: "eq", value }];
const ROWS = { table: "bills", filters: [vat(false), vat(true), []] };
const QUESTION = "Which basis for the total sales?";
const asks = (rows?: unknown) => ({ outcome: "clarification", clarification: { question: QUESTION, options: OPTIONS, ...(rows !== undefined && { rows }) } });

let n = 0;
const newDash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Coverage ${++n}`, widgets: [] } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body as { id: string; version: number };
};
/** One chat turn with this model answer; returns the stored question. */
async function ask(reply: unknown) {
  const d = await newDash();
  s.script([json(reply)]);
  const calls = s.fake.requests.length;
  const r = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, { message: "What are the total sales?", baseVersion: d.version });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  expect(s.fake.requests.length, "no repair and no second call").toBe(calls + 1);
  const thread = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body;
  const q = thread.messages.at(-1);
  expect(q.outcome).toBe("clarify");
  return { d, q, response: r.body };
}

describe("the counts of a question", () => {
  it("two bases and all rows: rows, total, dates of the shorter spans, mixed; no rows key anywhere; the counts never reach the model", async () => {
    const { d, q, response } = await ask(asks(ROWS));
    expect(q.detail.options).toEqual(OPTIONS);
    const [without, withVat, all] = q.detail.coverage;
    expect(without).toMatchObject({ rows: 2096, total: 3044, from: "2026-01-01", until: "2026-08-31" });
    expect(withVat).toMatchObject({ rows: 948, total: 3044, from: "2026-09-01", until: "2026-12-31" });
    expect(all).toEqual({ rows: 3044, total: 3044, mixed: true });
    expect(without).not.toHaveProperty("mixed");
    for (const body of [q.detail, response]) expect(JSON.stringify(body)).not.toMatch(/"filters"|"vat_included"/);
    s.script([json({ outcome: "message", text: "Done." })]);
    await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, { message: OPTIONS[0], baseVersion: d.version });
    expect(JSON.stringify(s.fake.requests.at(-1))).not.toMatch(/coverage|2096|2,096/);
  });
  it("rows beside the clarification are read as inside it, after one call", async () => {
    const { q } = await ask({ outcome: "clarification", clarification: { question: QUESTION, options: OPTIONS }, rows: ROWS });
    expect(q.detail.coverage.map((c: Any) => c.rows)).toEqual([2096, 948, 3044]);
  });
  it.each([
    ["no rows key", undefined],
    ["every list empty", { table: "bills", filters: [[], [], []] }],
    ["one list is missing", { table: "bills", filters: [vat(false), vat(true)] }],
    ["a column that does not exist", { table: "bills", filters: [[{ field: "vat", op: "eq", value: true }], vat(true), []] }],
    ["a value of another type", { table: "bills", filters: [[{ field: "vat_included", op: "eq", value: "yes please" }], vat(true), []] }],
    ["a table that does not exist", { table: "nope", filters: [vat(false), vat(true), []] }],
    ["a shape that is not rows", "all of them"],
  ])("plain question when %s", async (_name, rows) => {
    const { q } = await ask(asks(rows));
    expect(q.detail.options).toEqual(OPTIONS);
    expect(q.detail).not.toHaveProperty("coverage");
  });
});

describe("the dates of an answer", () => {
  const paid = (value: boolean) => [{ field: "paid", op: "eq", value }];
  it("with two date columns the answers have rows and no dates", async () => {
    const { q } = await ask(asks({ table: "two", filters: [paid(true), paid(false), []] }));
    expect(q.detail.coverage).toEqual([
      { rows: 4, total: 10 },
      { rows: 6, total: 10 },
      { rows: 10, total: 10, mixed: true },
    ]);
  });
});

describe("the buttons", () => {
  beforeEach((ctx) => {
    if (!browser) ctx.skip();
  });
  const panel = (page: Any) => page.getByRole("complementary", { name: "Ask AI" });
  async function open(id: string) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${id}`);
    await panel(page).getByText(QUESTION).waitFor();
    return { page, context };
  }
  const option = (page: Any, label: string) => panel(page).getByRole("button", { name: new RegExp(`^${label}`) });

  it("three stacked buttons of equal width, 8 px apart, two lines each and 50 px high; a pick posts the first line only and the options go", async () => {
    const { d } = await ask(asks(ROWS));
    const { page, context } = await open(d.id);
    const lines = ["2,096 of 3,044 rows, Jan–Aug", "948 of 3,044 rows, Sep–Dec", "All 3,044 rows, mixed"];
    for (let i = 0; i < 3; i++) {
      const b = option(page, OPTIONS[i]!);
      await b.waitFor();
      expect((await b.innerText()).split("\n").map((x: string) => x.trim()).filter(Boolean)).toEqual([OPTIONS[i], lines[i]]);
      // the accessible name holds both lines
      expect(await panel(page).getByRole("button", { name: new RegExp(`${OPTIONS[i]}[\\s\\S]*${lines[i]}`) }).count()).toBe(1);
    }
    // measured in one go, after the answer's entrance has ended: the log may still be moving
    await page.waitForTimeout(600);
    const boxes: Any[] = await panel(page)
      .getByRole("button", { name: /3,044 rows/ })
      .evaluateAll((els: Element[]) => els.map((e) => e.getBoundingClientRect().toJSON()));
    expect(boxes).toHaveLength(3);
    const panelBox = await panel(page).boundingBox();
    for (const b of boxes) {
      expect(Math.round(b.width)).toBe(Math.round(boxes[0].width));
      expect(b.width, "the full width of the chat").toBeGreaterThan(panelBox.width - 48);
      expect(Math.round(b.height)).toBe(50);
    }
    for (let i = 1; i < 3; i++) expect(Math.round(boxes[i].y - (boxes[i - 1].y + boxes[i - 1].height))).toBe(8);

    // keyboard: Enter on the focused option picks it
    s.script([json({ outcome: "message", text: "Picked." })]);
    const sent = page.waitForRequest((r: Any) => r.method() === "POST" && /\/chat$/.test(r.url()), { timeout: 10_000 });
    await option(page, OPTIONS[0]!).focus();
    await page.keyboard.press("Enter");
    expect(JSON.parse((await sent).postData()).message).toBe(OPTIONS[0]);
    await panel(page).getByText("Picked.").waitFor();
    expect(await panel(page).getByRole("button", { name: /of 3,044 rows|All 3,044/ }).count()).toBe(0);
    await context.close();
  });

  it("a filter that keeps no row reads 0, and the months carry the year when the table's dates cross one", async () => {
    const { d } = await ask(asks({ table: "spans", filters: [[{ field: "paid", op: "eq", value: true }], [{ field: "id", op: "gt", value: 100 }], []] }));
    const { page, context } = await open(d.id);
    const line = async (i: number) => (await option(page, OPTIONS[i]!).innerText()).split("\n").map((x: string) => x.trim()).filter(Boolean)[1]!;
    await option(page, OPTIONS[0]!).waitFor();
    expect(await line(0)).toMatch(/^4 of 10 rows, Jul.*–.*Sep.*2025/);
    expect(await line(1)).toBe("0 of 10 rows");
    expect(await line(2)).toBe("All 10 rows, mixed");
    await context.close();
  });

  it("a question without coverage keeps the plain secondary buttons of one line", async () => {
    const { d } = await ask(asks({ table: "bills", filters: [[], [], []] }));
    const { page, context } = await open(d.id);
    for (const label of OPTIONS) {
      const b = panel(page).getByRole("button", { name: label, exact: true });
      await b.waitFor();
      expect((await b.getAttribute("class")) ?? "").toMatch(/secondary/);
      expect((await b.innerText()).trim()).toBe(label);
      expect((await b.boundingBox()).height).toBeLessThan(40);
    }
    expect(await panel(page).getByText(/of 3,044 rows|All 3,044/).count()).toBe(0);
    await context.close();
  });
});
