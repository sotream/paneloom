/** The state of an alert or a report. A report uses `ok`, `error` and `paused` only. */
export type JobStateKind = "ok" | "triggered" | "error" | "paused";

export const JOB_STATE_WORDS: Record<JobStateKind, string> = { ok: "OK", triggered: "Triggered", error: "Error", paused: "Paused" };

export type JobStateProps = { state: JobStateKind };

/** A 20 px chip: a 6 px dot (decoration, `aria-hidden`) and the word, which is always shown, so the state is never carried by colour alone. */
export function JobState({ state }: JobStateProps) {
  return (
    <span className={`pl-job-state pl-job-state--${state} pl-t-label`} data-state={state}>
      <span className="pl-job-state__dot" aria-hidden="true" />
      {JOB_STATE_WORDS[state]}
    </span>
  );
}
