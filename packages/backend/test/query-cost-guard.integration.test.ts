import net from "node:net";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATABASE_URL, freePort, get } from "./helpers.js";
import { admin, createFixtures, crmBody, SRC_URL, startService, type Service } from "./api-harness.js";

/** A TCP forwarder to the test database that keeps every statement the client sends (as text), so a test can see what reached the source. */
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
  return {
    url: u.toString(),
    seen,
    reset: () => void seen.splice(0),
    close: () => {
      sockets.forEach((s) => s.destroy());
      server.close();
    },
  };
}

const q = (over: Record<string, unknown>) => ({ source: "crm", table: "canary_big", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...over });
const table = (id: string, query: object, row: number) => ({
  id, component: "DataTable", confidence: 0.9, layout: { col: 0, row, w: 4, h: 3 }, query,
  props: { title: id, columns: [{ field: "id", label: "Id", type: "text", priority: 1 }, { field: "note", label: "Note", type: "text", priority: 1 }] },
});
const raw = [{ field: "id", alias: "id" }, { field: "note", alias: "note" }];
const WIDGETS = [
  table("heavy", q({ dimensions: raw, orderBy: [{ by: "note", dir: "asc" }] }), 0),
  table("cheap", q({ dimensions: raw }), 3),
];

let proxy: Awaited<ReturnType<typeof recordingProxy>>;
const started: Service[] = [];
async function boot(env: Record<string, string>): Promise<{ svc: Service; dash: string; metricsPort: number }> {
  const metricsPort = await freePort();
  const svc = await startService({ METRICS_PORT: String(metricsPort), ...env });
  started.push(svc);
  const src = await svc.api("POST", "/api/v1/sources", { ...crmBody, url: proxy.url });
  expect(src.status).toBe(201);
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Cost guard", widgets: WIDGETS } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  return { svc, dash: d.body.id, metricsPort };
}
const run = (s: { svc: Service; dash: string }, id: string) => s.svc.api("POST", `/api/v1/dashboards/${s.dash}/widgets/${id}/run`);
const metricsOf = async (port: number) => (await fetch(`http://127.0.0.1:${port}/metrics`)).text();
const count = (text: string, series: string) => Number(new RegExp(`^${series.replace(/[{}"=]/g, "\\$&")} (\\d+)$`, "m").exec(text)?.[1] ?? NaN);

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE TABLE crm.canary_big AS SELECT g AS id, md5(g::text) AS note FROM generate_series(1, 200000) g;
     ALTER TABLE crm.canary_big ADD PRIMARY KEY (id);
     ANALYZE crm.canary_big;
     GRANT SELECT ON crm.canary_big TO pa_reader;`,
    "pa_src",
  );
  proxy = await recordingProxy();
});
afterAll(async () => {
  for (const s of started) await s.stop();
  proxy?.close();
});

describe("the query cost guard on the run route", () => {
  it("SECURITY: a heavy widget is refused before any DECLARE reaches the source, and nothing of the plan leaks", async () => {
    const a = await boot({ QUERY_MAX_COST: "1000", QUERY_MAX_ESTIMATED_ROWS: "0", EXPLAIN_TIMEOUT: "1" });
    proxy.reset();
    const r = await run(a, "heavy");
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: "query_too_expensive", reason: "cost", limit: 1000 });
    expect(r.body.estimated).toBeGreaterThan(1000);
    expect(r.body.message).toMatch(/^This query is expected to be very heavy for the data source \(estimated cost about [\d.]+ (thousand|million); the limit is 1 thousand\)\. Narrow the period or add a filter\.$/);
    const sent = proxy.seen.join("\n");
    expect(sent).toContain("EXPLAIN (FORMAT JSON) DECLARE paneloom_cursor");
    // no statement of the widget ran: only the EXPLAIN carries the table
    for (const chunk of proxy.seen.filter((c) => c.includes("canary_big"))) expect(chunk, chunk.slice(0, 80)).toContain("EXPLAIN (FORMAT JSON)");

    const runs = await a.svc.api("GET", "/api/v1/runs?kind=run");
    const entry = runs.body.runs[0];
    expect(entry).toMatchObject({ status: "refused", widgetId: "heavy" });
    expect(entry.text).toMatch(/^Estimated cost \d+ \(limit 1000\), \d+ rows held \(limit off\)$/);
    expect(entry.sql).toContain("canary_big");
    // the answer, the audit text, the log and /metrics hold none of the table, a node type or an index name
    const metrics = await metricsOf(a.metricsPort);
    const logs = a.svc.proc.stdout() + a.svc.proc.stderr();
    for (const text of [JSON.stringify(r.body), entry.text, metrics, logs]) expect(text).not.toMatch(/canary_big|Seq Scan|Index Scan|Sort|Plan Rows|canary_big_pkey/);

    expect((await run(a, "cheap")).status).toBe(200);
    const m = await metricsOf(a.metricsPort);
    expect(count(m, 'paneloom_query_guard_total{result="refused"}')).toBe(1);
    expect(count(m, 'paneloom_query_guard_total{result="passed"}')).toBeGreaterThanOrEqual(1);
    expect(count(m, 'paneloom_runs_total{kind="run",status="refused"}')).toBe(1);
    expect(count(m, 'paneloom_source_queries_total{status="refused"}')).toBe(1);
    expect(count(m, 'paneloom_query_guard_total{result="unavailable"}')).toBe(0);
  }, 120_000);

  it("rows: the limit and the message come from the rows measure", async () => {
    const b = await boot({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "100000" });
    const r = await run(b, "heavy");
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ reason: "rows", limit: 100000 });
    expect(r.body.message).toBe("This query is expected to sort or group about 200 thousand rows. The limit is 100 thousand. Narrow the period or add a filter.");
    expect((await run(b, "cheap")).status).toBe(200);
  }, 120_000);

  it("both limits off: no EXPLAIN is sent and the heavy widget runs", async () => {
    const c = await boot({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "0" });
    proxy.reset();
    expect((await run(c, "heavy")).status).toBe(200);
    expect(proxy.seen.join("\n")).not.toContain("EXPLAIN");
    expect(count(await metricsOf(c.metricsPort), 'paneloom_query_guard_total{result="passed"}')).toBe(0);
  }, 120_000);

  it("an EXPLAIN that cannot finish is a 504 query_timeout, audited timeout", async () => {
    const d = await boot({ QUERY_MAX_COST: "1000", QUERY_MAX_ESTIMATED_ROWS: "0", EXPLAIN_TIMEOUT: "1" });
    const u = new URL(DATABASE_URL);
    u.pathname = "/pa_src";
    const holder = new pg.Client({ connectionString: u.toString() });
    await holder.connect();
    await holder.query("BEGIN");
    await holder.query("LOCK TABLE crm.canary_big IN ACCESS EXCLUSIVE MODE");
    try {
      const t0 = Date.now();
      const r = await run(d, "heavy");
      expect([r.status, r.body.error]).toEqual([504, "query_timeout"]);
      expect(Date.now() - t0).toBeLessThan(15_000);
    } finally {
      await holder.query("ROLLBACK");
      await holder.end();
    }
    const runs = await d.svc.api("GET", "/api/v1/runs?kind=run");
    expect(runs.body.runs[0].status).toBe("timeout");
    expect((await run(d, "cheap")).status).toBe(200);
  }, 120_000);
});

describe("the metrics endpoint", () => {
  it("has the series at 0 with a service that has run nothing", async () => {
    const port = await freePort();
    const e = await startService({ METRICS_PORT: String(port) });
    started.push(e);
    await get(port, "/metrics");
    const text = await metricsOf(port);
    for (const r of ["passed", "refused", "refused_extra", "unavailable"]) expect(count(text, `paneloom_query_guard_total{result="${r}"}`)).toBe(0);
  }, 60_000);
});
