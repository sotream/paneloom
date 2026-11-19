import type { AlertState, Notice } from "./alert-state.js";
import type { Misfire } from "./policy.js";

/**
 * The interface of the lease (jobs/lease.ts) and the runner (jobs/runner.ts). All times are decided by the store's `now()`, never by a
 * replica's clock (spec "Time comes from the store"); times here are epoch milliseconds read from the store.
 */
export type JobKind = "alert" | "report";

/** The columns of a `jobs` row that a fire needs, as the claim returns them. */
export type JobRow = {
  id: string;
  kind: JobKind;
  name: string;
  dashboardId: string;
  widgetId: string | null;
  /** The kind's own settings (jsonb, validated by the API when stored). */
  config: unknown;
  schedule: unknown;
  timezone: string;
  anchorAt: number;
  nextRunAt: number;
  recipients: string[];
  /** The alert state columns (an unused default for a report). */
  alertState: AlertState;
  createdBy: { id: string | null; kind: string | null };
};

export type ClaimedJob = {
  id: string;
  kind: JobKind;
  /** The slot being worked (`next_run_at` at the claim). */
  slot: number;
  /** The store's `now()` at the claim, in ms; the next slot is computed from it. */
  now: number;
  leaseOwner: string;
  row: JobRow;
  /** The previous lease had expired (a runner that stopped), not been released. */
  takeover: boolean;
  /** The job was created by an API token that is now revoked, expired or gone (checked at the claim). */
  creatorRevoked: boolean;
  /**
   * On a RESTRICTED dashboard the creator's live level (role ceiling and access level, `creatorLevel`) is below `edit`, checked at the claim (design 8).
   * Always false on an open dashboard. Not rechecked between the claim and the fire (accepted, docs/security.md).
   */
  creatorLost: boolean;
};

/** Everything one fire writes, in one transaction fenced by the lease. */
export type FireResult = {
  run: {
    status: "ok" | "partial" | "error" | "skipped" | "no_data";
    attempts: number;
    errorClass?: string;
    /** The slot this run stands for (`scheduled_for`). */
    scheduledFor: number;
    misfire?: Pick<Misfire, "folded"> & { reason?: "missed" };
    dashboardVersion?: number;
    /** Numbers, states and classes only (spec notification-delivery); never a value, SQL, column name or address. */
    outcome?: Record<string, unknown>;
    traceId?: string;
  };
  /** Alerts only: the state after the fire and the notice to queue (the deliveries below are its outbox rows). */
  alert?: { state: AlertState; notice: Notice | null; suppressed?: "cooldown"; lastValue?: number | null };
  /** One outbox row per channel target (`target` is a destination id or a hash of the address, never the address). */
  deliveries?: { channel: "email" | "webhook"; target: string; event: string }[];
  nextRunAt: number;
};

export interface JobLeaseStore {
  /** One statement: due (of these kinds), enabled, lease empty or past, `FOR UPDATE SKIP LOCKED`, sets the lease; at most `limit` jobs. */
  claim(replicaId: string, limit: number, kinds: readonly JobKind[]): Promise<ClaimedJob[]>;
  /** How late the most overdue claimable job (of these kinds) is by the store's clock, in ms; 0 when none is due. */
  lag(kinds: readonly JobKind[]): Promise<number>;
  /** Called every third of the lease length while a fire runs; false when the lease is lost. */
  extend(job: ClaimedJob): Promise<boolean>;
  /** Writes state, run, outbox rows and `next_run_at` if `lease_owner` is still the replica's; false (nothing written) when it is not. */
  commit(job: ClaimedJob, result: FireResult): Promise<boolean>;
  /** `lease_until = now()`: on shutdown, or when a fire is aborted and its slot stays due. Only if the lease is still the replica's. */
  release(job: ClaimedJob): Promise<void>;
  /** The claim's creator checks again, before a retry inside the slot: the pause reason when the creator is now revoked or lost, else null. */
  recheck(job: ClaimedJob): Promise<"creator_token_revoked" | "access_lost" | null>;
  /** Pauses the job (`enabled = false`, `disabled_reason`) and frees its lease, if the lease is still the replica's. */
  pause(job: ClaimedJob, reason: string): Promise<boolean>;
}
