import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of per-resource-access 1d-ii (the routes that read the schema need `use` on the source), written by
 * the tester from resource-access "A dashboard grant runs what is saved; the schema needs the source grant" ("The chat
 * thread needs the source", "An editor without the source cannot change the dashboard", "No source facts in a run
 * answer", "Copy for AI is cut"), copy-for-ai "A caller without use on the source", dashboards-api (a source move needs
 * `use` on both sides) and the 1d-ii note. `restricted` and the grants are set with SQL. Schema pt_u, dropped at the end.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
let crm = "";
let hr = "";
const Q = (o: Record<string, unknown>) => ({ source: "hr", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 1, ...o });
const JOINED = { id: "joined", component: "KpiCard", props: { title: "Region total" }, query: Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "total" }], filters: [{ field: "region", table: "customers", op: "eq", value: "R1" }] }), layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 };
const TICKETS = { id: "tickets", component: "KpiCard", props: { title: "Tickets" }, query: Q({ table: "tickets", measures: [{ agg: "count", alias: "n" }] }), layout: { col: 3, row: 0, w: 3, h: 2 }, confidence: 0.9 };
const docOf = (title: string, widgets: Any[]) => ({ version: 2, title, widgets });
const newDash = async (src: string, title: string, widgets: Any[], who?: string) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: docOf(title, widgets) }, who ? as(who) : {});
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const restrict = (id: string) => q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [id]);
const grant = (id: string, who: string, level: string) => q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, $3) ON CONFLICT (dashboard_id, principal_kind, principal_id) DO UPDATE SET level = EXCLUDED.level", [id, tok[who]!.id, level]);
const use = (who: string, on: boolean) =>
  on ? q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'use') ON CONFLICT DO NOTHING", [hr, tok[who]!.id]) : q("DELETE FROM source_grants WHERE source_id = $1 AND principal_id = $2", [hr, tok[who]!.id]);

async function start(env: Record<string, string> = {}, reset = true) {
  await s?.stop();
  s = await startService({ QUERY_INDEX_HINT_ROWS: "1000", ...env }, { reset });
}

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE SCHEMA pt_u;
     CREATE TABLE pt_u.customers (id int PRIMARY KEY, region text);
     CREATE TABLE pt_u.orders (id int PRIMARY KEY, customer_id int CONSTRAINT pt_u_orders_customer_fk REFERENCES pt_u.customers(id), amount numeric);
     CREATE TABLE pt_u.salaries (id int PRIMARY KEY, person text, amount numeric);
     CREATE TABLE pt_u.tickets (id int PRIMARY KEY, ticket_no int, title text);
     INSERT INTO pt_u.customers SELECT g, 'R' || g FROM generate_series(1, 100) g;
     INSERT INTO pt_u.orders SELECT g, 1 + g % 100, g % 7 FROM generate_series(1, 200000) g;
     INSERT INTO pt_u.salaries VALUES (1, 'a', 100);
     INSERT INTO pt_u.tickets SELECT g, g % 380, 't' FROM generate_series(1, 400) g;
     ANALYZE pt_u.customers; ANALYZE pt_u.orders; ANALYZE pt_u.tickets;
     GRANT USAGE ON SCHEMA pt_u TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_u TO pa_reader;`,
    "pa_src",
  );
  await start();
  crm = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  hr = (await s.api("POST", "/api/v1/sources", { name: "HR", key: "hr", type: "postgres", url: SRC_URL, schema: "pt_u" })).body.id;
  await q("UPDATE sources SET access = 'restricted' WHERE id = $1", [hr]);
  for (const [name, role] of [["viewer", "viewer"], ["editor", "editor"]] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-u-${name}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[name] = { token: t.body.token, id: t.body.id };
  }
}, 180_000);
afterAll(async () => {
  await s?.stop();
  await admin("DROP SCHEMA IF EXISTS pt_u CASCADE", "pa_src");
});

describe("the chat thread needs the source", () => {
  it("view without use: GET /chat is 404 source_not_found; with use it is 200 with the thread", async () => {
    const B = await newDash(hr, "pt chat", [TICKETS]);
    const v = (await s.api("GET", `/api/v1/dashboards/${B}`)).body.version;
    s.script([json({ outcome: "message", text: "Tickets are the rows of the tickets table." })]);
    const posted = await s.api("POST", `/api/v1/dashboards/${B}/chat`, { message: "What is a ticket?", baseVersion: v });
    expect(posted.status, JSON.stringify(posted.body).slice(0, 200)).toBe(200);
    await restrict(B);
    await grant(B, "viewer", "view");
    const no = await s.api("GET", `/api/v1/dashboards/${B}/chat`, undefined, as("viewer"));
    expect([no.status, no.body.error]).toEqual([404, "source_not_found"]);
    await use("viewer", true);
    try {
      const yes = await s.api("GET", `/api/v1/dashboards/${B}/chat`, undefined, as("viewer"));
      expect(yes.status).toBe(200);
      expect(yes.body.messages.length).toBeGreaterThan(0);
    } finally {
      await use("viewer", false);
    }
  });
});

describe("edit without use", () => {
  it("chat POST, widget edit and PUT are 404 source_not_found with no model call; with use they pass the access check", async () => {
    const B = await newDash(hr, "pt edit", [TICKETS]);
    await restrict(B);
    await grant(B, "editor", "edit");
    const model0 = s.fake.requests.length;
    const calls = [
      ["POST", "/chat", { message: "Add a count", baseVersion: 1 }],
      ["POST", `/widgets/${TICKETS.id}/edit`, { instruction: "Rename it" }],
      ["PUT", "", { baseVersion: 1, dashboard: docOf("pt edit 2", [TICKETS]) }],
    ] as const;
    for (const [m, p, b] of calls) {
      const r = await s.api(m, `/api/v1/dashboards/${B}${p}`, b, as("editor"));
      expect([r.status, r.body.error], `${m} ${p}`).toEqual([404, "source_not_found"]);
    }
    expect(s.fake.requests.length, "no model call").toBe(model0);
    await use("editor", true);
    try {
      const put = await s.api("PUT", `/api/v1/dashboards/${B}`, { baseVersion: 1, dashboard: docOf("pt edit 2", [TICKETS]) }, as("editor"));
      expect(put.status, JSON.stringify(put.body).slice(0, 200)).toBe(200);
    } finally {
      await use("editor", false);
    }
  });
});

describe("a source move needs use on both sides", () => {
  it("onto a hidden source without use: 404 source_not_found; with use it moves", async () => {
    const M = await newDash(crm, "pt move in", [], "editor");
    const no = await s.api("PUT", `/api/v1/dashboards/${M}`, { baseVersion: 1, dashboard: docOf("pt move in", []), sourceId: hr }, as("editor"));
    expect([no.status, no.body.error]).toEqual([404, "source_not_found"]);
    expect((await q("SELECT source_id FROM dashboards WHERE id = $1", [M]))[0].source_id).toBe(crm);
    await use("editor", true);
    try {
      const yes = await s.api("PUT", `/api/v1/dashboards/${M}`, { baseVersion: 1, dashboard: docOf("pt move in", []), sourceId: hr }, as("editor"));
      expect(yes.status, JSON.stringify(yes.body).slice(0, 200)).toBe(200);
      expect((await q("SELECT source_id FROM dashboards WHERE id = $1", [M]))[0].source_id).toBe(hr);
    } finally {
      await use("editor", false);
    }
  });

  it("off a hidden source without use: 404 source_not_found, the dashboard stays", async () => {
    const M = await newDash(hr, "pt move out", []);
    await restrict(M);
    await grant(M, "editor", "edit");
    const r = await s.api("PUT", `/api/v1/dashboards/${M}`, { baseVersion: 1, dashboard: docOf("pt move out", []), sourceId: crm }, as("editor"));
    expect([r.status, r.body.error]).toEqual([404, "source_not_found"]);
    expect((await q("SELECT source_id FROM dashboards WHERE id = $1", [M]))[0].source_id).toBe(hr);
  });
});

describe("Copy for AI is cut without use", () => {
  it("the schema lines name the widget's tables (orders, customers) and never salaries or tickets; with use they name them all", async () => {
    const B = await newDash(hr, "pt copy", [JOINED]);
    await restrict(B);
    await grant(B, "viewer", "view");
    // the schema part of the copy is "Schema:" then "table <name>" lines, each followed by its "  column: type" lines
    const tablesOf = (text: string) => [...text.slice(text.indexOf("\nSchema:")).matchAll(/\ntable (\w+)/g)].map((m) => m[1]!).sort();
    const cut = await s.api("POST", `/api/v1/dashboards/${B}/widgets/${JOINED.id}/copy`, {}, as("viewer"));
    expect(cut.status, JSON.stringify(cut.body).slice(0, 200)).toBe(200);
    const text = JSON.stringify(cut.body);
    expect(text).not.toContain("salaries");
    expect(text).not.toContain("tickets");
    expect(tablesOf(String(cut.body.forAi))).toEqual(["customers", "orders"]);
    expect(String(cut.body.forAi), "the source name is kept").toContain("HR");
    await use("viewer", true);
    try {
      const full = await s.api("POST", `/api/v1/dashboards/${B}/widgets/${JOINED.id}/copy`, {}, as("viewer"));
      expect(tablesOf(String(full.body.forAi))).toEqual(["customers", "orders", "salaries", "tickets"]);
    } finally {
      await use("viewer", false);
    }
  });
});

describe("no source facts in a run answer without use", () => {
  let B = "";
  beforeAll(async () => {
    B = await newDash(hr, "pt facts", [JOINED, TICKETS]);
    await restrict(B);
    await grant(B, "viewer", "view");
  });

  it("with use: the joined run has hints and the ticket count has repeats; without use neither, and the run is still 200", async () => {
    await use("viewer", true);
    let withUse: Any;
    try {
      withUse = {
        joined: (await s.api("POST", `/api/v1/dashboards/${B}/widgets/${JOINED.id}/run`, {}, as("viewer"))).body,
        tickets: (await s.api("POST", `/api/v1/dashboards/${B}/widgets/${TICKETS.id}/run`, {}, as("viewer"))).body,
      };
    } finally {
      await use("viewer", false);
    }
    expect(withUse.joined.hints?.indexes?.length, "the control: hints with use").toBeGreaterThan(0);
    expect(withUse.tickets.repeats, "the control: repeats with use").toBeDefined();
    const j = await s.api("POST", `/api/v1/dashboards/${B}/widgets/${JOINED.id}/run`, {}, as("viewer"));
    const t = await s.api("POST", `/api/v1/dashboards/${B}/widgets/${TICKETS.id}/run`, {}, as("viewer"));
    expect([j.status, t.status]).toEqual([200, 200]);
    expect(j.body).not.toHaveProperty("hints");
    expect(t.body).not.toHaveProperty("repeats");
    expect(JSON.stringify(j.body)).not.toContain("pt_u_orders_customer_fk");
  });

  it("the cost refusal: hints.view with use, no hints without use; the numbers and the message are the same", async () => {
    await start({ QUERY_MAX_COST: "10" }, false);
    const no = await s.api("POST", `/api/v1/dashboards/${B}/widgets/${JOINED.id}/run`, {}, as("viewer"));
    await use("viewer", true);
    let yes: Any;
    try {
      yes = await s.api("POST", `/api/v1/dashboards/${B}/widgets/${JOINED.id}/run`, {}, as("viewer"));
    } finally {
      await use("viewer", false);
    }
    expect([yes.status, yes.body.error]).toEqual([422, "query_too_expensive"]);
    expect(typeof yes.body.hints?.view?.sql, "the control: a view hint with use").toBe("string");
    expect([no.status, no.body.error]).toEqual([422, "query_too_expensive"]);
    expect(no.body).not.toHaveProperty("hints");
    expect(no.body).toEqual(Object.fromEntries(Object.entries(yes.body).filter(([k]) => k !== "hints")));
  });
});
