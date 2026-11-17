/** The alert state machine (spec alerts, "States and the transitions that notify") as a pure reducer. No store, no clock: `now` is an argument. */
const MINUTE = 60_000;
export const ERROR_AFTER_FAILED_FIRES = 3;

export type AlertStatus = "ok" | "triggered" | "error";
export type AlertState = {
  state: AlertStatus;
  /** Successful checks in a row that go against the current state (met in `ok`, unmet in `triggered`). */
  streak: number;
  /** Failed fires in a row. */
  failures: number;
  /** The `alert.triggered` notice of the current `triggered` state was queued (a recovery is queued only then). */
  notifiedTrigger: boolean;
  /** When the last `alert.triggered` notice was queued (the cooldown) and the last notice of any kind (the reminder), in ms. */
  lastTriggerAt: number | null;
  lastNoticeAt: number | null;
};
export type AlertSettings = { forChecks: number; cooldownMinutes: number; renotifyMinutes: number; onNoData: "error" | "ignore" };
/** What a slot ended in: a number that met the condition or not, a result with no value, or a failed fire (retries used up). */
export type CheckResult = { type: "checked"; met: boolean } | { type: "no_data" } | { type: "failed" };
export type Notice = "alert.triggered" | "alert.recovered" | "alert.error" | "alert.still_triggered";
export type Step = { state: AlertState; notice: Notice | null; suppressed?: "cooldown" };

export const newAlertState = (): AlertState => ({ state: "ok", streak: 0, failures: 0, notifiedTrigger: false, lastTriggerAt: null, lastNoticeAt: null });

/** A change of dashboard, widget, condition, measure or point: back to `ok`, counters cleared, no notice. The notice times stay, so a reset cannot dodge the cooldown. */
export const resetAlert = (s: AlertState): AlertState => ({ ...s, state: "ok", streak: 0, failures: 0, notifiedTrigger: false });

const OPERATORS = {
  gt: (v: number, t: number) => v > t,
  gte: (v: number, t: number) => v >= t,
  lt: (v: number, t: number) => v < t,
  lte: (v: number, t: number) => v <= t,
  eq: (v: number, t: number) => v === t,
  neq: (v: number, t: number) => v !== t,
};
export type Operator = keyof typeof OPERATORS;
export const conditionMet = (operator: Operator, value: number, threshold: number): boolean => OPERATORS[operator](value, threshold);

export function stepAlert(s: AlertState, cfg: AlertSettings, result: CheckResult, now: number): Step {
  if (result.type === "no_data" && cfg.onNoData === "ignore") return { state: s, notice: null };
  if (result.type !== "checked") {
    // a failed fire, or no data with onNoData "error"
    const failures = s.failures + 1;
    if (failures >= ERROR_AFTER_FAILED_FIRES && s.state !== "error") {
      return { state: { ...s, state: "error", streak: 0, failures, notifiedTrigger: false, lastNoticeAt: now }, notice: "alert.error" };
    }
    return { state: { ...s, failures }, notice: null };
  }

  const from = s.state;
  let next: AlertState = { ...s, failures: 0 };
  // in `error` the first success makes the state `ok` and counts as the first check of `ok`
  if (from === "error") next = { ...next, state: "ok", streak: 0 };
  if (next.state === "ok") {
    const streak = result.met ? next.streak + 1 : 0;
    if (streak < cfg.forChecks) {
      // leaving `error` for `ok` always queues the recovery
      return from === "error"
        ? { state: { ...next, streak, lastNoticeAt: now }, notice: "alert.recovered" }
        : { state: { ...next, streak }, notice: null };
    }
    const cooling = s.lastTriggerAt !== null && now - s.lastTriggerAt < cfg.cooldownMinutes * MINUTE;
    next = { ...next, state: "triggered", streak: 0, notifiedTrigger: !cooling };
    if (cooling) return { state: next, notice: null, suppressed: "cooldown" };
    return { state: { ...next, lastTriggerAt: now, lastNoticeAt: now }, notice: "alert.triggered" };
  }

  // from `triggered`
  const streak = result.met ? 0 : next.streak + 1;
  if (streak >= cfg.forChecks) {
    const send = s.notifiedTrigger;
    return { state: { ...next, state: "ok", streak: 0, notifiedTrigger: false, lastNoticeAt: send ? now : s.lastNoticeAt }, notice: send ? "alert.recovered" : null };
  }
  next = { ...next, streak };
  const remind = cfg.renotifyMinutes > 0 && s.lastNoticeAt !== null && now - s.lastNoticeAt >= cfg.renotifyMinutes * MINUTE;
  return remind ? { state: { ...next, lastNoticeAt: now }, notice: "alert.still_triggered" } : { state: next, notice: null };
}
