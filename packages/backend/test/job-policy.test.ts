import { describe, expect, it } from "vitest";
import { afterDeliveryFailure, decideMisfire, isStaleDelivery, retryInSlot, type DueJob } from "../src/jobs/policy.js";

const t = (s: string) => Date.parse(s);
const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");

describe("misfire", () => {
  it("alert down over two slots (22 minutes): one check at once, the slots folded, next is the first after now", () => {
    const job: DueJob = { kind: "alert", nextRunAt: t("2026-11-17T10:05:00Z"), anchorAt: t("2026-11-17T10:00:00Z"), schedule: { everyMinutes: 5 } };
    const d = decideMisfire(job, t("2026-11-17T10:27:00Z"));
    expect(d.action).toBe("run");
    expect([iso(d.slot), d.folded, iso(d.next)]).toEqual(["2026-11-17T10:25:00Z", 5, "2026-11-17T10:30:00Z"]);
  });
  it("alert on time (seconds late) is a plain run of its own slot", () => {
    const d = decideMisfire({ kind: "alert", nextRunAt: t("2026-11-17T10:05:00Z"), anchorAt: t("2026-11-17T10:00:00Z"), schedule: { everyMinutes: 5 } }, t("2026-11-17T10:05:03Z"));
    expect([d.action, iso(d.slot), d.folded, iso(d.next)]).toEqual(["run", "2026-11-17T10:05:00Z", 1, "2026-11-17T10:10:00Z"]);
  });
  const report = (nextRunAt: string): DueJob => ({ kind: "report", nextRunAt: t(nextRunAt), schedule: { frequency: "daily", time: "08:00" }, timezone: "UTC" });
  it("a late report within the grace runs once, next is tomorrow", () => {
    const d = decideMisfire(report("2026-11-17T08:00:00Z"), t("2026-11-17T09:30:00Z"));
    expect([d.action, iso(d.slot), d.folded, iso(d.next)]).toEqual(["run", "2026-11-17T08:00:00Z", 1, "2026-11-18T08:00:00Z"]);
  });
  it("the grace is inclusive: 360 minutes runs, 361 is skipped", () => {
    expect(decideMisfire(report("2026-11-17T08:00:00Z"), t("2026-11-17T14:00:00Z")).action).toBe("run");
    expect(decideMisfire(report("2026-11-17T08:00:00Z"), t("2026-11-17T14:01:00Z")).action).toBe("skip");
  });
  it("only the latest missed slot counts; earlier ones are folded; too late is skipped with reason missed", () => {
    const weekly: DueJob = { kind: "report", nextRunAt: t("2026-11-02T08:00:00Z"), schedule: { frequency: "weekly", weekdays: [1], time: "08:00" }, timezone: "UTC" };
    const d = decideMisfire(weekly, t("2026-11-17T12:00:00Z"));
    expect(d).toMatchObject({ action: "skip", reason: "missed", folded: 3 });
    expect([iso(d.slot), iso(d.next)]).toEqual(["2026-11-16T08:00:00Z", "2026-11-23T08:00:00Z"]);
    // the same outage with a bigger grace runs the latest slot once
    expect(decideMisfire(weekly, t("2026-11-17T12:00:00Z"), 60 * 48).action).toBe("run");
  });
  it("a report down across a clock change keeps the local time", () => {
    const d = decideMisfire({ kind: "report", nextRunAt: t("2026-03-07T07:30:00Z"), schedule: { frequency: "daily", time: "02:30" }, timezone: "America/New_York" }, t("2026-03-08T07:40:00Z"));
    expect([d.action, iso(d.slot), iso(d.next)]).toEqual(["run", "2026-03-08T07:30:00Z", "2026-03-09T06:30:00Z"]);
  });
});

describe("retry in a slot", () => {
  it("transient classes: 30 s, then 2 min, then the slot ends (3 attempts)", () => {
    for (const c of ["source_unreachable", "query_timeout", "budget_exceeded", "busy"]) {
      expect(retryInSlot(1, c)).toEqual({ retry: true, delayMs: 30_000 });
      expect(retryInSlot(2, c)).toEqual({ retry: true, delayMs: 120_000 });
      expect(retryInSlot(3, c)).toEqual({ retry: false });
    }
  });
  it("other classes are never retried", () => {
    for (const c of ["column_hidden", "query_rejected", "query_too_expensive", "widget_gone", "not_numeric", "truncated", "no_data"]) expect(retryInSlot(1, c), c).toEqual({ retry: false });
  });
});

describe("delivery backoff", () => {
  it("5 attempts at 1 min, 5 min, 30 min, 2 h", () => {
    const got = [1, 2, 3, 4, 5].map((n) => afterDeliveryFailure(n, false));
    expect(got).toEqual([
      { status: "retry", delayMs: 60_000 },
      { status: "retry", delayMs: 300_000 },
      { status: "retry", delayMs: 1_800_000 },
      { status: "retry", delayMs: 7_200_000 },
      { status: "failed" },
    ]);
  });
  it("a permanent failure is final at once", () => {
    expect(afterDeliveryFailure(1, true)).toEqual({ status: "failed" });
  });
  it("stale after 24 hours", () => {
    expect(isStaleDelivery(0, 24 * 3_600_000)).toBe(false);
    expect(isStaleDelivery(0, 24 * 3_600_000 + 1)).toBe(true);
  });
});
