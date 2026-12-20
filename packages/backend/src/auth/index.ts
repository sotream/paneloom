import type { FastifyRequest } from "fastify";
import type pg from "pg";
import { sameSecret } from "../crypto.js";
import { csrfMatches, OidcRuntime } from "./oidc.js";
import type { TokenSessions } from "./token-session.js";
import { STATIC_ACTOR, type Actor } from "./roles.js";
import { touchPerson } from "./people.js";
import { parseCookies } from "./seal.js";
import { findTokenActor, TOKEN_PREFIX } from "./tokens.js";

export interface Auth {
  mode: "token" | "oidc";
  /** Empty when there is none. */
  staticToken: string;
  oidc: OidcRuntime | undefined;
  /** Cookie sessions of `token` mode; unset in `oidc` mode. */
  tokens?: TokenSessions | undefined;
  pool: pg.Pool;
  /** `PUBLIC_URL` of `token` mode (the origin of `Origin` checks); unset: the `Host` header decides. */
  publicUrl?: string | undefined;
}

const BEARER = /^bearer ([^\s]+)$/i;

/**
 * The actor of a request, or undefined. One kind of credential decides: a session cookie when there is one,
 * else the bearer value (static token, API token or, in `oidc` mode, a JWT of the issuer). A credential that
 * fails is not retried as another kind.
 */
export async function authenticate(req: FastifyRequest, auth: Auth): Promise<Actor | undefined> {
  const sessions = auth.oidc ?? auth.tokens;
  if (sessions) {
    const session = parseCookies(req.headers.cookie).get(sessions.cookies.session);
    if (session !== undefined) return sessions.actorOfSession(session);
  }
  const header = req.headers.authorization;
  const m = typeof header === "string" ? BEARER.exec(header) : null;
  if (!m) return undefined;
  const value = m[1]!;
  if (auth.staticToken !== "" && sameSecret(value, auth.staticToken)) return STATIC_ACTOR;
  if (value.startsWith(TOKEN_PREFIX)) return findTokenActor(auth.pool, value);
  if (auth.oidc && value.split(".").length === 3) {
    const who = await auth.oidc.actorOfJwt(value);
    if (who) await touchPerson(auth.pool, who.id, who.label, who.role, who.groups);
    return who;
  }
  return undefined;
}

/** Whether the request carries a credential at all (an `Authorization` header, or a session cookie), valid or not. */
export function presentsCredential(req: FastifyRequest, auth: Auth): boolean {
  const header = req.headers.authorization;
  if (typeof header === "string" && header.trim() !== "") return true;
  const sessions = auth.oidc ?? auth.tokens;
  return sessions !== undefined && parseCookies(req.headers.cookie).get(sessions.cookies.session) !== undefined;
}

/** The `Set-Cookie` that clears a session cookie the request carried and the server no longer accepts; undefined when it carried none. */
export function deadSessionCookie(req: FastifyRequest, auth: Auth): string | undefined {
  const sessions = auth.oidc ?? auth.tokens;
  return sessions && parseCookies(req.headers.cookie).has(sessions.cookies.session) ? sessions.clearSession() : undefined;
}

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** A cookie session that changes state must send its CSRF value and, if the browser says, come from the app's origin. */
export function csrfOk(req: FastifyRequest, actor: Actor, auth: Auth): boolean {
  if (!actor.session || !UNSAFE.has(req.method)) return true;
  return csrfMatches(req, actor.session.csrf, auth.oidc ? auth.oidc.config.publicUrl : auth.publicUrl);
}
