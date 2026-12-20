import { createHmac } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of the jobs and webhooks API, written by the tester from the jobs-api, webhook-channel, email-channel,
 * alerts, scheduled-reports, roles, audit-log and rate-limits deltas of openspec/changes/alerts-and-reports only.
 * The email server is the in-process fake on 127.0.0.1; the webhook receiver is a local HTTPS server reached by the name
 * `localhost` (the API has no resolver hook) with the loopback opt-in and its certificate trusted through NODE_EXTRA_CA_CERTS.
 * Network-level cases (the deny list, rebinding, redirects, limits of size and time) are in tester-alert-channels.test.ts.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
const received: { headers: Any; body: string; url: string }[] = [];
let sourceId = "";
let dashId = "";
const tokens: Record<string, string> = {};
const W = (c: string) => (D.widgets as Any[]).find((w) => w.component === c).id as string;
const KPI = W("KpiCard");
const LINE = W("LineChart");
const BAR = W("BarChart");
const TABLE = W("DataTable");

const as = (role: string) => ({ token: tokens[role] });
const alertBody = (o: Any = {}) => ({ name: `Leads low ${Math.random().toString(36).slice(2, 7)}`, dashboardId: dashId, widgetId: KPI, condition: { operator: "lt", threshold: 1_000_000 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...o });
const reportBody = (o: Any = {}) => ({ name: `Weekly ${Math.random().toString(36).slice(2, 7)}`, dashboardId: dashId, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "Europe/Kyiv", recipients: ["ops@example.test"], ...o });
const audit = async (kind: string) => (await s.api("GET", `/api/v1/runs?kind=${kind}&limit=200`)).body;
const entries = (b: Any): Any[] => b.runs ?? b.items ?? b.entries ?? b;
const pathOf = (b: Any) => JSON.stringify(b.issues ?? b.details ?? b.path ?? b);

beforeAll(async () => {
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  const caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => {
      received.push({ headers: req.headers, body: b, url: req.url! });
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort}`, WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1", NODE_EXTRA_CA_CERTS: caFile,
    RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "false", LOG_LEVEL: "trace",
  });
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: D });
  expect(d.status).toBe(201);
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
  hooks?.close();
});

describe("routes, ids and roles", () => {
  it("every route is in the OpenAPI document", async () => {
    const paths = (await s.api("GET", "/api/v1/openapi.json", undefined, { token: null })).body.paths;
    const want: [string, string[]][] = [
      ["/api/v1/alerts", ["get", "post"]], ["/api/v1/alerts/{id}", ["get", "patch", "delete"]], ["/api/v1/alerts/{id}/run", ["post"]], ["/api/v1/alerts/{id}/test", ["post"]], ["/api/v1/alerts/{id}/runs", ["get"]],
      ["/api/v1/reports", ["get", "post"]], ["/api/v1/reports/{id}", ["get", "patch", "delete"]], ["/api/v1/reports/{id}/run", ["post"]], ["/api/v1/reports/{id}/test", ["post"]], ["/api/v1/reports/{id}/runs", ["get"]],
      ["/api/v1/webhooks", ["get", "post"]], ["/api/v1/webhooks/{id}", ["get", "patch", "delete"]], ["/api/v1/webhooks/{id}/rotate", ["post"]], ["/api/v1/webhooks/{id}/test", ["post"]],
    ];
    for (const [p, methods] of want) {
      const key = Object.keys(paths).find((k) => k.replace(/\{[^}]+\}/g, "{id}") === p);
      expect(key, p).toBeDefined();
      for (const m of methods) expect(paths[key!][m], `${m} ${p}`).toBeDefined();
    }
  });

  it("unknown or malformed ids are 404 with their code; another method is 405 with allow", async () => {
    for (const [r, code] of [["alerts", "alert_not_found"], ["reports", "report_not_found"], ["webhooks", "webhook_not_found"]] as const) {
      for (const id of ["not-a-uuid", "00000000-0000-4000-8000-000000000000"]) {
        const g = await s.api("GET", `/api/v1/${r}/${id}`);
        expect([g.status, g.body.error], `${r}/${id}`).toEqual([404, code]);
      }
      const p = await s.api("PUT", `/api/v1/${r}/00000000-0000-4000-8000-000000000000`, {});
      expect(p.status, r).toBe(405);
      expect(p.headers.get("allow"), r).toBeTruthy();
    }
  });

  it("a viewer is refused everywhere; an editor may use alerts and read destinations, not create one; an admin may", async () => {
    for (const [m, p, b] of [["GET", "/api/v1/alerts"], ["POST", "/api/v1/alerts", alertBody()], ["GET", "/api/v1/reports"], ["POST", "/api/v1/reports", reportBody()], ["GET", "/api/v1/webhooks"], ["POST", "/api/v1/webhooks", { name: "x", url: `https://localhost:${hookPort}/x` }]] as const) {
      const r = await s.api(m, p, b, as("viewer"));
      expect([r.status, r.body?.error], `viewer ${m} ${p}`).toEqual([403, "forbidden"]);
    }
    expect((await s.api("POST", "/api/v1/alerts", alertBody(), as("editor"))).status).toBe(201);
    expect((await s.api("GET", "/api/v1/webhooks", undefined, as("editor"))).status).toBe(200);
    expect((await s.api("POST", "/api/v1/webhooks", { name: "editor-try", url: `https://localhost:${hookPort}/x` }, as("editor"))).status).toBe(403);
    expect((await s.api("POST", "/api/v1/alerts", alertBody(), as("admin"))).status).toBe(201);
    const w = await s.api("POST", "/api/v1/webhooks", { name: `admin-${Date.now()}`, url: `https://localhost:${hookPort}/x` }, as("admin"));
    expect(w.status, JSON.stringify(w.body)).toBe(201);
    expect((await s.api("GET", "/api/v1/alerts", undefined, { token: null })).status).toBe(401);
  });
});

describe("alerts", () => {
  it("create: the defaults, nextRunAt, createdBy without an address, one job audit entry that names no address", async () => {
    const before = entries(await audit("job")).length;
    const r = await s.api("POST", "/api/v1/alerts", alertBody({ name: "Orders low" }), as("editor"));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const a = r.body;
    expect(a).toMatchObject({ name: "Orders low", state: "ok", enabled: true, disabledReason: null, forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 0, onNoData: "error", recipients: ["ops@example.test"], webhookIds: [], dashboardId: dashId, widgetId: KPI });
    expect(Date.parse(a.nextRunAt)).toBeGreaterThan(Date.now() - 60_000);
    expect(a.createdBy.kind).toBeDefined();
    expect(JSON.stringify(a.createdBy)).not.toMatch(/@|[0-9a-f]{8}-[0-9a-f]{4}-/);
    for (const k of ["id", "condition", "schedule", "stateSince", "lastCheckedAt", "lastValue", "lastErrorClass", "createdAt", "updatedAt", "warnings"]) expect(a, k).toHaveProperty(k);
    const jobs = entries(await audit("job"));
    expect(jobs.length).toBe(before + 1);
    expect(JSON.stringify(jobs)).not.toContain("ops@example.test");
  });

  it("the validation scenario and the bad bodies are 400 at their paths; charts and tables are not_alertable", async () => {
    const at = async (body: Any, path: string) => {
      const r = await s.api("POST", "/api/v1/alerts", body);
      expect(r.status, `${path}: ${JSON.stringify(r.body).slice(0, 200)}`).toBe(400);
      expect(r.body.error).toBe("invalid_request");
      expect(pathOf(r.body), path).toContain(path);
    };
    await at(alertBody({ recipients: undefined }), "/recipients");
    await at(alertBody({ recipients: [] }), "/recipients");
    await at(alertBody({ schedule: { everyMinutes: 2 } }), "/schedule/everyMinutes");
    await at(alertBody({ x: 1 }), "/x");
    await at(alertBody({ name: "a\nb" }), "/name");
    await at(alertBody({ name: "" }), "/name");
    await at(alertBody({ name: "n".repeat(81) }), "/name");
    await at(alertBody({ recipients: Array.from({ length: 11 }, (_, i) => `u${i}@example.test`) }), "/recipients");
    await at(alertBody({ condition: { operator: "lt", threshold: "100" } }), "/condition/threshold");
    await at(alertBody({ condition: { operator: "between", threshold: 1 } }), "/condition/operator");
    await at(alertBody({ forChecks: 0 }), "/forChecks");
    await at(alertBody({ forChecks: 11 }), "/forChecks");
    await at(alertBody({ renotifyMinutes: 30 }), "/renotifyMinutes");
    await at(alertBody({ renotifyMinutes: 60, cooldownMinutes: 120 }), "/renotifyMinutes");
    await at(alertBody({ measure: "lead_count" }), "/measure");
    await at(alertBody({ point: "previous" }), "/point");
    await at(alertBody({ webhookIds: ["00000000-0000-4000-8000-000000000000"] }), "/webhookIds/0");
    await at(alertBody({ recipients: ['"a b"@x.test'] }), "/recipients/0");
    await at(alertBody({ recipients: ["a@example.test", "A@Example.Test"] }), "/recipients/1");
    for (const w of [BAR, TABLE]) {
      const r = await s.api("POST", "/api/v1/alerts", alertBody({ widgetId: w }));
      expect([r.status, r.body.error], w).toEqual([422, "not_alertable"]);
    }
    expect((await s.api("POST", "/api/v1/alerts", alertBody({ widgetId: "nope" }))).body.error).toBe("widget_not_found");
    expect((await s.api("POST", "/api/v1/alerts", alertBody({ dashboardId: "00000000-0000-4000-8000-000000000000" }))).body.error).toBe("dashboard_not_found");
    const off = await s.api("POST", "/api/v1/alerts", alertBody({ recipients: ["a@other.test"] }));
    expect([off.status, off.body.error]).toEqual([422, "recipient_not_allowed"]);
    expect((await s.api("POST", "/api/v1/alerts", alertBody({ widgetId: LINE, point: "previous", measure: "lead_count" }))).status).toBe(201);
  });

  it("PATCH: dashboardId cannot change; a changed condition resets the state; one job entry names the fields and no value", async () => {
    const a = (await s.api("POST", "/api/v1/alerts", alertBody(), as("editor"))).body;
    const d = await s.api("PATCH", `/api/v1/alerts/${a.id}`, { dashboardId: dashId }, as("editor"));
    expect(d.status).toBe(400);
    expect(JSON.stringify(d.body)).toContain("/dashboardId");
    expect(JSON.stringify(d.body)).toContain("Cannot be changed.");
    const p = await s.api("PATCH", `/api/v1/alerts/${a.id}`, { schedule: { everyMinutes: 30 }, recipients: ["team@example.test"] }, as("editor"));
    expect(p.status).toBe(200);
    expect(p.body).toMatchObject({ schedule: { everyMinutes: 30 }, recipients: ["team@example.test"] });
    const text = JSON.stringify(entries(await audit("job")).filter((e: Any) => JSON.stringify(e).includes(a.id)));
    expect(text).toMatch(/schedule/);
    expect(text).toMatch(/recipients/);
    expect(text).not.toContain("team@example.test");
    expect((await s.api("PATCH", `/api/v1/alerts/${a.id}`, { condition: { operator: "gt", threshold: 0 } })).body.state).toBe("ok");
  });

  it("run now three times: conditionMet with the value, the state stays ok, nothing is queued, three manual runs", async () => {
    const a = (await s.api("POST", "/api/v1/alerts", alertBody({ forChecks: 2, condition: { operator: "gte", threshold: 0 } }))).body;
    for (let i = 0; i < 3; i++) {
      const r = await s.api("POST", `/api/v1/alerts/${a.id}/run`, {});
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toMatchObject({ status: "ok", conditionMet: true });
      expect(typeof r.body.value).toBe("number");
      expect(typeof r.body.formatted).toBe("string");
    }
    const after = (await s.api("GET", `/api/v1/alerts/${a.id}`)).body;
    expect(after.state).toBe("ok");
    expect(after.lastValue).toBeNull();
    const runs = (await s.api("GET", `/api/v1/alerts/${a.id}/runs`)).body.runs;
    expect(runs).toHaveLength(3);
    for (const r of runs) {
      expect(r.trigger).toBe("manual");
      expect(r.deliveries ?? []).toEqual([]);
    }
    const q = entries(await audit("alert")).filter((e: Any) => JSON.stringify(e).includes(a.id) || e.text === "Run now");
    expect(q.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(runs)).not.toMatch(/ops@example\.test|select|SELECT|"sql"/);
  });

  it("test send: one [Test] message and one webhook marked test, both sent, the state unchanged, two notify entries without an address, URL or name", async () => {
    const w = (await s.api("POST", "/api/v1/webhooks", { name: `test-dest-${Date.now()}`, url: `https://localhost:${hookPort}/hook/CANARY-PATH` })).body;
    const secret = w.secret;
    const a = (await s.api("POST", "/api/v1/alerts", alertBody({ name: "CANARY-NAME", recipients: ["canary@example.test"], webhookIds: [w.id] }))).body;
    const n0 = entries(await audit("notify")).length;
    const m0 = smtp.messages.length;
    received.length = 0;
    const r = await s.api("POST", `/api/v1/alerts/${a.id}/test`, {});
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const results = r.body.results;
    expect(results).toHaveLength(2);
    expect(results.find((x: Any) => x.channel === "webhook")).toMatchObject({ target: w.id, status: "sent" });
    expect(results.find((x: Any) => x.channel === "email")).toMatchObject({ target: null, status: "sent" });
    expect(JSON.stringify(results)).not.toContain("canary@example.test");
    expect(smtp.messages.length - m0).toBe(1);
    expect(smtp.messages.at(-1)).toMatch(/^Subject: \[Test\] \[Paneloom\] Alert /m);
    expect(received).toHaveLength(1);
    const h = received[0]!;
    const body = JSON.parse(h.body);
    expect(body.test).toBe(true);
    const ts = h.headers["x-paneloom-timestamp"];
    expect(h.headers["x-paneloom-signature"]).toBe(`v1=${createHmac("sha256", Buffer.from(secret)).update(`${ts}.${h.headers["x-paneloom-delivery"]}.${h.body}`).digest("hex")}`);
    expect((await s.api("GET", `/api/v1/alerts/${a.id}`)).body.state).toBe("ok");
    const notify = entries(await audit("notify"));
    expect(notify.length - n0).toBe(2);
    const text = JSON.stringify(notify);
    for (const c of ["canary@example.test", "CANARY-PATH", "CANARY-NAME", secret, "localhost"]) expect(text, c).not.toContain(c);
  });

  it("an alert's test send posts the real event type with test: true (only a destination's test is type test)", async () => {
    const w = (await s.api("POST", "/api/v1/webhooks", { name: `type-${Date.now()}`, url: `https://localhost:${hookPort}/type` })).body;
    const a = (await s.api("POST", "/api/v1/alerts", alertBody({ webhookIds: [w.id], recipients: undefined }))).body;
    received.length = 0;
    await s.api("POST", `/api/v1/alerts/${a.id}/test`, {});
    // the condition (lt 1,000,000) is met by the count read now, so the real event is alert.triggered
    expect(JSON.parse(received[0]!.body)).toMatchObject({ type: "alert.triggered", test: true });
    received.length = 0;
    await s.api("POST", `/api/v1/webhooks/${w.id}/test`, {});
    expect(JSON.parse(received[0]!.body)).toMatchObject({ type: "test", test: true });
  });

  it("GET /alerts pages by limit and offset, and next is the offset of the next page (a number), null on the last", async () => {
    await s.api("POST", "/api/v1/alerts", alertBody());
    await s.api("POST", "/api/v1/alerts", alertBody());
    const p1 = (await s.api("GET", "/api/v1/alerts?limit=1")).body;
    expect(p1.next).toBe(1);
    const p2 = (await s.api("GET", `/api/v1/alerts?limit=1&offset=${p1.next}`)).body;
    expect(p2.alerts).toHaveLength(1);
    expect(p2.alerts[0].id).not.toBe(p1.alerts[0].id);
    const all = (await s.api("GET", "/api/v1/alerts?limit=200")).body;
    expect(all.next).toBeNull();
    const last = (await s.api("GET", `/api/v1/alerts?limit=1&offset=${all.alerts.length - 1}`)).body;
    expect(last.next).toBeNull();
    for (const q of ["offset=x", "offset=-1"]) {
      const r = await s.api("GET", `/api/v1/alerts?${q}`);
      expect([r.status, pathOf(r.body)], q).toEqual([400, expect.stringContaining("/offset")]);
    }
  });

  it("lists: newest first, a filter, a bad filter is 400 at its name, paging by offset; DELETE is 204 and the runs are gone", async () => {
    const a1 = (await s.api("POST", "/api/v1/alerts", alertBody())).body;
    const a2 = (await s.api("POST", "/api/v1/alerts", alertBody({ enabled: false }))).body;
    const all = (await s.api("GET", "/api/v1/alerts?limit=200")).body;
    expect(all.alerts[0].id).toBe(a2.id);
    expect(all.alerts[1].id).toBe(a1.id);
    const off = (await s.api("GET", "/api/v1/alerts?enabled=false&limit=200")).body.alerts;
    expect(off.every((x: Any) => x.enabled === false)).toBe(true);
    expect(off.map((x: Any) => x.id)).toContain(a2.id);
    for (const q of ["state=bad", "enabled=yes", "limit=0", "limit=201"]) {
      const r = await s.api("GET", `/api/v1/alerts?${q}`);
      expect(r.status, q).toBe(400);
    }
    expect(pathOf((await s.api("GET", "/api/v1/alerts?state=bad")).body)).toContain("/state");
    expect((await s.api("GET", "/api/v1/alerts?limit=1")).body.alerts).toHaveLength(1);
    await s.api("POST", `/api/v1/alerts/${a1.id}/run`, {});
    expect((await s.api("DELETE", `/api/v1/alerts/${a1.id}`)).status).toBe(204);
    expect((await s.api("GET", `/api/v1/alerts/${a1.id}`)).status).toBe(404);
    expect((await s.api("GET", `/api/v1/alerts/${a1.id}/runs`)).status).toBe(404);
  });
});

describe("reports", () => {
  it("weekly in Europe/Kyiv: nextRunAt is the next Monday 08:30 Kyiv time as UTC; a chart is not_reportable", async () => {
    const r = await s.api("POST", "/api/v1/reports", reportBody(), as("editor"));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const got = (await s.api("GET", `/api/v1/reports/${r.body.id}`)).body;
    expect(got.state).toBe("ok");
    expect(got.widgetIds).toBeNull();
    const next = new Date(got.nextRunAt);
    expect(got.nextRunAt).toMatch(/Z$/);
    const kyiv = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(next);
    expect(kyiv).toBe("Mon 08:30");
    expect(next.getTime() - Date.now()).toBeGreaterThan(0);
    expect(next.getTime() - Date.now()).toBeLessThanOrEqual(7 * 86400_000);
    for (const w of [LINE, BAR]) {
      const bad = await s.api("POST", "/api/v1/reports", reportBody({ widgetIds: [w] }));
      expect([bad.status, bad.body.error], w).toEqual([422, "not_reportable"]);
    }
  });

  it("run now previews the lines, the subject and the text, sends nothing and writes a manual run", async () => {
    const rep = (await s.api("POST", "/api/v1/reports", reportBody({ name: "Weekly CRM" }))).body;
    const m0 = smtp.messages.length;
    const r = await s.api("POST", `/api/v1/reports/${rep.id}/run`, {});
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.status).toBe("ok");
    expect(r.body.items.length).toBe(1);
    expect(r.body.subject).toBe("[Paneloom] Report: Weekly CRM");
    expect(r.body.text).toContain("No dashboard filters applied.");
    expect(smtp.messages.length).toBe(m0);
    const runs = (await s.api("GET", `/api/v1/reports/${rep.id}/runs`)).body.runs;
    expect(runs.map((x: Any) => x.trigger)).toEqual(["manual"]);
    expect((await s.api("GET", `/api/v1/reports/${rep.id}`)).body.state).toBe("ok");
  });
});

describe("webhook destinations", () => {
  // it.fails until secret-key-rotation is merged: a new value is v2.<kid>.<iv>.<data>.
  it.fails("201 with the secret once; reads have host and port and never the URL or the secret; the store and the log hold neither", async () => {
    const mark = s.proc.stdout().length;
    const r = await s.api("POST", "/api/v1/webhooks", { name: `canary-${Date.now()}`, url: `https://localhost:${hookPort}/in/CANARY-PATH` });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const secret: string = r.body.secret;
    expect(secret).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(r.body).toMatchObject({ host: "localhost", port: hookPort, urlSet: true, secretSet: true });
    expect(JSON.stringify(r.body)).not.toContain("CANARY-PATH");
    const one = (await s.api("GET", `/api/v1/webhooks/${r.body.id}`, undefined, as("editor"))).body;
    const list = (await s.api("GET", "/api/v1/webhooks", undefined, as("editor"))).body;
    for (const b of [one, list]) {
      expect(JSON.stringify(b)).not.toContain("CANARY-PATH");
      expect(JSON.stringify(b)).not.toContain(secret);
      expect(JSON.stringify(b)).not.toContain("secret\":\"whsec");
    }
    expect(one).not.toHaveProperty("url");
    await withClient(async (c) => {
      const cols = (await c.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'jsonb', 'json')")).rows;
      const hits: string[] = [];
      for (const { table_name, column_name } of cols) {
        const q = await c.query(`SELECT count(*)::int AS n FROM "${table_name}" WHERE "${column_name}"::text LIKE $1 OR "${column_name}"::text LIKE $2`, ["%CANARY-PATH%", `%${secret}%`]);
        if (q.rows[0].n > 0) hits.push(`${table_name}.${column_name}`);
      }
      expect(hits).toEqual([]);
      const sealed = (await c.query("SELECT url_ciphertext, secret_ciphertext FROM webhook_destinations WHERE id = $1", [r.body.id]).catch(() => ({ rows: [] as Any[] }))).rows[0];
      expect(sealed).toBeDefined();
      if (sealed) {
        expect(sealed.url_ciphertext).toMatch(/^v2\.[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
        expect(sealed.secret_ciphertext).toMatch(/^v2\.[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
      }
    });
    const log = s.proc.stdout().slice(mark);
    expect(log).not.toContain("CANARY-PATH");
    expect(log).not.toContain(secret);
  });

  it("the URL rules at save: 422 webhook_blocked with the reason", async () => {
    for (const [u, reason] of [
      [`http://localhost:${hookPort}/`, "scheme"],
      [`https://u@localhost:${hookPort}/`, "userinfo"],
      [`https://localhost:${hookPort}/?t=1`, "query"],
      [`https://localhost:${hookPort}/#x`, "query"],
      ["https://127.0.0.1/", "host_is_ip"],
      ["https://2130706433/", "host_is_ip"],
      ["https://[::1]/", "host_is_ip"],
      [`https://evil.example.test:${hookPort}/`, "host_not_allowed"],
      ["https://localhost/", "port_not_allowed"],
    ] as const) {
      const r = await s.api("POST", "/api/v1/webhooks", { name: `b-${reason}-${Math.random()}`.slice(0, 40), url: u });
      expect([r.status, r.body.error, r.body.reason], u).toEqual([422, "webhook_blocked", reason]);
    }
  });

  it("rotate: a new secret once, previousSecretUntil 24 hours ahead, then the next send carries two signatures newest first", async () => {
    const w = (await s.api("POST", "/api/v1/webhooks", { name: `rot-${Date.now()}`, url: `https://localhost:${hookPort}/r` })).body;
    const r = await s.api("POST", `/api/v1/webhooks/${w.id}/rotate`, {});
    expect(r.status).toBe(200);
    expect(r.body.secret).toMatch(/^whsec_/);
    expect(r.body.secret).not.toBe(w.secret);
    const until = Date.parse(r.body.previousSecretUntil);
    expect(Math.abs(until - (Date.now() + 24 * 3600_000))).toBeLessThan(120_000);
    const g = (await s.api("GET", `/api/v1/webhooks/${w.id}`)).body;
    expect(g.secretSet).toBe(true);
    expect(g.secretRotatedAt).toBeTruthy();
    expect(JSON.stringify(g)).not.toContain("whsec_");
    received.length = 0;
    const t = await s.api("POST", `/api/v1/webhooks/${w.id}/test`, {});
    expect(t.body).toMatchObject({ status: "sent", class: "2xx" });
    const h = received[0]!;
    const ts = h.headers["x-paneloom-timestamp"];
    const sig = (k: string) => createHmac("sha256", Buffer.from(k)).update(`${ts}.${h.headers["x-paneloom-delivery"]}.${h.body}`).digest("hex");
    expect(h.headers["x-paneloom-signature"]).toBe(`v1=${sig(r.body.secret)} v1=${sig(w.secret)}`);
    const body = JSON.parse(h.body);
    expect(body).toMatchObject({ type: "test", test: true });
    expect(h.headers["user-agent"]).toMatch(/^Paneloom\//);
    const rot = JSON.stringify(entries(await audit("job")).filter((e: Any) => JSON.stringify(e).includes(w.id)));
    expect(rot).not.toContain(r.body.secret);
    expect(rot).not.toContain("localhost");
  });

  it("a destination in use is 409 webhook_in_use with the alert id; an unused one is deleted with 204; names are unique", async () => {
    const name = `use-${Date.now()}`;
    const w = (await s.api("POST", "/api/v1/webhooks", { name, url: `https://localhost:${hookPort}/u` })).body;
    expect((await s.api("POST", "/api/v1/webhooks", { name, url: `https://localhost:${hookPort}/u2` })).body.error).toBe("webhook_name_taken");
    const a = (await s.api("POST", "/api/v1/alerts", alertBody({ webhookIds: [w.id], recipients: undefined }))).body;
    const d = await s.api("DELETE", `/api/v1/webhooks/${w.id}`);
    expect([d.status, d.body.error]).toEqual([409, "webhook_in_use"]);
    expect(JSON.stringify(d.body)).toContain(a.id);
    expect((await s.api("GET", `/api/v1/webhooks/${w.id}`)).status).toBe(200);
    await s.api("DELETE", `/api/v1/alerts/${a.id}`);
    expect((await s.api("DELETE", `/api/v1/webhooks/${w.id}`)).status).toBe(204);
  });

  it("a test send to a working receiver is sent, 2xx; an editor gets 403", async () => {
    const w = (await s.api("POST", "/api/v1/webhooks", { name: `t-${Date.now()}`, url: `https://localhost:${hookPort}/t` })).body;
    expect((await s.api("POST", `/api/v1/webhooks/${w.id}/test`, {}, as("editor"))).status).toBe(403);
    const r = await s.api("POST", `/api/v1/webhooks/${w.id}/test`, {});
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "sent", class: "2xx" });
  });
});

describe("services with other settings", () => {
  it("without SMTP_HOST and WEBHOOK_ALLOWED_HOSTS: channel_unavailable for email and webhook", async () => {
    const t = await startService({}, { reset: false });
    try {
      const e = await t.api("POST", "/api/v1/alerts", alertBody());
      expect([e.status, e.body.error, e.body.channel]).toEqual([422, "channel_unavailable", "email"]);
      const w = await t.api("POST", "/api/v1/webhooks", { name: "off", url: "https://hooks.example.test/x" });
      expect([w.status, w.body.error, w.body.channel]).toEqual([422, "channel_unavailable", "webhook"]);
    } finally {
      await t.stop();
    }
  }, 60_000);

  it("RATE_LIMIT_JOB_ACTIONS=2: the third run is 429 with retry-after before the body is read; reads and another actor are not limited", async () => {
    const t = await startService({ SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", RATE_LIMIT_JOB_ACTIONS: "2", SCHEDULER_ENABLED: "false" }, { reset: false });
    try {
      const a = (await t.api("POST", "/api/v1/alerts", alertBody())).body;
      expect((await t.api("POST", `/api/v1/alerts/${a.id}/run`, {})).status).toBe(200);
      expect((await t.api("POST", `/api/v1/alerts/${a.id}/run`, {})).status).toBe(200);
      const third = await t.api("POST", `/api/v1/alerts/${a.id}/run`, undefined, { raw: "not json", headers: { "content-type": "application/json" } });
      expect([third.status, third.body?.error]).toEqual([429, "rate_limited"]);
      expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);
      expect((await t.api("GET", "/api/v1/alerts")).status).toBe(200);
      expect((await t.api("POST", `/api/v1/alerts/${a.id}/run`, {}, as("editor"))).status).toBe(200);
    } finally {
      await t.stop();
    }
  }, 60_000);
});
