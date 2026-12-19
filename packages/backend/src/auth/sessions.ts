import type pg from "pg";

/** The server side of a cookie session (`oidc-login`): the cookie counts only while its row exists. Every time comparison runs in SQL against the store's `now()`. */
export interface SessionStore {
  /** Removes expired rows, then writes the row of a new session that lives `ttlSeconds` from now. */
  insert(sid: string, personId: string, ttlSeconds: number): Promise<void>;
  /** Whether the row exists and has not expired. A store error is thrown, never answered as false. */
  exists(sid: string): Promise<boolean>;
  delete(sid: string): Promise<void>;
}

export const pgSessionStore = (pool: pg.Pool): SessionStore => ({
  async insert(sid, personId, ttlSeconds) {
    await pool.query("DELETE FROM sessions WHERE expires_at <= now()");
    await pool.query("INSERT INTO sessions (sid, person_id, expires_at) VALUES ($1, $2, now() + ($3::float8 * interval '1 second'))", [sid, personId, ttlSeconds]);
  },
  async exists(sid) {
    return ((await pool.query("SELECT 1 FROM sessions WHERE sid = $1 AND expires_at > now()", [sid])).rowCount ?? 0) > 0;
  },
  async delete(sid) {
    await pool.query("DELETE FROM sessions WHERE sid = $1", [sid]);
  },
});
