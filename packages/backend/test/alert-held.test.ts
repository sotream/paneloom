import { describe, expect, it } from "vitest";
import { heldByQuietTime, view } from "../src/api/alerts.js";
import type { ApiDeps } from "../src/api/context.js";
import type { JobDb } from "../src/api/jobs.js";

// alerts-review-448 5.5: the alert view's read-only heldByQuietTime, computed from the row (jobs-api "The alert view says when the quiet time held a trigger back")
const SINCE = new Date("2026-11-20T10:00:00Z");
const row = (over: Partial<JobDb> = {}): JobDb =>
  ({
    id: "a1", kind: "alert", name: "A", dashboard_id: "d1", widget_id: "w1", config: { condition: { operator: "gt", threshold: 1 } }, schedule: { everyMinutes: 5 }, timezone: "UTC",
    enabled: true, disabled_reason: null, state: "triggered", state_since: SINCE, streak: 1, failures: 0, notified_trigger: false, last_value: 2, last_checked_at: SINCE,
    last_error_class: null, next_run_at: null, recipients: [], created_by_kind: null, created_by_label: null, created_at: SINCE, updated_at: SINCE, webhook_ids: [],
    last_status: null, anchor_ms: 0, next_ms: null, trigger_ms: null, notice_ms: null, created_by_id: null, created_by_groups: [], created_by_role: null,
    dashboard_title: "D", dashboard_version: 1, source_currency: null, ...over,
  }) as JobDb;
const deps = { config: { jobs: { smtp: null, webhook: { allowedHosts: [] } } } } as unknown as ApiDeps;
const before = SINCE.getTime() - 60_000;
const after = SINCE.getTime() + 60_000;

describe("heldByQuietTime", () => {
  it("true: triggered, the trigger was not sent, and no notice since the state began", () => {
    expect(heldByQuietTime(row({ notice_ms: null }))).toBe(true);
    expect(heldByQuietTime(row({ notice_ms: before }))).toBe(true); // the recovery notice of the earlier cycle
  });
  it("false: the trigger was sent", () => {
    expect(heldByQuietTime(row({ notified_trigger: true, notice_ms: after }))).toBe(false);
  });
  it("false: a reminder went out for the held state", () => {
    expect(heldByQuietTime(row({ notice_ms: after }))).toBe(false);
  });
  it("false: ok and error, which includes a recovery and a reset", () => {
    expect(heldByQuietTime(row({ state: "ok" }))).toBe(false);
    expect(heldByQuietTime(row({ state: "error" }))).toBe(false);
  });
  it("does not depend on enabled", () => {
    expect(heldByQuietTime(row({ enabled: false, disabled_reason: "manual" }))).toBe(true);
  });
});

describe("the alert view", () => {
  it("carries heldByQuietTime as a boolean in every state", () => {
    for (const state of ["ok", "triggered", "error"] as const) {
      expect(typeof view(deps, row({ state })).heldByQuietTime).toBe("boolean");
    }
    expect(view(deps, row()).heldByQuietTime).toBe(true);
    expect(view(deps, row({ notified_trigger: true })).heldByQuietTime).toBe(false);
  });
});
