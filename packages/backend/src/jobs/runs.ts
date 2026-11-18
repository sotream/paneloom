/** The runs kept per job (spec jobs-api): the writer of a new run deletes the older ones, and their deliveries with them (`ON DELETE CASCADE`). */
export const RUNS_KEPT = 100;

type Db = { query: (text: string, values: unknown[]) => Promise<unknown> };

export const pruneRuns = (db: Db, jobId: string): Promise<unknown> =>
  db.query(
    `DELETE FROM job_runs WHERE job_id = $1 AND id NOT IN (SELECT id FROM job_runs WHERE job_id = $1 ORDER BY scheduled_for DESC, started_at DESC LIMIT $2)`,
    [jobId, RUNS_KEPT],
  );
