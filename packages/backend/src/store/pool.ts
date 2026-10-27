import pg from "pg";

export const APPLICATION_NAME = "paneloom";
export const READY_TIMEOUT_MS = 2000;

/** Pool for request-time queries: every statement is cut off after the readiness limit. */
export function createPool(databaseUrl: string): pg.Pool {
  return new pg.Pool({
    connectionString: databaseUrl,
    application_name: APPLICATION_NAME,
    max: 5,
    connectionTimeoutMillis: READY_TIMEOUT_MS,
    statement_timeout: READY_TIMEOUT_MS,
  });
}

/** Single connection for migrations (no statement timeout: migrations may be slow). */
export function createMigrationClient(databaseUrl: string): pg.Client {
  return new pg.Client({
    connectionString: databaseUrl,
    application_name: APPLICATION_NAME,
    connectionTimeoutMillis: 10_000,
  });
}
