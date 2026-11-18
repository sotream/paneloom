import { createServer as createTcp, type Server as TcpServer } from "node:net";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Coverage sweep B, written by the tester from the specs only: scenarios that had no black-box test.
 * - fk-joins sources-api: "A viewer's schema answer", "An editor and an admin".
 * - fk-joins query-joins: "A relation never reveals a hidden key" (a model-written query: generation, widget edit, chat).
 * - notification-delivery: "A personal-looking measure".
 * - webhook-channel: "A test" (a destination whose address is blocked; a viewer and an editor get 403).
 * PostgreSQL source of the harness, schema pt_k, dropped at the end.
 */

const FK = "pt_k_orders_customer_fk";
let s: Service;
let smtp: FakeSmtp;
let sourceId = "";
let dashId = "";
const tokens: Record<string, string> = {};
const Q = (o: Record<string, unknown>) => ({ source: "shop", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const PLAIN = { id: "plain", component: "KpiCard", props: { title: "Orders" }, query: Q({ measures: [{ agg: "count", alias: "n" }], limit: 1 }), layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 };
const PEOPLE = { id: "people", component: "KpiCard", props: { title: "People" }, query: Q({ table: "customers", measures: [{ agg: "count_distinct", field: "email", alias: "people" }], limit: 1 }), layout: { col: 3, row: 0, w: 3, h: 2 }, confidence: 0.9 };
const JOINED = { id: "by-region", component: "BarChart", props: { title: "Revenue by region" }, query: Q({ joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "region", dir: "asc" }] }), layout: { col: 0, row: 2, w: 6, h: 4 }, confidence: 0.9 };
const setRedact = async (redactColumns: string[]) => {
  const cur = (await s.api("GET", "/api/v1/settings")).body;
  expect((await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples ?? false, redactColumns })).status).toBe(200);
};

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE SCHEMA pt_k;
     CREATE TABLE pt_k.customers (id int PRIMARY KEY, email text, region text);
     CREATE TABLE pt_k.orders (id int PRIMARY KEY, customer_id int CONSTRAINT ${FK} REFERENCES pt_k.customers(id), amount numeric);
     INSERT INTO pt_k.customers VALUES (1, 'a@example.test', 'EU'), (2, 'b@example.test', 'US'), (3, 'c@example.test', 'EU'), (4, 'a@example.test', 'US');
     INSERT INTO pt_k.orders VALUES (1, 1, 100), (2, 2, 200), (3, 3, 50);
     GRANT USAGE ON SCHEMA pt_k TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_k TO pa_reader;`,
    "pa_src",
  );
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({ SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test", RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "false", LOG_LEVEL: "trace" });
  const src = await s.api("POST", "/api/v1/sources", { name: "Shop", key: "shop", type: "postgres", url: SRC_URL, schema: "pt_k" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title: "Shop", widgets: [PLAIN, PEOPLE] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
  dashId = d.body.id;
  for (const role of ["viewer", "editor", "admin"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${role}`, role, expiresInDays: 1 });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    tokens[role] = t.body.token;
  }
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
  await admin("DROP SCHEMA IF EXISTS pt_k CASCADE", "pa_src");
});

describe("fk-joins sources-api: the schema answer by role", () => {
  it("viewer (no samples), editor and admin (with and without ?samples=2): keys namespace, tables, truncated; no relation, constraint name or key fact", async () => {
    const shapes: string[] = [];
    for (const role of ["viewer", "editor", "admin"])
      for (const q of ["", "?samples=2"]) {
        const r = await s.api("GET", `/api/v1/sources/${sourceId}/schema${q}`, undefined, { token: tokens[role] });
        // sources-api: "a viewer asking for samples above 0 gets 403 forbidden" (the fk-joins scenario's "with and
        // without ?samples=n" for a viewer contradicts it; reported)
        if (role === "viewer" && q) {
          expect([r.status, r.body.error]).toEqual([403, "forbidden"]);
          continue;
        }
        expect(r.status, `${role}${q} ${JSON.stringify(r.body).slice(0, 200)}`).toBe(200);
        expect(Object.keys(r.body).sort(), `${role}${q}`).toEqual(["namespace", "tables", "truncated"]);
        const text = JSON.stringify(r.body);
        expect(text, `${role}${q}`).not.toContain(FK);
        expect(text, `${role}${q}`).not.toMatch(/"relations"|"foreignKeys?"|"references"|"indexes"|"constraint/i);
        shapes.push(JSON.stringify(Object.keys(r.body).sort()));
      }
    expect(new Set(shapes).size, "the same keys for every role").toBe(1);
  });
});

describe("fk-joins query-joins: a model-written query that joins through a hidden key", () => {
  const leaks = (label: string, text: string) => {
    expect(text, label).not.toContain("customer_id");
    expect(text, label).not.toContain(FK);
    expect(text, label).not.toMatch(/foreign key|relation (exists|between)/i);
  };
  beforeAll(() => setRedact(["customer_id"]));
  afterAll(() => setRedact([]));

  it("generation: the answer, its issues and the log name neither the hidden key nor its constraint", async () => {
    const mark = s.proc.stdout().length;
    s.script([json({ version: 2, title: "Regions", widgets: [JOINED] })]);
    const r = await s.api("POST", "/api/v1/generate", { sourceId, request: "Revenue by region" });
    expect(r.status).toBeLessThan(500);
    leaks("answer", JSON.stringify(r.body));
    expect(JSON.stringify(r.body), "the join is refused as if no relation existed").toContain("join_no_relation");
    leaks("log", s.proc.stdout().slice(mark));
    if (r.body?.dashboardId) {
      const run = await s.api("POST", `/api/v1/dashboards/${r.body.dashboardId}/widgets/by-region/run`, {});
      leaks("run", JSON.stringify(run.body));
      expect(run.status, "a stored widget that joins through a hidden key does not run").not.toBe(200);
    }
  });

  it("widget edit: the answer and the log name neither the hidden key nor its constraint", async () => {
    const mark = s.proc.stdout().length;
    s.script([json({ ...PLAIN, component: "BarChart", props: { title: "Revenue by region" }, query: JOINED.query, layout: { col: 0, row: 0, w: 6, h: 4 } })]);
    const r = await s.api("POST", `/api/v1/dashboards/${dashId}/widgets/plain/edit`, { instruction: "Show revenue by region" });
    expect(r.status).toBeLessThan(500);
    leaks("answer", JSON.stringify(r.body));
    expect(JSON.stringify(r.body), "the join is refused as if no relation existed").toContain("join_no_relation");
    leaks("log", s.proc.stdout().slice(mark));
  });

  it("chat: the answer, the stored thread and the log name neither the hidden key nor its constraint", async () => {
    const mark = s.proc.stdout().length;
    const v = (await s.api("GET", `/api/v1/dashboards/${dashId}`)).body.version;
    s.script([json({ outcome: "changes", text: "Added revenue by region.", widgets: [JOINED] })]);
    const r = await s.api("POST", `/api/v1/dashboards/${dashId}/chat`, { message: "Add revenue by region", baseVersion: v });
    expect(r.status).toBeLessThan(500);
    leaks("answer", JSON.stringify(r.body));
    expect(JSON.stringify(r.body), "the join is refused as if no relation existed").toContain("join_no_relation");
    leaks("thread", JSON.stringify((await s.api("GET", `/api/v1/dashboards/${dashId}/chat`)).body));
    leaks("log", s.proc.stdout().slice(mark));
  });
});

describe("notification-delivery: a personal-looking measure", () => {
  it("count_distinct(email) is sent as a number; with email in redactColumns the run is error, class column_hidden", async () => {
    const a = await s.api("POST", "/api/v1/alerts", { name: "People", dashboardId: dashId, widgetId: "people", condition: { operator: "gte", threshold: 0 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"] });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    const run = await s.api("POST", `/api/v1/alerts/${a.body.id}/run`, {});
    expect(run.body).toMatchObject({ status: "ok", value: 3 });
    const m0 = smtp.messages.length;
    const t = await s.api("POST", `/api/v1/alerts/${a.body.id}/test`, {});
    expect(t.body.results?.[0], JSON.stringify(t.body)).toMatchObject({ channel: "email", status: "sent" });
    const mail = smtp.messages.slice(m0).join("\n");
    expect(mail).toMatch(/\b3\b/);
    expect(mail, "no address of the rows (a Message-ID ends in @example.test, hence the lookbehind)").not.toMatch(/(?<![\w.-])[abc]@example\.test/);
    await setRedact(["email"]);
    try {
      const hidden = await s.api("POST", `/api/v1/alerts/${a.body.id}/run`, {});
      expect(JSON.stringify(hidden.body)).toContain("column_hidden");
      expect(hidden.body.value ?? null).toBeNull();
      expect(JSON.stringify(hidden.body)).not.toMatch(/"email"/);
    } finally {
      await setRedact([]);
    }
  });
});

describe("webhook-channel: a test to a destination whose address is blocked", () => {
  let t: Service;
  let tcp: TcpServer;
  let port = 0;
  let accepted = 0;
  beforeAll(async () => {
    tcp = createTcp((c) => {
      accepted++;
      c.destroy();
    });
    await new Promise<void>((r) => tcp.listen(0, "127.0.0.1", r));
    port = (tcp.address() as AddressInfo).port;
    // the host is allowed by name, but no network is opted in, so its loopback address is on the deny list
    t = await startService({ WEBHOOK_ALLOWED_HOSTS: `localhost:${port}`, SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "0" }, { reset: false });
    for (const role of ["viewer", "editor"]) {
      const k = await t.api("POST", "/api/v1/tokens", { name: `pt-w-${role}`, role, expiresInDays: 1 });
      tokens[`w-${role}`] = k.body.token;
    }
  }, 120_000);
  afterAll(async () => {
    await t?.stop();
    tcp?.close();
  });

  it("an admin gets { status: blocked, class: blocked, reason: address_blocked } and nothing connects; a viewer and an editor get 403", async () => {
    const w = await t.api("POST", "/api/v1/webhooks", { name: `pt-blocked-${Date.now()}`, url: `https://localhost:${port}/x` });
    expect(w.status, JSON.stringify(w.body)).toBe(201);
    for (const role of ["viewer", "editor"]) expect((await t.api("POST", `/api/v1/webhooks/${w.body.id}/test`, {}, { token: tokens[`w-${role}`] })).status, role).toBe(403);
    const r = await t.api("POST", `/api/v1/webhooks/${w.body.id}/test`, {});
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ status: "blocked", class: "blocked", reason: "address_blocked" });
    expect(accepted, "no connection reached the blocked address").toBe(0);
  });
});
