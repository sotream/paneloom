import type pg from "pg";

/** What a session row says about its actor: the id and the kind (`user`, `static` or `token`). */
export type SessionRow = { personId: string; actorKind: string };

/** The server side of a cookie session (`oidc-login`): the cookie counts only while its row exists. Every time comparison runs in SQL against the store's `now()`. */
export interface SessionStore {
  /** Removes expired rows, then writes the row of a new session that lives `ttlSeconds` from now. */
  insert(sid: string, personId: string, ttlSeconds: number, actorKind?: string): Promise<void>;
  /** Whether the row exists and has not expired. A store error is thrown, never answered as false. */
  exists(sid: string): Promise<boolean>;
  /** The live row, or undefined. A store error is thrown. */
  get(sid: string): Promise<SessionRow | undefined>;
  delete(sid: string): Promise<void>;
}

export const pgSessionStore = (pool: pg.Pool): SessionStore => ({
  async insert(sid, personId, ttlSeconds, actorKind = "user") {
    await pool.query("DELETE FROM sessions WHERE expires_at <= now()");
    await pool.query("INSERT INTO sessions (sid, person_id, actor_kind, expires_at) VALUES ($1, $2, $3, now() + ($4::float8 * interval '1 second'))", [sid, personId, actorKind, ttlSeconds]);
  },
  async exists(sid) {
    return ((await pool.query("SELECT 1 FROM sessions WHERE sid = $1 AND expires_at > now()", [sid])).rowCount ?? 0) > 0;
  },
  async get(sid) {
    const r = (await pool.query<{ person_id: string; actor_kind: string }>("SELECT person_id, actor_kind FROM sessions WHERE sid = $1 AND expires_at > now()", [sid])).rows[0];
    return r ? { personId: r.person_id, actorKind: r.actor_kind } : undefined;
  },
  async delete(sid) {
    await pool.query("DELETE FROM sessions WHERE sid = $1", [sid]);
  },
});
