import type { AlertState, Notice } from "./alert-state.js";
import type { Misfire } from "./policy.js";

/**
 * The interface the lease and runner code (tasks 4.2 and 4.3, after the migration of pull request 2) will implement. Types only: nothing
 * here touches a store. All times are decided by the store's `now()`, never by a replica's clock (spec "Time comes from the store").
 */
export type ClaimedJob = {
  id: string;
  kind: "alert" | "report";
  /** The slot being worked (`next_run_at` at the claim). */
  slot: number;
  /** The store's `now()` at the claim, in ms; the next slot is computed from it. */
  now: number;
  leaseOwner: string;
};

/** Everything one fire writes, in one transaction fenced by the lease. */
export type FireResult = {
  run: { status: "ok" | "partial" | "error" | "skipped" | "no_data"; attempts: number; errorClass?: string; misfire?: Pick<Misfire, "folded"> };
  /** Alerts only: the state after the fire and the notice to queue, with one delivery row per channel target. */
  alert?: { state: AlertState; notice: Notice | null; suppressed?: "cooldown" };
  nextRunAt: number;
};

export interface JobLeaseStore {
  /** One statement: due, enabled, lease empty or past, `FOR UPDATE SKIP LOCKED`, sets the lease; at most `limit` jobs. */
  claim(replicaId: string, limit: number): Promise<ClaimedJob[]>;
  /** Called every third of the lease length while a fire runs; false when the lease is lost. */
  extend(job: ClaimedJob): Promise<boolean>;
  /** Writes state, run, outbox rows and `next_run_at` if `lease_owner` is still the replica's; false (nothing written) when it is not. */
  commit(job: ClaimedJob, result: FireResult): Promise<boolean>;
  /** `lease_until = now()`: on shutdown, or when a fire is aborted and its slot stays due. */
  release(job: ClaimedJob): Promise<void>;
}
