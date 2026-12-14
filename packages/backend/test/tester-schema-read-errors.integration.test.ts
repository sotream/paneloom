import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, startService, TOKEN, type Service } from "./api-harness.js";
import { DATABASE_URL, waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";
import { startFailingFake, type FailingFake } from "./tester-pg-failing.js";

/*
 * Black-box API tests of openspec/changes/schema-read-errors (sources-api "Schema" and "Schema read failures", dashboards-api "Run a widget"),
 * written by the tester from the deltas only. The source is reached through a wire fake (tester-pg-failing.ts) that forwards to the test
 * database while a source is registered and the dashboard saved, and then fails every catalog read with a chosen SQLSTATE and a message that
 * carries a canary, so the driver text can be searched for. Not fitted to the implementation.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const DB = new URL(DATABASE_URL);
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard") as Any;
const due = (id: string) => q("UPDATE jobs SET next_run_at = now() - interval '1 second', lease_owner = NULL, lease_until = NULL WHERE id = $1", [id]);
const smtpEnv = (port: number) => ({ SMTP_HOST: "localhost", SMTP_PORT: String(port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test" });

const SOURCE_ERROR_TEXT = "The data source returned an error.";
const TIMEOUT_TEXT = "The query took too long.";
const UNREACHABLE_TEXT = "The data source could not be reached.";
/** The failures that are not a lost connection: SQLSTATE, the data error code the spec names for it, the answer. */
const KINDS = [
  { name: "permission denied", sqlstate: "42501", code: "permission_denied", status: 502, error: "source_error", message: SOURCE_ERROR_TEXT },
  { name: "execution failure", sqlstate: "XX000", code: "execution_failed", status: 502, error: "source_error", message: SOURCE_ERROR_TEXT },
  { name: "timeout", sqlstate: "57014", code: "timeout", status: 504, error: "query_timeout", message: TIMEOUT_TEXT },
] as const;

let s: Service;
let smtp: FakeSmtp;
let fake: FailingFake;
let n = 0;
const out = () => s.proc.stdout() + s.proc.stderr();
const fields = (port: number, extra: Record<string, unknown> = {}) => ({ host: "127.0.0.1", port, database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm", sslmode: "disable", ...extra });

/** A source reached through the fake (forwarding), one dashboard with the KPI and a stored alert, all made before the fake fails. */
async function setup(opts: { alert?: boolean } = {}) {
  fake.mode("forward");
  const k = `sre${++n}`;
  const src = await s.api("POST", "/api/v1/sources", { name: `Read errors ${n}`, key: k, type: "postgres", ...fields(fake.port) });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  const sourceId = src.body.id as string;
  const widget = { ...KPI, query: { ...KPI.query, source: k } };
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Read errors ${n}`, widgets: [widget] } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  let alertId = "";
  if (opts.alert) {
    const a = await s.api("POST", "/api/v1/alerts", { name: `sre alert ${n}`, dashboardId: d.body.id, widgetId: KPI.id, condition: { operator: "gte", threshold: 0 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"] });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    alertId = a.body.id;
  }
  return { k, sourceId, dashboardId: d.body.id as string, version: d.body.version as number, widgetId: KPI.id as string, alertId };
}
const noDriverText = (what: unknown, label: string) => {
  const t = typeof what === "string" ? what : JSON.stringify(what);
  expect(t, `${label}: no text of the driver`).not.toContain("CANARY");
  expect(t, `${label}: no text of the driver`).not.toContain("pg_class");
  expect(t, `${label}: no text of the driver`).not.toContain("denied");
};
const warnLines = (from: number, sourceId: string) =>
  out()
    .slice(from)
    .split("\n")
    .filter((l) => l.includes(sourceId))
    .map((l) => {
      try {
        return JSON.parse(l) as Any;
      } catch {
        return null;
      }
    })
    .filter((j) => j && (j.level === "warn" || j.level === 40 || j.level === "WARN"));

beforeAll(async () => {
  await createFixtures();
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({ ...smtpEnv(smtp.port), RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "true" });
  fake = await startFailingFake({ host: DB.hostname, port: Number(DB.port || 5432) });
}, 120_000);
afterAll(async () => {
  await s?.stop();
  await fake?.close();
  smtp?.close();
});

describe("GET /sources/:id/schema", () => {
  for (const k of KINDS)
    it(`${k.name}: ${k.status} ${k.error} with the fixed message, no driver text, /livez still 200, one warn line with the code ${k.code}`, async () => {
      const c = await setup();
      fake.mode("fail", k.sqlstate);
      const from = out().length;
      const r = await s.api("GET", `/api/v1/sources/${c.sourceId}/schema`);
      expect(r.status, JSON.stringify(r.body)).toBe(k.status);
      expect(r.body.error).toBe(k.error);
      expect(r.body.message).toBe(k.message);
      expect(r.body.error).not.toBe("source_unreachable");
      noDriverText(r.body, "answer");
      expect((await fetch(`http://127.0.0.1:${s.port}/livez`)).status).toBe(200);
      await waitFor(async () => warnLines(from, c.sourceId).length > 0, 5000);
      const warns = warnLines(from, c.sourceId);
      expect(warns.length, "one warn line for one read").toBe(1);
      expect(JSON.stringify(warns[0])).toContain(k.code);
      expect(out().slice(from)).not.toContain("CANARY");
      expect(out().slice(from)).not.toMatch(/pg_class|SELECT /);
    });

  it("the same with variants=1 and with samples=1 (the other forms of the read)", async () => {
    const c = await setup();
    fake.mode("fail", "42501");
    for (const qs of ["variants=1", "samples=1"]) {
      const r = await s.api("GET", `/api/v1/sources/${c.sourceId}/schema?${qs}`);
      expect(r.status, `${qs}: ${JSON.stringify(r.body)}`).toBe(502);
      expect(r.body.error).toBe("source_error");
      noDriverText(r.body, qs);
    }
  });

  it("a stopped source is still 502 source_unreachable, the service still answers /livez", async () => {
    const c = await setup();
    fake.mode("drop");
    const r = await s.api("GET", `/api/v1/sources/${c.sourceId}/schema`);
    expect(r.status, JSON.stringify(r.body)).toBe(502);
    expect(r.body).toMatchObject({ error: "source_unreachable", message: UNREACHABLE_TEXT });
    expect((await fetch(`http://127.0.0.1:${s.port}/livez`)).status).toBe(200);
  });

  it("a source that works again is 200 (nothing sticks from the failure)", async () => {
    const c = await setup();
    fake.mode("fail", "42501");
    expect((await s.api("GET", `/api/v1/sources/${c.sourceId}/schema`)).status).toBe(502);
    fake.mode("forward");
    const r = await s.api("GET", `/api/v1/sources/${c.sourceId}/schema`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(JSON.stringify(r.body)).toContain("leads");
  });
});

describe("a widget run", () => {
  for (const k of KINDS)
    it(`${k.name}: ${k.status} ${k.error}, audit status ${k.error === "query_timeout" ? "timeout" : "rejected without a reason"}, no driver text`, async () => {
      const c = await setup();
      fake.mode("fail", k.sqlstate);
      const r = await s.api("POST", `/api/v1/dashboards/${c.dashboardId}/widgets/${c.widgetId}/run`, {});
      expect(r.status, JSON.stringify(r.body)).toBe(k.status);
      expect(r.body.error).toBe(k.error);
      expect(r.body.message).toBe(k.message);
      noDriverText(r.body, "answer");
      const log = await s.api("GET", `/api/v1/runs?kind=run&dashboardId=${c.dashboardId}`);
      expect(log.status).toBe(200);
      const entries = (log.body.runs ?? log.body.entries ?? log.body.items ?? []) as Any[];
      const last = entries[0];
      expect(last, JSON.stringify(log.body).slice(0, 400)).toBeTruthy();
      if (k.error === "query_timeout") expect(last.status).toBe("timeout");
      else {
        expect(last.status).toBe("rejected");
        expect(last.reason ?? null).toBeNull();
      }
      noDriverText(entries, "audit log");
    });

  it("a stopped source is 502 source_unreachable", async () => {
    const c = await setup();
    fake.mode("drop");
    const r = await s.api("POST", `/api/v1/dashboards/${c.dashboardId}/widgets/${c.widgetId}/run`, {});
    expect(r.status, JSON.stringify(r.body)).toBe(502);
    expect(r.body).toMatchObject({ error: "source_unreachable" });
  });
});

describe("the other paths that read the schema of a stored source", () => {
  it("POST /generate: 502 source_error, no model call, no driver text in the answer or the log", async () => {
    const c = await setup();
    fake.mode("fail", "42501");
    const calls = s.fake.requests.length;
    const from = out().length;
    const r = await s.api("POST", "/api/v1/generate", { sourceId: c.sourceId, request: "leads by stage" });
    expect(r.status, JSON.stringify(r.body)).toBe(502);
    expect(r.body).toMatchObject({ error: "source_error", message: SOURCE_ERROR_TEXT });
    expect(s.fake.requests.length, "no model is called").toBe(calls);
    noDriverText(r.body, "answer");
    expect(out().slice(from)).not.toContain("CANARY");
  });

  it("POST /generate with a timeout is 504 query_timeout; with a stopped source 502 source_unreachable", async () => {
    const c = await setup();
    fake.mode("fail", "57014");
    const t = await s.api("POST", "/api/v1/generate", { sourceId: c.sourceId, request: "leads by stage" });
    expect(t.status, JSON.stringify(t.body)).toBe(504);
    expect(t.body).toMatchObject({ error: "query_timeout", message: TIMEOUT_TEXT });
    fake.mode("drop");
    const u = await s.api("POST", "/api/v1/generate", { sourceId: c.sourceId, request: "leads by stage" });
    expect(u.status, JSON.stringify(u.body)).toBe(502);
    expect(u.body.error).toBe("source_unreachable");
  });

  it("POST /dashboards/:id/chat: 502 source_error, no model call", async () => {
    const c = await setup();
    fake.mode("fail", "XX000");
    const calls = s.fake.requests.length;
    const r = await s.api("POST", `/api/v1/dashboards/${c.dashboardId}/chat`, { message: "add a chart", baseVersion: c.version });
    expect(r.status, JSON.stringify(r.body)).toBe(502);
    expect(r.body).toMatchObject({ error: "source_error", message: SOURCE_ERROR_TEXT });
    noDriverText(r.body, "answer");
    expect(s.fake.requests.length).toBe(calls);
  });

  it("POST /dashboards/:id/chat with a stopped source: 502 source_unreachable", async () => {
    const c = await setup();
    fake.mode("drop");
    const r = await s.api("POST", `/api/v1/dashboards/${c.dashboardId}/chat`, { message: "add a chart", baseVersion: c.version });
    expect(r.status, JSON.stringify(r.body)).toBe(502);
    expect(r.body.error).toBe("source_unreachable");
  });

  it("POST /dashboards (the check on save): 502 source_error, nothing stored", async () => {
    const c = await setup();
    fake.mode("fail", "42501");
    const before = (await s.api("GET", "/api/v1/dashboards")).body.dashboards.length;
    const widget = { ...KPI, query: { ...KPI.query, source: c.k } };
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId: c.sourceId, dashboard: { ...D, title: "never stored", widgets: [widget] } });
    expect(r.status, JSON.stringify(r.body)).toBe(502);
    expect(r.body).toMatchObject({ error: "source_error", message: SOURCE_ERROR_TEXT });
    expect((await s.api("GET", "/api/v1/dashboards")).body.dashboards.length).toBe(before);
  });

  it("PUT /dashboards/:id: a timeout is 504 query_timeout", async () => {
    const c = await setup();
    fake.mode("fail", "57014");
    const widget = { ...KPI, query: { ...KPI.query, source: c.k } };
    const r = await s.api("PUT", `/api/v1/dashboards/${c.dashboardId}`, { baseVersion: c.version, dashboard: { ...D, title: "renamed", widgets: [widget] } });
    expect(r.status, JSON.stringify(r.body)).toBe(504);
    expect(r.body.error).toBe("query_timeout");
  });
});

describe("registration and the connection test keep 422 source_unreachable with a reason", () => {
  for (const k of KINDS) {
    it(`POST /sources/test, ${k.name} on the catalog read: 422 source_unreachable, reason is a string, no driver text`, async () => {
      fake.mode("fail", k.sqlstate);
      const r = await s.api("POST", "/api/v1/sources/test", fields(fake.port));
      expect(r.status, JSON.stringify(r.body)).toBe(422);
      expect(r.body.error).toBe("source_unreachable");
      expect(typeof r.body.reason).toBe("string");
      noDriverText(r.body, "answer");
    });
    it(`POST /sources, ${k.name} on the catalog read: 422 source_unreachable, reason is a string, nothing stored`, async () => {
      fake.mode("fail", k.sqlstate);
      const before = (await s.api("GET", "/api/v1/sources")).body.sources.length;
      const r = await s.api("POST", "/api/v1/sources", { name: `Never ${k.name}`, key: `never_${k.code}`, type: "postgres", ...fields(fake.port) });
      expect(r.status, JSON.stringify(r.body)).toBe(422);
      expect(r.body.error).toBe("source_unreachable");
      expect(typeof r.body.reason).toBe("string");
      noDriverText(r.body, "answer");
      expect((await s.api("GET", "/api/v1/sources")).body.sources.length).toBe(before);
    });
  }
  it("a stopped source at registration is still 422 source_unreachable", async () => {
    fake.mode("drop");
    const r = await s.api("POST", "/api/v1/sources/test", fields(fake.port));
    expect(r.status).toBe(422);
    expect(r.body.error).toBe("source_unreachable");
  });
});

describe("jobs: the error class of a failed fire", () => {
  it("source_error: run now answers status error with errorClass internal; a scheduled fire ends internal after one attempt", async () => {
    const c = await setup({ alert: true });
    fake.mode("fail", "XX000");
    const now = await s.api("POST", `/api/v1/alerts/${c.alertId}/run`, {});
    expect(now.status, JSON.stringify(now.body)).toBe(200);
    expect(now.body).toMatchObject({ status: "error", errorClass: "internal" });
    noDriverText(now.body, "run now");
    await due(c.alertId);
    await waitFor(async () => (((await s.api("GET", `/api/v1/alerts/${c.alertId}/runs`)).body.runs as Any[]) ?? []).some((r) => r.trigger === "scheduled"), 60_000);
    const run = ((await s.api("GET", `/api/v1/alerts/${c.alertId}/runs`)).body.runs as Any[]).find((r) => r.trigger === "scheduled");
    expect(run, JSON.stringify(run)).toMatchObject({ status: "error", errorClass: "internal", attempts: 1 });
    noDriverText(run, "run history");
  }, 90_000);

  it("query_timeout: run now answers errorClass query_timeout; a scheduled fire is retried in its slot (more than one attempt)", async () => {
    const c = await setup({ alert: true });
    fake.mode("fail", "57014");
    const now = await s.api("POST", `/api/v1/alerts/${c.alertId}/run`, {});
    expect(now.status, JSON.stringify(now.body)).toBe(200);
    expect(now.body).toMatchObject({ status: "error", errorClass: "query_timeout" });
    await due(c.alertId);
    await waitFor(async () => (((await s.api("GET", `/api/v1/alerts/${c.alertId}/runs`)).body.runs as Any[]) ?? []).some((r) => r.trigger === "scheduled"), 200_000);
    const run = ((await s.api("GET", `/api/v1/alerts/${c.alertId}/runs`)).body.runs as Any[]).find((r) => r.trigger === "scheduled");
    expect(run, JSON.stringify(run)).toMatchObject({ status: "error", errorClass: "query_timeout" });
    expect(run.attempts, "a transient failure is retried").toBeGreaterThan(1);
  }, 240_000);

  it("a stopped source stays source_unreachable for the alert", async () => {
    const c = await setup({ alert: true });
    fake.mode("drop");
    const now = await s.api("POST", `/api/v1/alerts/${c.alertId}/run`, {});
    expect(now.status).toBe(200);
    expect(now.body).toMatchObject({ status: "error", errorClass: "source_unreachable" });
  });
});

describe("a real source (no fake): a role that loses its rights", () => {
  const url = (user: string) => `postgres://${user}:${user}-test-only@${DB.hostname}:${DB.port || 5432}/pa_sre?sslmode=disable`;
  const adminDb = async (sql: string) => {
    const { admin } = await import("./api-harness.js");
    await admin(sql, "pa_sre");
  };
  beforeAll(async () => {
    const { admin } = await import("./api-harness.js");
    await admin("DROP DATABASE IF EXISTS pa_sre WITH (FORCE)");
    await admin("DROP ROLE IF EXISTS pa_sre_denied");
    await admin("CREATE ROLE pa_sre_denied LOGIN PASSWORD 'pa_sre_denied-test-only'");
    await admin("CREATE DATABASE pa_sre TEMPLATE pa_src");
    await adminDb("GRANT USAGE ON SCHEMA crm TO pa_sre_denied; GRANT SELECT ON ALL TABLES IN SCHEMA crm TO pa_sre_denied");
  });
  afterAll(async () => {
    const { admin } = await import("./api-harness.js");
    await admin("DROP DATABASE IF EXISTS pa_sre WITH (FORCE)").catch(() => undefined);
    await admin("DROP ROLE IF EXISTS pa_sre_denied").catch(() => undefined);
  });

  it("the role loses SELECT on the catalog tables after registration: 502 source_error, no driver text", async () => {
    const src = await s.api("POST", "/api/v1/sources", { name: "Denied", key: "sre_denied", type: "postgres", url: url("pa_sre_denied"), schema: "crm" });
    expect(src.status, JSON.stringify(src.body)).toBe(201);
    await adminDb("REVOKE SELECT ON ALL TABLES IN SCHEMA pg_catalog FROM PUBLIC");
    try {
      const r = await s.api("GET", `/api/v1/sources/${src.body.id}/schema`);
      expect(r.status, JSON.stringify(r.body)).toBe(502);
      expect(r.body).toMatchObject({ error: "source_error", message: SOURCE_ERROR_TEXT });
      noDriverText(r.body, "answer");
      expect(out()).not.toMatch(/permission denied for/);
    } finally {
      await adminDb("GRANT SELECT ON ALL TABLES IN SCHEMA pg_catalog TO PUBLIC");
    }
    expect((await s.api("GET", `/api/v1/sources/${src.body.id}/schema`)).status, "rights back: works again").toBe(200);
  });
});

void TOKEN;
