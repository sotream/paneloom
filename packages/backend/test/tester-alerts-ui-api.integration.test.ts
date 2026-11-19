import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { makeCert } from "./certs.js";
import { DATABASE_URL, waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of alerts-ui group 5.1, written by the tester from openspec/changes/alerts-ui only: jobs-api "Read-only
 * fields for the job screens" (and the modified "Create and change an alert": disabledReason values) and sources-api
 * "Settings tell the job screens what the server can send". Hidden dashboards, grants and token roles are set with SQL
 * (no route for them). The source's own statistics stand for its statement log.
 *
 * Assumed:
 * - `WEBHOOK_ALLOWED_HOSTS` entry `edge.example.test:443` is listed as `edge.example.test` ("host:port when the port is
 *   not 443").
 * - `display.decimals` and `display.unit` are null for a card that sets neither; `currency` is the source's.
 * - A report's `lastRun.cards` for an `ok` run of 2 cards is `{ ok: 2, noData: 0, unavailable: 0 }`.
 * - The missed slot is made by setting `next_run_at` more than `JOBS_MISFIRE_GRACE` (default 360 min) in the past.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
let hooks: Server;
let hookPort = 0;
let sourceId = "";
let shop = ""; // "Shop sales", open
let hidden = ""; // restricted, E has no grant, V holds view
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const base = (D.widgets as Any[]).map((w) => structuredClone(w));
const KPI = "leads-total";
const LINE = "leads-per-month";
const ORDERS = "orders-total";
const shopDoc = () => {
  const ws = base.map((w) => (w.id === KPI ? { ...w, props: { ...w.props, title: "Refund rate", format: "percent" } } : w));
  const kpi = ws.find((w) => w.id === KPI)!;
  ws.push({ ...structuredClone(kpi), id: ORDERS, props: { title: "Orders", format: "number" }, layout: { ...kpi.layout, row: 20 } });
  return { ...D, title: "Shop sales", widgets: ws };
};
const newDash = async (doc: Any) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: doc });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const alertBody = (dashboardId: string, o: Any = {}) => ({ name: `pt ${Math.random().toString(36).slice(2, 8)}`, dashboardId, widgetId: KPI, condition: { operator: "lt", threshold: -1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...o });
const reportBody = (dashboardId: string, o: Any = {}) => ({ name: `pt r ${Math.random().toString(36).slice(2, 8)}`, dashboardId, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "UTC", recipients: ["ops@example.test"], ...o });
const post = async (kind: "alerts" | "reports", body: Any, auth: Any = {}) => {
  const r = await s.api("POST", `/api/v1/${kind}`, body, auth);
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body;
};
const hook = async (name: string) => {
  const r = await s.api("POST", "/api/v1/webhooks", { name, url: `https://localhost:${hookPort}/in/${name}` });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
const due = (id: string, ago = "1 second") => q(`UPDATE jobs SET next_run_at = now() - interval '${ago}' WHERE id = $1`, [id]);
const scheduled = async (kind: string, id: string) => ((await s.api("GET", `/api/v1/${kind}/${id}/runs`)).body.runs as Any[]).filter((r) => r.trigger === "scheduled");

beforeAll(async () => {
  await createFixtures();
  const cert = makeCert("localhost", "DNS:localhost");
  const caFile = join(mkdtempSync(join(tmpdir(), "pt-ca-")), "ca.pem");
  writeFileSync(caFile, cert.cert);
  hooks = createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
    req.resume();
    req.on("end", () => res.writeHead(204).end());
  });
  await new Promise<void>((r) => hooks.listen(0, "127.0.0.1", r));
  hookPort = (hooks.address() as AddressInfo).port;
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({
    METRICS_PORT: "{metricsPort}",
    SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "pt-sender@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
    WEBHOOK_ALLOWED_HOSTS: `localhost:${hookPort},hooks.example.test,alerts.example.test:8443,edge.example.test:443`, WEBHOOK_ALLOWED_NETWORKS: "127.0.0.0/8,::1", NODE_EXTRA_CA_CERTS: caFile,
    JOBS_MIN_PERIOD: "5", JOBS_MAX: "500", RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "true",
  });
  const src = await s.api("POST", "/api/v1/sources", { name: "Shop", key: "crm", type: "postgres", url: SRC_URL, schema: "crm", currency: "USD" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  sourceId = src.body.id;
  for (const [name, role] of [["viewer", "viewer"], ["E", "editor"], ["V", "editor"], ["admin", "admin"]]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-${name}`, role, expiresInDays: 1 });
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    tok[name!] = { token: t.body.token, id: t.body.id };
  }
  shop = await newDash(shopDoc());
  hidden = await newDash({ ...shopDoc(), title: "pt hidden" });
  await q("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [hidden]);
  await q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'view')", [hidden, tok.V!.id]);
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
  hooks?.close();
});

describe("sources-api: GET and PUT /settings carry jobs for editors and admins", () => {
  const JOBS = () => ({
    email: { available: true, allowedDomains: ["example.test"] },
    webhooks: { available: true, allowedHosts: [`localhost:${hookPort}`, "hooks.example.test", "alerts.example.test:8443", "edge.example.test"] },
    minPeriodMinutes: 5,
  });

  it.fails("BUG: An editor reads what can be sent: jobs { email, webhooks, minPeriodMinutes }, in the configured order, and no SMTP host, port or sender", async () => {
    for (const who of ["E", "admin"]) {
      const r = await s.api("GET", "/api/v1/settings", undefined, as(who));
      expect(r.status).toBe(200);
      expect(r.body.jobs, who).toEqual(JOBS());
      const text = JSON.stringify(r.body);
      // the SMTP host is the bare name "localhost" (a webhook host is "localhost:<port>"), its port and the sender
      for (const secret of ['"localhost"', String(smtp.port), "pt-sender"]) expect(text, `${who}: ${secret}`).not.toContain(secret);
    }
  });

  it("A viewer token: the existing body, without jobs", async () => {
    const v = await s.api("GET", "/api/v1/settings", undefined, as("viewer"));
    expect(v.status).toBe(200);
    expect(v.body).not.toHaveProperty("jobs");
    for (const k of ["includeSamples", "redactColumns", "categoryValues", "model"]) expect(v.body, k).toHaveProperty(k);
  });

  it("jobs cannot be written: 400 invalid_request at /jobs, and minPeriodMinutes is unchanged", async () => {
    const before = (await s.api("GET", "/api/v1/settings")).body;
    const r = await s.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], jobs: { minPeriodMinutes: 1 } });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("invalid_request");
    expect(JSON.stringify(r.body)).toContain("/jobs");
    const after = (await s.api("GET", "/api/v1/settings")).body;
    expect(after).toEqual(before);
  });

  it.fails("BUG: The PUT answer: an admin's 200 carries jobs; an editor's PUT is 403 forbidden", async () => {
    const cur = (await s.api("GET", "/api/v1/settings")).body;
    const body = { includeSamples: cur.includeSamples, redactColumns: cur.redactColumns };
    const e = await s.api("PUT", "/api/v1/settings", body, as("E"));
    expect([e.status, e.body]).toEqual([403, { error: "forbidden" }]);
    const a = await s.api("PUT", "/api/v1/settings", body, as("admin"));
    expect(a.status).toBe(200);
    expect(a.body.jobs).toEqual(JOBS());
  });
});

describe("jobs-api: the new fields of an alert", () => {
  it.fails("BUG: Titles and display: dashboardTitle, widget { title, component, display } on POST, GET by id and the list; a line chart's yFormat; failedChecks 0", async () => {
    const a = await post("alerts", alertBody(shop));
    const l = await post("alerts", alertBody(shop, { widgetId: LINE, point: "previous", measure: "lead_count" }));
    const kpiWidget = { title: "Refund rate", component: "KpiCard", display: { format: "percent", decimals: null, unit: null, currency: "USD" } };
    expect(a).toMatchObject({ failedChecks: 0, dashboardTitle: "Shop sales", widget: kpiWidget });
    expect((await s.api("GET", `/api/v1/alerts/${a.id}`)).body).toMatchObject({ failedChecks: 0, dashboardTitle: "Shop sales", widget: kpiWidget });
    const list = (await s.api("GET", `/api/v1/alerts?dashboardId=${shop}&limit=200`)).body.alerts as Any[];
    expect(list.find((x) => x.id === a.id)).toMatchObject({ dashboardTitle: "Shop sales", widget: kpiWidget });
    expect(list.find((x) => x.id === l.id)).toMatchObject({ widget: { title: "Leads per month", component: "LineChart", display: { format: "number", currency: "USD" } } });
    const p = await s.api("PATCH", `/api/v1/alerts/${a.id}`, { name: "pt renamed" });
    expect(p.body).toMatchObject({ dashboardTitle: "Shop sales", widget: kpiWidget });
  });

  it.fails("BUG: the card deleted from the dashboard: widget is null", async () => {
    const d = await newDash({ ...shopDoc(), title: "pt widget gone" });
    const a = await post("alerts", alertBody(d, { widgetId: ORDERS }));
    const cur = (await s.api("GET", `/api/v1/dashboards/${d}`)).body;
    const doc = { ...shopDoc(), title: "pt widget gone", widgets: shopDoc().widgets.filter((w: Any) => w.id !== ORDERS) };
    const put = await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: cur.version, dashboard: doc });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    const v = (await s.api("GET", `/api/v1/alerts/${a.id}`)).body;
    expect(v).toHaveProperty("widget", null);
    expect(v.dashboardTitle).toBe("pt widget gone");
  });

  it.fails("BUG: Failed checks: the stored failures are failedChecks (3), and a successful scheduled check sets it to 0", async () => {
    const a = await post("alerts", alertBody(shop));
    await q("UPDATE jobs SET failures = 3 WHERE id = $1", [a.id]);
    expect((await s.api("GET", `/api/v1/alerts/${a.id}`)).body.failedChecks).toBe(3);
    await due(a.id);
    await waitFor(async () => (await scheduled("alerts", a.id)).length > 0, 60_000);
    const v = (await s.api("GET", `/api/v1/alerts/${a.id}`)).body;
    expect([v.state, v.failedChecks]).toEqual(["ok", 0]);
  }, 90_000);

  it.todo("Failed checks through three real fires with the source down (each failed slot retries 30 s and 2 min: about 7 minutes)");
});

describe("jobs-api: the new fields of a report", () => {
  it.fails("BUG: cards counts the KPI cards it would send: all of the current version with widgetIds null, the ids still KpiCards with widgetIds", async () => {
    const d = await newDash({ ...shopDoc(), title: "pt cards" });
    const all = await post("reports", reportBody(d, { widgetIds: null }));
    const two = await post("reports", reportBody(d, { widgetIds: [KPI, ORDERS] }));
    expect([all.cards, all.dashboardTitle, two.cards]).toEqual([2, "pt cards", 2]);
    expect(all.lastRun).toBeNull();
    const cur = (await s.api("GET", `/api/v1/dashboards/${d}`)).body;
    const doc = { ...shopDoc(), title: "pt cards", widgets: shopDoc().widgets.filter((w: Any) => w.id !== ORDERS) };
    expect((await s.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: cur.version, dashboard: doc })).status).toBe(200);
    expect((await s.api("GET", `/api/v1/reports/${two.id}`)).body.cards, "ORDERS is gone").toBe(1);
    const list = (await s.api("GET", `/api/v1/reports?dashboardId=${d}`)).body.reports as Any[];
    expect(list.find((r) => r.id === all.id)?.cards).toBe(1);
  });

  it.fails("BUG: The last run of a report is the newest scheduled run, not a manual run after it", async () => {
    const r = await post("reports", reportBody(shop, { widgetIds: [KPI, ORDERS] }));
    await due(r.id);
    await waitFor(async () => (await scheduled("reports", r.id)).length > 0, 60_000);
    const run = (await scheduled("reports", r.id))[0];
    const v1 = (await s.api("GET", `/api/v1/reports/${r.id}`)).body;
    expect(v1.lastRun).toEqual({ status: "ok", scheduledFor: run.scheduledFor, finishedAt: run.finishedAt, cards: { ok: 2, noData: 0, unavailable: 0 }, skipReason: null });
    expect((await s.api("POST", `/api/v1/reports/${r.id}/run`, {})).status).toBe(200);
    expect((await s.api("GET", `/api/v1/reports/${r.id}`)).body.lastRun, "the manual run is not lastRun").toEqual(v1.lastRun);
  }, 90_000);

  it.fails("BUG: A missed slot: lastRun is skipped with skipReason missed and cards null; the runs list gains no field", async () => {
    const r = await post("reports", reportBody(shop));
    const keysBefore = await (async () => {
      expect((await s.api("POST", `/api/v1/reports/${r.id}/run`, {})).status).toBe(200);
      return Object.keys(((await s.api("GET", `/api/v1/reports/${r.id}/runs`)).body.runs as Any[])[0]).sort();
    })();
    await due(r.id, "7 hours");
    await waitFor(async () => (await scheduled("reports", r.id)).length > 0, 60_000);
    const v = (await s.api("GET", `/api/v1/reports/${r.id}`)).body;
    expect(v.lastRun).toMatchObject({ status: "skipped", skipReason: "missed", cards: null });
    const skipped = (await scheduled("reports", r.id))[0];
    expect(Object.keys(skipped).sort(), "the runs list has the same fields as before").toEqual(keysBefore);
    expect(skipped).not.toHaveProperty("skipReason");
  }, 90_000);
});

describe("jobs-api: usedBy follows visibility, and the 409 names its jobs", () => {
  let w1 = "";
  let w2 = "";
  const ids: string[] = [];
  let onHidden = "";

  beforeAll(async () => {
    w1 = await hook("pt-used");
    w2 = await hook("pt-view-only");
    ids.push((await post("alerts", alertBody(shop, { webhookIds: [w1] }))).id);
    ids.push((await post("alerts", alertBody(shop, { webhookIds: [w1] }))).id);
    ids.push((await post("reports", reportBody(hidden, { webhookIds: [w1] }))).id);
    onHidden = (await post("alerts", alertBody(hidden, { webhookIds: [w2] }))).id;
  });
  const usedBy = async (who: string, id: string) => {
    const list = await s.api("GET", "/api/v1/webhooks", undefined, as(who));
    const one = await s.api("GET", `/api/v1/webhooks/${id}`, undefined, as(who));
    expect([list.status, one.status], who).toEqual([200, 200]);
    const items = (list.body.webhooks ?? list.body.destinations ?? list.body.items ?? list.body) as Any[];
    return { list: items.find((x) => x.id === id)?.usedBy, one: one.body.usedBy };
  };

  it.fails("BUG: usedBy follows visibility: editor E without a grant reads { alerts: 2, reports: 0 }, the admin { alerts: 2, reports: 1 }, in the list and by id", async () => {
    expect(await usedBy("E", w1)).toEqual({ list: { alerts: 2, reports: 0 }, one: { alerts: 2, reports: 0 } });
    expect(await usedBy("admin", w1)).toEqual({ list: { alerts: 2, reports: 1 }, one: { alerts: 2, reports: 1 } });
  });

  it.fails("BUG: A view grant counts nothing: V (view on the hidden dashboard) reads { alerts: 0, reports: 0 }, and GET of that alert is 403 for V", async () => {
    expect(await usedBy("V", w2)).toEqual({ list: { alerts: 0, reports: 0 }, one: { alerts: 0, reports: 0 } });
    expect(await usedBy("E", w2)).toEqual({ list: { alerts: 0, reports: 0 }, one: { alerts: 0, reports: 0 } });
    expect(await usedBy("admin", w2)).toEqual({ list: { alerts: 1, reports: 0 }, one: { alerts: 1, reports: 0 } });
    const r = await s.api("GET", `/api/v1/alerts/${onHidden}`, undefined, as("V"));
    expect([r.status, r.body]).toEqual([403, { error: "forbidden" }]);
  });

  it("usedBy holds no job id and no name (only the two counts, when present)", async () => {
    for (const who of ["E", "V", "admin"]) {
      const { list, one } = await usedBy(who, w1);
      for (const u of [list, one]) if (u !== undefined) expect(Object.keys(u).sort(), who).toEqual(["alerts", "reports"]);
      const text = JSON.stringify((await s.api("GET", "/api/v1/webhooks", undefined, as(who))).body);
      for (const id of ids) expect(text, `${who}: a job id`).not.toContain(id);
    }
  });

  it.fails("BUG: The refusal names its jobs: an admin's DELETE is 409 webhook_in_use with jobIds and jobs { id, kind, name } in the same order", async () => {
    const e = await s.api("DELETE", `/api/v1/webhooks/${w1}`, undefined, as("E"));
    expect(e.status).toBe(403);
    const r = await s.api("DELETE", `/api/v1/webhooks/${w1}`, undefined, as("admin"));
    expect([r.status, r.body.error]).toEqual([409, "webhook_in_use"]);
    expect([...r.body.jobIds].sort()).toEqual([...ids].sort());
    expect((r.body.jobs as Any[]).map((j) => j.id)).toEqual(r.body.jobIds);
    const names = Object.fromEntries(await Promise.all(ids.map(async (id, i) => [id, (await s.api("GET", `/api/v1/${i < 2 ? "alerts" : "reports"}/${id}`)).body.name])));
    for (const j of r.body.jobs as Any[]) {
      expect(Object.keys(j).sort()).toEqual(["id", "kind", "name"]);
      expect(j.kind).toBe(ids.indexOf(j.id) < 2 ? "alert" : "report");
      expect(j.name).toBe(names[j.id]);
    }
    expect((await s.api("GET", `/api/v1/webhooks/${w1}`)).status, "nothing deleted").toBe(200);
  });
});

describe("jobs-api: Nothing is run by the views", () => {
  /** Scans of the crm tables so far, from the source database's own statistics (idle source sessions are ended so they flush). */
  const scans = async (): Promise<number> => {
    const u = new URL(DATABASE_URL);
    u.pathname = "/pa_src";
    const c = new pg.Client({ connectionString: u.toString() });
    await c.connect();
    try {
      await c.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'pa_src' AND pid <> pg_backend_pid() AND usename = 'pa_reader' AND state = 'idle'");
      await new Promise((r) => setTimeout(r, 300));
      await c.query("SELECT pg_stat_force_next_flush()");
      const r = await c.query("SELECT coalesce(sum(coalesce(seq_scan, 0) + coalesce(idx_scan, 0)), 0) AS n FROM pg_stat_user_tables WHERE schemaname = 'crm'");
      return Number(r.rows[0].n);
    } finally {
      await c.end();
    }
  };
  const counters = async () => {
    const text = await (await fetch(`http://127.0.0.1:${s.metricsPort}/metrics`)).text();
    const sum = (name: string) => text.split("\n").filter((l) => l.startsWith(name)).reduce((n, l) => n + Number(l.split(" ").at(-1)), 0);
    return { jobRuns: sum("paneloom_job_runs_total"), sourceQueries: sum("paneloom_source_queries_total"), runs: sum("paneloom_runs_total"), stored: Number((await q("SELECT count(*)::int AS n FROM job_runs"))[0].n) };
  };

  it("100 jobs on one source: the five views run no statement, move no counter and store no run; a Run now control moves them", async () => {
    const have = Number((await q("SELECT count(*)::int AS n FROM jobs"))[0].n);
    for (let i = have; i < 100; i++) await post("alerts", alertBody(shop));
    // nothing comes due during the reads
    await q("UPDATE jobs SET next_run_at = now() + interval '1 hour' WHERE enabled");
    const a = ((await s.api("GET", "/api/v1/alerts?limit=1")).body.alerts as Any[])[0];
    const r = ((await s.api("GET", "/api/v1/reports?limit=1")).body.reports as Any[])[0];
    const scans0 = await scans();
    const c0 = await counters();
    for (const p of ["/api/v1/alerts?limit=200", "/api/v1/reports?limit=200", `/api/v1/alerts/${a.id}`, `/api/v1/reports/${r.id}`, "/api/v1/webhooks"]) {
      expect((await s.api("GET", p)).status, p).toBe(200);
    }
    expect(await scans(), "no statement on the source").toBe(scans0);
    expect(await counters(), "no counter moved, no run stored").toEqual(c0);
    // the control: one Run now is seen by the same probes
    expect((await s.api("POST", `/api/v1/alerts/${a.id}/run`, {})).status).toBe(200);
    expect(await scans(), "the probe sees a query").toBeGreaterThan(scans0);
    const c1 = await counters();
    expect(c1.stored).toBe(c0.stored + 1);
  }, 120_000);
});

describe("sources-api: Nothing configured", () => {
  it.fails("BUG: no SMTP and no allowed hosts: both available false and both lists empty", async () => {
    await s.stop();
    s = await startService({ SMTP_HOST: undefined, WEBHOOK_ALLOWED_HOSTS: undefined, SCHEDULER_ENABLED: "false" }, { reset: false });
    const r = await s.api("GET", "/api/v1/settings");
    expect(r.status).toBe(200);
    expect(r.body.jobs).toMatchObject({ email: { available: false, allowedDomains: [] }, webhooks: { available: false, allowedHosts: [] } });
  }, 60_000);
});
