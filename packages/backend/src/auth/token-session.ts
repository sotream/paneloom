import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { ApiDeps } from "../api/context.js";
import { sameSecret } from "../crypto.js";
import { addressKey, clientAddress } from "../limits/address.js";
import { cookieNames, originOk, signOut } from "./oidc.js";
import type { Actor } from "./roles.js";
import { STATIC_ACTOR } from "./roles.js";
import { cookie, deriveKey, hmac, seal, unseal } from "./seal.js";
import type { SessionStore } from "./sessions.js";
import { findTokenActor, findTokenActorById, TOKEN_PREFIX } from "./tokens.js";

type Kind = "static" | "token";
/** The sealed cookie of a token session: no token, only the session id, its kind, its end, and for `static` a fingerprint of `AUTH_TOKEN`. */
type TokenCookie = { sid: string; kind: Kind; exp: number; sf?: string };

/** Sessions of `token` mode (`token-session`): the same sealed cookie, `sessions` row and CSRF value as `oidc` mode, for `AUTH_TOKEN` and API tokens. */
export class TokenSessions {
  private readonly sessionKey: Buffer;
  private readonly csrfKey: Buffer;
  private readonly fingerprintKey: Buffer;

  constructor(
    private readonly o: { publicUrl: string | undefined; sessionTtl: number; staticToken: string },
    secretKey: Buffer,
    private readonly store: SessionStore,
    private readonly pool: pg.Pool,
    private readonly now: () => number = Date.now,
  ) {
    this.sessionKey = deriveKey(secretKey, "session");
    this.csrfKey = deriveKey(secretKey, "csrf");
    this.fingerprintKey = deriveKey(secretKey, "static-fingerprint");
  }

  private secure = (): boolean => this.o.publicUrl?.startsWith("https:") === true;
  get cookies(): { session: string } {
    return { session: cookieNames(this.o.publicUrl ?? "").session };
  }
  /** The `Set-Cookie` that clears the session cookie of this mode. */
  clearSession = (): string => cookie(this.cookies.session, "", { maxAge: 0, path: "/", secure: this.secure() });
  private nowS = (): number => Math.floor(this.now() / 1000);
  private fingerprint = (): string => hmac(this.fingerprintKey, this.o.staticToken);

  /** Checks a typed token like a bearer does and, when good, writes the row and returns the cookie; undefined for any other token. */
  async signIn(token: string): Promise<string | undefined> {
    let kind: Kind;
    let actor: Actor | undefined;
    if (this.o.staticToken !== "" && sameSecret(token, this.o.staticToken)) [kind, actor] = ["static", STATIC_ACTOR];
    else if (token.startsWith(TOKEN_PREFIX)) [kind, actor] = ["token", await findTokenActor(this.pool, token, this.now)];
    else return undefined;
    if (!actor) return undefined;
    // never past the token's own expiry
    const ttl = actor.expiresAt ? Math.min(this.o.sessionTtl, Math.floor((actor.expiresAt.getTime() - this.now()) / 1000)) : this.o.sessionTtl;
    if (ttl <= 0) return undefined;
    const sid = randomBytes(16).toString("base64url");
    await this.store.insert(sid, actor.id, ttl, kind);
    const c: TokenCookie = { sid, kind, exp: this.nowS() + ttl, ...(kind === "static" ? { sf: this.fingerprint() } : {}) };
    return cookie(this.cookies.session, seal(this.sessionKey, "session", c), { maxAge: ttl, path: "/", secure: this.secure() });
  }

  private sidOf = (value: string): string | undefined => {
    const c = unseal<TokenCookie>(this.sessionKey, "session", value);
    return c && typeof c.sid === "string" ? c.sid : undefined;
  };

  /** The actor of the session cookie, as the same token would be as a bearer, or undefined (missing, altered, expired, no live row, a row of another kind, a token that is gone, a changed `AUTH_TOKEN`). A dead token or fingerprint deletes the row. A store error is thrown. */
  async actorOfSession(value: string): Promise<Actor | undefined> {
    const c = unseal<TokenCookie>(this.sessionKey, "session", value);
    if (!c || typeof c.sid !== "string" || typeof c.exp !== "number" || c.exp <= this.nowS() || (c.kind !== "static" && c.kind !== "token")) return undefined;
    const row = await this.store.get(c.sid);
    if (!row || row.actorKind !== c.kind) return undefined;
    let actor: Actor | undefined;
    if (c.kind === "static") {
      if (this.o.staticToken !== "" && typeof c.sf === "string" && sameSecret(c.sf, this.fingerprint())) actor = STATIC_ACTOR;
    } else actor = await findTokenActorById(this.pool, row.personId, this.now);
    if (!actor) {
      await this.store.delete(c.sid);
      return undefined;
    }
    return { ...actor, session: { csrf: hmac(this.csrfKey, c.sid) } };
  }

  register(app: FastifyInstance, deps: ApiDeps): void {
    const { limits, metrics, log } = deps;
    // 1 KB at most; form and text bodies have no parser (415)
    app.post("/auth/token-login", { bodyLimit: 1024 }, async (req, reply) => {
      const origin = req.headers.origin;
      if (origin !== undefined && !originOk(req, origin, this.o.publicUrl)) return reply.code(403).send({ error: "csrf" });
      const failures = limits.authFailures;
      const address = addressKey(clientAddress(req.socket.remoteAddress ?? "", typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"] : undefined, limits.trust));
      if (failures && failures.count(address) >= failures.limit) {
        metrics.rateLimited("auth_failures");
        log.warn({ limit: "auth_failures", actor: "unknown" }, "rate limited");
        return reply.code(429).header("retry-after", String(failures.retryAfter(address))).send({ error: "rate_limited" });
      }
      const body = req.body as { token?: unknown } | null;
      const set = typeof body?.token === "string" ? await this.signIn(body.token) : undefined;
      if (set === undefined) {
        failures?.add(address);
        return reply.code(401).send({ error: "unauthorized" });
      }
      return reply.code(204).header("set-cookie", set).send();
    });
    app.post("/auth/logout", (req, reply) => signOut({ cookies: this.cookies, secure: this.secure(), publicUrl: this.o.publicUrl, store: this.store, sidOf: this.sidOf, actorOfSession: (v) => this.actorOfSession(v) }, req, reply));
  }
}
