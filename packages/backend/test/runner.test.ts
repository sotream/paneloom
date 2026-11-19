import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newAlertState } from "../src/jobs/alert-state.js";
import type { ClaimedJob, FireResult, JobKind, JobLeaseStore } from "../src/jobs/lease-types.js";
import { Runner, type FireOutcome, type JobHandler, type JobHandlers } from "../src/jobs/runner.js";
import { Metrics } from "../src/metrics.js";

const MIN = 60_000;
const T0 = Date.UTC(2026, 0, 5, 0, 0); // a Monday, 00:00 UTC
const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };

class FakeStore implements JobLeaseStore {
  queue: ClaimedJob[] = [];
  claims: { limit: number; kinds: readonly JobKind[] }[] = [];
  commits: { job: ClaimedJob; result: FireResult }[] = [];
  released: string[] = [];
  paused: string[] = [];
  extended = 0;
  extendOk = true;
  commitOk = true;
  lagMs = 0;
  lags = 0;
  async claim(_id: string, limit: number, kinds: readonly JobKind[]) {
    this.claims.push({ limit, kinds });
    return this.queue.splice(0, limit);
  }
  async lag() {
    this.lags++;
    return this.lagMs;
  }
  async extend() {
    this.extended++;
    return this.extendOk;
  }
  async commit(job: ClaimedJob, result: FireResult) {
    if (this.commitOk) this.commits.push({ job, result });
    return this.commitOk;
  }
  async release(job: ClaimedJob) {
    this.released.push(job.id);
  }
  recheckReason: "creator_token_revoked" | "access_lost" | null = null;
  async recheck() {
    return this.recheckReason;
  }
  async pause(job: ClaimedJob) {
    this.paused.push(job.id);
    return true;
  }
}

let seq = 0;
const alertJob = (slot: number, now: number, over: Partial<ClaimedJob> = {}): ClaimedJob => {
  const id = `job-${++seq}`;
  return {
    id, kind: "alert", slot, now, leaseOwner: "me", takeover: false, creatorRevoked: false, creatorLost: false,
    row: { id, kind: "alert", name: "n", dashboardId: "d", widgetId: "w", config: {}, schedule: { everyMinutes: 5 }, timezone: "UTC", anchorAt: T0, nextRunAt: slot, recipients: [], alertState: newAlertState(), createdBy: { id: null, kind: null } },
    ...over,
  };
};
const reportJob = (slot: number, now: number, schedule: unknown = { frequency: "daily", time: "08:00" }): ClaimedJob => {
  const j = alertJob(slot, now, { kind: "report" });
  j.row = { ...j.row, kind: "report", schedule };
  return j;
};
const ok: FireOutcome = { type: "done", status: "ok" };
const handlerOf = (fire: JobHandler["fire"], failed?: JobHandler["failed"]): JobHandler => ({ fire, ...(failed ? { failed } : {}) });

let store: FakeStore;
let metrics: Metrics;
let inflight = 0;
const make = (handlers: JobHandlers, over: Partial<ConstructorParameters<typeof Runner>[0]> = {}) =>
  new Runner({
    store, handlers, replicaId: "me", concurrency: 2, graceMinutes: 360, heartbeatMs: 20_000, tickMs: 5000, jitterMs: 1000, metrics, log: quiet,
    inflight: { begin: () => inflight++, end: () => void inflight-- },
    ...over,
  });
const text = () => metrics.render();
const series = (name: string): string => text().split("\n").filter((l) => l.startsWith(name)).join("\n");

beforeEach(() => {
  vi.useFakeTimers();
  store = new FakeStore();
  metrics = new Metrics("test");
  inflight = 0;
});
afterEach(() => {
  metrics.stop();
  vi.useRealTimers();
});

describe("the tick", () => {
  it("claims nothing, and measures nothing, with no handler registered", async () => {
    const r = make({});
    await r.tick();
    expect(store.claims).toEqual([]);
    expect(store.lags).toBe(0);
  });

  it("claims only the kinds that have a handler", async () => {
    await make({ report: handlerOf(async () => ok) }).tick();
    expect(store.claims).toEqual([{ limit: 2, kinds: ["report"] }]);
  });

  it("ticks at once, then every tick plus jitter, and stops claiming when stopped", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const r = make({ alert: handlerOf(async () => ok) });
    r.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.claims).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5499);
    expect(store.claims).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2);
    expect(store.claims).toHaveLength(2);
    await r.stop(1000);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(store.claims).toHaveLength(2);
    vi.restoreAllMocks();
  });

  it("takes at most the concurrency minus its running fires", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const r = make({ alert: handlerOf(async () => (await gate, ok)) });
    store.queue.push(alertJob(T0, T0 + 1), alertJob(T0, T0 + 1), alertJob(T0, T0 + 1));
    await r.tick();
    expect(store.claims.map((c) => c.limit)).toEqual([2]);
    expect(r.active).toBe(2);
    await r.tick();
    expect(store.claims).toHaveLength(1); // at the limit: no claim
    release();
    await vi.advanceTimersByTimeAsync(0);
    await r.tick();
    expect(store.claims.at(-1)?.limit).toBe(2);
  });

  it("reports the lag in seconds and counts claims and takeovers", async () => {
    store.lagMs = 61_500;
    store.queue.push(alertJob(T0, T0 + 1), alertJob(T0, T0 + 1, { takeover: true }));
    await make({ alert: handlerOf(async () => ok) }).tick();
    expect(text()).toContain("paneloom_scheduler_lag_seconds 61.5");
    expect(series("paneloom_scheduler_claims_total")).toContain('{result="claimed"} 1');
    expect(series("paneloom_scheduler_claims_total")).toContain('{result="takeover"} 1');
  });

  it("survives a failing store", async () => {
    store.claim = async () => {
      throw new Error("down");
    };
    await make({ alert: handlerOf(async () => ok) }).tick();
    expect(inflight).toBe(0);
  });
});

describe("missed runs", () => {
  it("an alert down over several slots runs one check at the latest slot, counts it once, and takes the next slot after now", async () => {
    const seen: number[] = [];
    const r = make({ alert: handlerOf(async (_job, ctx) => (seen.push(ctx.slot), ok)) });
    store.queue.push(alertJob(T0, T0 + 22.5 * MIN)); // 22 minutes of 5-minute slots missed
    await r.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual([T0 + 20 * MIN]);
    expect(store.commits).toHaveLength(1);
    const { result } = store.commits[0]!;
    expect(result.run).toMatchObject({ status: "ok", attempts: 1, scheduledFor: T0 + 20 * MIN, misfire: { folded: 5 } });
    expect(result.nextRunAt).toBe(T0 + 25 * MIN);
    expect(series("paneloom_job_runs_total")).toContain('{kind="alert",status="ok"} 1');
  });

  it("a report late by less than the grace runs once at its latest slot; the next slot is tomorrow", async () => {
    const seen: number[] = [];
    const r = make({ report: handlerOf(async (_job, ctx) => (seen.push(ctx.slot), ok)) });
    store.queue.push(reportJob(T0 + 8 * 60 * MIN, T0 + 9.5 * 60 * MIN)); // 08:00 slot, back at 09:30
    await r.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual([T0 + 8 * 60 * MIN]);
    expect(store.commits[0]!.result).toMatchObject({ nextRunAt: T0 + 32 * 60 * MIN, run: { status: "ok", scheduledFor: T0 + 8 * 60 * MIN } });
  });

  it("a report later than the grace is recorded as skipped (missed, with the folded slots); nothing runs", async () => {
    const fire = vi.fn(async () => ok);
    const r = make({ report: handlerOf(fire) });
    // a weekly report (Mondays 08:00) and a service that was down from Monday 08:00 until Thursday 09:00
    store.queue.push(reportJob(T0 + 8 * 60 * MIN, T0 + 3 * 24 * 60 * MIN + 9 * 60 * MIN, { frequency: "weekly", weekdays: [1], time: "08:00" }));
    await r.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(fire).not.toHaveBeenCalled();
    const { result } = store.commits[0]!;
    expect(result.run).toMatchObject({ status: "skipped", attempts: 0, misfire: { folded: 1, reason: "missed" }, scheduledFor: T0 + 8 * 60 * MIN });
    expect(result.nextRunAt).toBe(T0 + (7 * 24 + 8) * 60 * MIN);
    expect(result.alert).toBeUndefined();
    expect(series("paneloom_job_runs_total")).toContain('{kind="report",status="skipped"} 1');
  });

  it("the grace follows JOBS_MISFIRE_GRACE", async () => {
    const fire = vi.fn(async () => ok);
    const r = make({ report: handlerOf(fire) }, { graceMinutes: 30 });
    store.queue.push(reportJob(T0 + 8 * 60 * MIN, T0 + 8 * 60 * MIN + 31 * MIN));
    await r.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(fire).not.toHaveBeenCalled();
    expect(store.commits[0]!.result.run.status).toBe("skipped");
  });

  it("an unreadable schedule pauses the job instead of looping on it", async () => {
    const job = alertJob(T0, T0 + 1);
    job.row = { ...job.row, schedule: { nonsense: true } };
    store.queue.push(job);
    const fire = vi.fn(async () => ok);
    await make({ alert: handlerOf(fire) }).tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.paused).toEqual([job.id]);
    expect(fire).not.toHaveBeenCalled();
  });
});

describe("retries inside the slot", () => {
  const transient: FireOutcome = { type: "failed", errorClass: "source_unreachable" };

  it("a creator demoted during the retry wait: no second send, paused with access_lost", async () => {
    const fire = vi.fn(async () => transient);
    const paused: string[] = [];
    const job = alertJob(T0, T0 + 1);
    store.queue.push(job);
    await make({ alert: handlerOf(fire) }, { onPaused: async (j, reason) => void paused.push(`${j.id}:${reason}`) }).tick();
    expect(fire).toHaveBeenCalledTimes(1);
    store.recheckReason = "access_lost";
    await vi.advanceTimersByTimeAsync(30_001);
    expect(fire).toHaveBeenCalledTimes(1);
    expect(store.paused).toEqual([job.id]);
    expect(paused).toEqual([`${job.id}:access_lost`]);
    expect(store.commits).toEqual([]);
  });

  it("a blip: the second attempt, 30 seconds later, ends the slot ok with attempts 2", async () => {
    const outcomes = [transient, ok];
    const fire = vi.fn(async () => outcomes.shift()!);
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(fire) }).tick();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(fire).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2);
    expect(fire).toHaveBeenCalledTimes(2);
    expect(store.commits).toHaveLength(1);
    expect(store.commits[0]!.result.run).toMatchObject({ status: "ok", attempts: 2, scheduledFor: T0 });
    expect(fire.mock.calls.map((c) => (c as unknown as [unknown, { attempt: number }])[1].attempt)).toEqual([1, 2]);
  });

  it("three transient failures (30 s, then 2 min apart) end the slot as one error run with the class", async () => {
    const fire = vi.fn(async () => transient);
    const failed = vi.fn(() => ({ alert: { state: { ...newAlertState(), failures: 1 }, notice: null } }));
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(fire, failed) }).tick();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fire).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(119_999);
    expect(fire).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2);
    expect(fire).toHaveBeenCalledTimes(3);
    expect(store.commits).toHaveLength(1);
    expect(store.commits[0]!.result.run).toMatchObject({ status: "error", attempts: 3, errorClass: "source_unreachable" });
    expect(store.commits[0]!.result.alert?.state.failures).toBe(1);
    expect(failed).toHaveBeenCalledWith(expect.anything(), "source_unreachable", T0 + 1);
    expect(series("paneloom_job_runs_total")).toContain('{kind="alert",status="error"} 1');
  });

  it.each(["column_hidden", "query_rejected", "query_too_expensive", "not_numeric", "truncated", "widget_removed"])("%s is not retried", async (errorClass) => {
    const fire = vi.fn(async (): Promise<FireOutcome> => ({ type: "failed", errorClass }));
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(fire) }).tick();
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(fire).toHaveBeenCalledTimes(1);
    expect(store.commits[0]!.result.run).toMatchObject({ status: "error", attempts: 1, errorClass });
  });

  it.each(["query_timeout", "budget_exceeded", "busy"])("%s is transient", async (errorClass) => {
    const outcomes: FireOutcome[] = [{ type: "failed", errorClass }, ok];
    const fire = vi.fn(async () => outcomes.shift()!);
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(fire) }).tick();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.commits[0]!.result.run).toMatchObject({ status: "ok", attempts: 2 });
  });

  it("a handler that throws ends the slot as error `internal`, once", async () => {
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(async () => Promise.reject(new Error("boom with secret-value"))) }).tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.commits[0]!.result.run).toMatchObject({ status: "error", attempts: 1, errorClass: "internal" });
  });

  it("an alert's result and outbox rows reach the commit, and a state change counts as a transition", async () => {
    const state = { ...newAlertState(), state: "triggered" as const, notifiedTrigger: true };
    store.queue.push(alertJob(T0, T0 + 1));
    const done: FireOutcome = { type: "done", status: "ok", alert: { state, notice: "alert.triggered", lastValue: 3 }, deliveries: [{ channel: "email", target: "h", event: "alert.triggered" }], outcome: { n: 1 }, dashboardVersion: 4, traceId: "t" };
    await make({ alert: handlerOf(async () => done) }).tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.commits[0]!.result).toMatchObject({ alert: { notice: "alert.triggered" }, deliveries: [{ target: "h" }], run: { outcome: { n: 1 }, dashboardVersion: 4, traceId: "t" } });
    expect(series("paneloom_alert_transitions_total")).toContain('{to="triggered"} 1');
  });
});

describe("the lease", () => {
  it("is extended every heartbeat while a fire runs, and not after it", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(async () => (await gate, ok)) }).tick();
    await vi.advanceTimersByTimeAsync(61_000);
    expect(store.extended).toBe(3);
    release();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(store.extended).toBe(3);
  });

  it("a lost lease aborts the source query, writes nothing and counts `lost`", async () => {
    store.extendOk = false;
    let signal!: AbortSignal;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(async (_j, ctx) => ((signal = ctx.signal), await gate, ok)) }).tick();
    await vi.advanceTimersByTimeAsync(20_001);
    expect(signal.aborted).toBe(true);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.commits).toEqual([]);
    expect(store.released).toEqual([]); // not ours any more
    expect(series("paneloom_scheduler_claims_total")).toContain('{result="lost"} 1');
    expect(series("paneloom_job_runs_total")).not.toMatch(/ [1-9]/);
    expect(inflight).toBe(0);
  });

  it("a commit that the fence refuses counts `lost` once and no run", async () => {
    store.commitOk = false;
    store.queue.push(alertJob(T0, T0 + 1));
    await make({ alert: handlerOf(async () => ok) }).tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(series("paneloom_scheduler_claims_total")).toContain('{result="lost"} 1');
    expect(series("paneloom_job_runs_total")).not.toMatch(/ [1-9]/);
  });

  it("a revoked creator token pauses the job at the claim and fires nothing", async () => {
    const fire = vi.fn(async () => ok);
    const paused: string[] = [];
    const job = alertJob(T0, T0 + 1, { creatorRevoked: true });
    store.queue.push(job);
    await make({ alert: handlerOf(fire) }, { onPaused: async (j, reason) => void paused.push(`${j.id}:${reason}`) }).tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.paused).toEqual([job.id]);
    expect(paused).toEqual([`${job.id}:creator_token_revoked`]);
    expect(fire).not.toHaveBeenCalled();
    expect(store.commits).toEqual([]);
  });
});

describe("creator access lost", () => {
  it("pauses with access_lost, audits it, fires and commits nothing", async () => {
    const fire = vi.fn(async () => ok);
    const paused: string[] = [];
    const job = alertJob(T0, T0 + 1, { creatorLost: true });
    store.queue.push(job);
    await make({ alert: handlerOf(fire) }, { onPaused: async (j, reason) => void paused.push(`${j.id}:${reason}`) }).tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.paused).toEqual([job.id]);
    expect(paused).toEqual([`${job.id}:access_lost`]);
    expect(fire).not.toHaveBeenCalled();
    expect(store.commits).toEqual([]);
  });
});

describe("stop", () => {
  it("graceful: stops claiming, lets the fire commit, releases nothing, and counts the fire until it ends", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    store.queue.push(alertJob(T0, T0 + 1), alertJob(T0, T0 + 1));
    const r = make({ alert: handlerOf(async () => (await gate, ok)) }, { concurrency: 1 });
    await r.tick();
    expect(inflight).toBe(1);
    let done = false;
    const stopped = r.stop(30_000).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(2000);
    expect(done).toBe(false);
    expect(inflight).toBe(1);
    await r.tick();
    expect(store.claims).toHaveLength(1);
    release();
    await stopped;
    expect(store.commits).toHaveLength(1);
    expect(store.released).toEqual([]);
    expect(inflight).toBe(0);
  });

  it("forced: at the deadline the fire is aborted, its lease released, nothing committed, and a handler that ignores the signal does not hold the process", async () => {
    const job = alertJob(T0, T0 + 1);
    store.queue.push(job);
    const r = make({ alert: handlerOf(() => new Promise<FireOutcome>(() => undefined)) }); // never returns, never looks at its signal
    await r.tick();
    expect(inflight).toBe(1);
    const stopped = r.stop(5000);
    await vi.advanceTimersByTimeAsync(4999);
    expect(inflight).toBe(1);
    await vi.advanceTimersByTimeAsync(2);
    await stopped;
    expect(store.released).toEqual([job.id]);
    expect(store.commits).toEqual([]);
    expect(inflight).toBe(0);
  });

  it("forced: a handler that honours its signal sees it abort", async () => {
    let signal!: AbortSignal;
    const job = alertJob(T0, T0 + 1);
    store.queue.push(job);
    const r = make({ alert: handlerOf((_j, ctx) => new Promise<FireOutcome>((_res, rej) => ((signal = ctx.signal), ctx.signal.addEventListener("abort", () => rej(new Error("aborted"))))) ) });
    await r.tick();
    const stopped = r.stop(5000);
    await vi.advanceTimersByTimeAsync(5001);
    await stopped;
    expect(signal.aborted).toBe(true);
    expect(store.released).toContain(job.id);
    expect(store.commits).toEqual([]);
    expect(inflight).toBe(0);
  });

  it("a fire waiting to retry ends at once on stop, releases its lease and commits nothing", async () => {
    const fire = vi.fn(async (): Promise<FireOutcome> => ({ type: "failed", errorClass: "source_unreachable" }));
    const job = alertJob(T0, T0 + 1);
    store.queue.push(job);
    const r = make({ alert: handlerOf(fire) });
    await r.tick();
    await vi.advanceTimersByTimeAsync(1000);
    await r.stop(30_000);
    expect(fire).toHaveBeenCalledTimes(1);
    expect(store.released).toEqual([job.id]);
    expect(store.commits).toEqual([]);
    expect(inflight).toBe(0);
  });

  it("a job claimed while stopping is released unworked", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const job = alertJob(T0, T0 + 1);
    store.claim = async () => (await gate, [job]);
    const fire = vi.fn(async () => ok);
    const r = make({ alert: handlerOf(fire) });
    const tick = r.tick();
    const stopped = r.stop(30_000);
    release();
    await Promise.all([tick, stopped]);
    expect(fire).not.toHaveBeenCalled();
    expect(store.released).toEqual([job.id]);
    expect(inflight).toBe(0);
  });
});
