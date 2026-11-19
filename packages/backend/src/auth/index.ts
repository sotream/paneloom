import type { FastifyRequest } from "fastify";
import type pg from "pg";
import { sameSecret } from "../crypto.js";
import { OidcRuntime, SESSION_COOKIE } from "./oidc.js";
import { STATIC_ACTOR, type Actor } from "./roles.js";
import { touchPerson } from "./people.js";
import { parseCookies, sameText } from "./seal.js";
import { findTokenActor, TOKEN_PREFIX } from "./tokens.js";

export interface Auth {
  mode: "token" | "oidc";
  /** Empty when there is none. */
  staticToken: string;
  oidc: OidcRuntime | undefined;
  pool: pg.Pool;
}

const BEARER = /^bearer ([^\s]+)$/i;

/**
 * The actor of a request, or undefined. One kind of credential decides: a session cookie when there is one,
 * else the bearer value (static token, API token or, in `oidc` mode, a JWT of the issuer). A credential that
 * fails is not retried as another kind.
 */
export async function authenticate(req: FastifyRequest, auth: Auth): Promise<Actor | undefined> {
  if (auth.oidc) {
    const session = parseCookies(req.headers.cookie).get(SESSION_COOKIE);
    if (session !== undefined) return auth.oidc.actorOfSession(session);
  }
  const header = req.headers.authorization;
  const m = typeof header === "string" ? BEARER.exec(header) : null;
  if (!m) return undefined;
  const value = m[1]!;
  if (auth.staticToken !== "" && sameSecret(value, auth.staticToken)) return STATIC_ACTOR;
  if (value.startsWith(TOKEN_PREFIX)) return findTokenActor(auth.pool, value);
  if (auth.oidc && value.split(".").length === 3) {
    const who = await auth.oidc.actorOfJwt(value);
    if (who) await touchPerson(auth.pool, who.id, who.label, who.role);
    return who;
  }
  return undefined;
}

/** Whether the request carries a credential at all (an `Authorization` header, or in `oidc` mode a session cookie), valid or not. */
export function presentsCredential(req: FastifyRequest, auth: Auth): boolean {
  const header = req.headers.authorization;
  if (typeof header === "string" && header.trim() !== "") return true;
  return auth.oidc !== undefined && parseCookies(req.headers.cookie).get(SESSION_COOKIE) !== undefined;
}

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** A cookie session that changes state must send its CSRF value and, if the browser says, come from the app's origin. */
export function csrfOk(req: FastifyRequest, actor: Actor, auth: Auth): boolean {
  if (!actor.session || !UNSAFE.has(req.method)) return true;
  const sent = req.headers["x-paneloom-csrf"];
  if (typeof sent !== "string" || !sameText(sent, actor.session.csrf)) return false;
  const origin = req.headers.origin;
  return origin === undefined || origin === auth.oidc?.config.publicUrl;
}
