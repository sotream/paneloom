import type { Log } from "../logger.js";
import type { Metrics } from "../metrics.js";
import type { ClaimedJob, FireResult, JobKind, JobLeaseStore, JobRow } from "./lease-types.js";
import { decideMisfire, retryInSlot, type DueJob } from "./policy.js";
import { parseAlertSchedule, parseReportSchedule } from "./schedule.js";

/**
 * The scheduler loop of spec job-scheduler: tick, claim, fire with the misfire and retry rules, heartbeat, fenced commit, stop.
 * It knows nothing of widgets, mail or webhooks: what one attempt of a fire does is the `JobHandler` of its kind (alerts and reports
 * register theirs in the next pull request). A kind with no handler is never claimed.
 */

export type FireContext = {
  /** The slot being worked (`scheduled_for`) and the store's `now()` at the claim. */
  slot: number;
  now: number;
  /** 1-based number of this attempt inside the slot. */
  attempt: number;
  /** Aborted when the lease is lost or the service is stopping past its deadline: cancel the source query and return. */
  signal: AbortSignal;
};

type Settled = Pick<FireResult, "alert" | "deliveries"> & Pick<FireResult["run"], "dashboardVersion" | "outcome" | "traceId" | "errorClass">;
/** One attempt: `done` ends the slot, `failed` is retried when its class is transient (`retryInSlot`). */
export type FireOutcome = ({ type: "done"; status: "ok" | "partial" | "no_data" } & Settled) | { type: "failed"; errorClass: string };

export interface JobHandler {
  fire(job: JobRow, ctx: FireContext): Promise<FireOutcome>;
  /** The slot ended in `error` after its attempts: the alert state with the failed fire counted (and a notice, if it became `error`). */
  failed?(job: JobRow, errorClass: string, now: number): Promise<(Pick<FireResult, "alert" | "deliveries"> & Pick<FireResult["run"], "outcome">) | undefined> | (Pick<FireResult, "alert" | "deliveries"> & Pick<FireResult["run"], "outcome">) | undefined;
}
export type JobHandlers = Partial<Record<JobKind, JobHandler>>;

export type RunnerOptions = {
  store: JobLeaseStore;
  handlers: JobHandlers;
  replicaId: string;
  /** `SCHEDULER_CONCURRENCY`: fires running at once in this replica. */
  concurrency: number;
  /** `JOBS_MISFIRE_GRACE`. */
  graceMinutes: number;
  /** A third of the lease length. */
  heartbeatMs: number;
  tickMs?: number;
  jitterMs?: number;
  metrics: Pick<Metrics, "schedulerClaim" | "schedulerLag" | "jobRun" | "alertTransition">;
  log: Pick<Log, "info" | "warn" | "error">;
  /** Counted in the service's in-flight count that decides when the process may exit. */
  inflight: { begin: () => void; end: () => void };
  /** Called after the creator's revoked token or lost access paused a job (the audit entry). */
  onPaused?: (job: ClaimedJob, reason: string) => Promise<void>;
};

type Fire = { ac: AbortController; done: Promise<void>; end: () => void; job: ClaimedJob };

/** Resolves true after `ms`, false as soon as one of the signals aborts. */
const wait = (ms: number, ...signals: AbortSignal[]): Promise<boolean> =>
  new Promise((resolve) => {
    if (signals.some((s) => s.aborted)) return resolve(false);
    const finish = (v: boolean) => {
      clearTimeout(timer);
      for (const s of signals) s.removeEventListener("abort", onAbort);
      resolve(v);
    };
    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(true), ms);
    for (const s of signals) s.addEventListener("abort", onAbort);
  });

export class Runner {
  private readonly running = new Map<string, Fire>();
  private readonly drain = new AbortController();
  private stopping = false;
  private started = false;
  private timer: NodeJS.Timeout | undefined;
  private tickDone: Promise<void> = Promise.resolve();
  private stopped: Promise<void> | undefined;

  constructor(private readonly o: RunnerOptions) {}

  /** Ticks at once, then every `tickMs` plus up to `jitterMs`. */
  start(): void {
    if (this.stopping || this.started) return;
    this.started = true;
    const loop = (): void => {
      if (this.stopping) return;
      this.tickDone = this.tick().finally(() => {
        if (this.stopping) return;
        this.timer = setTimeout(loop, (this.o.tickMs ?? 5000) + Math.random() * (this.o.jitterMs ?? 1000));
      });
    };
    loop();
  }

  /** Fires running now. */
  get active(): number {
    return this.running.size;
  }

  async tick(): Promise<void> {
    if (this.stopping) return;
    const kinds = (Object.keys(this.o.handlers) as JobKind[]).filter((k) => this.o.handlers[k] !== undefined);
    if (kinds.length === 0) return;
    this.o.inflight.begin();
    try {
      this.o.metrics.schedulerLag((await this.o.store.lag(kinds)) / 1000);
      const free = this.o.concurrency - this.running.size;
      if (free <= 0) return;
      for (const job of await this.o.store.claim(this.o.replicaId, free, kinds)) {
        this.o.metrics.schedulerClaim(job.takeover ? "takeover" : "claimed");
        if (this.stopping) await this.o.store.release(job).catch(() => undefined);
        else this.launch(job);
      }
    } catch (err) {
      this.o.log.warn({ err: { name: (err as Error).name } }, "scheduler tick failed");
    } finally {
      this.o.inflight.end();
    }
  }

  /**
   * Stops claiming, lets running fires finish for `deadlineMs`, then aborts what is left and releases its leases. A fire that is aborted (or
   * waiting to retry) leaves its slot due, so another replica works it from the start.
   */
  stop(deadlineMs: number): Promise<void> {
    this.stopped ??= this.doStop(deadlineMs);
    return this.stopped;
  }

  private async doStop(deadlineMs: number): Promise<void> {
    this.stopping = true;
    clearTimeout(this.timer);
    this.drain.abort(); // a fire that waits to retry ends now
    const settled = Promise.all([this.tickDone, ...[...this.running.values()].map((f) => f.done)]);
    const timeout = new Promise<false>((resolve) => setTimeout(resolve, deadlineMs, false).unref());
    if ((await Promise.race([settled.then(() => true), timeout])) === true) return;
    const left = [...this.running.values()];
    this.o.log.warn({ fires: left.length }, "scheduler stop: deadline reached, aborting running fires");
    for (const f of left) f.ac.abort();
    await Promise.all(left.map(async (f) => {
      await this.o.store.release(f.job).catch(() => undefined);
      f.end(); // a handler that ignores its signal must not hold the process
    }));
  }

  private launch(job: ClaimedJob): void {
    this.o.inflight.begin();
    const ac = new AbortController();
    let ended = false;
    const hb = setInterval(() => {
      if (ac.signal.aborted) return;
      this.o.store.extend(job).then((ok) => ok || this.lose(ac), (err: unknown) => this.o.log.warn({ err: { name: (err as Error).name } }, "lease heartbeat failed"));
    }, this.o.heartbeatMs);
    const end = (): void => {
      if (ended) return;
      ended = true;
      clearInterval(hb);
      this.running.delete(job.id);
      this.o.inflight.end();
    };
    this.running.set(job.id, { ac, end, job, done: this.work(job, ac).finally(end) });
  }

  private lost = new WeakSet<AbortController>();
  /** The lease is no longer ours: count it once and abort the fire's source query. Nothing is written or sent. */
  private lose(ac: AbortController): void {
    if (this.lost.has(ac)) return;
    this.lost.add(ac);
    this.o.metrics.schedulerClaim("lost");
    ac.abort();
  }

  private async work(job: ClaimedJob, ac: AbortController): Promise<void> {
    try {
      const gone = job.creatorRevoked ? "creator_token_revoked" : job.creatorLost ? "access_lost" : null;
      if (gone) {
        await this.pauseFor(job, gone);
        return;
      }
      const result = await this.slot(job, ac.signal);
      if (!result || ac.signal.aborted) {
        if (!this.lost.has(ac)) await this.o.store.release(job).catch(() => undefined);
        return;
      }
      if (!(await this.o.store.commit(job, result))) return this.lose(ac);
      this.o.metrics.jobRun(job.kind, result.run.status);
      if (job.kind === "alert" && result.alert && result.alert.state.state !== job.row.alertState.state) this.o.metrics.alertTransition(result.alert.state.state);
    } catch (err) {
      this.o.log.error({ job: job.id, err: { name: (err as Error).name } }, "scheduler fire failed");
      if (!this.lost.has(ac)) await this.o.store.release(job).catch(() => undefined);
    }
  }

  private async pauseFor(job: ClaimedJob, reason: string): Promise<void> {
    if (await this.o.store.pause(job, reason)) {
      this.o.log.warn({ job: job.id, reason }, "job paused");
      await this.o.onPaused?.(job, reason).catch(() => undefined);
    }
  }

  /** The misfire rules, then the attempts of the slot. Undefined: stopped or aborted before the slot ended (nothing to write). */
  private async slot(job: ClaimedJob, signal: AbortSignal): Promise<FireResult | undefined> {
    const r = job.row;
    let m: ReturnType<typeof decideMisfire>;
    try {
      // read the stored schedule with the API's own parser (any period: JOBS_MIN_PERIOD may have been raised since it was stored)
      let due: DueJob;
      if (r.kind === "alert") {
        const p = parseAlertSchedule(r.schedule, 1);
        if (!p.ok) throw new Error("schedule");
        due = { kind: "alert", nextRunAt: job.slot, anchorAt: r.anchorAt, schedule: p.value };
      } else {
        const p = parseReportSchedule(r.schedule, r.timezone);
        if (!p.ok) throw new Error("schedule");
        due = { kind: "report", nextRunAt: job.slot, schedule: p.value.schedule, timezone: p.value.timezone };
      }
      m = decideMisfire(due, job.now, this.o.graceMinutes);
    } catch {
      // a stored schedule that cannot be read would be claimed at every tick
      if (await this.o.store.pause(job, "invalid_schedule")) this.o.log.error({ job: job.id }, "job paused: unreadable schedule");
      return undefined;
    }
    if (m.action === "skip") {
      return { run: { status: "skipped", attempts: 0, scheduledFor: m.slot, misfire: { folded: m.folded, reason: m.reason } }, nextRunAt: m.next };
    }
    const handler = this.o.handlers[job.kind]!;
    const folded = m.folded > 1 ? { folded: m.folded } : undefined;
    for (let attempt = 1; ; attempt++) {
      let out: FireOutcome;
      try {
        out = await handler.fire(r, { slot: m.slot, now: job.now, attempt, signal });
      } catch (err) {
        if (signal.aborted) return undefined;
        this.o.log.error({ job: job.id, err: { name: (err as Error).name } }, "fire handler threw");
        out = { type: "failed", errorClass: "internal" };
      }
      if (signal.aborted) return undefined;
      if (out.type === "done") {
        const { alert, deliveries, status, dashboardVersion, outcome, traceId, errorClass } = out;
        const run = { status, attempts: attempt, scheduledFor: m.slot, ...(folded ? { misfire: folded } : {}), ...(dashboardVersion !== undefined ? { dashboardVersion } : {}), ...(outcome ? { outcome } : {}), ...(traceId ? { traceId } : {}), ...(errorClass ? { errorClass } : {}) };
        return { run, ...(alert ? { alert } : {}), ...(deliveries ? { deliveries } : {}), nextRunAt: m.next };
      }
      const again = retryInSlot(attempt, out.errorClass);
      if (again.retry) {
        if (!(await wait(again.delayMs, signal, this.drain.signal))) return undefined;
        // the creator may have been demoted or revoked during the wait: the claim's checks again, nothing is sent
        const reason = await this.o.store.recheck(job);
        if (reason) {
          await this.pauseFor(job, reason);
          return undefined;
        }
        continue;
      }
      const failed = await handler.failed?.(r, out.errorClass, job.now);
      const { outcome, ...rest } = failed ?? {};
      return { run: { status: "error", attempts: attempt, errorClass: out.errorClass, scheduledFor: m.slot, ...(folded ? { misfire: folded } : {}), ...(outcome ? { outcome } : {}) }, ...rest, nextRunAt: m.next };
    }
  }
}
