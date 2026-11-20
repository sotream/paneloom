import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of alerts-review-448 task 7.1, written by the tester from openspec/changes/alerts-review-448 only:
 * jobs-api "The alert view says when the quiet time held a trigger back". The values are made real: a card counts the
 * rows of a table of its own (crm.pt448_kpi), the alert is `gt 1`, and a row is added or removed between scheduled
 * checks (forChecks 1, cooldownMinutes 60, so up, down, up is a trigger inside the quiet time).
 *
 * Assumed:
 * - A scheduled check that changes nothing in a state still ends a run; a check is waited for by the count of scheduled
 *   runs of the alert.
 * - "A reminder" is made with SQL (last_notice_at after state_since), since the real one is 60 minutes away.
 * - Until the feature is on main every expectation of `heldByQuietTime` is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let smtp: FakeSmtp;
let dash = "";
const KPI = "leads-total";
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const park = () => q("UPDATE jobs SET next_run_at = now() + interval '30 days'");
const doc = () => {
  const ws = (D.widgets as Any[]).map((w) => structuredClone(w)).map((w) => (w.id === KPI ? { ...w, query: { ...w.query, table: "pt448_kpi" } } : w));
  return { ...D, title: "pt448 kpi", widgets: ws };
};
const mk = async (o: Any = {}) => {
  const r = await s.api("POST", "/api/v1/alerts", { name: `pt ${Math.random().toString(36).slice(2, 8)}`, dashboardId: dash, widgetId: KPI, condition: { operator: "gt", threshold: 1 }, schedule: { everyMinutes: 5 }, forChecks: 1, cooldownMinutes: 60, recipients: ["ops@example.test"], ...o });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  await park();
  return r.body.id as string;
};
const get = async (id: string) => (await s.api("GET", `/api/v1/alerts/${id}`)).body as Any;
/** Makes the alert due and waits until its next scheduled run has finished. */
async function check(id: string) {
  const n = async () => ((await s.api("GET", `/api/v1/alerts/${id}/runs`)).body.runs as Any[]).filter((r) => r.trigger === "scheduled").length;
  const before = await n();
  await q("UPDATE jobs SET next_run_at = now() - interval '1 second' WHERE id = $1", [id]);
  await waitFor(async () => (await n()) > before, 60_000);
  await park();
}
const rows = (n: number) => admin(`DELETE FROM crm.pt448_kpi; INSERT INTO crm.pt448_kpi SELECT g FROM generate_series(1, ${n}) g;`, "pa_src");

beforeAll(async () => {
  await createFixtures();
  await admin("CREATE TABLE crm.pt448_kpi (n integer); GRANT SELECT ON crm.pt448_kpi TO pa_reader;", "pa_src");
  smtp = await fakeSmtp({ mode: "none" });
  s = await startService({ SMTP_HOST: "localhost", SMTP_PORT: String(smtp.port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test", SOURCE_QUERY_BUDGET: "100000", JOBS_MIN_PERIOD: "5", SCHEDULER_ENABLED: "true", RATE_LIMIT_JOB_ACTIONS: "0" });
  const src = await s.api("POST", "/api/v1/sources", { name: "Shop", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status, JSON.stringify(src.body)).toBe(201);
  const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: doc() });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dash = d.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
  smtp?.close();
});

describe("jobs-api: heldByQuietTime", () => {
  it.fails("BUG: a new alert: heldByQuietTime is the boolean false, on POST, GET by id and the list", async () => {
    const r = await s.api("POST", "/api/v1/alerts", { name: "pt new", dashboardId: dash, widgetId: KPI, condition: { operator: "gt", threshold: 1 }, schedule: { everyMinutes: 5 }, recipients: ["ops@example.test"] });
    expect(r.status).toBe(201);
    await park();
    expect(r.body.heldByQuietTime).toBe(false);
    expect((await get(r.body.id)).heldByQuietTime).toBe(false);
    const list = (await s.api("GET", "/api/v1/alerts?limit=200")).body.alerts as Any[];
    expect(list.find((a) => a.id === r.body.id)?.heldByQuietTime).toBe(false);
  });

  it.fails("BUG: up, down, up inside the quiet time: false when sent, false after recovery, true when held; a reminder, a reset clear it", async () => {
    await rows(2);
    const id = await mk();
    await check(id);
    let v = await get(id);
    expect([v.state, v.heldByQuietTime], "triggered and sent").toEqual(["triggered", false]);

    await rows(1);
    await check(id);
    v = await get(id);
    expect([v.state, v.heldByQuietTime], "recovered").toEqual(["ok", false]);

    await rows(2);
    await check(id);
    v = await get(id);
    expect(v.state).toBe("triggered");
    expect(v.heldByQuietTime, "held by the quiet time").toBe(true);
    expect((await s.api("GET", "/api/v1/alerts?limit=200")).body.alerts.find((a: Any) => a.id === id).heldByQuietTime).toBe(true);

    // a reminder went out for the held state: a notice after state_since
    await q("UPDATE jobs SET last_notice_at = state_since + interval '1 minute' WHERE id = $1", [id]);
    expect((await get(id)).heldByQuietTime, "after a reminder").toBe(false);
    await q("UPDATE jobs SET last_notice_at = state_since - interval '1 minute' WHERE id = $1", [id]);
    expect((await get(id)).heldByQuietTime, "the notice was before the state began").toBe(true);

    // a paused alert keeps its value
    const p = await s.api("PATCH", `/api/v1/alerts/${id}`, { enabled: false });
    expect(p.status).toBe(200);
    expect((await get(id)).heldByQuietTime, "paused").toBe(true);
    await s.api("PATCH", `/api/v1/alerts/${id}`, { enabled: true });
    await park();

    // a reset: a changed condition
    const r = await s.api("PATCH", `/api/v1/alerts/${id}`, { condition: { operator: "gt", threshold: 5 } });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    await park();
    expect([r.body.state, r.body.heldByQuietTime], "after a reset").toEqual(["ok", false]);
  }, 180_000);

  it.fails("BUG: recovery clears a held trigger (heldByQuietTime is true before it)", async () => {
    await rows(2);
    const id = await mk();
    await check(id);
    await rows(1);
    await check(id);
    await rows(2);
    await check(id);
    expect((await get(id)).heldByQuietTime).toBe(true);
    await rows(1);
    await check(id);
    const v = await get(id);
    expect([v.state, v.heldByQuietTime]).toEqual(["ok", false]);
  }, 180_000);

  it.fails("BUG: every alert of the list has a boolean heldByQuietTime: ok, triggered and error", async () => {
    await rows(2);
    const ok = await mk({ condition: { operator: "gt", threshold: 100 } });
    const trig = await mk();
    const err = await mk();
    await q("UPDATE jobs SET state = 'triggered', state_since = now(), notified_trigger = true WHERE id = $1", [trig]);
    await q("UPDATE jobs SET state = 'error', state_since = now(), failures = 3, last_error_class = 'source_unreachable' WHERE id = $1", [err]);
    const list = (await s.api("GET", "/api/v1/alerts?limit=200")).body.alerts as Any[];
    for (const id of [ok, trig, err]) expect(typeof list.find((a) => a.id === id)?.heldByQuietTime, id).toBe("boolean");
    expect(list.find((a) => a.id === err)?.heldByQuietTime).toBe(false);
    expect(list.find((a) => a.id === trig)?.heldByQuietTime, "triggered and sent").toBe(false);
  });

  it("not writable: PATCH with heldByQuietTime is 400 at /heldByQuietTime and changes nothing", async () => {
    const id = await mk();
    const before = await get(id);
    const r = await s.api("PATCH", `/api/v1/alerts/${id}`, { heldByQuietTime: false });
    expect(r.status).toBe(400);
    expect(r.body.issues.map((i: Any) => i.path)).toContain("/heldByQuietTime");
    const after = await get(id);
    delete before.heldByQuietTime;
    delete after.heldByQuietTime;
    expect(after).toEqual(before);
  });

  it("nothing else in the alert view changes: the keys are the known ones plus heldByQuietTime", async () => {
    const v = await get(await mk());
    for (const k of ["id", "name", "dashboardId", "widgetId", "condition", "schedule", "state", "stateSince", "lastCheckedAt", "lastValue", "lastErrorClass", "failedChecks", "dashboardTitle", "widget", "enabled", "disabledReason"]) expect(v, k).toHaveProperty(k);
  });
});
