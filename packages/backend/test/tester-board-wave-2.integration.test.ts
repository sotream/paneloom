import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, TOKEN, type Service } from "./api-harness.js";
import { signInWithToken } from "./tester-browser-sign-in.js";

/*
 * Black-box tests of the board wave 2 changes (keep-finding-open, left-out-rows-notes, add-unusual-row-notes), written by the
 * tester from their delta specs only. The model is the harness's scripted fake. The browser tests are skipped without a build or a browser.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const dist = resolve(import.meta.dirname, "../../frontend/dist");
let pw: Any;
let browser: Any;
let s: Service;
let sourceId = "";

// relative to today (UTC): two rows dated after today
const now = new Date();
const future = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  await createFixtures();
  const orders = [
    // order_id, day, amount, ch, st
    ...Array.from({ length: 20 }, (_, i) => `(${i + 1},'2026-03-${String(i + 1).padStart(2, "0")}',${100 + i},'email','open')`),
    "(21,'2026-04-01',-5,'Email','Open')",
    "(22,'2026-04-02',-6,'email','open')",
    "(23,'2026-04-03',-7,'email','open')",
    "(24,'2026-04-04',99999,'phone','open')",
    "(25,'2026-04-05',99999,'phone','open')",
    `(26,'${future(10)}',10,'phone','open')`,
    `(27,'${future(12)}',11,'phone','open')`,
    "(27,'2026-04-06',NULL,'phone','open')",
  ];
  await admin(
    `DROP SCHEMA IF EXISTS pt_bw2 CASCADE; CREATE SCHEMA pt_bw2;
     CREATE TABLE pt_bw2.orders (order_id int, day date, amount numeric, channel text, status text);
     INSERT INTO pt_bw2.orders VALUES ${orders.join(",")};
     CREATE TABLE pt_bw2.mrr (id serial PRIMARY KEY, day date, mrr_usd numeric);
     INSERT INTO pt_bw2.mrr (day, mrr_usd) VALUES ('2026-09-30',5),('2026-10-12',NULL),('2026-10-31',7),('2026-10-31',NULL),('2026-10-31',NULL);
     GRANT USAGE ON SCHEMA pt_bw2 TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_bw2 TO pa_reader;`,
    "pa_src",
  );
  const built = existsSync(resolve(dist, "index.html"));
  s = await startService(built ? { STATIC_DIR: dist } : {});
  const src = await s.api("POST", "/api/v1/sources", { name: "Wave two", key: "wave2", type: "postgres", url: SRC_URL, schema: "pt_bw2" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  try {
    pw = await import(pathToFileURL(resolve(import.meta.dirname, "../../storybook/node_modules/playwright-core/index.mjs")).href);
    if (built) browser = await pw.chromium.launch(process.env.A11Y_BROWSER ? { executablePath: process.env.A11Y_BROWSER } : {});
  } catch (e) {
    console.warn(`tester-board-wave-2: browser tests skipped (${String(e).split("\n")[0]})`);
  }
}, 180_000);
afterAll(async () => {
  await browser?.close();
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS pt_bw2 CASCADE", "pa_src");
});

const q = (o: Any) => ({ source: "wave2", table: "orders", measures: [{ agg: "sum", field: "amount", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const w = (id: string, component: string, query: Any, row = 0) => ({ id, component, props: { title: `W ${id}` }, confidence: 0.9, layout: { col: 0, row, w: 12, h: component === "KpiCard" ? 3 : 4 }, query });
const byMonth = { dimensions: [{ field: "day", alias: "month", bucket: "month" }], orderBy: [{ by: "month", dir: "asc" }] };
const nonNegative = { filters: [{ field: "amount", op: "gte", value: 0 }] };
const byCol = (id: string, col: string, row = 0) => w(id, "BarChart", q({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: col, alias: col }] }), row);

async function dash(widgets: Any[]) {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Wave 2", widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
}
const run = async (d: string, widget: string) => {
  const r = await s.api("POST", `/api/v1/dashboards/${d}/widgets/${widget}/run`, {});
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return r.body as Any;
};
const thread = async (d: string) => (await s.api("GET", `/api/v1/dashboards/${d}/chat`)).body.messages as Any[];
const findings = async (d: string) => (await thread(d)).filter((m) => m.outcome === "propose_merge");
async function turn(d: string, message: string) {
  s.script([json({ outcome: "message", text: "Fine." })]);
  const baseVersion = (await s.api("GET", `/api/v1/dashboards/${d}`)).body.version;
  const r = await s.api("POST", `/api/v1/dashboards/${d}/chat`, { message, baseVersion });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
}
const pick = (d: string, messageId: string, action = "merge") => s.api("POST", `/api/v1/dashboards/${d}/chat/finding`, { messageId, action });
const modelCalls = () => s.fake.requests.filter((r) => r.path === "/api/chat").length;
/** Drops the rules that an earlier test made. */
const noRules = async () => {
  for (const r of (await s.api("GET", `/api/v1/sources/${sourceId}/value-rules`)).body.rules as Any[]) {
    expect((await s.api("DELETE", `/api/v1/sources/${sourceId}/value-rules/${r.id}`)).status).toBe(204);
  }
};

describe("keep-finding-open", () => {
  it("stays open after another message; a request brings it back with no model call and a new latest message", async () => {
    await noRules();
    const d = await dash([byCol("ch", "channel")]);
    await turn(d, "hello");
    await turn(d, "orders per month");
    let all = await findings(d);
    expect(all).toHaveLength(1);
    expect(all[0].detail.open ?? all[0].open).toBe(true);
    const calls = modelCalls();
    await turn(d, "merge the channel spellings");
    expect(modelCalls(), "answered by code").toBe(calls);
    all = await findings(d);
    expect(all).toHaveLength(2);
    expect((await thread(d)).at(-1).id).toBe(all[1].id);
    expect(all.map((f) => f.detail.open ?? f.open)).toEqual([false, true]);
  });

  it("two pending columns: the request with no column asks which one", async () => {
    await noRules();
    const d = await dash([byCol("ch", "channel"), byCol("st", "status", 4)]);
    await turn(d, "hello");
    await turn(d, "merge the status spellings");
    await turn(d, "merge the spellings");
    const last = JSON.stringify((await thread(d)).at(-1));
    expect(last).toContain("Merge the channel spellings");
    expect(last).toContain("Merge the status spellings");
  });

  it("others counts the dashboards that read the column; a group merged elsewhere is merged, elsewhere and 409", async () => {
    await noRules();
    const a = await dash([byCol("ch", "channel")]);
    const b = await dash([byCol("ch", "channel")]);
    await turn(a, "hello");
    await turn(b, "hello");
    const fa = (await findings(a))[0];
    const fb = (await findings(b))[0];
    expect(fa.detail.others ?? fa.others).toBeGreaterThanOrEqual(1);
    expect((await pick(a, fa.id)).status).toBe(200);
    const stale = (await findings(b))[0];
    expect(stale.detail.groups[0]).toMatchObject({ status: "merged", elsewhere: true });
    const again = await pick(b, fb.id);
    expect([again.status, again.body.error]).toEqual([409, "finding_decided"]);
  });
});

describe("left-out-rows-notes: the run result", () => {
  it("leftOut counts the negative rows a cleaning filter dropped; missing is counted before the filter", async () => {
    const d = await dash([w("k", "KpiCard", q(nonNegative)), w("all", "KpiCard", q({}), 3)]);
    const cleaned = await run(d, "k");
    expect(cleaned.leftOut).toEqual([{ field: "amount", count: 3, zeroToo: false }]);
    expect(cleaned.missing).toMatchObject([{ field: "amount", missing: 1, total: 28 }]);
    expect((await run(d, "all")).leftOut).toBeUndefined();
  });

  it("sum_last: only the gaps on the days used are counted, with the day", async () => {
    const snap = { source: "wave2", table: "mrr", measures: [{ agg: "sum_last", field: "mrr_usd", dateField: "day", alias: "mrr" }], dimensions: [{ field: "day", bucket: "month", alias: "month" }], filters: [], orderBy: [{ by: "month", dir: "asc" }], limit: 50 };
    const d = await dash([w("m", "LineChart", snap)]);
    expect((await run(d, "m")).missing).toMatchObject([{ field: "mrr_usd", missing: 2, days: ["2026-10-31"] }]);
  });
});

describe("add-unusual-row-notes: the run result", () => {
  it("rows after today and repeated nines are reported; a total also reports the repeated id", async () => {
    const d = await dash([w("l", "LineChart", q(byMonth)), w("k", "KpiCard", q({}), 4)]);
    const line = await run(d, "l");
    expect(line.unusual).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "after_today", column: "day", count: 2, from: future(10), to: future(12) }),
        expect.objectContaining({ kind: "nines", column: "amount", value: 99999, count: 2, agg: "sum" }),
      ]),
    );
    const kpi = await run(d, "k");
    expect(kpi.repeats).toMatchObject([{ column: "order_id", rows: 28, distinct: 27 }]);
  });

  it("a filter that excludes the unusual rows leaves no unusual field", async () => {
    const d = await dash([w("l", "LineChart", q({ ...byMonth, filters: [{ field: "channel", op: "eq", value: "email" }] }))]);
    expect((await run(d, "l")).unusual).toBeUndefined();
  });
});

describe("on the page", () => {
  async function open(d: string) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1200 }, reducedMotion: "reduce", timezoneId: "UTC", locale: "en-US" });
    const page = await context.newPage();
    await signInWithToken(page, `http://127.0.0.1:${s.port}`, TOKEN);
    await page.goto(`http://127.0.0.1:${s.port}/#/dashboards/${d}`);
    await page.locator("main h1").first().waitFor();
    return { page, context };
  }

  it("one widget shows the excluded-rows note together with the unusual-row notes", async (ctx) => {
    if (!browser) ctx.skip();
    const d = await dash([w("l", "LineChart", q({ ...byMonth, ...nonNegative }))]);
    const { page, context } = await open(d);
    const card = page.getByRole("group", { name: "W l", exact: true });
    await card.getByText("3 rows with a negative amount excluded").waitFor();
    await card.getByText("2 orders are dated after today").waitFor();
    await card.getByText("2 values of 99,999 raise the total").waitFor();
    await context.close();
  });

  it("an older finding keeps its buttons and says how many other dashboards it changes; merged elsewhere folds into one line", async (ctx) => {
    if (!browser) ctx.skip();
    await noRules();
    // only the two dashboards below read `status`
    for (const old of (await s.api("GET", "/api/v1/dashboards")).body.dashboards as Any[]) await s.api("DELETE", `/api/v1/dashboards/${old.id}`);
    const a = await dash([byCol("st", "status")]);
    const b = await dash([byCol("st", "status")]);
    await turn(a, "hello");
    await turn(b, "hello");
    await turn(b, "a later message");
    const first = await open(b);
    const box = first.page.getByRole("textbox", { name: "Message to Ask AI" });
    if (!(await box.isVisible())) await first.page.getByRole("button", { name: "Ask AI" }).first().click();
    await first.page.getByRole("button", { name: "Merge", exact: true }).waitFor();
    await first.page.getByText("The numbers will also change in 1 other dashboard.").waitFor();
    await first.context.close();
    expect((await pick(a, (await findings(a))[0].id)).status).toBe(200);
    const second = await open(b);
    const box2 = second.page.getByRole("textbox", { name: "Message to Ask AI" });
    if (!(await box2.isVisible())) await second.page.getByRole("button", { name: "Ask AI" }).first().click();
    await second.page.getByText("Merged in another dashboard.").waitFor();
    expect(await second.page.getByRole("button", { name: "Merge", exact: true }).count()).toBe(0);
    await second.context.close();
  });
});
