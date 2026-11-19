import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, SRC_URL, startService, type Service } from "./api-harness.js";
import { waitFor, withClient } from "./helpers.js";
import { fakeSmtp, type FakeSmtp } from "./smtp-server.js";

/*
 * Black-box tests of two job scenarios that had no test, written by the tester from the specs only:
 * notification-delivery "Atomic with the state" (a fire whose commit fails after the evaluation leaves the state as it
 * was; worked again, exactly one delivery is created) and job-scheduler "A job shares the ceilings"
 * (RUN_CONCURRENCY_SOURCE=1 with a person's run in flight: the alert's attempt is a transient failure, retried in 30 s,
 * and takes no unit of SOURCE_QUERY_BUDGET while refused). The failed commit is made by a trigger of the test on the
 * store's `deliveries` table that refuses the first insert, created and dropped by the test.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);
const KPI = (D.widgets as Any[]).find((w) => w.component === "KpiCard") as Any;
const due = (id: string) => q("UPDATE jobs SET next_run_at = now() - interval '1 second', lease_owner = NULL, lease_until = NULL WHERE id = $1", [id]);
const smtpEnv = (port: number) => ({ SMTP_HOST: "localhost", SMTP_PORT: String(port), SMTP_TLS: "none", SMTP_FROM: "alerts@example.test", SMTP_ALLOWED_DOMAINS: "example.test" });

describe("Atomic with the state: a fire whose commit fails, then worked again", () => {
  let s: Service;
  let smtp: FakeSmtp;
  beforeAll(async () => {
    await createFixtures();
    smtp = await fakeSmtp({ mode: "none" });
    s = await startService({ ...smtpEnv(smtp.port), RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "true" });
  }, 120_000);
  afterAll(async () => {
    await s?.stop();
    smtp?.close();
    await q("DROP TRIGGER IF EXISTS pt_fail_once ON deliveries; DROP FUNCTION IF EXISTS pt_fail_once(); DROP SEQUENCE IF EXISTS pt_fail_seq;").catch(() => undefined);
  });

  it("the failed commit leaves the state and no delivery; the next slot commits the state change with exactly one delivery", async () => {
    const src = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
    const d = (await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: D })).body.id;
    const a = await s.api("POST", "/api/v1/alerts", { name: "pt atomic", dashboardId: d, widgetId: KPI.id, condition: { operator: "gte", threshold: 0 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"] });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    const id = a.body.id as string;
    const before = (await s.api("GET", `/api/v1/alerts/${id}`)).body;
    // a sequence is not rolled back with the failed transaction, so only the first insert fails
    await q(`
      CREATE SEQUENCE pt_fail_seq;
      CREATE FUNCTION pt_fail_once() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF nextval('pt_fail_seq') = 1 THEN RAISE EXCEPTION 'pt: the commit of this fire fails'; END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER pt_fail_once BEFORE INSERT ON deliveries FOR EACH ROW EXECUTE FUNCTION pt_fail_once();
    `);
    const deliveries = async () => (await q("SELECT count(*)::int AS n FROM deliveries WHERE job_id = $1", [id]))[0].n as number;
    await due(id);
    // the trigger refused the first insert, and nothing of that fire was kept
    await waitFor(async () => Number((await q("SELECT last_value, is_called FROM pt_fail_seq"))[0].is_called ? 1 : 0) === 1, 30_000);
    await new Promise((r) => setTimeout(r, 1000));
    const afterFail = (await s.api("GET", `/api/v1/alerts/${id}`)).body;
    expect(afterFail.state, "the state is the one before the failed commit").toBe(before.state);
    expect(afterFail.lastValue ?? null).toEqual(before.lastValue ?? null);
    expect(await deliveries(), "no delivery from the failed commit").toBe(0);
    // worked again
    await due(id);
    await waitFor(async () => (await deliveries()) > 0, 30_000);
    await new Promise((r) => setTimeout(r, 1500));
    expect(await deliveries(), "exactly one delivery").toBe(1);
    const after = (await s.api("GET", `/api/v1/alerts/${id}`)).body;
    expect(after.state).toBe("triggered");
  }, 120_000);
});

describe("A job shares the ceilings", () => {
  let s: Service;
  let smtp: FakeSmtp;
  beforeAll(async () => {
    smtp = await fakeSmtp({ mode: "none" });
    s = await startService({ ...smtpEnv(smtp.port), RUN_CONCURRENCY_SOURCE: "1", SOURCE_QUERY_BUDGET: "2", RATE_LIMIT_JOB_ACTIONS: "0", SCHEDULER_ENABLED: "true" }, { reset: false });
  }, 120_000);
  afterAll(async () => {
    await s?.stop();
    smtp?.close();
  });

  it("RUN_CONCURRENCY_SOURCE=1 and a person's run in flight: the alert's attempt is refused, retried 30 s later, and the refusal took no budget unit (SOURCE_QUERY_BUDGET 2 is enough)", async () => {
    const src = await s.api("POST", "/api/v1/sources", { name: "pt ceilings", key: "pt_ceil", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(src.status, JSON.stringify(src.body)).toBe(201);
    const slow = { id: "slow", component: "KpiCard", props: { title: "Slow" }, query: { source: "pt_ceil", table: "slow", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 };
    const fast = { ...KPI, id: "fast", query: { ...KPI.query, source: "pt_ceil" }, layout: { col: 3, row: 0, w: 3, h: 2 } };
    const d = await s.api("POST", "/api/v1/dashboards", { sourceId: src.body.id, dashboard: { version: 2, title: "pt ceilings", widgets: [slow, fast] } });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    const a = await s.api("POST", "/api/v1/alerts", { name: "pt ceil", dashboardId: d.body.id, widgetId: "fast", condition: { operator: "lt", threshold: -1 }, schedule: { everyMinutes: 15 }, recipients: ["ops@example.test"] });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    const id = a.body.id as string;
    // the person's run holds the one slot for about 6 s (crm.slow sleeps)
    const person = s.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/slow/run`, {});
    await new Promise((r) => setTimeout(r, 400));
    const t0 = Date.now();
    await due(id);
    expect((await person).status, "the person's run").toBe(200);
    // the slot is recorded once it ends: after the retry, about 30 s after the refused attempt
    await waitFor(async () => (((await s.api("GET", `/api/v1/alerts/${id}/runs`)).body.runs as Any[]) ?? []).some((r) => r.trigger === "scheduled"), 75_000);
    const run = ((await s.api("GET", `/api/v1/alerts/${id}/runs`)).body.runs as Any[]).find((r) => r.trigger === "scheduled");
    expect(run, JSON.stringify(run)).toMatchObject({ status: "ok", attempts: 2 });
    expect(Date.now() - t0, "the retry came about 30 s later").toBeGreaterThan(25_000);
    expect(run.errorClass ?? null, "the slot ended well: the refused attempt took no budget unit").toBeNull();
  }, 150_000);
});
