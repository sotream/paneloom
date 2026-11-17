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

/** The actor of a bearer API token, or undefined when it is unknown, expired or revoked. */
export async function findTokenActor(pool: pg.Pool, token: string, now: () => number = Date.now): Promise<Actor | undefined> {
  const { rows } = await pool.query<{ id: string; name: string; role: Role; expires_at: Date | null; revoked_at: Date | null; last_used_at: Date | null }>(
    "SELECT id, name, role, expires_at, revoked_at, last_used_at FROM api_tokens WHERE token_hash = $1",
    [sha256hex(token)],
  );
  const r = rows[0];
  if (!r || r.revoked_at !== null || (r.expires_at !== null && r.expires_at.getTime() <= now())) return undefined;
  // at most once a minute; a failed write never fails the request
  if (r.last_used_at === null || now() - r.last_used_at.getTime() >= 60_000) {
    void pool.query("UPDATE api_tokens SET last_used_at = $2 WHERE id = $1", [r.id, new Date(now())]).catch(() => undefined);
  }
  return { id: r.id, kind: "token", role: r.role, label: r.name, expiresAt: r.expires_at };
}
