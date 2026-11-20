import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, withClient } from "./helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- parsed response bodies of the API */
// alerts-ui group 2: the read-only fields of the job screens (jobs-api, sources-api deltas). Restricted access and grants are set through SQL, as in
// resource-access-lists-jobs; the source sits behind a counting proxy so "nothing is run" is the bytes the service sends to it.
const ENV = {
  SMTP_HOST: "smtp.example.test", SMTP_FROM: "sender@example.test", SMTP_ALLOWED_DOMAINS: "example.test",
  WEBHOOK_ALLOWED_HOSTS: "hooks.example.test,alerts.example.test:8443", JOBS_MIN_PERIOD: "5", SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "0",
};
let svc: Service;
let bare: Service; // no SMTP, no webhook hosts
let open: string; // "Shop sales", open
let hidden: string; // restricted: E has no grant, V a view grant
let hook: string; // two alerts on `open`, one report on `hidden`
let hook2: string; // one alert on `hidden`
let kpiAlert: string;
let lineAlert: string;
let report: string;
let hiddenAlert: string;
let E: { id: string; token: string };
let V: { id: string; token: string };
let viewer: { id: string; token: string };
let proxy: { server: net.Server; sockets: Set<net.Socket>; sent: () => number };

const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const adm = (m: string, p: string, b?: unknown) => svc.api(m, p, b);
const as = (t: { token: string }) => (m: string, p: string, b?: unknown) => svc.api(m, p, b, { token: t.token });
const mint = async (role: string) => {
  const b = (await adm("POST", "/api/v1/tokens", { name: role, role })).body;
  return { id: b.id as string, token: b.token as string };
};
const refund = { ...(D.widgets[0] as Record<string, unknown>), id: "refund", props: { title: "Refund rate", format: "percent", decimals: 1 }, layout: { col: 0, row: 20, w: 3, h: 2 } };
const doc = { ...D, title: "Shop sales", widgets: [...D.widgets, refund] };

/** A TCP pass-through in front of the test database that counts the bytes the service sends: any statement to the source is bytes. */
async function countingProxy(): Promise<typeof proxy> {
  const target = new URL(DATABASE_URL);
  let sent = 0;
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    const up = net.connect(Number(target.port || 5432), target.hostname);
    for (const s of [client, up]) {
      sockets.add(s);
      s.on("close", () => sockets.delete(s));
      s.on("error", () => undefined);
    }
    client.on("data", (b: Buffer) => {
      sent += b.length;
      up.write(b);
    });
    up.pipe(client);
    up.on("close", () => client.destroy());
    client.on("close", () => up.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, sockets, sent: () => sent };
}

beforeAll(async () => {
  await createFixtures();
  proxy = await countingProxy();
  svc = await startService(ENV);
  const u = new URL(SRC_URL);
  u.host = `127.0.0.1:${(proxy.server.address() as net.AddressInfo).port}`;
  const src = await adm("POST", "/api/v1/sources", { ...crmBody, url: u.toString() });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  expect((await adm("PATCH", `/api/v1/sources/${src.body.id}`, { currency: "EUR" })).status).toBe(200);
  const made = await adm("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  open = made.body.id;
  hidden = (await adm("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { ...doc, title: "Hidden" } })).body.id;
  await sql("UPDATE dashboards SET access = 'restricted' WHERE id = $1", [hidden]);
  [E, V, viewer] = [await mint("editor"), await mint("editor"), await mint("viewer")];
  await sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'token', $2, 'view')", [hidden, V.id]);
  hook = (await adm("POST", "/api/v1/webhooks", { name: "Ops", url: "https://hooks.example.test/in" })).body.id;
  hook2 = (await adm("POST", "/api/v1/webhooks", { name: "Second", url: "https://alerts.example.test:8443/in" })).body.id;
  const alert = async (dashboardId: string, widgetId: string, name: string, webhookIds: string[]) => {
    const r = await adm("POST", "/api/v1/alerts", { name, dashboardId, widgetId, condition: { operator: "gt", threshold: 0.05 }, schedule: { everyMinutes: 15 }, webhookIds });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.id as string;
  };
  kpiAlert = await alert(open, "refund", "Refunds high", [hook]);
  lineAlert = await alert(open, "leads-per-month", "Leads per month", [hook]);
  hiddenAlert = await alert(hidden, "refund", "Hidden refunds", [hook2]);
  const rep = await adm("POST", "/api/v1/reports", { name: "Morning", dashboardId: hidden, schedule: { frequency: "daily", time: "07:00" }, timezone: "UTC", webhookIds: [hook] });
  expect(rep.status, JSON.stringify(rep.body)).toBe(201);
  report = rep.body.id;
  bare = await startService({ SCHEDULER_ENABLED: "false" }, { reset: false });
});
afterAll(async () => {
  await bare?.stop();
  await svc?.stop();
  for (const s of proxy?.sockets ?? []) s.destroy();
  await new Promise((r) => (proxy ? proxy.server.close(r) : r(undefined)));
});

describe("the alert view", () => {
  it("has failedChecks, dashboardTitle and widget { title, component, display } in the list and by id", async () => {
    const list = (await adm("GET", `/api/v1/alerts?dashboardId=${open}`)).body.alerts as any[];
    const kpi = list.find((a) => a.id === kpiAlert);
    expect(kpi).toMatchObject({ failedChecks: 0, dashboardTitle: "Shop sales", widget: { title: "Refund rate", component: "KpiCard", display: { format: "percent", decimals: 1, unit: null, currency: "EUR" } } });
    expect(list.find((a) => a.id === lineAlert).widget).toEqual({ title: "Leads per month", component: "LineChart", display: { format: "number", decimals: null, unit: null, currency: "EUR" } });
    await sql("UPDATE jobs SET failures = 3, state = 'error', last_error_class = 'source_unreachable' WHERE id = $1", [kpiAlert]);
    expect((await as(E)("GET", `/api/v1/alerts/${kpiAlert}`)).body).toMatchObject({ state: "error", lastErrorClass: "source_unreachable", failedChecks: 3, dashboardTitle: "Shop sales" });
    await sql("UPDATE jobs SET failures = 0, state = 'ok', last_error_class = NULL WHERE id = $1", [kpiAlert]);
  });

  it("has heldByQuietTime as a boolean on every alert, true only for a triggered alert whose trigger was held, and it cannot be written", async () => {
    const list = (await adm("GET", `/api/v1/alerts?dashboardId=${open}`)).body.alerts as any[];
    expect(list.every((a) => a.heldByQuietTime === false)).toBe(true);
    await sql("UPDATE jobs SET state = 'triggered', state_since = now(), notified_trigger = false, last_notice_at = NULL WHERE id = $1", [kpiAlert]);
    expect((await as(E)("GET", `/api/v1/alerts/${kpiAlert}`)).body.heldByQuietTime).toBe(true);
    await sql("UPDATE jobs SET last_notice_at = now() + interval '1 minute' WHERE id = $1", [kpiAlert]); // a reminder went out
    expect((await as(E)("GET", `/api/v1/alerts/${kpiAlert}`)).body.heldByQuietTime).toBe(false);
    await sql("UPDATE jobs SET state = 'ok', state_since = now(), notified_trigger = false, last_notice_at = NULL WHERE id = $1", [kpiAlert]);
    const bad = await adm("PATCH", `/api/v1/alerts/${kpiAlert}`, { heldByQuietTime: false });
    expect(bad.status).toBe(400);
    expect(bad.body.issues.map((i: any) => i.path)).toContain("/heldByQuietTime");
  });

  it("widget is null once the card is deleted from the dashboard's current version", async () => {
    const put = await adm("PUT", `/api/v1/dashboards/${open}`, { baseVersion: 1, dashboard: { ...doc, widgets: D.widgets } });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    expect((await adm("GET", `/api/v1/alerts/${kpiAlert}`)).body).toMatchObject({ widget: null, dashboardTitle: "Shop sales" });
  });
});

describe("the report view", () => {
  it("cards counts the KPI cards it would send now; lastRun is the newest scheduled run, not a manual one", async () => {
    expect((await adm("GET", `/api/v1/reports/${report}`)).body).toMatchObject({ dashboardTitle: "Hidden", cards: 2, lastRun: null });
    await sql(`INSERT INTO job_runs (job_id, scheduled_for, trigger, status, outcome, finished_at) VALUES ($1, now() - interval '2 hours', 'scheduled', 'partial', $2, now() - interval '119 minutes')`, [report, JSON.stringify({ ok: 1, no_data: 0, unavailable: 1, notice: {} })]);
    await sql(`INSERT INTO job_runs (job_id, scheduled_for, trigger, status, outcome, finished_at) VALUES ($1, now(), 'manual', 'ok', $2, now())`, [report, JSON.stringify({ ok: 2, no_data: 0, unavailable: 0 })]);
    const r = (await adm("GET", "/api/v1/reports")).body.reports.find((x: any) => x.id === report);
    expect(r.lastRun).toMatchObject({ status: "partial", cards: { ok: 1, noData: 0, unavailable: 1 }, skipReason: null });
    expect(new Date(r.lastRun.scheduledFor).getTime()).toBeLessThan(Date.now() - 3_600_000);
    expect(r.lastRun.finishedAt).toEqual(expect.any(String));
  });

  it("a slot skipped by the misfire rule is lastRun with skipReason missed and no cards; the runs list is unchanged", async () => {
    await sql(`INSERT INTO job_runs (job_id, scheduled_for, trigger, status, attempts, outcome, finished_at) VALUES ($1, now() - interval '1 hour', 'scheduled', 'skipped', 0, $2, now())`, [report, JSON.stringify({ folded: 1, reason: "missed" })]);
    expect((await adm("GET", `/api/v1/reports/${report}`)).body.lastRun).toMatchObject({ status: "skipped", cards: null, skipReason: "missed" });
    const runs = (await adm("GET", `/api/v1/reports/${report}/runs`)).body.runs as any[];
    expect(runs.every((x) => !("skipReason" in x) && !("folded" in x))).toBe(true);
  });

  it("with widgetIds, cards counts the ids that are still KPI cards", async () => {
    expect((await adm("PATCH", `/api/v1/reports/${report}`, { widgetIds: ["refund"] })).body.cards).toBe(1);
    await adm("PATCH", `/api/v1/reports/${report}`, { widgetIds: null });
  });
});

describe("usedBy follows visibility", () => {
  const usedBy = async (who: (m: string, p: string) => Promise<any>, id: string) => {
    const list = await who("GET", "/api/v1/webhooks");
    const one = await who("GET", `/api/v1/webhooks/${id}`);
    expect([list.status, one.status]).toEqual([200, 200]);
    const fromList = list.body.webhooks.find((w: any) => w.id === id).usedBy;
    expect(one.body.usedBy).toEqual(fromList);
    expect(Object.keys(fromList).sort()).toEqual(["alerts", "reports"]);
    return fromList;
  };

  it("an editor without a grant counts only the jobs it can see; an admin counts all; no job id is in usedBy", async () => {
    expect(await usedBy(as(E), hook)).toEqual({ alerts: 2, reports: 0 });
    expect(await usedBy(adm, hook)).toEqual({ alerts: 2, reports: 1 });
    const body = JSON.stringify((await as(E)("GET", "/api/v1/webhooks")).body);
    for (const id of [kpiAlert, lineAlert, report, hiddenAlert]) expect(body).not.toContain(id);
    expect((await as(E)("GET", `/api/v1/reports/${report}`)).body.error).toBe("report_not_found");
  });

  it("a view grant counts nothing, and the alert stays 403 forbidden for it", async () => {
    expect(await usedBy(as(V), hook2)).toEqual({ alerts: 0, reports: 0 });
    expect(await usedBy(as(E), hook2)).toEqual({ alerts: 0, reports: 0 });
    expect(await usedBy(adm, hook2)).toEqual({ alerts: 1, reports: 0 });
    expect(await as(V)("GET", `/api/v1/alerts/${hiddenAlert}`)).toMatchObject({ status: 403, body: { error: "forbidden" } });
  });

  it("an unknown destination is still 404 webhook_not_found; a viewer is still 403", async () => {
    expect((await as(E)("GET", "/api/v1/webhooks/00000000-0000-4000-8000-000000000000")).body.error).toBe("webhook_not_found");
    expect((await as(viewer)("GET", "/api/v1/webhooks")).status).toBe(403);
  });

  it("the refusal of a delete names its jobs by id, kind and name, in the order of jobIds", async () => {
    const r = await adm("DELETE", `/api/v1/webhooks/${hook}`);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("webhook_in_use");
    expect(r.body.jobs.map((j: any) => j.id)).toEqual(r.body.jobIds);
    expect([...r.body.jobs].sort((a: any, b: any) => a.name.localeCompare(b.name))).toEqual([
      { id: lineAlert, kind: "alert", name: "Leads per month" }, { id: report, kind: "report", name: "Morning" }, { id: kpiAlert, kind: "alert", name: "Refunds high" },
    ]);
  });
});

describe("webhook_in_use from the race", () => {
  it("a job attached between the pre-check and the DELETE is named in the 409, as the pre-check names it", async () => {
    const id = (await adm("POST", "/api/v1/webhooks", { name: "Race", url: "https://hooks.example.test/race" })).body.id as string;
    // a second connection attaches a job and holds it uncommitted: the pre-check does not see it, the DELETE waits on the row lock, then fails 23503
    await withClient(async (c) => {
      await c.query("BEGIN");
      await c.query("INSERT INTO job_webhooks (job_id, destination_id) VALUES ($1, $2)", [kpiAlert, id]);
      const del = adm("DELETE", `/api/v1/webhooks/${id}`);
      let waiting = 0;
      for (let i = 0; i < 100 && waiting === 0; i++) {
        waiting = (await sql("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE 'DELETE FROM webhook_destinations%'")).rows[0].n;
        if (waiting === 0) await new Promise((r) => setTimeout(r, 20));
      }
      expect(waiting).toBe(1);
      await c.query("COMMIT");
      const r = await del;
      expect(r.status).toBe(409);
      expect(r.body).toMatchObject({ error: "webhook_in_use", jobIds: [kpiAlert], jobs: [{ id: kpiAlert, kind: "alert", name: "Refunds high" }] });
    });
    await sql("DELETE FROM job_webhooks WHERE destination_id = $1", [id]);
    expect((await adm("DELETE", `/api/v1/webhooks/${id}`)).status).toBe(204);
  });
});

describe("GET and PUT /settings", () => {
  const JOBS = { email: { available: true, allowedDomains: ["example.test"] }, webhooks: { available: true, allowedHosts: ["hooks.example.test", "alerts.example.test:8443"] }, minPeriodMinutes: 5 };

  it("an editor and an admin read jobs; nothing secret is in it", async () => {
    for (const who of [as(E), adm]) {
      const r = await who("GET", "/api/v1/settings");
      expect(r.status).toBe(200);
      expect(r.body.jobs).toEqual(JOBS);
      expect(JSON.stringify(r.body)).not.toMatch(/smtp\.example|sender@|\/in\b/);
    }
  });

  it("a viewer token gets the existing body without jobs", async () => {
    const r = await as(viewer)("GET", "/api/v1/settings");
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty("jobs");
    expect(r.body).toHaveProperty("includeSamples");
  });

  it("jobs cannot be written: 400 at /jobs; the admin's PUT answer carries jobs, an editor's PUT is 403", async () => {
    const before = (await adm("GET", "/api/v1/settings")).body;
    const bad = await adm("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [], jobs: { minPeriodMinutes: 1 } });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe("invalid_request");
    expect(bad.body.issues.map((i: any) => i.path)).toContain("/jobs");
    expect((await adm("GET", "/api/v1/settings")).body).toEqual(before);
    const ok = await adm("PUT", "/api/v1/settings", { includeSamples: before.includeSamples, redactColumns: before.redactColumns });
    expect(ok.status).toBe(200);
    expect(ok.body.jobs).toEqual(JOBS);
    expect(await as(E)("PUT", "/api/v1/settings", { includeSamples: before.includeSamples, redactColumns: before.redactColumns })).toMatchObject({ status: 403, body: { error: "forbidden" } });
  });

  it("with nothing configured both channels are unavailable and the lists are empty", async () => {
    expect((await bare.api("GET", "/api/v1/settings")).body.jobs).toEqual({ email: { available: false, allowedDomains: [] }, webhooks: { available: false, allowedHosts: [] }, minPeriodMinutes: 5 });
  });
});

describe("nothing is run", () => {
  it("reading the views sends no byte to the source and stores no run or audit entry", async () => {
    const counts = async () => (await sql("SELECT (SELECT count(*) FROM job_runs)::int AS runs, (SELECT count(*) FROM audit)::int AS audit")).rows[0];
    const before = await counts();
    const bytes = proxy.sent();
    expect(bytes).toBeGreaterThan(0); // the source is behind the proxy
    for (const p of ["/api/v1/alerts", "/api/v1/reports", `/api/v1/alerts/${lineAlert}`, `/api/v1/reports/${report}`, "/api/v1/webhooks", `/api/v1/webhooks/${hook}`, "/api/v1/settings"]) {
      expect([p, (await adm("GET", p)).status]).toEqual([p, 200]);
      expect([p, (await as(E)("GET", p)).status]).toEqual([p, p.includes(report) ? 404 : 200]);
    }
    expect(proxy.sent()).toBe(bytes);
    expect(await counts()).toEqual(before);
  });
});
