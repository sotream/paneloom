import pg from "pg";
import { afterAll, beforeAll } from "vitest";

/*
 * Every integration file resets the one test database (DROP SCHEMA public, DROP DATABASE pa_src, shared roles), so two files running at the same
 * time (vitest with file parallelism, or two vitest processes on one Postgres) wipe each other: createFixtures fails on existing roles, or a running
 * service loses its tables and the page never reaches what the test awaits. A session-level advisory lock held for the life of a file queues them.
 */
const LOCK = 7_240_001;
let held: pg.Client | undefined;

beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  held = new pg.Client({ connectionString: url });
  await held.connect();
  await held.query("SELECT pg_advisory_lock($1)", [LOCK]); // waits for the file that holds it
}, 3_600_000);

afterAll(async () => {
  await held?.end(); // closing the session releases the lock
  held = undefined;
});
