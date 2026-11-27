import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLeaseStore } from "../src/jobs/lease.js";
import { nextReportSlot } from "../src/jobs/schedule.js";
import { operations } from "../src/api/openapi.js";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { newPool } from "./jobs-db.js";

const SMTP = { SMTP_HOST: "smtp.example.test", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test", WEBHOOK_ALLOWED_HOSTS: "hooks.example.test", SCHEDULER_ENABLED: "false" };
const URL_CANARY = "https://hooks.example.test/in/CANARY-PATH";
const pool = newPool();
let svc: Service;
let tight: Service; // no mail, no webhooks, RATE_LIMIT_JOB_ACTIONS 2
let dashboardId: string;
let sourceId: string;
let editor: string;
let viewer: string;

const as = (s: Service, token: string | null) => (method: string, path: string, body?: unknown) => s.api(method, path, body, { token });
const adm = (method: string, path: string, body?: unknown) => svc.api(method, path, body);
const ed = (method: string, path: string, body?: unknown) => as(svc, editor)(method, path, body);
const mint = async (s: Service, role: string): Promise<string> => (await s.api("POST", "/api/v1/tokens", { name: role, role })).body.token;
const alertBody = (over: Record<string, unknown> = {}) => ({ name: "Leads low", dashboardId, widgetId: "leads-total", condition: { operator: "lt", threshold: 100 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"], ...over });
const reportBody = (over: Record<string, unknown> = {}) => ({ name: "Weekly", dashboardId, schedule: { frequency: "weekly", weekdays: [1], time: "08:30" }, timezone: "Europe/Kyiv", recipients: ["ops@example.test"], ...over });
const issuePaths = (r: { body: { issues?: { path: string }[] } }): string[] => (r.body.issues ?? []).map((i) => i.path);
const jobAudit = () => withClient(async (c) => (await c.query("SELECT kind, status, text, actor_id FROM audit WHERE kind IN ('job', 'notify') ORDER BY at")).rows);

beforeAll(async () => {
  await createFixtures();
  svc = await startService(SMTP);
  sourceId = (await adm("POST", "/api/v1/sources", crmBody)).body.id;
  dashboardId = (await adm("POST", "/api/v1/dashboards", { sourceId, dashboard: D })).body.id;
  [editor, viewer] = [await mint(svc, "editor"), await mint(svc, "viewer")];
  tight = await startService({ SCHEDULER_ENABLED: "false", RATE_LIMIT_JOB_ACTIONS: "2" }, { reset: false });
});
afterAll(async () => {
  await tight?.stop();
  await svc?.stop();
  await pool.end();
});

describe("the document, the ids and the methods", () => {
  it("every route is in the OpenAPI document with its methods", async () => {
    const doc = (await fetch(`http://127.0.0.1:${svc.port}/api/v1/openapi.json`).then((r) => r.json())) as { paths: Record<string, Record<string, unknown>> };
    for (const p of ["/api/v1/alerts", "/api/v1/alerts/{id}/run", "/api/v1/alerts/{id}/test", "/api/v1/alerts/{id}/runs", "/api/v1/reports/{id}", "/api/v1/webhooks/{id}/rotate", "/api/v1/webhooks/{id}/test"]) expect(doc.paths[p], p).toBeDefined();
    expect(Object.keys(doc.paths["/api/v1/webhooks/{id}"]!).sort()).toEqual(["delete", "get", "patch"]);
    expect(Object.keys(operations).filter((p) => /alerts|reports|webhooks/.test(p))).toHaveLength(14);
  });

  it("an id that is not a UUID or is unknown is 404 with the resource's code; another method is 405 with allow", async () => {
    expect((await ed("GET", "/api/v1/alerts/not-a-uuid")).body.error).toBe("alert_not_found");
    expect(await ed("GET", "/api/v1/alerts/00000000-0000-4000-8000-000000000000")).toMatchObject({ status: 404, body: { error: "alert_not_found" } });
    expect((await ed("GET", "/api/v1/reports/x")).body.error).toBe("report_not_found");
    expect((await ed("GET", "/api/v1/webhooks/x")).body.error).toBe("webhook_not_found");
    const put = await ed("PUT", "/api/v1/alerts/00000000-0000-4000-8000-000000000000");
    expect(put.status).toBe(405);
    expect(put.headers.get("allow")).toBe("GET, PATCH, DELETE");
  });
});

describe("roles", () => {
  it("a viewer is refused everywhere and nothing is stored; an editor lists destinations and cannot create one; an admin can", async () => {
    const v = as(svc, viewer);
    for (const [m, p, b] of [["POST", "/api/v1/alerts", alertBody()], ["GET", "/api/v1/alerts"], ["GET", "/api/v1/reports"], ["GET", "/api/v1/webhooks"], ["DELETE", "/api/v1/alerts/00000000-0000-4000-8000-000000000000"]] as const) {
      expect([m, p, (await v(m, p, b)).status]).toEqual([m, p, 403]);
    }
    expect((await ed("POST", "/api/v1/webhooks", { name: "x", url: URL_CANARY })).status).toBe(403);
    expect((await ed("GET", "/api/v1/webhooks")).status).toBe(200);
    expect((await adm("POST", "/api/v1/webhooks", { name: "roles", url: URL_CANARY })).status).toBe(201);
    expect((await as(svc, null)("POST", "/api/v1/alerts", alertBody())).status).toBe(401);
    expect((await adm("GET", "/api/v1/alerts")).body.alerts).toEqual([]);
    await adm("DELETE", `/api/v1/webhooks/${(await adm("GET", "/api/v1/webhooks")).body.webhooks[0].id}`);
  });
});

describe("destinations", () => {
  let id: string;
  it("create seals the URL, shows the secret once, and no response, table, audit entry or log holds the URL or the secret", async () => {
    const r = await adm("POST", "/api/v1/webhooks", { name: "Ops hook", url: URL_CANARY });
    expect(r.status).toBe(201);
    id = r.body.id;
    const secret = r.body.secret as string;
    expect(secret).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(r.body).toMatchObject({ name: "Ops hook", host: "hooks.example.test", port: 443, urlSet: true, secretSet: true, secretRotatedAt: null });
    expect(JSON.stringify(r.body)).not.toContain("CANARY-PATH");
    for (const read of [await adm("GET", "/api/v1/webhooks"), await adm("GET", `/api/v1/webhooks/${id}`), await ed("GET", "/api/v1/webhooks")]) {
      expect(JSON.stringify(read.body)).not.toMatch(/CANARY-PATH|whsec_/);
    }
    const stored = await withClient(async (c) => (await c.query("SELECT * FROM webhook_destinations WHERE id = $1", [id])).rows[0]);
    expect(stored.url_ciphertext).toMatch(/^v1\./);
    expect(stored.secret_ciphertext).toMatch(/^v1\./);
    expect(JSON.stringify(stored)).not.toMatch(/CANARY-PATH/);
    expect(JSON.stringify(stored)).not.toContain(secret);
    expect(JSON.stringify(await jobAudit())).not.toMatch(/CANARY-PATH|hooks\.example|whsec_/);
  });

  it.each([
    ["http://hooks.example.test/x", "scheme"], ["https://hooks.example.test:8443/x", "port_not_allowed"], ["https://evil.test@hooks.example.test/", "userinfo"],
    ["https://hooks.example.test/?token=1", "query"], ["https://x.hooks.example.test/", "host_not_allowed"], ["https://2130706433/", "host_is_ip"], ["https://[::1]/", "host_is_ip"],
  ])("%s is refused: webhook_blocked, %s", async (url, reason) => {
    expect(await adm("POST", "/api/v1/webhooks", { name: "bad", url })).toMatchObject({ status: 422, body: { error: "webhook_blocked", reason } });
  });

  it("names are unique, a rotation shows a new secret once with a 24 hour overlap, a change does not touch the secret", async () => {
    expect((await adm("POST", "/api/v1/webhooks", { name: "Ops hook", url: URL_CANARY })).body.error).toBe("webhook_name_taken");
    const first = await withClient(async (c) => (await c.query("SELECT secret_ciphertext FROM webhook_destinations WHERE id = $1", [id])).rows[0].secret_ciphertext);
    const patched = await adm("PATCH", `/api/v1/webhooks/${id}`, { name: "Ops hook 2", url: "https://hooks.example.test/in/other" });
    expect(patched).toMatchObject({ status: 200, body: { name: "Ops hook 2" } });
    expect(await withClient(async (c) => (await c.query("SELECT secret_ciphertext FROM webhook_destinations WHERE id = $1", [id])).rows[0].secret_ciphertext)).toBe(first);
    const rot = await adm("POST", `/api/v1/webhooks/${id}/rotate`);
    expect(rot.status).toBe(200);
    expect(rot.body.secret).toMatch(/^whsec_/);
    const until = new Date(rot.body.previousSecretUntil).getTime();
    expect(Math.abs(until - (Date.now() + 24 * 3_600_000))).toBeLessThan(60_000);
    const again = await adm("GET", `/api/v1/webhooks/${id}`);
    expect(again.body.secret).toBeUndefined();
    expect(again.body.secretRotatedAt).not.toBeNull();
    expect(await withClient(async (c) => (await c.query("SELECT secret_ciphertext, previous_secret_ciphertext FROM webhook_destinations WHERE id = $1", [id])).rows[0])).toMatchObject({ previous_secret_ciphertext: expect.stringMatching(/^v1\./) });
  });

  it("a test send is one signed request through the checks: the answer is 200 with a class, and a notify entry is written", async () => {
    const r = await adm("POST", `/api/v1/webhooks/${id}/test`);
    expect(r.status).toBe(200);
    expect(["sent", "failed", "blocked"]).toContain(r.body.status);
    expect(JSON.stringify(r.body)).not.toMatch(/CANARY-PATH|hooks\.example/);
    expect((await jobAudit()).some((a) => a.kind === "notify" && /^webhook test: /.test(a.text))).toBe(true);
    expect((await ed("POST", `/api/v1/webhooks/${id}/test`)).status).toBe(403);
  });

  it("a destination in use cannot be deleted (409 with the job ids); an unused one can", async () => {
    const a = await ed("POST", "/api/v1/alerts", alertBody({ name: "With hook", recipients: undefined, webhookIds: [id] }));
    expect(a.status).toBe(201);
    expect(await adm("DELETE", `/api/v1/webhooks/${id}`)).toMatchObject({ status: 409, body: { error: "webhook_in_use", jobIds: [a.body.id] } });
    await ed("DELETE", `/api/v1/alerts/${a.body.id}`);
    expect((await adm("DELETE", `/api/v1/webhooks/${id}`)).status).toBe(204);
  });
});

describe("alerts", () => {
  it("create answers 201 with the defaults, a next run, one job audit entry that names no address; read back is the same", async () => {
    const before = (await jobAudit()).length;
    const r = await ed("POST", "/api/v1/alerts", alertBody());
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({
      name: "Leads low", enabled: true, disabledReason: null, state: "ok", widgetId: "leads-total", forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 0, onNoData: "error",
      recipients: ["ops@example.test"], webhookIds: [], lastValue: null, createdBy: { kind: "token", label: "editor" }, warnings: [], schedule: { everyMinutes: 15 },
    });
    expect(Date.parse(r.body.nextRunAt)).toBeGreaterThan(0);
    const audit = (await jobAudit()).slice(before);
    expect(audit).toHaveLength(1);
    expect(audit[0]!.text).toBe(`Created alert ${r.body.id}`);
    expect(JSON.stringify(audit)).not.toContain("example.test");
    expect((await ed("GET", `/api/v1/alerts/${r.body.id}`)).body).toEqual(r.body);
    expect(JSON.stringify(r.body)).not.toMatch(/created_by_id|token_hash/);
    await ed("DELETE", `/api/v1/alerts/${r.body.id}`);
  });

  it("validation: a path for each bad body", async () => {
    const cases: [Record<string, unknown>, number, string, string | undefined][] = [
      [{ recipients: undefined }, 400, "/recipients", undefined],
      [{ widgetId: "leads-by-stage" }, 422, "", "not_alertable"],
      [{ widgetId: "recent-leads" }, 422, "", "not_alertable"],
      [{ widgetId: "nope" }, 404, "", "widget_not_found"],
      [{ schedule: { everyMinutes: 2 } }, 400, "/schedule/everyMinutes", undefined],
      [{ x: 1 }, 400, "/x", undefined],
      [{ name: "a\nb" }, 400, "/name", undefined],
      [{ recipients: Array.from({ length: 11 }, (_, i) => `u${i}@example.test`) }, 400, "/recipients", undefined],
      [{ recipients: ["a@other.test"] }, 422, "", "recipient_not_allowed"],
      [{ recipients: ["a b@example.test"] }, 400, "/recipients/0", undefined],
      [{ webhookIds: ["00000000-0000-4000-8000-000000000000"] }, 400, "/webhookIds/0", undefined],
      [{ condition: { operator: "lt", threshold: "100" } }, 400, "/condition/threshold", undefined],
      [{ condition: { operator: "like", threshold: 1 } }, 400, "/condition/operator", undefined],
      [{ forChecks: 11 }, 400, "/forChecks", undefined],
      [{ renotifyMinutes: 30 }, 400, "/renotifyMinutes", undefined],
      [{ renotifyMinutes: 60, cooldownMinutes: 120 }, 400, "/renotifyMinutes", undefined],
      [{ measure: "x" }, 400, "/measure", undefined],
      [{ timezone: "UTC" }, 400, "/timezone", undefined],
      [{ dashboardId: "00000000-0000-4000-8000-000000000000" }, 404, "", "dashboard_not_found"],
    ];
    for (const [over, status, path, code] of cases) {
      const r = await ed("POST", "/api/v1/alerts", alertBody(over));
      expect([JSON.stringify(over), r.status, ...(path ? [issuePaths(r)[0]] : [r.body.error])]).toEqual([JSON.stringify(over), status, ...(path ? [path] : [code])]);
    }
    expect((await adm("GET", "/api/v1/alerts")).body.alerts).toEqual([]);
  });

  it("a line chart takes measure and point; a card refuses them", async () => {
    const l = await ed("POST", "/api/v1/alerts", alertBody({ widgetId: "leads-per-month", measure: "lead_count", point: "previous" }));
    expect(l).toMatchObject({ status: 201, body: { measure: "lead_count", point: "previous" } });
    expect(issuePaths(await ed("POST", "/api/v1/alerts", alertBody({ point: "last" })))).toEqual(["/point"]);
    await ed("DELETE", `/api/v1/alerts/${l.body.id}`);
  });

  it("PATCH: a change of condition resets the state without a notice, a rename does not; dashboardId cannot change; a schedule change and a resume reschedule from now", async () => {
    const a = (await ed("POST", "/api/v1/alerts", alertBody({ forChecks: 2 }))).body;
    await withClient((c) => c.query("UPDATE jobs SET state = 'triggered', streak = 1, failures = 1, notified_trigger = true WHERE id = $1", [a.id]));
    const rename = await ed("PATCH", `/api/v1/alerts/${a.id}`, { name: "Renamed" });
    expect(rename.body).toMatchObject({ name: "Renamed", state: "triggered" });
    const reset = await ed("PATCH", `/api/v1/alerts/${a.id}`, { condition: { operator: "lt", threshold: 5 } });
    expect(reset.body).toMatchObject({ state: "ok", condition: { threshold: 5 } });
    expect(await withClient(async (c) => (await c.query("SELECT streak, failures, notified_trigger FROM jobs WHERE id = $1", [a.id])).rows[0])).toEqual({ streak: 0, failures: 0, notified_trigger: false });
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM deliveries")).rows[0].n))).toBe(0);
    const audit = (await jobAudit()).filter((e) => e.text.includes(a.id));
    expect(audit.map((e) => e.text)).toEqual([`Created alert ${a.id}`, `Updated alert ${a.id}: name`, `Updated alert ${a.id}: condition; state reset`]);
    expect(await ed("PATCH", `/api/v1/alerts/${a.id}`, { dashboardId })).toMatchObject({ status: 400, body: { issues: [{ path: "/dashboardId", message: "Cannot be changed." }] } });
    const paused = await ed("PATCH", `/api/v1/alerts/${a.id}`, { enabled: false });
    expect(paused.body).toMatchObject({ enabled: false, disabledReason: "manual" });
    const sched = await ed("PATCH", `/api/v1/alerts/${a.id}`, { schedule: { everyMinutes: 60 }, enabled: true });
    expect(sched.body).toMatchObject({ enabled: true, disabledReason: null, schedule: { everyMinutes: 60 } });
    expect(Date.parse(sched.body.nextRunAt)).toBeGreaterThan(Date.now() - 5000);
    expect(await ed("PATCH", `/api/v1/alerts/${a.id}`, {})).toMatchObject({ status: 400 });
    expect(await ed("PATCH", `/api/v1/alerts/${a.id}`, { name: "Renamed" })).toMatchObject({ status: 200 }); // nothing changed: no audit entry
    expect((await jobAudit()).filter((e) => e.text.includes(a.id))).toHaveLength(5);
    await ed("DELETE", `/api/v1/alerts/${a.id}`);
  });

  it("REPRO: a PATCH while a fire runs cannot be overwritten by that fire's commit (the lease is emptied, the fence refuses)", async () => {
    const a = (await ed("POST", "/api/v1/alerts", alertBody())).body;
    await withClient((c) => c.query("UPDATE jobs SET next_run_at = now() - interval '1 minute' WHERE id = $1", [a.id]));
    const store = createLeaseStore(pool, 60_000);
    const [claimed] = await store.claim("runner-1", 1, ["alert"]);
    expect(claimed?.id).toBe(a.id); // a fire is running
    const patched = await ed("PATCH", `/api/v1/alerts/${a.id}`, { schedule: { everyMinutes: 1440 }, condition: { operator: "gt", threshold: 7 } });
    expect(patched.status).toBe(200);
    const wanted = patched.body.nextRunAt as string;
    expect(await store.extend(claimed!)).toBe(false);
    const committed = await store.commit(claimed!, { run: { status: "ok", attempts: 1, scheduledFor: claimed!.slot }, alert: { state: { state: "triggered", streak: 0, failures: 0, notifiedTrigger: true, lastTriggerAt: null, lastNoticeAt: null }, notice: "alert.triggered" }, nextRunAt: claimed!.now + 300_000 });
    expect(committed).toBe(false);
    const after = await ed("GET", `/api/v1/alerts/${a.id}`);
    expect(after.body).toMatchObject({ state: "ok", nextRunAt: wanted, condition: { operator: "gt", threshold: 7 } });
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM job_runs WHERE job_id = $1", [a.id])).rows[0].n))).toBe(0);
    await ed("DELETE", `/api/v1/alerts/${a.id}`);
  });

  it("lists page newest first with the filters; a bad value is 400 at its name", async () => {
    const made: string[] = [];
    for (let i = 0; i < 3; i++) made.push((await ed("POST", "/api/v1/alerts", alertBody({ name: `A${i}`, enabled: i !== 1 }))).body.id);
    await withClient((c) => c.query("UPDATE jobs SET state = 'triggered' WHERE id = $1", [made[0]]));
    const all = await ed("GET", "/api/v1/alerts?limit=2");
    expect(all.body.alerts.map((x: { name: string }) => x.name)).toEqual(["A2", "A1"]);
    expect(all.body.next).toBe(2);
    expect((await ed("GET", "/api/v1/alerts?limit=2&offset=2")).body).toMatchObject({ alerts: [{ name: "A0" }], next: null });
    expect((await ed("GET", "/api/v1/alerts?state=triggered&enabled=true")).body.alerts.map((x: { name: string }) => x.name)).toEqual(["A0"]);
    expect((await ed("GET", `/api/v1/alerts?dashboardId=${dashboardId}&enabled=false`)).body.alerts).toHaveLength(1);
    for (const [q, path] of [["state=bad", "/state"], ["enabled=maybe", "/enabled"], ["dashboardId=x", "/dashboardId"], ["limit=0", "/limit"]]) expect(issuePaths(await ed("GET", `/api/v1/alerts?${q}`))).toEqual([path]);
    expect(await ed("GET", "/api/v1/reports")).toMatchObject({ body: { reports: [] } });
    for (const id of made) await ed("DELETE", `/api/v1/alerts/${id}`);
  });

  it("a dry run changes nothing: three runs answer the same, three manual runs are listed, no state, counter or delivery; no secret in the history", async () => {
    const a = (await ed("POST", "/api/v1/alerts", alertBody({ forChecks: 2, condition: { operator: "gt", threshold: 1 }, recipients: ["canary@example.test"] }))).body;
    for (let i = 0; i < 3; i++) {
      const r = await ed("POST", `/api/v1/alerts/${a.id}/run`);
      expect(r).toMatchObject({ status: 200, body: { status: "ok", value: 30, formatted: "30", conditionMet: true } });
    }
    expect(await withClient(async (c) => (await c.query("SELECT state, streak, failures, last_value FROM jobs WHERE id = $1", [a.id])).rows[0])).toEqual({ state: "ok", streak: 0, failures: 0, last_value: null });
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM deliveries")).rows[0].n))).toBe(0);
    const runs = (await ed("GET", `/api/v1/alerts/${a.id}/runs`)).body;
    expect(runs.runs).toHaveLength(3);
    expect(runs.runs.every((r: { trigger: string; deliveries: unknown[] }) => r.trigger === "manual" && r.deliveries.length === 0)).toBe(true);
    expect(JSON.stringify(runs)).not.toMatch(/canary@|CANARY|SELECT|"sql"/);
    // the run path wrote its entries as the person: kind alert, "Run now" is the dry run's, the job entry names no address
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM audit WHERE kind = 'alert' AND widget_id = 'leads-total'")).rows[0].n))).toBeGreaterThanOrEqual(3);
    expect((await ed("POST", `/api/v1/alerts/${a.id}/run`, undefined)).status).toBe(200);
    await ed("DELETE", `/api/v1/alerts/${a.id}`);
  });

  it("a test send answers one result per channel (no address), changes no state, and writes one notify entry each", async () => {
    const hook = (await adm("POST", "/api/v1/webhooks", { name: "T hook", url: "https://hooks.example.test/in/t" })).body.id;
    const a = (await ed("POST", "/api/v1/alerts", alertBody({ webhookIds: [hook], recipients: ["canary@example.test"] }))).body;
    const before = (await jobAudit()).filter((e) => e.kind === "notify").length;
    const r = await ed("POST", `/api/v1/alerts/${a.id}/test`);
    expect(r.status).toBe(200);
    expect(r.body.results.map((x: { channel: string }) => x.channel)).toEqual(["email", "webhook"]);
    expect(r.body.results[0].target).toBeNull();
    expect(r.body.results[1].target).toBe(hook);
    expect(JSON.stringify(r.body)).not.toMatch(/canary@|example\.test/);
    expect((await jobAudit()).filter((e) => e.kind === "notify").length - before).toBe(2);
    expect((await ed("GET", `/api/v1/alerts/${a.id}`)).body.state).toBe("ok");
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM deliveries")).rows[0].n))).toBe(0);
    await ed("DELETE", `/api/v1/alerts/${a.id}`);
    await adm("DELETE", `/api/v1/webhooks/${hook}`);
  });

  it("runs page newest first, 50 and 50 with no overlap, and a new run leaves at most 100; delete removes runs and deliveries", async () => {
    const a = (await ed("POST", "/api/v1/alerts", alertBody())).body;
    await withClient(async (c) => {
      await c.query("INSERT INTO job_runs (job_id, scheduled_for, trigger, status) SELECT $1, now() - g * interval '1 minute', 'scheduled', 'ok' FROM generate_series(1, 120) g", [a.id]);
      const run = (await c.query("SELECT id FROM job_runs WHERE job_id = $1 ORDER BY scheduled_for LIMIT 1", [a.id])).rows[0].id;
      await c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event) VALUES ($1, $2, 'email', 'hash-of-an-address', 'alert.triggered')", [run, a.id]);
    });
    const p1 = (await ed("GET", `/api/v1/alerts/${a.id}/runs?limit=50`)).body;
    const p2 = (await ed("GET", `/api/v1/alerts/${a.id}/runs?limit=50&offset=${p1.next}`)).body;
    expect([p1.runs.length, p2.runs.length]).toEqual([50, 50]);
    expect(new Set([...p1.runs, ...p2.runs].map((r: { id: string }) => r.id)).size).toBe(100);
    expect(p1.runs[0].scheduledFor > p1.runs[49].scheduledFor).toBe(true);
    await ed("POST", `/api/v1/alerts/${a.id}/run`);
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM job_runs WHERE job_id = $1", [a.id])).rows[0].n))).toBe(100);
    // the oldest run and its delivery went with the pruning; what is left of this alert goes with the alert
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM deliveries")).rows[0].n))).toBe(0);
    await withClient((c) => c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event) SELECT id, job_id, 'email', 'h', 'e' FROM job_runs WHERE job_id = $1 LIMIT 1", [a.id]));
    expect((await ed("DELETE", `/api/v1/alerts/${a.id}`)).status).toBe(204);
    expect(await withClient(async (c) => [Number((await c.query("SELECT count(*) AS n FROM job_runs")).rows[0].n), Number((await c.query("SELECT count(*) AS n FROM deliveries")).rows[0].n)])).toEqual([0, 0]);
  });
});

describe("reports", () => {
  it("create answers with the next Monday 08:30 Kyiv as a UTC instant; the default is every card; a chart in the list is not_reportable", async () => {
    const r = await ed("POST", "/api/v1/reports", reportBody());
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ state: "ok", widgetIds: null, timezone: "Europe/Kyiv", lastStatus: null, lastRunAt: null, recipients: ["ops@example.test"] });
    const want = nextReportSlot({ frequency: "weekly", weekdays: [1], time: "08:30" }, "Europe/Kyiv", Date.now());
    expect(Math.abs(Date.parse(r.body.nextRunAt) - want!)).toBeLessThan(120_000);
    expect(await ed("POST", "/api/v1/reports", reportBody({ widgetIds: ["leads-per-month"] }))).toMatchObject({ status: 422, body: { error: "not_reportable" } });
    expect(await ed("POST", "/api/v1/reports", reportBody({ widgetIds: ["leads-total", "leads-total"] }))).toMatchObject({ status: 400 });
    for (const over of [{ timezone: "UTC+2" }, { schedule: { frequency: "monthly", dayOfMonth: 31, time: "08:30" } }, { schedule: { frequency: "weekly", weekdays: [], time: "08:30" } }, { schedule: { frequency: "daily", time: "24:00" } }]) {
      expect((await ed("POST", "/api/v1/reports", reportBody(over))).status).toBe(400);
    }
    // run: the lines, a subject and a text, nothing sent, a manual run; patch reschedules
    const run = await ed("POST", `/api/v1/reports/${r.body.id}/run`);
    expect(run).toMatchObject({ status: 200, body: { status: "ok", items: [{ title: "Leads", status: "ok", formatted: "30" }] } });
    expect(run.body.subject).toBe("[Paneloom] Report: Weekly");
    expect(run.body.text).toContain("No dashboard filters applied.");
    const runs = (await ed("GET", `/api/v1/reports/${r.body.id}/runs`)).body.runs;
    expect(runs).toMatchObject([{ trigger: "manual", status: "ok", items: [{ title: "Leads", status: "ok", formatted: "30" }], deliveries: [] }]);
    const p = await ed("PATCH", `/api/v1/reports/${r.body.id}`, { schedule: { frequency: "daily", time: "09:00" } });
    expect(p.body.schedule).toEqual({ frequency: "daily", time: "09:00" });
    expect(Date.parse(p.body.nextRunAt)).toBeGreaterThan(Date.now());
    expect((await ed("GET", "/api/v1/reports?state=error")).body.reports).toEqual([]);
    expect((await ed("DELETE", `/api/v1/reports/${r.body.id}`)).status).toBe(204);
  });
});

describe("read-only fields of the run history panel", () => {
  it("the report view names the misfire grace (default 360, JOBS_MISFIRE_GRACE=90) and refuses it in a body", async () => {
    const r = await ed("POST", "/api/v1/reports", reportBody());
    expect(r.body.misfireGraceMinutes).toBe(360);
    expect((await ed("GET", `/api/v1/reports/${r.body.id}`)).body.misfireGraceMinutes).toBe(360);
    expect((await ed("GET", "/api/v1/reports")).body.reports.every((x: { misfireGraceMinutes: number }) => x.misfireGraceMinutes === 360)).toBe(true);
    const bad = await ed("PATCH", `/api/v1/reports/${r.body.id}`, { misfireGraceMinutes: 10 });
    expect(bad.status).toBe(400);
    expect(issuePaths(bad)).toEqual(["/misfireGraceMinutes"]);
    expect((await ed("GET", `/api/v1/reports/${r.body.id}`)).body.misfireGraceMinutes).toBe(360);
    await ed("DELETE", `/api/v1/reports/${r.body.id}`);
    const s90 = await startService({ ...SMTP, JOBS_MISFIRE_GRACE: "90" }, { reset: false });
    try {
      const t = await mint(s90, "editor");
      const made = await as(s90, t)("POST", "/api/v1/reports", reportBody());
      expect(made.body.misfireGraceMinutes).toBe(90);
      await as(s90, t)("DELETE", `/api/v1/reports/${made.body.id}`);
    } finally {
      await s90.stop();
    }
  });

  it("a delivery in the runs list holds httpStatus: the stored code, null for older rows", async () => {
    const a = (await ed("POST", "/api/v1/alerts", alertBody())).body;
    await ed("POST", `/api/v1/alerts/${a.id}/run`);
    await withClient(async (c) => {
      await c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event, status, attempts, error_class, http_status) SELECT id, job_id, 'webhook', gen_random_uuid()::text, 'alert.triggered', 'failed', 3, '5xx', 502 FROM job_runs WHERE job_id = $1 LIMIT 1", [a.id]);
      await c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event) SELECT id, job_id, 'email', 'h', 'alert.triggered' FROM job_runs WHERE job_id = $1 LIMIT 1", [a.id]);
    });
    const ds = (await ed("GET", `/api/v1/alerts/${a.id}/runs`)).body.runs[0].deliveries;
    expect(ds.map((d: { channel: string; httpStatus: number | null }) => [d.channel, d.httpStatus]).sort()).toEqual([["email", null], ["webhook", 502]]);
    await ed("DELETE", `/api/v1/alerts/${a.id}`);
  });
});

describe("limits", () => {
  it("the third call of an actor in a minute is 429 with retry-after even with a body that is not JSON", async () => {
    const token = await mint(tight, "editor");
    const call = (body?: string) => fetch(`http://127.0.0.1:${tight.port}/api/v1/alerts/00000000-0000-4000-8000-000000000000/run`, { method: "POST", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body } : {}) });
    // run and test (of alerts, reports and destinations) share one window: two calls pass (here to an unknown id), the third is refused before its body is read
    const other = (path: string) => fetch(`http://127.0.0.1:${tight.port}${path}`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
    expect([(await call()).status, (await other("/api/v1/reports/00000000-0000-4000-8000-000000000000/test")).status]).toEqual([404, 404]);
    const third = await call("{not json");
    expect(third.status).toBe(429);
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await third.json()).toEqual({ error: "rate_limited" });
    // reads are not limited, and another actor is not
    expect((await as(tight, token)("GET", "/api/v1/alerts")).status).toBe(200);
    expect((await as(tight, await mint(tight, "editor"))("POST", "/api/v1/alerts/00000000-0000-4000-8000-000000000000/run")).status).toBe(404);
  });

  it("mail and webhooks are unavailable without their settings (422 channel_unavailable) and nothing is stored", async () => {
    const t = as(tight, await mint(tight, "editor"));
    const body = { name: "A", dashboardId, widgetId: "leads-total", condition: { operator: "lt", threshold: 1 }, schedule: { everyMinutes: 15 } };
    expect(await t("POST", "/api/v1/alerts", { ...body, recipients: ["a@example.test"] })).toMatchObject({ status: 422, body: { error: "channel_unavailable", channel: "email" } });
    expect(await tight.api("POST", "/api/v1/webhooks", { name: "w", url: URL_CANARY })).toMatchObject({ status: 422, body: { error: "channel_unavailable", channel: "webhook" } });
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM jobs")).rows[0].n))).toBe(0);
  });

  it("JOBS_MAX (100 by default) refuses a creation over it with 409 jobs_limit and stores nothing", async () => {
    await withClient((c) => c.query("INSERT INTO jobs (kind, name, dashboard_id, widget_id, schedule) SELECT 'alert', 'x' || g, $1, 'leads-total', '{\"everyMinutes\":15}' FROM generate_series(1, 100) g", [dashboardId]));
    expect(await ed("POST", "/api/v1/alerts", alertBody())).toMatchObject({ status: 409, body: { error: "jobs_limit" } });
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM jobs")).rows[0].n))).toBe(100);
    await withClient((c) => c.query("DELETE FROM jobs"));
  });
});

describe("deleting what a job hangs on", () => {
  it("a dashboard delete says how many alerts and reports went with it; a source delete takes the jobs, their runs and deliveries in the same transaction", async () => {
    const mk = async () => {
      const key = `k${Math.random().toString(36).slice(2, 8)}`;
      const s = (await adm("POST", "/api/v1/sources", { ...crmBody, key, name: key })).body.id;
      const doc = JSON.parse(JSON.stringify(D).replaceAll('"source":"crm"', `"source":"${key}"`));
      const d = (await adm("POST", "/api/v1/dashboards", { sourceId: s, dashboard: doc })).body.id;
      return { s, d };
    };
    const one = await mk();
    const a1 = (await ed("POST", "/api/v1/alerts", alertBody({ dashboardId: one.d }))).body.id;
    const a2 = (await ed("POST", "/api/v1/alerts", alertBody({ dashboardId: one.d, name: "Two" }))).body.id;
    await ed("POST", "/api/v1/reports", reportBody({ dashboardId: one.d }));
    expect(a1).toBeTruthy();
    expect(a2).toBeTruthy();
    expect((await adm("DELETE", `/api/v1/dashboards/${one.d}`)).status).toBe(204);
    const del = await withClient(async (c) => (await c.query("SELECT text FROM audit WHERE kind = 'delete' AND text LIKE 'Deleted dashboard%' ORDER BY at DESC LIMIT 1")).rows[0].text);
    expect(del).toMatch(/, and 3 alerts and reports$/);
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM jobs WHERE dashboard_id = $1", [one.d])).rows[0].n))).toBe(0);

    const two = await mk();
    const a3 = (await ed("POST", "/api/v1/alerts", alertBody({ dashboardId: two.d }))).body.id;
    await withClient(async (c) => {
      const run = (await c.query("INSERT INTO job_runs (job_id, scheduled_for, trigger, status) VALUES ($1, now(), 'scheduled', 'ok') RETURNING id", [a3])).rows[0].id;
      await c.query("INSERT INTO deliveries (run_id, job_id, channel, target, event) VALUES ($1, $2, 'email', 'h', 'alert.triggered')", [run, a3]);
    });
    expect((await adm("DELETE", `/api/v1/sources/${two.s}?dashboards=1`)).status).toBe(204);
    expect(await withClient(async (c) => [Number((await c.query("SELECT count(*) AS n FROM jobs")).rows[0].n), Number((await c.query("SELECT count(*) AS n FROM job_runs")).rows[0].n), Number((await c.query("SELECT count(*) AS n FROM deliveries")).rows[0].n)])).toEqual([0, 0, 0]);
  });
});

describe("no canary in any response, row, audit entry or log", () => {
  it("the webhook URL path and secret appear nowhere", async () => {
    const all = await withClient(async (c) => JSON.stringify([(await c.query("SELECT * FROM webhook_destinations")).rows, (await c.query("SELECT * FROM audit")).rows, (await c.query("SELECT * FROM jobs")).rows, (await c.query("SELECT * FROM job_runs")).rows]));
    expect(all + svc.proc.stdout() + svc.proc.stderr()).not.toMatch(/CANARY-PATH|whsec_[A-Za-z0-9_-]{43}/);
  });
});
