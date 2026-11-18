import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLeaseStore } from "../src/jobs/lease.js";
import type { FireResult } from "../src/jobs/lease-types.js";
import { newAlertState } from "../src/jobs/alert-state.js";
import { withClient } from "./helpers.js";
import { addJob, count, dbNowMs, freshStore, jobRow, newPool } from "./jobs-db.js";

const LEASE = 60_000;
const pools = [newPool(), newPool()];
const A = createLeaseStore(pools[0]!, LEASE);
const B = createLeaseStore(pools[1]!, LEASE);
const KINDS = ["alert", "report"] as const;
let dashboardId = "";

beforeEach(async () => {
  ({ dashboardId } = await freshStore());
});
afterEach(() => vi.useRealTimers());
afterAll(() => Promise.all(pools.map((p) => p.end())));

const result = (over: Partial<FireResult> = {}): FireResult => ({ run: { status: "ok", attempts: 1, scheduledFor: Date.now() }, nextRunAt: Date.now() + 300_000, ...over });
const expire = (id: string) => withClient((c) => c.query("UPDATE jobs SET lease_until = now() - interval '1 second' WHERE id = $1", [id]));

describe("claim", () => {
  it("two replicas ticking at the same moment claim one due job once, and the next tick claims nothing", async () => {
    await addJob(dashboardId);
    const [a, b] = await Promise.all([A.claim("a", 2, KINDS), B.claim("b", 2, KINDS)]);
    expect(a.length + b.length).toBe(1);
    expect(await A.claim("a", 2, KINDS)).toEqual([]);
    expect(await B.claim("b", 2, KINDS)).toEqual([]);
  });

  it("does not wait for a row another session has locked", async () => {
    const id = await addJob(dashboardId);
    await withClient(async (locker) => {
      await locker.query("BEGIN");
      await locker.query("SELECT 1 FROM jobs WHERE id = $1 FOR UPDATE", [id]);
      const t0 = Date.now();
      expect(await A.claim("a", 2, KINDS)).toEqual([]);
      expect(Date.now() - t0).toBeLessThan(1000);
      await locker.query("ROLLBACK");
    });
    expect(await A.claim("a", 2, KINDS)).toHaveLength(1);
  });

  it("takes at most `limit`, oldest first, only enabled, due and wanted kinds", async () => {
    const late = await addJob(dashboardId, { dueSecondsAgo: 300 });
    const later = await addJob(dashboardId, { dueSecondsAgo: 200 });
    await addJob(dashboardId, { dueSecondsAgo: 100 });
    await addJob(dashboardId, { dueSecondsAgo: -600 }); // not yet due
    await addJob(dashboardId, { dueSecondsAgo: 400, enabled: false });
    await addJob(dashboardId, { kind: "report", dueSecondsAgo: 500 });
    expect((await A.claim("a", 2, ["alert"])).map((j) => j.id)).toEqual([late, later]);
    expect(await A.claim("a", 5, ["alert"])).toHaveLength(1);
    expect(await A.claim("a", 0, KINDS)).toEqual([]);
    expect(await A.claim("a", 5, [])).toEqual([]);
    expect((await A.claim("a", 5, ["report"])).map((j) => j.kind)).toEqual(["report"]);
  });

  it("returns the slot, the store's now(), the row, and sets the lease", async () => {
    const id = await addJob(dashboardId, { dueSecondsAgo: 90 });
    const before = await dbNowMs();
    const [job] = await A.claim("replica-a", 1, KINDS);
    const after = await dbNowMs();
    expect(job).toMatchObject({ id, kind: "alert", leaseOwner: "replica-a", takeover: false, creatorRevoked: false });
    expect(job!.now).toBeGreaterThanOrEqual(before - 1);
    expect(job!.now).toBeLessThanOrEqual(after + 1);
    expect(Math.round((job!.now - job!.slot) / 1000)).toBe(90);
    expect(job!.row).toMatchObject({ schedule: { everyMinutes: 5 }, timezone: "UTC", dashboardId, alertState: newAlertState() });
    const row = await jobRow(id);
    expect(row.lease_owner).toBe("replica-a");
    expect(row.lease_until.getTime() - job!.now).toBeGreaterThan(LEASE - 2000);
  });
});

describe("a runner that stops", () => {
  it("is taken over after its lease ends; its late commit changes no row and sends nothing", async () => {
    const id = await addJob(dashboardId);
    const [first] = await A.claim("a", 1, KINDS);
    expect(await B.claim("b", 1, KINDS)).toEqual([]); // alive
    await expire(id);
    const [second] = await B.claim("b", 1, KINDS);
    expect(second).toMatchObject({ id, leaseOwner: "b", takeover: true });

    // the stalled runner wakes up
    expect(await A.extend(first!)).toBe(false);
    const stale = result({ alert: { state: { ...newAlertState(), state: "triggered", notifiedTrigger: true }, notice: "alert.triggered", lastValue: 9 }, deliveries: [{ channel: "webhook", target: "dest", event: "alert.triggered" }] });
    expect(await A.commit(first!, stale)).toBe(false);
    await A.release(first!); // fenced: does not free b's lease
    expect(await count("job_runs")).toBe(0);
    expect(await count("deliveries")).toBe(0);
    const row = await jobRow(id);
    expect([row.state, row.last_value, row.lease_owner]).toEqual(["ok", null, "b"]);

    // the new owner commits the slot
    expect(await B.commit(second!, result({ nextRunAt: second!.now + 300_000 }))).toBe(true);
    expect(await count("job_runs")).toBe(1);
    const done = await jobRow(id);
    expect([done.lease_owner, done.lease_until]).toEqual([null, null]);
    expect(done.next_run_at.getTime()).toBe(second!.now + 300_000);
  });

  it("a fire commits state, run and outbox rows in one transaction", async () => {
    const id = await addJob(dashboardId);
    const [job] = await A.claim("a", 1, KINDS);
    const state = { state: "triggered" as const, streak: 0, failures: 0, notifiedTrigger: true, lastTriggerAt: job!.now, lastNoticeAt: job!.now };
    const ok = await A.commit(job!, {
      run: { status: "ok", attempts: 2, scheduledFor: job!.slot, outcome: { n: 1 }, misfire: { folded: 3, reason: "missed" } },
      alert: { state, notice: "alert.triggered", lastValue: 12.5 },
      deliveries: [{ channel: "email", target: "h1", event: "alert.triggered" }, { channel: "webhook", target: "d1", event: "alert.triggered" }],
      nextRunAt: job!.now + 300_000,
    });
    expect(ok).toBe(true);
    const row = await jobRow(id);
    expect(row).toMatchObject({ state: "triggered", notified_trigger: true, last_value: 12.5, last_error_class: null });
    expect(row.last_trigger_at.getTime()).toBe(job!.now);
    const run = await withClient(async (c) => (await c.query("SELECT * FROM job_runs")).rows[0]);
    expect(run).toMatchObject({ status: "ok", attempts: 2, trigger: "scheduled", outcome: { n: 1, reason: "missed", folded: 3 } });
    expect(run.scheduled_for.getTime()).toBe(job!.slot);
    expect(await count("deliveries")).toBe(2);
  });

  it("a failing commit writes nothing at all", async () => {
    const id = await addJob(dashboardId);
    const [job] = await A.claim("a", 1, KINDS);
    // two deliveries to one target break (run_id, target): the state change and the run roll back with it
    const bad = result({ alert: { state: { ...newAlertState(), state: "error" }, notice: null }, deliveries: [{ channel: "email", target: "x", event: "e" }, { channel: "email", target: "x", event: "e" }] });
    await expect(A.commit(job!, bad)).rejects.toThrow();
    expect(await count("job_runs")).toBe(0);
    expect((await jobRow(id)).state).toBe("ok");
    expect((await jobRow(id)).lease_owner).toBe("a");
  });

  it("release makes the job due at once, and it is not a takeover", async () => {
    const id = await addJob(dashboardId);
    const [job] = await A.claim("a", 1, KINDS);
    await A.release(job!);
    const [again] = await B.claim("b", 1, KINDS);
    expect(again).toMatchObject({ id, takeover: false });
  });
});

describe("heartbeat", () => {
  it("extend moves lease_until forward, only for the owner", async () => {
    const short = createLeaseStore(pools[0]!, 10_000);
    const long = createLeaseStore(pools[1]!, 120_000);
    const id = await addJob(dashboardId);
    const [job] = await short.claim("a", 1, KINDS);
    const first = (await jobRow(id)).lease_until.getTime();
    expect(await long.extend(job!)).toBe(true);
    expect((await jobRow(id)).lease_until.getTime()).toBeGreaterThan(first + 100_000);
    expect(await long.extend({ ...job!, leaseOwner: "someone-else" })).toBe(false);
  });
});

describe("the store's clock decides", () => {
  it.each([[600], [-600]])("a replica whose clock is %i s off claims by the store's now() only", async (skew) => {
    const future = await addJob(dashboardId, { dueSecondsAgo: -300 }); // due in 5 minutes by the store
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + skew * 1000 });
    expect(await A.claim("a", 5, KINDS)).toEqual([]); // a clock 10 minutes fast does not make it due
    vi.setSystemTime(Date.now() - skew * 2000); // and a clock 10 minutes slow does not hide a due job
    const due = await addJob(dashboardId, { dueSecondsAgo: 30 });
    const [job] = await A.claim("a", 5, KINDS);
    expect(job!.id).toBe(due);
    expect(job!.id).not.toBe(future);
    expect(Math.abs(job!.now - Date.now())).toBeGreaterThan(500_000); // now() is the store's, not the shifted local one
    vi.useRealTimers();
    expect(Math.abs(job!.now - (await dbNowMs()))).toBeLessThan(5000);
  });
});

describe("pause for a revoked creator token", () => {
  it("flags revoked, expired and missing tokens at the claim, and pause frees and disables the job", async () => {
    const mk = (name: string, revoked: boolean, expires: string | null) =>
      withClient(async (c) => (await c.query("INSERT INTO api_tokens (name, role, token_hash, created_by, revoked_at, expires_at) VALUES ($1, 'editor', $1, 'x', CASE WHEN $2 THEN now() END, now() + $3::interval) RETURNING id", [name, revoked, expires])).rows[0].id as string);
    const live = await mk("live", false, null);
    const revoked = await mk("revoked", true, null);
    const expired = await mk("expired", false, "-1 hour");
    const ids = {
      live: await addJob(dashboardId, { dueSecondsAgo: 10, createdBy: { id: live, kind: "token" } }),
      revoked: await addJob(dashboardId, { dueSecondsAgo: 20, createdBy: { id: revoked, kind: "token" } }),
      expired: await addJob(dashboardId, { dueSecondsAgo: 30, createdBy: { id: expired, kind: "token" } }),
      gone: await addJob(dashboardId, { dueSecondsAgo: 40, createdBy: { id: "00000000-0000-0000-0000-000000000000", kind: "token" } }),
      person: await addJob(dashboardId, { dueSecondsAgo: 50, createdBy: { id: "abc", kind: "user" } }),
    };
    const claimed = await A.claim("a", 10, KINDS);
    const flag = Object.fromEntries(claimed.map((j) => [j.id, j.creatorRevoked]));
    expect(flag).toEqual({ [ids.live]: false, [ids.revoked]: true, [ids.expired]: true, [ids.gone]: true, [ids.person]: false });

    const job = claimed.find((j) => j.id === ids.revoked)!;
    expect(await B.pause({ ...job, leaseOwner: "b" }, "creator_token_revoked")).toBe(false); // not the owner
    expect(await A.pause(job, "creator_token_revoked")).toBe(true);
    expect(await jobRow(ids.revoked)).toMatchObject({ enabled: false, disabled_reason: "creator_token_revoked", lease_owner: null });
    await A.release(claimed.find((j) => j.id === ids.live)!);
    expect((await A.claim("a", 10, KINDS)).map((j) => j.id)).toEqual([ids.live]);
  });
});

describe("lag", () => {
  it("is how late the most overdue claimable job is, and 0 when none is due or all are leased", async () => {
    expect(await A.lag(KINDS)).toBe(0);
    await addJob(dashboardId, { dueSecondsAgo: 90 });
    await addJob(dashboardId, { dueSecondsAgo: 30 });
    await addJob(dashboardId, { dueSecondsAgo: -30 });
    expect(Math.abs((await A.lag(KINDS)) - 90_000)).toBeLessThan(3000);
    expect(await A.lag([])).toBe(0);
    await A.claim("a", 5, KINDS);
    expect(await B.lag(KINDS)).toBe(0);
  });
});
