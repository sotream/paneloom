import { nextIntervalSlot, nextReportSlot, type AlertSchedule, type ReportSchedule } from "./schedule.js";

/** Misfire, retry and delivery backoff of the spec (job-scheduler, notification-delivery), as pure functions of (state, now). */
const MINUTE = 60_000;

export type DueJob =
  | { kind: "alert"; nextRunAt: number; anchorAt: number; schedule: AlertSchedule }
  | { kind: "report"; nextRunAt: number; schedule: ReportSchedule; timezone: string };

/** `slot` is the latest missed slot (the run's `scheduled_for`), `folded` the slots it stands for, `next` the first slot after now. */
export type Misfire =
  | { action: "run"; slot: number; folded: number; next: number }
  | { action: "skip"; reason: "missed"; slot: number; folded: number; next: number };

/** For a job claimed with `nextRunAt <= now`. An alert always runs one check; a report runs its latest slot only within the grace. */
export function decideMisfire(job: DueJob, now: number, graceMinutes = 360): Misfire {
  if (job.kind === "alert") {
    const step = job.schedule.everyMinutes * MINUTE;
    const next = nextIntervalSlot(job.anchorAt, job.schedule.everyMinutes, now);
    const slot = Math.max(job.nextRunAt, next - step);
    return { action: "run", slot, folded: Math.round((slot - job.nextRunAt) / step) + 1, next };
  }
  let slot = job.nextRunAt;
  let folded = 1;
  let next = nextReportSlot(job.schedule, job.timezone, slot);
  while (next !== null && next <= now) {
    slot = next;
    folded++;
    next = nextReportSlot(job.schedule, job.timezone, slot);
  }
  if (next === null) throw new Error("a valid report schedule always has a next slot");
  return now - slot <= graceMinutes * MINUTE ? { action: "run", slot, folded, next } : { action: "skip", reason: "missed", slot, folded, next };
}

// ponytail: "busy" is the run-slot refusal; PR 5 maps the executeWidget errors onto these names
const TRANSIENT = new Set(["source_unreachable", "query_timeout", "budget_exceeded", "busy"]);
const SLOT_BACKOFF_MS = [30_000, 2 * MINUTE];

/** After attempt number `attempts` (1-based) of a slot failed with `errorClass`: try again after `delayMs`, or end the slot as `error`. */
export function retryInSlot(attempts: number, errorClass: string): { retry: true; delayMs: number } | { retry: false } {
  const delayMs = SLOT_BACKOFF_MS[attempts - 1];
  return TRANSIENT.has(errorClass) && delayMs !== undefined ? { retry: true, delayMs } : { retry: false };
}

const DELIVERY_BACKOFF_MS = [1 * MINUTE, 5 * MINUTE, 30 * MINUTE, 120 * MINUTE];

/** After attempt number `attempts` (1-based) of a delivery failed: a permanent failure is final at once, else 5 attempts in all. */
export function afterDeliveryFailure(attempts: number, permanent: boolean): { status: "failed" } | { status: "retry"; delayMs: number } {
  const delayMs = DELIVERY_BACKOFF_MS[attempts - 1];
  return permanent || delayMs === undefined ? { status: "failed" } : { status: "retry", delayMs };
}

/** A delivery older than 24 hours ends as `dropped` (class `stale`) instead of being tried. */
export const isStaleDelivery = (createdAt: number, now: number): boolean => now - createdAt > 24 * 60 * MINUTE;
