import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ApiDeps } from "../api/context.js";
import type { OidcConfig } from "../config.js";
import { addressKey, clientAddress } from "../limits/address.js";
import type { Log } from "../logger.js";
import { JwksKeys, verifyJwt, type Claims, type Keys } from "./jwt.js";
import { isRole, rank, type AccessRole, type Actor, type Role } from "./roles.js";
import type { SessionStore } from "./sessions.js";
import { cookie, deriveKey, hmac, parseCookies, sameText, seal, sha256hex, unseal } from "./seal.js";

/**
 * The cookie names of a mode: under https the session cookie is `__Host-` (Secure, Path=/, no Domain, so a sibling or an http page cannot plant it) and the login cookie
 * `__Secure-` (it has Path=/auth, which `__Host-` forbids); under http the plain names, since the service sets no Secure flag there.
 */
export function cookieNames(publicUrl: string): { session: string; login: string } {
  return publicUrl.startsWith("https:") ? { session: "__Host-paneloom_session", login: "__Secure-paneloom_login" } : { session: "paneloom_session", login: "paneloom_login" };
}
const LOGIN_TTL_S = 600;
const ISSUER_TIMEOUT_MS = 10_000;
const MAX_ISSUER_BODY = 1 << 20;
/** The sealed session cookie (whole header value) stays under this size; the ID token is left out when it would not. */
export const MAX_SESSION_COOKIE = 3500;

export interface Endpoints {
  authorization: string;
  token: string;
  jwks: string;
  /** The optional `end_session_endpoint` (RP-initiated logout); absent when the provider has none or an unusable one. */
  endSession?: string;
}

type Session = { uid: string; label: string; role: AccessRole; groups?: string[]; exp: number; sid: string; idt?: string };
type Login = { state: string; nonce: string; verifier: string; exp: number };

const loopback = (h: string): boolean => h === "localhost" || h === "127.0.0.1" || h === "[::1]";
const endpointOk = (v: unknown): v is string => {
  if (typeof v !== "string") return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || (u.protocol === "http:" && loopback(u.hostname));
  } catch {
    return false;
  }
};

/** A request to the issuer: no redirects, a time limit, a size limit. The text is never logged. */
async function issuerRequest(fetchFn: typeof fetch, url: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetchFn(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(ISSUER_TIMEOUT_MS) });
  if (res.status < 200 || res.status > 299) throw new Error(`the issuer answered ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_ISSUER_BODY) throw new Error("the issuer answer is too large");
  return JSON.parse(text);
}

/** The public label rule: cut at the first `@` (or the fullwidth one), no control characters, 80 characters at most. Also applied to a label read back from a session sealed before the rule. */
export const cutLabel = (v: string): string =>
  // eslint-disable-next-line no-control-regex
  ((v.split(/[@\uFF20]/)[0] as string).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 80)) || "user";

/** Whether `Origin` is the app's own: `PUBLIC_URL`'s origin, or when that is unset the origin whose host is the `Host` header (token mode, loopback names only). Absent is the caller's business. */
export function originOk(req: FastifyRequest, origin: string, publicUrl: string | undefined): boolean {
  if (publicUrl !== undefined) return origin === publicUrl;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

/** The CSRF rule for a cookie session that changes state: the `x-paneloom-csrf` header equals the session's value, and `Origin` is absent or the app's own. The one implementation, shared by the API and by sign-out. */
export function csrfMatches(req: FastifyRequest, csrf: string, publicUrl: string | undefined): boolean {
  const sent = req.headers["x-paneloom-csrf"];
  if (typeof sent !== "string" || !sameText(sent, csrf)) return false;
  const origin = req.headers.origin;
  return origin === undefined || originOk(req, origin, publicUrl);
}

/** What sign-out needs of a cookie session of either mode. */
export interface CookieSessions {
  cookies: { session: string };
  secure: boolean;
  publicUrl: string | undefined;
  store: SessionStore;
  sidOf(value: string): string | undefined;
  actorOfSession(value: string): Promise<Actor | undefined>;
}

/**
 * `POST /auth/logout` for both modes: a valid cookie, the CSRF value and an acceptable `Origin`, else `403`. The row goes first; a failed delete is thrown (5xx)
 * and the cookie is kept, so the person can retry. `end` may turn the answer into an RP-initiated sign-out address (`oidc` mode).
 */
export async function signOut(rt: CookieSessions, req: FastifyRequest, reply: FastifyReply, end?: (session: string) => Promise<string | undefined>): Promise<FastifyReply> {
  const session = parseCookies(req.headers.cookie).get(rt.cookies.session);
  const sid = session === undefined ? undefined : rt.sidOf(session);
  const csrf = session === undefined ? undefined : (await rt.actorOfSession(session))?.session?.csrf;
  if (csrf === undefined || !csrfMatches(req, csrf, rt.publicUrl)) return reply.code(403).send({ error: "csrf" });
  await rt.store.delete(sid as string);
  reply.header("set-cookie", cookie(rt.cookies.session, "", { maxAge: 0, path: "/", secure: rt.secure }));
  const address = end ? await end(session as string) : undefined;
  return address === undefined ? reply.redirect("/", 302) : reply.code(200).send({ endSession: address });
}

export class OidcRuntime {
  readonly keys: Keys;
  private readonly sessionKey: Buffer;
  private readonly csrfKey: Buffer;

  constructor(
    readonly config: OidcConfig,
    readonly endpoints: Endpoints,
    secretKey: Buffer,
    private readonly store: SessionStore,
    private readonly fetchFn: typeof fetch,
    private readonly now: () => number = Date.now,
  ) {
    this.keys = new JwksKeys(() => issuerRequest(fetchFn, endpoints.jwks) as Promise<{ keys?: unknown }>, now);
    this.sessionKey = deriveKey(secretKey, "session");
    this.csrfKey = deriveKey(secretKey, "csrf");
  }

  /** Fetches the discovery document; throws when it is unusable (the start then fails). */
  static async discover(config: OidcConfig, secretKey: Buffer, store: SessionStore, fetchFn: typeof fetch = fetch): Promise<OidcRuntime> {
    const doc = (await issuerRequest(fetchFn, `${config.issuer.replace(/\/$/, "")}/.well-known/openid-configuration`)) as Record<string, unknown>;
    if (doc["issuer"] !== config.issuer) throw new Error("the issuer in the discovery document is not OIDC_ISSUER");
    const [authorization, token, jwks] = [doc["authorization_endpoint"], doc["token_endpoint"], doc["jwks_uri"]];
    if (!endpointOk(authorization) || !endpointOk(token) || !endpointOk(jwks)) throw new Error("the discovery document lacks a usable authorization, token or jwks endpoint");
    const end = doc["end_session_endpoint"];
    return new OidcRuntime(config, { authorization, token, jwks, ...(endpointOk(end) ? { endSession: end } : {}) }, secretKey, store, fetchFn);
  }

  private secure = (): boolean => this.config.publicUrl.startsWith("https:");
  /** The names of the session and login cookies of this mode; the only ones read or cleared. */
  get cookies(): { session: string; login: string } {
    return cookieNames(this.config.publicUrl);
  }
  private nowS = (): number => Math.floor(this.now() / 1000);
  /** The `Set-Cookie` that clears the session cookie of this mode. */
  clearSession = (): string => cookie(this.cookies.session, "", { maxAge: 0, path: "/", secure: this.secure() });

  /** The highest role the claims map to, else the default (`none` unless `OIDC_DEFAULT_ROLE` says otherwise). */
  roleOf(claims: Claims): AccessRole {
    const raw = claims[this.config.roleClaim];
    const groups = typeof raw === "string" ? [raw] : Array.isArray(raw) ? raw.filter((g): g is string => typeof g === "string") : [];
    let best: Role | undefined;
    for (const [role, group] of this.config.roleMap) if (groups.includes(group) && (best === undefined || rank(role) > rank(best))) best = role;
    return best ?? this.config.defaultRole;
  }

  /** The display name: never a full email address. */
  labelOf(claims: Claims): string {
    const pick = (k: string): string | undefined => (typeof claims[k] === "string" && claims[k] !== "" ? (claims[k] as string) : undefined);
    return cutLabel(pick("name") ?? pick("preferred_username") ?? pick("email") ?? "user");
  }

  /** The groups of the claim: strings that are not blank, sorted, deduplicated. Groups over 100 characters are skipped BEFORE the prefix is taken (they do not end it); then a true prefix of the rest is kept: at most 32 and at most 2 400 bytes of JSON, the first group that does not fit ends the list. `log` gets one warning with the counts when some are dropped. */
  groupsOf(claims: Claims, log?: Log): string[] {
    const raw = claims[this.config.groupClaim];
    const all = (typeof raw === "string" ? [raw] : Array.isArray(raw) ? raw : []).filter((g): g is string => typeof g === "string" && g.trim() !== "");
    const sorted = [...new Set(all)].sort();
    const kept: string[] = [];
    for (const g of sorted.filter((g) => g.length <= 100)) {
      if (kept.length >= 32 || Buffer.byteLength(JSON.stringify([...kept, g])) > 2400) break;
      kept.push(g);
    }
    if (kept.length < sorted.length) log?.warn({ kept: kept.length, dropped: sorted.length - kept.length }, "groups of the sign-in were capped");
    return kept;
  }

  userId(claims: Claims): string {
    return `u_${sha256hex(`${this.config.issuer}\n${String(claims["sub"])}`).slice(0, 32)}`;
  }

  /** The actor of a bearer JWT from this issuer, or undefined. */
  async actorOfJwt(token: string): Promise<Actor | undefined> {
    const claims = await verifyJwt(token, this.keys, { issuer: this.config.issuer, audience: this.config.clientId, now: this.nowS() });
    if (!claims) return undefined;
    // the verifier requires a numeric `exp`; a token minted with this JWT cannot outlive it (a cookie session is deliberately uncapped)
    return { id: this.userId(claims), kind: "user", role: this.roleOf(claims), label: this.labelOf(claims), groups: this.groupsOf(claims), expiresAt: new Date((claims["exp"] as number) * 1000) };
  }

  /** The actor of the session cookie, or undefined when it is missing, altered, expired or has no live row in the store. A store error is thrown (not a sign-out). */
  async actorOfSession(value: string): Promise<Actor | undefined> {
    const s = unseal<Session>(this.sessionKey, "session", value);
    if (!s || typeof s.exp !== "number" || s.exp <= this.nowS() || !(isRole(s.role) || s.role === "none") || typeof s.sid !== "string") return undefined;
    if (!(await this.store.exists(s.sid))) return undefined;
    return { id: s.uid, kind: "user", role: s.role, label: cutLabel(typeof s.label === "string" ? s.label : ""), groups: Array.isArray(s.groups) ? s.groups.filter((g) => typeof g === "string") : [], session: { csrf: hmac(this.csrfKey, s.sid) } };
  }

  /** Writes the session row, then returns the cookie. `idToken` is the one issuer token a session may hold (sign-out at the provider): sealed with the rest, and left out when the cookie would pass `MAX_SESSION_COOKIE`. */
  async sessionCookie(claims: Claims, role: AccessRole, log?: Log, idToken?: string, groups: string[] = this.groupsOf(claims, log)): Promise<string> {
    const s: Session = { uid: this.userId(claims), label: this.labelOf(claims), role, groups, exp: this.nowS() + this.config.sessionTtl, sid: randomBytes(16).toString("base64url") };
    await this.store.insert(s.sid, s.uid, this.config.sessionTtl);
    const make = (x: Session) => cookie(this.cookies.session, seal(this.sessionKey, "session", x), { maxAge: this.config.sessionTtl, path: "/", secure: this.secure() });
    if (idToken !== undefined) {
      const withToken = make({ ...s, idt: idToken });
      if (withToken.length <= MAX_SESSION_COOKIE) return withToken;
      log?.warn("the ID token was left out of the session: the cookie would be too large");
    }
    return make(s);
  }

  /** Where sign-out goes at the provider: the endpoint with `client_id`, `post_logout_redirect_uri` and, when the session holds the ID token, `id_token_hint`. Undefined when the provider has no endpoint. */
  endSessionUrl(sessionValue: string): string | undefined {
    if (this.endpoints.endSession === undefined) return undefined;
    const idt = unseal<Session>(this.sessionKey, "session", sessionValue)?.idt;
    const url = new URL(this.endpoints.endSession);
    if (typeof idt === "string" && idt !== "") url.searchParams.set("id_token_hint", idt);
    url.searchParams.set("client_id", this.config.clientId);
    url.searchParams.set("post_logout_redirect_uri", `${this.config.publicUrl}/`);
    return url.toString();
  }

  /** Routes of the sign-in flow. They exist only in `oidc` mode. */
  register(app: FastifyInstance, log: Log, onSignIn?: (id: string, label: string, role: AccessRole, groups: string[]) => Promise<void>, rpLogout: () => Promise<boolean> = async () => false, guard?: Pick<ApiDeps, "limits" | "metrics">): void {
    const cfg = this.config;
    const loginCleared = () => cookie(this.cookies.login, "", { maxAge: 0, path: "/auth", secure: this.secure() });
    // every refusal of the callback: no body, no input echoed, the sign-in screen shows the notice
    const refuse = (reply: FastifyReply) => reply.code(302).header("location", "/?notice=oidc_failed").send();

    app.get("/auth/login", async (_req, reply) => {
      const login: Login = { state: randomBytes(16).toString("base64url"), nonce: randomBytes(16).toString("base64url"), verifier: randomBytes(32).toString("base64url"), exp: this.nowS() + LOGIN_TTL_S };
      const url = new URL(this.endpoints.authorization);
      for (const [k, v] of Object.entries({
        response_type: "code", client_id: cfg.clientId, redirect_uri: `${cfg.publicUrl}/auth/callback`, scope: cfg.scopes,
        state: login.state, nonce: login.nonce, code_challenge: createHash("sha256").update(login.verifier).digest("base64url"), code_challenge_method: "S256",
      })) url.searchParams.set(k, v);
      return reply
        .header("set-cookie", cookie(this.cookies.login, seal(this.sessionKey, "login", login), { maxAge: LOGIN_TTL_S, path: "/auth", secure: this.secure() }))
        .redirect(url.toString(), 302);
    });

    app.get("/auth/callback", async (req, reply) => {
      // cleared first, so the login cookie is cleared on every path, also one that throws later
      reply.header("set-cookie", loginCleared());
      const q = req.query as Record<string, unknown>;
      const raw = parseCookies(req.headers.cookie).get(this.cookies.login);
      const login = raw ? unseal<Login>(this.sessionKey, "login", raw) : undefined;
      if (!login || login.exp <= this.nowS() || q["error"] !== undefined || typeof q["state"] !== "string" || q["state"] !== login.state || typeof q["code"] !== "string" || q["code"] === "")
        return refuse(reply);
      // a place is taken before the provider is called, so a burst cannot pass, and given back after a sign-in
      const failures = guard?.limits.callbackFailures;
      const forwarded = req.headers["x-forwarded-for"];
      const address = addressKey(clientAddress(req.socket.remoteAddress ?? "", typeof forwarded === "string" ? forwarded : undefined, guard?.limits.trust));
      if (failures && !failures.take(address)) {
        guard?.metrics.rateLimited("auth_failures");
        log.warn({ limit: "auth_failures", actor: "unknown" }, "rate limited");
        return refuse(reply.header("retry-after", String(failures.retryAfter(address))));
      }
      let claims: Claims | undefined;
      let idToken: string | undefined;
      try {
        const body = new URLSearchParams({ grant_type: "authorization_code", code: q["code"], redirect_uri: `${cfg.publicUrl}/auth/callback`, client_id: cfg.clientId, code_verifier: login.verifier });
        if (cfg.clientSecret !== undefined) body.set("client_secret", cfg.clientSecret);
        const answer = (await issuerRequest(this.fetchFn, this.endpoints.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body })) as Record<string, unknown>;
        if (typeof answer["id_token"] === "string") {
          claims = await verifyJwt(answer["id_token"], this.keys, { issuer: cfg.issuer, audience: cfg.clientId, now: this.nowS() });
          idToken = answer["id_token"];
        }
      } catch {
        claims = undefined;
      }
      if (!claims || claims["nonce"] !== login.nonce) {
        log.warn("sign-in refused: the issuer's answer was not accepted");
        return refuse(reply);
      }
      const role = this.roleOf(claims);
      // a session with no role is kept on purpose: the app shows "No access" instead of a sign-in loop; the API answers 403 to everything
      if (role === "none") log.warn({ actor: this.userId(claims) }, "signed in with no role: no access");
      // the role and groups of the person are what job re-authorization reads: a failed write refuses the sign-in, and no session is made
      const groups = this.groupsOf(claims, log);
      try {
        await onSignIn?.(this.userId(claims), this.labelOf(claims), role, groups);
      } catch {
        log.warn("sign-in refused: the person could not be recorded");
        return refuse(reply);
      }
      // the ID token is kept only when the setting is on and the provider has an endpoint; a failed read of the setting means off
      const keep = this.endpoints.endSession !== undefined && (await rpLogout().catch(() => false));
      let set: string;
      try {
        set = await this.sessionCookie(claims, role, log, keep ? idToken : undefined, groups);
      } catch {
        // no row, no session: the sign-in fails like a failed token exchange
        log.warn("sign-in refused: the session could not be stored");
        return refuse(reply);
      }
      failures?.giveBack(address);
      return reply.header("set-cookie", set).redirect("/", 302);
    });

    // sign-out is POST only, behind the CSRF rule and a valid session: the clearing cookie is answered only to a real session
    app.post("/auth/logout", (req, reply) =>
      signOut(
        { cookies: this.cookies, secure: this.secure(), publicUrl: cfg.publicUrl, store: this.store, sidOf: (v) => unseal<Session>(this.sessionKey, "session", v)?.sid, actorOfSession: (v) => this.actorOfSession(v) },
        req, reply,
        // read at sign-out time; a failed read means off
        async (session) => ((await rpLogout().catch(() => false)) ? this.endSessionUrl(session) : undefined),
      ));
  }
}
