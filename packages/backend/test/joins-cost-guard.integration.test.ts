/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL, freePort } from "./helpers.js";
import { admin, createFixtures, crmBody, SRC_URL, startService, type Service } from "./api-harness.js";

// fk-joins, section 7 (join-hints): a joined run goes through the cost guard as any run does; the one EXPLAIN serves the guard and the hint; a missing index advises and
// never refuses; nothing of a plan is in any output. The child table is named CANARY-TABLE and has an index named CANARY-INDEX (on another column), to look for them.
async function recordingProxy() {
  const target = new URL(DATABASE_URL);
  const sockets = new Set<net.Socket>();
  const seen: string[] = [];
  const server = net.createServer((client) => {
    const upstream = net.connect(Number(target.port || 5432), target.hostname);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("close", () => sockets.delete(s));
      s.on("error", () => s.destroy());
    }
    client.on("data", (d) => {
      seen.push(d.toString("latin1"));
      upstream.write(d);
    });
    upstream.pipe(client);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const u = new URL(SRC_URL);
  u.hostname = "127.0.0.1";
  u.port = String((server.address() as net.AddressInfo).port);
  return { url: u.toString(), seen, reset: () => void seen.splice(0), close: () => { sockets.forEach((s) => s.destroy()); server.close(); } };
}

const CHILD = "CANARY-TABLE";
const q = (over: Record<string, unknown>) => ({ source: "crm", table: CHILD, measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });
const widget = (id: string, component: string, props: object, query: object, row: number) => ({ id, component, props, query, layout: { col: 0, row, w: 4, h: 3 }, confidence: 0.9 });
const WIDGETS = [
  widget("revenue", "DataTable", { title: "Revenue by region", columns: [{ field: "region", label: "Region", type: "text", priority: 1 }, { field: "revenue", label: "Revenue", type: "number", priority: 1 }] },
    q({ joins: [{ table: "jc_customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "jc_customers", alias: "region" }], orderBy: [{ by: "region", dir: "asc" }] }), 0),
  widget("plain", "KpiCard", { title: "Rows" }, q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }), 3),
];

let proxy: Awaited<ReturnType<typeof recordingProxy>>;
const started: { svc: Service; metricsPort: number }[] = [];
let dash = "";
async function boot(env: Record<string, string>, first = false) {
  const metricsPort = await freePort();
  const svc = await startService({ METRICS_PORT: String(metricsPort), ...env }, { reset: first });
  started.push({ svc, metricsPort });
  if (first) {
    const src = await svc.api("POST", "/api/v1/sources", { ...crmBody, url: proxy.url });
    expect(src.status).toBe(201);
    const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Hints", widgets: WIDGETS } });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    dash = d.body.id;
  }
  return { svc, metricsPort };
}
type Booted = Awaited<ReturnType<typeof boot>>;
const run = (b: Booted, id: string) => b.svc.api("POST", `/api/v1/dashboards/${dash}/widgets/${id}/run`);
const metrics = async (b: Booted) => (await fetch(`http://127.0.0.1:${b.metricsPort}/metrics`)).text();
const counter = (text: string, kind: string) => Number(new RegExp(`^paneloom_join_hints_total\\{kind="${kind}"\\} (\\d+)$`, "m").exec(text)?.[1] ?? NaN);
const explains = () => proxy.seen.filter((s) => /EXPLAIN \(FORMAT JSON\)/.test(s)).length;
const PLAN_WORDS = /Seq Scan|Hash Join|Nested Loop|Index Scan|CANARY-INDEX|Plan Rows|Node Type/;

let a: Booted; // refuses by cost
let b: Booted; // within limits, hints on
let c: Booted; // hints off

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.jc_customers (id integer PRIMARY KEY, region text, tax_id text);
     INSERT INTO crm.jc_customers SELECT g, 'r' || (g % 5), 'T' || g FROM generate_series(1, 1000) g;
     CREATE TABLE crm."${CHILD}" AS SELECT g AS id, 1 + g % 1000 AS customer_id, g AS amount FROM generate_series(1, 200000) g;
     ALTER TABLE crm."${CHILD}" ADD PRIMARY KEY (id);
     ALTER TABLE crm."${CHILD}" ADD CONSTRAINT jc_orders_customer_fk FOREIGN KEY (customer_id) REFERENCES crm.jc_customers (id);
     CREATE INDEX "CANARY-INDEX" ON crm."${CHILD}" (amount);
     ANALYZE crm.jc_customers; ANALYZE crm."${CHILD}";
     GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_reader;`,
    "pa_src",
  );
  proxy = await recordingProxy();
  a = await boot({ QUERY_MAX_COST: "1000", QUERY_MAX_ESTIMATED_ROWS: "0", QUERY_INDEX_HINT_ROWS: "1000" }, true);
  b = await boot({ QUERY_INDEX_HINT_ROWS: "1000" });
  c = await boot({ QUERY_INDEX_HINT_ROWS: "0" });
});
afterAll(async () => {
  for (const s of started) await s.svc.stop();
  proxy?.close();
});

describe("a joined widget refused by cost", () => {
  it("is 422 query_too_expensive with the guard's own fields, the source got no DECLARE, and hints carry the index and the view", async () => {
    proxy.reset();
    const before = await metrics(a);
    const r = await run(a, "revenue");
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: "query_too_expensive", reason: "cost" });
    expect(Object.keys(r.body).sort()).toEqual(["error", "estimated", "hints", "limit", "message", "reason"]);
    // the cursor is only ever declared inside the EXPLAIN of the guard: the refused statement itself was not sent
    expect(proxy.seen.filter((x) => /DECLARE paneloom_cursor/.test(x) && !/EXPLAIN/.test(x))).toEqual([]);
    expect(r.body.hints.indexes).toHaveLength(1);
    expect(r.body.hints.indexes[0]).toMatchObject({ table: CHILD, columns: ["customer_id"] });
    expect(r.body.hints.indexes[0].sql).toContain(`CREATE INDEX CONCURRENTLY IF NOT EXISTS "${CHILD}_customer_id_idx" ON "crm"."${CHILD}" ("customer_id");`);
    expect(r.body.hints.view.sql).toContain(`CREATE VIEW "crm"."${CHILD}_with_jc_customers" AS SELECT`);
    expect(r.body.hints.view.sql).not.toContain("tax_id");
    const after = await metrics(a);
    expect(counter(after, "index") - counter(before, "index")).toBe(1);
    expect(counter(after, "view") - counter(before, "view")).toBe(1);
  });
  it("a widget with no join has no hints key, run or refusal", async () => {
    const refused = await run(a, "plain");
    expect(refused.status).toBe(422);
    expect(refused.body).not.toHaveProperty("hints");
    const ok = await run(b, "plain");
    expect(ok.status).toBe(200);
    expect(ok.body).not.toHaveProperty("hints");
  });
});

describe("a missing index alone", () => {
  it("does not refuse: 200 with the rows and the index hint (no view), counted once", async () => {
    const before = await metrics(b);
    const r = await run(b, "revenue");
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.rows).toHaveLength(5);
    expect(r.body.hints.indexes).toHaveLength(1);
    expect(r.body.hints.view).toBeUndefined();
    const after = await metrics(b);
    expect(counter(after, "index") - counter(before, "index")).toBe(1);
    expect(counter(after, "view")).toBe(counter(before, "view"));
  });
  it("sends the same EXPLAINs as without hints: the nodes of the guard's one estimate are used", async () => {
    proxy.reset();
    await run(b, "revenue");
    const withHints = explains();
    proxy.reset();
    await run(c, "revenue");
    expect(explains()).toBe(withHints); // the main query's EXPLAIN and one for each guarded extra, whatever the hints
    expect(withHints).toBeGreaterThanOrEqual(1);
  });
  it("with hints off: the guard asks for no nodes, the body has no hints and the counter does not move", async () => {
    const before = await metrics(c);
    const r = await run(c, "revenue");
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty("hints");
    expect(counter(await metrics(c), "index")).toBe(counter(before, "index"));
  });
  it("the export and the copy add nothing", async () => {
    const copy = await b.svc.api("POST", `/api/v1/dashboards/${dash}/widgets/revenue/copy`);
    expect(copy.status).toBe(200);
    expect(JSON.stringify(copy.body)).not.toContain("hints");
    const exp = await b.svc.api("POST", `/api/v1/dashboards/${dash}/widgets/revenue/export?format=csv`);
    expect(exp.status).toBe(200);
    expect(String(exp.body)).not.toContain("CREATE INDEX");
  });
});

// Security: nothing of a plan (a node type, an index name) is in any output; the table name only where the widget's own sql has it
describe("nothing of the plan leaks", () => {
  it("not the body, the audit rows, the log or /metrics", async () => {
    for (const x of [a, b]) {
      const r = await run(x, "revenue");
      const { sql, displaySql, hints, ...rest } = r.body as any;
      void sql; void displaySql; void hints;
      expect(JSON.stringify(rest)).not.toMatch(PLAN_WORDS);
      expect(JSON.stringify(rest)).not.toContain(CHILD);
      expect(JSON.stringify(r.body)).not.toMatch(PLAN_WORDS);
    }
    const audit = await b.svc.api("GET", "/api/v1/runs?limit=100");
    expect(JSON.stringify(audit.body)).not.toMatch(PLAN_WORDS);
    for (const x of [a, b, c]) {
      expect(x.svc.proc.stdout() + x.svc.proc.stderr()).not.toMatch(PLAN_WORDS);
      expect(await metrics(x)).not.toMatch(PLAN_WORDS);
      expect(await metrics(x)).not.toContain(CHILD);
    }
  });
});
