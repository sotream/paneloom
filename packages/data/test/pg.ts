import pg from "pg";
import { DATA_DB, adminUrl, OWNER_URL } from "./env.js";

export async function admin(db = DATA_DB): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: adminUrl(db) });
  await c.connect();
  return c;
}

export async function adminQuery<T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = [], db = DATA_DB): Promise<T[]> {
  const c = await admin(db);
  try {
    return (await c.query<T>(sql, params)).rows;
  } finally {
    await c.end();
  }
}

/** Holds an ACCESS EXCLUSIVE lock on fx.events (taken by the owner) until released. */
export async function lockEvents(): Promise<{ release(): Promise<void> }> {
  const c = new pg.Client({ connectionString: OWNER_URL() });
  await c.connect();
  await c.query("BEGIN");
  await c.query("LOCK TABLE fx.events IN ACCESS EXCLUSIVE MODE");
  return {
    async release() {
      await c.query("ROLLBACK").catch(() => undefined);
      await c.end().catch(() => undefined);
    },
  };
}

export async function sessions(application: string): Promise<{ state: string | null; query: string }[]> {
  return adminQuery("SELECT state, query FROM pg_stat_activity WHERE application_name = $1 AND datname = $2 AND pid <> pg_backend_pid()", [application, DATA_DB]);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function until(fn: () => Promise<boolean>, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(100);
  }
  return fn();
}
