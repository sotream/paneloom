import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { freePort } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of the notice canaries, written by the tester from notification-delivery "Canaries" (a source whose
 * rows hold CANARY-ROW and, in a hidden column, CANARY-HIDDEN; an alert and a report on KPI cards; a recipient and a
 * webhook: "none contains CANARY-ROW, CANARY-HIDDEN, SQL text, a parameter, the source's host or name"), jobs-api
 * "History holds no secrets" and webhook-channel "The answer is not echoed". The notices go out through the test sends
 * (the same senders and renderers as a fire) with the scheduler off. CANARY-ROW is also the filter parameter of a KPI.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
let answer: { status: number; body: string; headers: Record<string, string> } = { status: 204, body: "", headers: {} };
const received: string[] = [];
let sourceId = "";
let dashId = "";
let metricsPort = 0;
const SRC = new URL(SRC_URL);
const SRC_ADDR = `${SRC.hostname}:${SRC.port}`;
const Q = (o: Record<string, unknown>) => ({ source: "shop", table: "notes", measures: [], dimensions: [], filters: [], orderBy: [], limit: 1, ...o });
const WIDGETS = [
  { id: "canary-count", component: "KpiCard", props: { title: "Flagged notes" }, query: Q({ measures: [{ agg: "count", alias: "n" }], filters: [{ field: "body", op: "eq", value: "CANARY-ROW" }] }), layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 },
  { id: "total", component: "KpiCard", props: { title: "Total amount" }, query: Q({ measures: [{ agg: "sum", field: "amount", alias: "total" }] }), layout: { col: 3, row: 0, w: 3, h: 2 }, confidence: 0.9 },
];
const CANARIES: (string | RegExp)[] = ["CANARY-ROW", "CANARY-HIDDEN", "CANARY-SRCNAME", SRC_ADDR, "CANARY-RESPONSE", "CANARY-HEADER", /\bSELECT\b/, /"notes"\./, "pt_n"];
const clean = (label: string, text: string, list = CANARIES) => {
  for (const c of list) {
    if (typeof c === "string") expect(text, `${label}: ${c}`).not.toContain(c);
    else expect(text, `${label}: ${c}`).not.toMatch(c);
  }
};

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE SCHEMA pt_n;
     CREATE TABLE pt_n.notes (id int PRIMARY KEY, body text, secret_note text, amount numeric);
     INSERT INTO pt_n.notes VALUES (1, 'CANARY-ROW', 'CANARY-HIDDEN', 10), (2, 'CANARY-ROW', 'CANARY-HIDDEN', 20), (3, 'plain', 'CANARY-HIDDEN', 12);
     GRANT USAGE ON SCHEMA pt_n TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_n TO pa_reader;`,
    "pa_src",
  );
  const cert = makeCert("localhost", "DNS:localhost");
  const caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => {
      received.push(b);
      res.writeHead(answer.status, answer.headers).end(answer.body);
    });
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  metricsPort = await freePort();
  s = await startService({
    METRICS_PORT: String(metricsPort),
    SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort}`, WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1", NODE_EXTRA_CA_CERTS: caFile,
    RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "false",
  });
  const src = await s.api("POST", "/api/v1/sources", { name: "CANARY-SRCNAME", key: "shop", type: "postgres", url: SRC_URL, schema: "pt_n" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  expect((await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["secret_note"] })).status).toBe(200);
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Notes", widgets: WIDGETS } });
  expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
  dashId = d.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
  hooks?.close();
  await admin("DROP SCHEMA IF EXISTS pt_n CASCADE", "pa_src");
});

/**
 * The audit entries of these kinds. notification-delivery (alerts-and-reports-corrections-4): "the audit entries of kind
 * alert and report may hold sql and params as a run entry holds them (audit-log), and hold no row, no value of a hidden
 * column, no source host or name". So for those two kinds the SQL and the parameter canary are allowed in `sql`,
 * `displaySql` and `params` only, and the rest of the entry is checked like any other.
 */
const ALLOWED_IN_QUERY_FIELDS: (string | RegExp)[] = ["CANARY-ROW", /\bSELECT\b/, /"notes"\./, "pt_n"];
const QUERY_FIELDS = ["sql", "displaySql", "params"];
const auditText = async () => {
  const parts: string[] = [];
  for (const kind of ["alert", "report", "notify", "job"]) {
    const b = (await s.api("GET", `/api/v1/runs?kind=${kind}&limit=200`)).body;
    const rows: Any[] = b.runs ?? b;
    if (kind === "alert" || kind === "report") {
      // the query fields: nothing but the SQL and its parameters (no hidden value, no source name or address)
      clean(`audit ${kind} query fields`, JSON.stringify(rows.map((r: Any) => QUERY_FIELDS.map((k) => r[k]))), CANARIES.filter((c) => !ALLOWED_IN_QUERY_FIELDS.some((a) => String(a) === String(c))));
      parts.push(JSON.stringify(rows.map((r: Any) => Object.fromEntries(Object.entries(r).filter(([k]) => !QUERY_FIELDS.includes(k))))));
    } else parts.push(JSON.stringify(rows));
  }
  return parts.join("\n");
};

describe("notification-delivery: canaries", () => {
  it("an alert and a report on KPI cards, sent to a recipient and a webhook: no canary in a message, a body, an answer, a run, the audit or the log", async () => {
    answer = { status: 204, body: "", headers: {} };
    const w = await s.api("POST", "/api/v1/webhooks", { name: "canary-hook", url: `https://localhost:${hookPort}/hook` });
    expect(w.status, JSON.stringify(w.body)).toBe(201);
    const alert = await s.api("POST", "/api/v1/alerts", { name: "Flagged", dashboardId: dashId, widgetId: "canary-count", condition: { operator: "gte", threshold: 1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], webhookIds: [w.body.id] });
    expect(alert.status, JSON.stringify(alert.body)).toBe(201);
    const report = await s.api("POST", "/api/v1/reports", { name: "Weekly notes", dashboardId: dashId, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "UTC", recipients: ["ops@example.test"], webhookIds: [w.body.id] });
    expect(report.status, JSON.stringify(report.body)).toBe(201);

    const mark = s.proc.stdout().length;
    const m0 = smtp.messages.length;
    received.length = 0;
    const answers: Any[] = [];
    // the run first, so the test send has data; then the test send through both channels
    const ar = await s.api("POST", `/api/v1/alerts/${alert.body.id}/run`, {});
    expect(ar.body).toMatchObject({ status: "ok", value: 2, conditionMet: true });
    answers.push(ar.body, (await s.api("POST", `/api/v1/alerts/${alert.body.id}/test`, {})).body);
    const rr = await s.api("POST", `/api/v1/reports/${report.body.id}/run`, {});
    expect(rr.body.status, JSON.stringify(rr.body)).toBe("ok");
    answers.push(rr.body, (await s.api("POST", `/api/v1/reports/${report.body.id}/test`, {})).body);

    const mails = smtp.messages.slice(m0);
    expect(mails.length, "one alert and one report message").toBeGreaterThanOrEqual(2);
    expect(received.length, "one alert and one report webhook").toBeGreaterThanOrEqual(2);
    expect(mails.join("\n"), "the alert value is in the mail").toMatch(/\b2\b/);
    clean("mail", mails.join("\n"));
    clean("webhook body", received.join("\n"));
    clean("answers", JSON.stringify(answers));
    for (const [kind, id] of [["alerts", alert.body.id], ["reports", report.body.id]]) clean(`${kind} runs`, JSON.stringify((await s.api("GET", `/api/v1/${kind}/${id}/runs`)).body));
    clean("audit", await auditText());
    // the store is on the same server as the source, so the address check is left out of the log
    clean("log", s.proc.stdout().slice(mark), CANARIES.filter((c) => c !== SRC_ADDR));
  });
});

describe("webhook-channel: the answer is not echoed", () => {
  it("a receiver that answers 500 with CANARY-RESPONSE and X-Canary: CANARY-HEADER: the result, history, audit and log show the class 5xx only", async () => {
    answer = { status: 500, body: "CANARY-RESPONSE", headers: { "x-canary": "CANARY-HEADER", "content-type": "text/plain" } };
    try {
      const w = await s.api("POST", "/api/v1/webhooks", { name: "echo-hook", url: `https://localhost:${hookPort}/echo` });
      expect(w.status).toBe(201);
      const alert = await s.api("POST", "/api/v1/alerts", { name: "Echo", dashboardId: dashId, widgetId: "total", condition: { operator: "gte", threshold: 0 }, schedule: { everyMinutes: 15 }, webhookIds: [w.body.id] });
      expect(alert.status, JSON.stringify(alert.body)).toBe(201);
      const mark = s.proc.stdout().length;
      received.length = 0;
      const dt = await s.api("POST", `/api/v1/webhooks/${w.body.id}/test`, {});
      expect(dt.body).toMatchObject({ class: "5xx" });
      await s.api("POST", `/api/v1/alerts/${alert.body.id}/run`, {});
      const at = await s.api("POST", `/api/v1/alerts/${alert.body.id}/test`, {});
      expect(JSON.stringify(at.body)).toContain("5xx");
      expect(received.length).toBeGreaterThanOrEqual(2);
      const echo = ["CANARY-RESPONSE", "CANARY-HEADER", /x-canary/i];
      clean("destination test", JSON.stringify(dt.body), echo);
      clean("alert test", JSON.stringify(at.body), echo);
      clean("runs", JSON.stringify((await s.api("GET", `/api/v1/alerts/${alert.body.id}/runs`)).body), echo);
      clean("destination", JSON.stringify((await s.api("GET", `/api/v1/webhooks/${w.body.id}`)).body), echo);
      clean("audit", await auditText(), echo);
      clean("log", s.proc.stdout().slice(mark), echo);
      // GET /metrics is served on METRICS_PORT only (docs/operations.md); the main port never serves it
      const metrics = await (await fetch(`http://127.0.0.1:${metricsPort}/metrics`)).text();
      expect(metrics, "the metrics were read").toMatch(/^paneloom_/m);
      clean("metrics", metrics, echo);
    } finally {
      answer = { status: 204, body: "", headers: {} };
    }
  });
});

describe("join-hints: the suggested DDL is never executed and a read-only session refuses it", () => {
  const HQ = (o: Record<string, unknown>) => ({ source: "hint1", table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [{ field: "region", table: "customers", op: "eq", value: "R1" }], orderBy: [], limit: 1, ...o });
  const HW = (key: string) => [{ id: "joined", component: "KpiCard", props: { title: "Region total" }, query: HQ({ source: key }), layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 }];
  let starts = 0;
  let h: Service | undefined;
  const ddl: string[] = [];
  beforeAll(async () => {
    await admin(
      `CREATE SCHEMA pt_h;
       CREATE TABLE pt_h.customers (id int PRIMARY KEY, region text);
       CREATE TABLE pt_h.orders (id int PRIMARY KEY, customer_id int CONSTRAINT pt_h_orders_customer_fk REFERENCES pt_h.customers(id), amount numeric);
       INSERT INTO pt_h.customers SELECT g, 'R' || g FROM generate_series(1, 100) g;
       INSERT INTO pt_h.orders SELECT g, 1 + g % 100, g % 7 FROM generate_series(1, 200000) g;
       ANALYZE pt_h.customers; ANALYZE pt_h.orders;
       GRANT USAGE ON SCHEMA pt_h TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_h TO pa_reader;`,
      "pa_src",
    );
  }, 120_000);
  afterAll(async () => {
    await h?.stop();
    await admin("DROP SCHEMA IF EXISTS pt_h CASCADE", "pa_src");
  });
  const startWith = async (env: Record<string, string>) => {
    await h?.stop();
    h = await startService({ ...env, SCHEDULER_ENABLED: "false" }, { reset: false });
    const key = `hint${++starts}`;
    const src = await h.api("POST", "/api/v1/sources", { name: `Hint ${starts}`, key, type: "postgres", url: SRC_URL, schema: "pt_h" });
    expect(src.status, JSON.stringify(src.body)).toBe(201);
    const d = await h.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "Hints", widgets: HW(key) } });
    expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
    return h.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/joined/run`, {});
  };

  it("a run with QUERY_INDEX_HINT_ROWS=1000 carries hints.indexes; a refusal with a low QUERY_MAX_COST carries hints.view", async () => {
    const ok = await startWith({ QUERY_INDEX_HINT_ROWS: "1000" });
    expect(ok.status, JSON.stringify(ok.body).slice(0, 400)).toBe(200);
    expect(ok.body.hints?.indexes?.length, JSON.stringify(ok.body.hints)).toBeGreaterThan(0);
    for (const i of ok.body.hints.indexes) ddl.push(i.sql);
    const refused = await startWith({ QUERY_INDEX_HINT_ROWS: "1000", QUERY_MAX_COST: "10" });
    expect([refused.status, refused.body.error], JSON.stringify(refused.body).slice(0, 400)).toEqual([422, "query_too_expensive"]);
    expect(typeof refused.body.hints?.view?.sql, JSON.stringify(refused.body.hints)).toBe("string");
    ddl.push(refused.body.hints.view.sql);
    for (const t of ddl) expect(t.replace(/^\s*--.*$/gm, "")).toMatch(/^\s*CREATE\s+(UNIQUE\s+)?(INDEX|(OR\s+REPLACE\s+)?VIEW)\b/i);
  }, 120_000);

  it("nothing was created in the source, and a BEGIN READ ONLY session refuses each suggested statement", async () => {
    expect(ddl.length).toBeGreaterThan(0);
    const u = new URL(process.env.TEST_DATABASE_URL!);
    u.pathname = "/pa_src";
    const c = new pg.Client({ connectionString: u.toString() });
    await c.connect();
    try {
      const r = await c.query("SELECT (SELECT count(*) FROM pg_indexes WHERE schemaname = 'pt_h' AND indexname NOT LIKE '%_pkey') + (SELECT count(*) FROM pg_views WHERE schemaname = 'pt_h') AS n");
      expect(Number(r.rows[0].n), "no index or view of the hints exists").toBe(0);
    } finally {
      await c.end();
    }
    for (const t of ddl) await expect(admin(`BEGIN READ ONLY; ${t}; ROLLBACK;`, "pa_src"), t.slice(0, 80)).rejects.toThrow(/read-only transaction/i);
  });
});
