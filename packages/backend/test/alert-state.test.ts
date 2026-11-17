import { describe, expect, it } from "vitest";
import { conditionMet, newAlertState, resetAlert, stepAlert, type AlertSettings, type AlertState, type CheckResult, type Notice, type Operator } from "../src/jobs/alert-state.js";

const base: AlertSettings = { forChecks: 1, cooldownMinutes: 60, renotifyMinutes: 0, onNoData: "error" };
const MIN = 60_000;
const met: CheckResult = { type: "checked", met: true };
const unmet: CheckResult = { type: "checked", met: false };
const noData: CheckResult = { type: "no_data" };
const failed: CheckResult = { type: "failed" };

/** Runs checks at minute offsets; returns the notices (null when none) and the last state. */
function run(cfg: Partial<AlertSettings>, steps: [number, CheckResult][], from: AlertState = newAlertState()) {
  let s = from;
  const notices: (Notice | null)[] = [];
  const suppressed: (string | undefined)[] = [];
  const states: string[] = [];
  for (const [min, r] of steps) {
    const step = stepAlert(s, { ...base, ...cfg }, r, min * MIN);
    s = step.state;
    notices.push(step.notice);
    suppressed.push(step.suppressed);
    states.push(s.state);
  }
  return { s, notices, suppressed, states };
}

it("operators on the value 100: gt no, gte yes, lt no, lte yes, eq yes, neq no", () => {
  const ops: Operator[] = ["gt", "gte", "lt", "lte", "eq", "neq"];
  expect(ops.map((o) => conditionMet(o, 100, 100))).toEqual([false, true, false, true, true, false]);
  expect(conditionMet("gt", 101, 100)).toBe(true);
});

describe("the scenarios of specs/alerts", () => {
  it("for two checks: 150, 90, 150, 160 triggers at the fourth, once", () => {
    const r = run({ forChecks: 2 }, [[0, met], [5, unmet], [10, met], [15, met]]);
    expect(r.states).toEqual(["ok", "ok", "ok", "triggered"]);
    expect(r.notices).toEqual([null, null, null, "alert.triggered"]);
  });
  it("recovery: a triggered alert whose notice was sent recovers with one notice", () => {
    const r = run({}, [[0, met], [5, unmet]]);
    expect(r.notices).toEqual(["alert.triggered", "alert.recovered"]);
    expect(r.s.state).toBe("ok");
  });
  it("recovery needs forChecks unmet checks too", () => {
    const r = run({ forChecks: 2 }, [[0, met], [5, met], [10, unmet], [15, met], [20, unmet], [25, unmet]]);
    expect(r.states).toEqual(["ok", "triggered", "triggered", "triggered", "triggered", "ok"]);
    expect(r.notices).toEqual([null, "alert.triggered", null, null, null, "alert.recovered"]);
  });
  it("flapping: up, down, up within 20 minutes: one trigger, the recovery queued, the second trigger says cooldown", () => {
    const r = run({}, [[0, met], [10, unmet], [20, met]]);
    expect(r.notices).toEqual(["alert.triggered", "alert.recovered", null]);
    expect(r.suppressed).toEqual([undefined, undefined, "cooldown"]);
    expect(r.s.state).toBe("triggered");
  });
  it("a suppressed trigger has no recovery", () => {
    const r = run({}, [[0, met], [10, unmet], [20, met], [30, unmet]]);
    expect(r.notices).toEqual(["alert.triggered", "alert.recovered", null, null]);
    expect(r.s.state).toBe("ok");
  });
  it("the cooldown ends: a trigger after it is queued; cooldown 0 never suppresses", () => {
    expect(run({}, [[0, met], [10, unmet], [60, met]]).notices).toEqual(["alert.triggered", "alert.recovered", "alert.triggered"]);
    expect(run({ cooldownMinutes: 0 }, [[0, met], [1, unmet], [2, met]]).notices).toEqual(["alert.triggered", "alert.recovered", "alert.triggered"]);
  });
  it("error and back: the third failed fire queues one alert.error, a fourth nothing, a success queues the recovery", () => {
    const r = run({}, [[0, failed], [5, failed], [10, failed], [15, failed], [20, unmet]]);
    expect(r.states).toEqual(["ok", "ok", "error", "error", "ok"]);
    expect(r.notices).toEqual([null, null, "alert.error", null, "alert.recovered"]);
  });
  it("a success between failures resets the count", () => {
    const r = run({}, [[0, failed], [5, failed], [10, unmet], [15, failed], [20, failed]]);
    expect(r.s.state).toBe("ok");
    expect(r.notices.every((n) => n === null)).toBe(true);
  });
  it("leaving error and triggering at once queues only alert.triggered", () => {
    const r = run({}, [[0, failed], [5, failed], [10, failed], [15, met]]);
    expect(r.notices).toEqual([null, null, "alert.error", "alert.triggered"]);
    expect(r.s.state).toBe("triggered");
  });
  it("leaving error counts as the first check of ok (forChecks 2: met after error is recovered, one more triggers)", () => {
    const r = run({ forChecks: 2 }, [[0, failed], [5, failed], [10, failed], [15, met], [20, met]]);
    expect(r.notices).toEqual([null, null, "alert.error", "alert.recovered", "alert.triggered"]);
  });
  it("error from triggered, then recovery", () => {
    const r = run({}, [[0, met], [5, failed], [10, failed], [15, failed], [20, unmet]]);
    expect(r.notices).toEqual(["alert.triggered", null, null, "alert.error", "alert.recovered"]);
  });
  it("a reminder about every 120 minutes for 5 hours, not at every check", () => {
    const steps: [number, CheckResult][] = [];
    for (let m = 0; m <= 300; m += 10) steps.push([m, met]);
    const r = run({ renotifyMinutes: 120 }, steps);
    const at = r.notices.flatMap((n, i) => (n ? [[steps[i]![0], n]] : []));
    expect(at).toEqual([[0, "alert.triggered"], [120, "alert.still_triggered"], [240, "alert.still_triggered"]]);
  });
  it("no reminder while renotify is 0 or after recovery", () => {
    const steps: [number, CheckResult][] = [[0, met], [500, met], [1000, met]];
    expect(run({}, steps).notices).toEqual(["alert.triggered", null, null]);
  });
});

describe("no data is not a value", () => {
  it("ignored: a triggered alert stays triggered, nothing sent, counters unchanged", () => {
    const triggered = run({ forChecks: 2 }, [[0, met], [5, met], [10, unmet]]).s;
    const r = run({ forChecks: 2, onNoData: "ignore" }, [[15, noData], [20, noData], [25, noData]], triggered);
    expect(r.s).toEqual(triggered);
    expect(r.notices).toEqual([null, null, null]);
  });
  it("no data never clears a triggered alert and never counts as a check, in either mode", () => {
    const r = run({ onNoData: "ignore" }, [[0, met], [5, noData], [10, unmet]]);
    expect(r.states).toEqual(["triggered", "triggered", "ok"]);
    // met, no data, met with forChecks 2: the no data neither counted nor cleared the streak, so the second met triggers
    const r2 = run({ forChecks: 2, onNoData: "error" }, [[0, met], [5, noData], [10, met]]);
    expect(r2.states).toEqual(["ok", "ok", "triggered"]);
  });
  it("three in a row with onNoData error: the third enters error with one alert.error", () => {
    const r = run({ onNoData: "error" }, [[0, noData], [5, noData], [10, noData], [15, noData]]);
    expect(r.states).toEqual(["ok", "ok", "error", "error"]);
    expect(r.notices).toEqual([null, null, "alert.error", null]);
  });
});

describe("a change that resets", () => {
  it("back to ok with counters cleared; no notice; the cooldown still holds", () => {
    const s = run({ forChecks: 2 }, [[0, met], [1, met]]).s;
    expect(s.state).toBe("triggered");
    const r = resetAlert(s);
    expect(r).toMatchObject({ state: "ok", streak: 0, failures: 0, notifiedTrigger: false });
    expect(run({ forChecks: 2 }, [[5, met], [6, met]], r).notices).toEqual([null, null]); // triggered again inside the cooldown: suppressed
  });
});
