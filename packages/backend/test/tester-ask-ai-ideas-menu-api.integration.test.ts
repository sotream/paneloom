import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box API tests of openspec/changes/ask-ai-ideas-menu (#1194): `GET /api/v1/sources/{id}/suggestions?all=true` ("Ideas come from the
 * source, with no model call", chat-panel delta). Written from the delta specs and the tester tasks only. No billed model call: the
 * harness's fake model counts what reaches it. Skipped like every integration suite when TEST_DATABASE_URL is not set.
 * the errors).
 * Repeated texts follow openspec/changes/ideas-repeated-table-name ("Repeated idea texts carry the table name").
 */

type Idea = { text: string; type: string };
let s: Service;
const ids: Record<string, string> = {};
const tok: Record<string, string> = {};
const GRANT = (schema: string) => `GRANT USAGE ON SCHEMA ${schema} TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA ${schema} TO pa_reader;`;
const CATS = ["status", "region", "channel", "plan", "country", "segment", "tier"];
const SCHEMAS: Record<string, string> = {
  // two measures, two categories, no time column
  im_orders: `CREATE TABLE im_orders.orders (amount numeric, quantity integer, status text, region text);
    INSERT INTO im_orders.orders SELECT g * 10, g, (ARRAY['new','paid','sent','done','void'])[1 + g % 5], (ARRAY['north','south','east'])[1 + g % 3] FROM generate_series(1, 30) g;`,
  // the same table plus a time column and a second table that yields the same text "Total amount"
  im_two: `CREATE TABLE im_two.orders (amount numeric, status text, created_at timestamptz);
    INSERT INTO im_two.orders SELECT g * 10, (ARRAY['new','paid','sent','done','void'])[1 + g % 5], now() - g * interval '1 day' FROM generate_series(1, 30) g;
    CREATE TABLE im_two.refunds (amount numeric, reason text, refunded_at timestamptz);
    INSERT INTO im_two.refunds SELECT g, (ARRAY['late','broken','other'])[1 + g % 3], now() - g * interval '1 day' FROM generate_series(1, 30) g;
    CREATE TABLE im_two.credits (credit_value numeric, created_at timestamptz);
    INSERT INTO im_two.credits SELECT g, now() - g * interval '1 day' FROM generate_series(1, 30) g;`,
  // both tables yield "Total amount", only orders yields "Total quantity"
  im_repeat: `CREATE TABLE im_repeat.orders (amount numeric, quantity integer); CREATE TABLE im_repeat.refunds (amount numeric);`,
  // two tables with the same readable name "orders"
  im_same: `CREATE TABLE im_same.orders (amount numeric); CREATE TABLE im_same."Orders" (amount numeric);`,
  // several-word and acronym table names; "AMOUNT" repeats "amount" only case-insensitively
  im_names: `CREATE TABLE im_names.api_calls (amount numeric); CREATE TABLE im_names.customer_refunds ("AMOUNT" numeric); CREATE TABLE im_names.sales_orders (amount numeric);`,
  // 101 tables x 5 measures: more than 500 ideas
  im_many: Array.from({ length: 101 }, (_, i) => `CREATE TABLE im_many.t_${i} (m1 numeric, m2 numeric, m3 numeric, m4 numeric, m5 numeric);`).join(" "),
  // two measures x seven categories = 14 BarChart ideas
  im_wide: `CREATE TABLE im_wide.sales (amount numeric, quantity integer, ${CATS.map((c) => `${c} text`).join(", ")});
    INSERT INTO im_wide.sales SELECT g * 10, g, ${CATS.map((_, i) => `(ARRAY['a','b','c'])[1 + (g + ${i}) % 3]`).join(", ")} FROM generate_series(1, 30) g;`,
};

beforeAll(async () => {
  await createFixtures();
  for (const [schema, sql] of Object.entries(SCHEMAS)) await admin(`CREATE SCHEMA ${schema}; ${sql} ${GRANT(schema)}`, "pa_src");
  s = await startService();
  for (const schema of Object.keys(SCHEMAS)) {
    const r = await s.api("POST", "/api/v1/sources", { name: schema, key: schema, type: "postgres", url: SRC_URL, schema });
    expect(r.status, schema).toBe(201);
    ids[schema] = r.body.id;
  }
  const crm = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  ids.crm = crm.body.id;
  for (const role of ["viewer", "editor"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `im-${role}`, role, expiresInDays: 1 });
    tok[role] = t.body.token;
  }
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

const get = (key: string, query = "", init?: { token?: string | null }) => s.api("GET", `/api/v1/sources/${ids[key] ?? key}/suggestions${query}`, undefined, init);
const all = async (key: string): Promise<Idea[]> => {
  const r = await get(key, "?all=true");
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  expect(Object.keys(r.body)).toEqual(["suggestions"]);
  return r.body.suggestions;
};
const texts = (x: Idea[], type?: string) => x.filter((i) => !type || i.type === type).map((i) => i.text);
const dflt = async (key: string): Promise<Idea[]> => (await get(key)).body.suggestions;

describe("GET /sources/{id}/suggestions?all=true (ask-ai-ideas-menu)", () => {
  it("two measures and two categories: Numbers and Breakdowns (the card idea first in each category); a table with no time column has no LineChart", async () => {
    const r = await all("im_orders");
    expect(texts(r, "KpiCard")).toEqual(["Total amount", "Total quantity"]);
    expect(texts(r, "BarChart")).toEqual(["Quantity by status", "Amount by status", "Quantity by region", "Amount by region"]);
    expect(texts(r, "LineChart")).toEqual([]);
    expect(texts(r, "DataTable")).toEqual(["Top 10 orders by amount"]);
  });

  it("the ideas of the four start-screen cards are the first of each type, with the same text", async () => {
    // holds on main too (all=true is ignored there); must keep holding
    for (const k of ["im_orders", "im_two", "im_wide", "crm"]) {
      const d = await dflt(k);
      const a = await all(k);
      // the same text before any table name
      for (const i of d) expect(texts(a, i.type)[0]!.replace(/, .*$/, ""), `${k}: ${i.type}`).toBe(i.text);
      expect(a.length, k).toBeGreaterThanOrEqual(d.length);
    }
  });

  it("a source of seven categories and two measures gives all 14 BarChart ideas, no cap per type", async () => {
    const bars = texts(await all("im_wide"), "BarChart");
    expect(bars).toHaveLength(14);
    expect(new Set(bars.map((t) => t.toLowerCase())).size).toBe(14);
  });

  it("several tables: the ideas of every table, the main table's first in each type, one DataTable per table, repeated texts named by table", async () => {
    const a = await all("im_two");
    const d = await dflt("im_two");
    // "Total amount" and "Amount per month" come from orders and refunds: both stay, each named; other texts stay plain
    // credits is the main table (first in schema order with a measure and a time): its card idea is first
    expect(texts(a, "KpiCard")[0]).toBe("Total credit value");
    expect(texts(a, "KpiCard").sort()).toEqual(["Total amount, orders", "Total amount, refunds", "Total credit value"]);
    expect(texts(a, "LineChart").sort()).toEqual(["Amount per month, orders", "Amount per month, refunds", "Credit value per month"]);
    expect(texts(a, "DataTable").sort()).toEqual(["Latest credits", "Latest orders", "Latest refunds"]);
    // the default answer has no table name
    expect(d.find((i) => i.type === "KpiCard")!.text).toBe("Total credit value");
    const lower = a.map((i) => i.text.toLowerCase());
    expect(new Set(lower).size).toBe(lower.length);
  });

  it("only repeated texts get the table name (Numbers of the scenario, in this order)", async () => {
    expect(texts(await all("im_repeat"), "KpiCard")).toEqual(["Total amount, orders", "Total quantity", "Total amount, refunds"]);
  });

  it("two tables with the same readable name: the repeated text shows once, with no table name", async () => {
    const a = await all("im_same");
    expect(texts(a, "KpiCard")).toEqual(["Total amount"]);
    expect(a.every((i) => !i.text.includes(", "))).toBe(true);
  });

  it("the table name is the whole readable name as inside a sentence, never the raw name; repeats are found case-insensitively", async () => {
    const a = await all("im_names");
    expect(texts(a, "KpiCard").sort()).toEqual(["Total AMOUNT, customer refunds", "Total amount, API calls", "Total amount, sales orders"]);
    expect(a.filter((i) => /_/.test(i.text))).toEqual([]);
  });

  it("the limit of 500 ideas is unchanged", async () => {
    expect(await all("im_many")).toHaveLength(500);
  });

  it("the answer has the same shape as the default one: { suggestions: [{ text, type }] }, every type one of the four, no other fields", async () => {
    // holds on main too (all=true is ignored there); must keep holding
    for (const k of Object.keys(ids)) {
      const a = await all(k);
      expect(a.length, k).toBeGreaterThan(0);
      for (const i of a) {
        expect(Object.keys(i).sort(), k).toEqual(["text", "type"]);
        expect(["KpiCard", "LineChart", "BarChart", "DataTable"], k).toContain(i.type);
      }
      // more than the default only when there is more to give
      expect(a.length, k).toBeGreaterThanOrEqual((await dflt(k)).length);
    }
  });

  it("a source with two measures gives more than four ideas (the default stays at four)", async () => {
    expect((await all("im_orders")).length).toBeGreaterThan(4);
    expect((await dflt("im_orders")).length).toBeLessThanOrEqual(4);
  });

  it("no model call: neither the default nor the all=true request reaches the fake model, and nothing is stored", async () => {
    const before = s.fake.requests.length;
    const rows = () => withClient(async (c) => (await c.query("SELECT (SELECT count(*) FROM dashboards) AS d, (SELECT count(*) FROM sources) AS s")).rows[0]);
    const was = await rows();
    for (const q of ["", "?all=true"]) for (const k of Object.keys(ids)) await get(k, q);
    expect(s.fake.requests.length).toBe(before);
    expect(await rows()).toEqual(was);
  });

  it("read-only: the route takes no write method", async () => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) {
      const r = await s.api(m, `/api/v1/sources/${ids.crm}/suggestions?all=true`, m === "DELETE" ? undefined : {});
      expect([404, 405], m).toContain(r.status);
    }
  });
});

describe("GET /sources/{id}/suggestions (default, unchanged)", () => {
  it("answers at most four, one per type, distinct texts, as before", async () => {
    for (const k of Object.keys(ids)) {
      const r = await get(k);
      expect(r.status, k).toBe(200);
      expect(Object.keys(r.body)).toEqual(["suggestions"]);
      const x: Idea[] = r.body.suggestions;
      expect(x.length, k).toBeLessThanOrEqual(4);
      expect(new Set(x.map((i) => i.type)).size, k).toBe(x.length);
    }
  });
  it("a source of two measures still answers its four cards, with the first measure", async () => {
    const d = await dflt("im_orders");
    expect(d.map((i) => i.type)).toEqual(["KpiCard", "BarChart", "DataTable"]);
    expect(d[0]!.text).toBe("Total amount");
    expect(d[2]!.text).toBe("Top 10 orders by amount");
  });
});

describe("?all=true: the same access and errors as the default route", () => {
  it("an unknown source is 404 and no token is 401, as for the default", async () => {
    const unknown = "00000000-0000-4000-8000-000000000000";
    for (const q of ["", "?all=true"]) {
      expect((await get(unknown, q)).status, `unknown ${q}`).toBe(404);
      expect((await get("crm", q, { token: null })).status, `no token ${q}`).toBe(401);
    }
  });
  it("viewer and editor tokens read it as they read the default one", async () => {
    for (const who of ["viewer", "editor"]) {
      const d = await get("crm", "", { token: tok[who] });
      const a = await get("crm", "?all=true", { token: tok[who] });
      expect(a.status, who).toBe(d.status);
      expect(d.status, who).toBe(200);
    }
  });
  it("a restricted source without a grant answers ?all=true exactly as it answers the default route (status and error body)", async () => {
    const id = (await s.api("POST", "/api/v1/sources", { name: "Closed", key: "closed", type: "postgres", url: SRC_URL, schema: "crm" })).body.id as string;
    await withClient((c) => c.query("UPDATE sources SET access = 'restricted' WHERE id = $1", [id]));
    for (const who of ["viewer", "editor"]) {
      const d = await s.api("GET", `/api/v1/sources/${id}/suggestions`, undefined, { token: tok[who] });
      const a = await s.api("GET", `/api/v1/sources/${id}/suggestions?all=true`, undefined, { token: tok[who] });
      expect(a.status, who).toBe(d.status);
      expect(a.body, who).toEqual(d.body);
      expect(d.status, `${who} has no grant`).not.toBe(200);
    }
    // the static admin token sees everything, with all=true too
    expect((await s.api("GET", `/api/v1/sources/${id}/suggestions?all=true`)).status).toBe(200);
  });
});
