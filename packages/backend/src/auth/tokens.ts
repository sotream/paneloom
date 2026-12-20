import { randomBytes } from "node:crypto";
import type pg from "pg";
import type { Actor, Role } from "./roles.js";
import { sha256hex } from "./seal.js";

export const TOKEN_PREFIX = "pnl_";

/** A new token (the only time the plaintext exists) and the hash that is stored. */
export function newApiToken(): { token: string; hash: string } {
  const token = `${TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { token, hash: sha256hex(token) };
}

type TokenRow = { id: string; name: string; role: Role; expires_at: Date | null; revoked_at: Date | null; last_used_at: Date | null };

async function actorWhere(pool: pg.Pool, where: string, param: string, now: () => number): Promise<Actor | undefined> {
  const { rows } = await pool.query<TokenRow>(`SELECT id, name, role, expires_at, revoked_at, last_used_at FROM api_tokens WHERE ${where}`, [param]);
  const r = rows[0];
  if (!r || r.revoked_at !== null || (r.expires_at !== null && r.expires_at.getTime() <= now())) return undefined;
  // at most once a minute; a failed write never fails the request
  if (r.last_used_at === null || now() - r.last_used_at.getTime() >= 60_000) {
    void pool.query("UPDATE api_tokens SET last_used_at = $2 WHERE id = $1", [r.id, new Date(now())]).catch(() => undefined);
  }
  return { id: r.id, kind: "token", role: r.role, label: r.name, expiresAt: r.expires_at };
}

/** The actor of a bearer API token, or undefined when it is unknown, expired or revoked. */
export const findTokenActor = (pool: pg.Pool, token: string, now: () => number = Date.now): Promise<Actor | undefined> => actorWhere(pool, "token_hash = $1", sha256hex(token), now);

/** The same actor read by the token's id (a token session), with the same rules. The role is the live one. */
export const findTokenActorById = (pool: pg.Pool, id: string, now: () => number = Date.now): Promise<Actor | undefined> => actorWhere(pool, "id = $1", id, now);
