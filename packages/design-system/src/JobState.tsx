import { CircleAlertIcon, TriangleAlertIcon } from "./icons.js";

/** The state of an alert or a report. A report uses `ok`, `error` and `paused` only. */
export type JobStateKind = "ok" | "triggered" | "error" | "paused";

export const JOB_STATE_WORDS: Record<JobStateKind, string> = { ok: "OK", triggered: "Triggered", error: "Error", paused: "Paused" };

export type JobStateProps = { state: JobStateKind };

/** A 20 px chip: a mark (`aria-hidden`) and the word, which is always shown, so the state is never carried by colour alone. The mark is a 6 px dot for `ok` and `paused`, a 12 px `triangle-alert` for `triggered` and a 12 px `circle-alert` for `error`. */
export function JobState({ state }: JobStateProps) {
  return (
    <span className={`pl-job-state pl-job-state--${state} pl-t-label`} data-state={state}>
      {state === "triggered" ? <TriangleAlertIcon size={12} /> : state === "error" ? <CircleAlertIcon size={12} /> : <span className="pl-job-state__dot" aria-hidden="true" />}
      {JOB_STATE_WORDS[state]}
    </span>
  );
}
