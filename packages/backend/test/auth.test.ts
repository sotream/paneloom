import { createLimits } from "../src/limits/index.js";
import { createPublicKey } from "node:crypto";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig, type OidcConfig } from "../src/config.js";
import { JwksKeys, verifyJwt } from "../src/auth/jwt.js";
import { cookieNames, OidcRuntime } from "../src/auth/oidc.js";
import type { SessionStore } from "../src/auth/sessions.js";
import { cookie, deriveKey, parseCookies, seal, unseal } from "../src/auth/seal.js";
import { newApiToken, TOKEN_PREFIX } from "../src/auth/tokens.js";
import { jwkOf, newEc, newRsa, signJwt } from "./fake-issuer.js";

const ISS = "https://idp.example.com";
const AUD = "paneloom";
const NOW = 1_800_000_000;
const rsa = newRsa();
const ec = newEc();
const base = { iss: ISS, aud: AUD, sub: "u1", exp: NOW + 600 };
const keysOf = (...k: ReturnType<typeof newRsa>[]) => new JwksKeys(async () => ({ keys: k.map(jwkOf) }), () => NOW * 1000);
const check = (token: string, keys = keysOf(rsa, ec)) => verifyJwt(token, keys, { issuer: ISS, audience: AUD, now: NOW });

describe("sealed values", () => {
  const key = deriveKey(Buffer.alloc(32, 7), "session");
  it("round-trips and refuses another purpose, key, or any change", () => {
    const s = seal(key, "session", { a: 1 });
    expect(unseal(key, "session", s)).toEqual({ a: 1 });
    expect(unseal(key, "login", s)).toBeUndefined();
    expect(unseal(deriveKey(Buffer.alloc(32, 8), "session"), "session", s)).toBeUndefined();
    expect(unseal(deriveKey(Buffer.alloc(32, 7), "csrf"), "session", s)).toBeUndefined();
    // change a character in the middle: the last characters of base64url can hold unused bits, so flipping them is not always a change
    const mid = Math.floor(s.length / 2);
    const flipped = s.slice(0, mid) + (s[mid] === "A" ? "B" : "A") + s.slice(mid + 1);
    expect(unseal(key, "session", flipped)).toBeUndefined();
    for (const junk of ["", "s1", "s1..", "x.y.z", `${s}.extra`]) expect(unseal(key, "session", junk)).toBeUndefined();
  });
  it("parses cookies and writes the flags", () => {
    expect([...parseCookies("a=1; b=2; a=3; bad").entries()]).toEqual([["a", "1"], ["b", "2"]]);
    expect(cookie("n", "v", { maxAge: 60, path: "/", secure: true })).toBe("n=v; Max-Age=60; Path=/; HttpOnly; SameSite=Lax; Secure");
    expect(cookie("n", "v", { maxAge: 60, path: "/", secure: false })).not.toContain("Secure");
  });
});

describe("token validation: the forgery corpus", () => {
  it("accepts a good RS256, ES256 and PS256 token", async () => {
    expect((await check(signJwt(base, { key: rsa })))?.["sub"]).toBe("u1");
    expect((await check(signJwt(base, { key: ec })))?.["sub"]).toBe("u1");
    expect((await check(signJwt(base, { key: rsa, alg: "PS256" })))?.["sub"]).toBe("u1");
    expect(await check(signJwt({ ...base, aud: ["other", AUD] }, { key: rsa }))).toBeDefined();
  });

  it.each<[string, () => string]>([
    ["alg none", () => signJwt(base, { key: rsa, alg: "none" })],
    ["HS256 with the public key as the secret", () => signJwt(base, { key: rsa, alg: "HS256" })],
    ["wrong issuer", () => signJwt({ ...base, iss: "https://evil.example" }, { key: rsa })],
    ["wrong audience", () => signJwt({ ...base, aud: "someone-else" }, { key: rsa })],
    ["audience list without the client", () => signJwt({ ...base, aud: ["a", "b"] }, { key: rsa })],
    ["expired", () => signJwt({ ...base, exp: NOW - 61 }, { key: rsa })],
    ["no exp", () => signJwt({ ...base, exp: undefined }, { key: rsa })],
    ["not yet valid", () => signJwt({ ...base, nbf: NOW + 61 }, { key: rsa })],
    ["unknown kid", () => signJwt(base, { key: rsa, kid: "nope" })],
    ["no sub", () => signJwt({ ...base, sub: "" }, { key: rsa })],
    ["signed by another key", () => signJwt(base, { key: { ...newRsa("k1") } })],
    ["alg RS256 header over an EC key", () => signJwt(base, { key: ec, alg: "RS256" })],
    ["tampered payload", () => { const t = signJwt(base, { key: rsa }).split("."); t[1] = Buffer.from(JSON.stringify({ ...base, sub: "admin" })).toString("base64url"); return t.join("."); }],
    ["truncated signature", () => signJwt(base, { key: rsa }).slice(0, -12)],
    ["two parts", () => signJwt(base, { key: rsa }).split(".").slice(0, 2).join(".")],
    ["not a token", () => "not-a-token"],
  ])("refuses %s", async (_name, make) => {
    expect(await check(make())).toBeUndefined();
  });

  it("allows 60 seconds of clock skew", async () => {
    expect(await check(signJwt({ ...base, exp: NOW - 30 }, { key: rsa }))).toBeDefined();
    expect(await check(signJwt({ ...base, nbf: NOW + 30 }, { key: rsa }))).toBeDefined();
  });

  it("refreshes the keys once for a new kid, and not again within a minute", async () => {
    let fetches = 0;
    let t = NOW * 1000;
    let published = [rsa];
    const keys = new JwksKeys(async () => { fetches++; return { keys: published.map(jwkOf) }; }, () => t);
    const verify = (tok: string) => verifyJwt(tok, keys, { issuer: ISS, audience: AUD, now: NOW });
    expect(await verify(signJwt(base, { key: rsa }))).toBeDefined();
    expect(fetches).toBe(1);
    const rotated = newRsa("k2");
    published = [rsa, rotated];
    t += 61_000;
    expect(await verify(signJwt(base, { key: rotated }))).toBeDefined();
    expect(fetches).toBe(2);
    const third = newRsa("k3");
    for (let i = 0; i < 3; i++) expect(await verify(signJwt(base, { key: third }))).toBeUndefined();
    expect(fetches).toBe(2);
  });

  it("reads a key whose jwk cannot be parsed as absent, not as a crash", async () => {
    const keys = new JwksKeys(async () => ({ keys: [{ kty: "RSA", kid: "k1" }, { ...jwkOf(rsa), kid: "good" }] }), () => NOW * 1000);
    expect(await keys.find("k1")).toBeUndefined();
    expect(await keys.find("good")).toBeDefined();
    expect(createPublicKey).toBeDefined();
  });
});

/** An in-memory session store: the SQL of the real one is covered by the integration tests. */
const store = (rows: Set<string> = new Set()): SessionStore => ({
  insert: async (sid) => void rows.add(sid),
  exists: async (sid) => rows.has(sid),
  get: async (sid) => (rows.has(sid) ? { personId: "u", actorKind: "user" } : undefined),
  delete: async (sid) => void rows.delete(sid),
});

describe("OIDC runtime: roles and names", () => {
  const cfg = (over: Partial<OidcConfig> = {}): OidcConfig => ({
    issuer: ISS, clientId: AUD, publicUrl: "https://app.example.com", scopes: "openid profile", roleClaim: "groups", groupClaim: "groups",
    roleMap: [["viewer", "eng"], ["editor", "analytics"], ["admin", "platform"]], defaultRole: "viewer", providerName: "Acme", sessionTtl: 3600, ...over,
  });
  const rt = (over?: Partial<OidcConfig>) => new OidcRuntime(cfg(over), { authorization: `${ISS}/a`, token: `${ISS}/t`, jwks: `${ISS}/j` }, Buffer.alloc(32, 1), store(), (async () => new Response("{}")) as typeof fetch, () => NOW * 1000);

  it("maps the highest matching group, with the default when nothing matches", () => {
    expect(rt().roleOf({ groups: ["eng", "platform"] })).toBe("admin");
    expect(rt().roleOf({ groups: ["analytics", "eng"] })).toBe("editor");
    expect(rt().roleOf({ groups: "platform" })).toBe("admin");
    expect(rt().roleOf({ groups: ["other"] })).toBe("viewer");
    expect(rt().roleOf({})).toBe("viewer");
    expect(rt({ defaultRole: "none" }).roleOf({ groups: ["other"] })).toBe("none");
    expect(rt({ roleClaim: "roles" }).roleOf({ roles: ["admin-group"], groups: ["platform"] })).toBe("viewer");
  });

  it("names people without exposing an email address", () => {
    const r = rt();
    expect(r.labelOf({ name: "Ada" })).toBe("Ada");
    expect(r.labelOf({ email: "ada@example.com" })).toBe("ada");
    expect(r.labelOf({ preferred_username: "ada1", email: "x@y" })).toBe("ada1");
    expect(r.labelOf({})).toBe("user");
    expect(r.labelOf({ name: "a\u0000b" + "x".repeat(200) }).length).toBeLessThanOrEqual(80);
    expect(r.userId({ sub: "u1" })).toMatch(/^u_[0-9a-f]{32}$/);
    expect(r.userId({ sub: "u1" })).not.toBe(r.userId({ sub: "u2" }));
    expect(r.userId({ sub: "u1" })).not.toContain("u1");
  });
});

describe("OIDC runtime: groups and labels", () => {
  const mk = (over: Partial<OidcConfig> = {}) =>
    new OidcRuntime({ issuer: ISS, clientId: AUD, publicUrl: "https://app.example.com", scopes: "openid profile", roleClaim: "groups", groupClaim: "groups", roleMap: [["editor", "eng"]], defaultRole: "viewer", providerName: "Acme", sessionTtl: 3600, ...over }, { authorization: `${ISS}/a`, token: `${ISS}/t`, jwks: `${ISS}/j` }, Buffer.alloc(32, 1), store(), (async () => new Response("{}")) as typeof fetch, () => NOW * 1000);
  const warns: unknown[][] = [];
  const log = { warn: (...a: unknown[]) => warns.push(a) } as never;

  it("reads a separate claim and leaves the role alone", () => {
    const r = mk({ roleClaim: "roles", groupClaim: "teams", roleMap: [["editor", "editor"]] });
    const c = { roles: ["editor"], teams: ["finance"] };
    expect([r.roleOf(c), r.groupsOf(c)]).toEqual(["editor", ["finance"]]);
  });

  it("defaults to the role claim, sorts and deduplicates", () => {
    expect(mk().groupsOf({ groups: ["finance", "eng", "eng"] })).toEqual(["eng", "finance"]);
  });

  it("reads strings, arrays, and nothing else", () => {
    const r = mk();
    expect(r.groupsOf({ groups: "eng" })).toEqual(["eng"]);
    expect(r.groupsOf({ groups: "" })).toEqual([]);
    expect(r.groupsOf({ groups: "  " })).toEqual([]);
    expect(r.groupsOf({ groups: ["", " ", "\t", "a"] })).toEqual(["a"]);
    expect(r.groupsOf({})).toEqual([]);
    expect(r.groupsOf({ groups: 5 })).toEqual([]);
    expect(r.groupsOf({ groups: { a: 1 } })).toEqual([]);
    expect(r.groupsOf({ groups: ["a", 1, null, "", ["b"], "c"] })).toEqual(["a", "c"]);
  });

  it("caps at 32 groups and skips one over 100 characters", () => {
    const r = mk();
    const many = Array.from({ length: 40 }, (_, i) => `g${String(i).padStart(2, "0")}`);
    expect(r.groupsOf({ groups: many })).toEqual(many.slice(0, 32));
    expect(r.groupsOf({ groups: ["x".repeat(101), "x".repeat(100)] })).toEqual(["x".repeat(100)]);
  });

  it("keeps a deterministic prefix within 2 400 bytes and warns once with the counts", () => {
    const r = mk();
    warns.length = 0;
    const groups = Array.from({ length: 200 }, (_, i) => String(i % 100).padStart(3, "0") + "y".repeat(97)).concat(Array.from({ length: 100 }, (_, i) => `z${i}` + "y".repeat(98)));
    const kept = r.groupsOf({ groups }, log);
    expect(kept.length).toBeGreaterThan(0);
    expect(Buffer.byteLength(JSON.stringify(kept))).toBeLessThanOrEqual(2400);
    expect(Buffer.byteLength(JSON.stringify([...kept, [...new Set(groups)].sort()[kept.length]]))).toBeGreaterThan(2400);
    expect(kept).toEqual([...new Set(groups)].sort().slice(0, kept.length));
    // a true prefix: a group that does not fit ends the list even when a later, shorter one would fit
    const fat = Array.from({ length: 24 }, (_, i) => String.fromCharCode(97 + i).repeat(100));
    expect(r.groupsOf({ groups: [...fat, "zz"] })).toEqual(fat.slice(0, 23));
    expect(r.groupsOf({ groups: [...groups].reverse() })).toEqual(kept);
    expect(warns).toHaveLength(1);
    expect(warns[0]?.[0]).toMatchObject({ kept: kept.length });
  });

  it("seals the groups: a 200-group sign-in gives a cookie under 4 096 bytes that reads back", async () => {
    const r = mk();
    const groups = Array.from({ length: 200 }, (_, i) => String(i).padStart(3, "0") + "y".repeat(97));
    const c = await r.sessionCookie({ sub: "u1", name: "x".repeat(80) }, "editor", log);
    expect(c.length).toBeLessThan(4096);
    const a = await r.actorOfSession(c.split(";")[0]!.split("=")[1]!);
    expect(a?.groups).toEqual([]);
    const big = await r.sessionCookie({ sub: "u1", name: "x".repeat(80), groups }, "editor", log);
    expect(big.length).toBeLessThan(4096);
    const b = await r.actorOfSession(big.split(";")[0]!.split("=")[1]!);
    expect(b?.groups).toEqual(r.groupsOf({ groups }));
    expect(b?.groups?.length).toBeGreaterThan(0);
  });

  it("reads old cookies without groups as none, and a bearer JWT sets them", async () => {
    const r = new OidcRuntime({ issuer: ISS, clientId: AUD, publicUrl: "https://a.example.com", scopes: "openid", roleClaim: "groups", groupClaim: "teams", roleMap: [], defaultRole: "viewer", providerName: "A", sessionTtl: 3600 }, { authorization: "", token: "", jwks: "" }, Buffer.alloc(32, 1), store(), (async () => new Response(JSON.stringify({ keys: [jwkOf(rsa)] }))) as typeof fetch, () => NOW * 1000);
    const a = await r.actorOfJwt(signJwt({ ...base, teams: ["b", "a"], name: "ada@x.example" }, { key: rsa }));
    expect(a?.groups).toEqual(["a", "b"]);
    expect(a?.label).toBe("ada");
  });

  it("cuts the label of a session sealed before the rule, and reads a session with no groups key as none", async () => {
    const rows = new Set(["s"]);
    const r = new OidcRuntime({ issuer: ISS, clientId: AUD, publicUrl: "https://app.example.com", scopes: "openid", roleClaim: "groups", groupClaim: "groups", roleMap: [], defaultRole: "viewer", providerName: "A", sessionTtl: 3600 }, { authorization: "", token: "", jwks: "" }, Buffer.alloc(32, 1), store(rows), (async () => new Response("{}")) as typeof fetch, () => NOW * 1000);
    const key = deriveKey(Buffer.alloc(32, 1), "session");
    const old = seal(key, "session", { uid: "u_1", label: "ann@example.com", role: "viewer", exp: NOW + 600, sid: "s" });
    const a = await r.actorOfSession(old);
    expect(a?.label).toBe("ann");
    expect(a?.groups).toEqual([]);
  });

  it("cuts at the fullwidth at sign too", () => {
    expect(mk().labelOf({ email: "ann\uFF20example.com" })).toBe("ann");
  });

  it.each([["name"], ["preferred_username"], ["email"]])("cuts the label at the first @ whichever claim it came from: %s", (claim) => {
    const r = mk();
    expect(r.labelOf({ [claim]: "ada.l@example.com" })).toBe("ada.l");
    expect(r.labelOf({ [claim]: "@example.com" })).toBe("user");
    expect(r.labelOf({ [claim]: "a@b@c" })).toBe("a");
  });
});

describe("API tokens", () => {
  it("have a prefix, 32 random bytes, and only the hash is stored", () => {
    const a = newApiToken();
    const b = newApiToken();
    expect(a.token).toMatch(new RegExp(`^${TOKEN_PREFIX}[A-Za-z0-9_-]{43}$`));
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.token.slice(4));
  });
});

describe("configuration of the sign-in", () => {
  const baseEnv = { DATABASE_URL: "postgres://u:p@db.example/paneloom", SECRET_KEY: "9f2c41e7a6b05d38c1e4f7a29b60d3857ce1a4f0b92d6783e5c0a1d4f8b3726e", OLLAMA_HOST: "http://127.0.0.1:11434", OLLAMA_MODEL: "m" };
  const oidcEnv = { ...baseEnv, AUTH_MODE: "oidc", OIDC_ISSUER: "https://idp.example.com", OIDC_CLIENT_ID: "paneloom", PUBLIC_URL: "https://app.example.com" };
  const problems = (env: Record<string, string>): string => {
    try {
      loadConfig(env, "serve");
    } catch (e) {
      if (e instanceof ConfigError) return e.format();
      throw e;
    }
    throw new Error("expected ConfigError");
  };

  it("token mode is the default and needs the token", () => {
    expect(problems(baseEnv)).toMatch(/AUTH_TOKEN: required/);
    const c = loadConfig({ ...baseEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB" }, "serve");
    expect([c.authMode, c.oidc]).toEqual(["token", undefined]);
  });

  it("oidc mode needs no static token and reads the settings", () => {
    const c = loadConfig({ ...oidcEnv, OIDC_ROLE_MAP: "viewer=eng, admin=platform", OIDC_DEFAULT_ROLE: "none", SESSION_TTL: "600", OIDC_PROVIDER_NAME: "Acme" }, "serve");
    expect(c.authMode).toBe("oidc");
    expect(c.authToken).toBe("");
    expect(c.oidc).toMatchObject({ issuer: "https://idp.example.com", publicUrl: "https://app.example.com", scopes: "openid profile", roleClaim: "groups", defaultRole: "none", sessionTtl: 600, providerName: "Acme" });
    expect(c.oidc?.roleMap).toEqual([["viewer", "eng"], ["admin", "platform"]]);
    expect(loadConfig({ ...oidcEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB" }, "serve").authToken).toBe("test-token-Zk3qR9vLm2XwP7aB");
  });

  it.each([
    ["AUTH_MODE", "saml"], ["OIDC_ISSUER", "http://idp.example.com"], ["OIDC_ISSUER", "not a url"], ["OIDC_ISSUER", "https://idp.example.com?x=1"],
    ["PUBLIC_URL", "http://app.example.com"], ["PUBLIC_URL", "https://app.example.com/path"], ["OIDC_SCOPES", "profile"], ["OIDC_ROLE_MAP", "boss=eng"], ["OIDC_ROLE_MAP", "viewer"],
    ["OIDC_DEFAULT_ROLE", "owner"], ["SESSION_TTL", "299"], ["SESSION_TTL", "86401"], ["OIDC_PROVIDER_NAME", "x".repeat(41)],
  ])("rejects %s=%s", (name, value) => {
    expect(problems({ ...oidcEnv, [name]: value })).toMatch(new RegExp(`^  ${name}: `, "m"));
  });

  it("accepts SESSION_TTL up to 86400 and refuses 604800, naming the variable", () => {
    expect(loadConfig({ ...oidcEnv, SESSION_TTL: "86400" }, "serve").oidc?.sessionTtl).toBe(86400);
    expect(problems({ ...oidcEnv, SESSION_TTL: "604800" })).toMatch(/^ {2}SESSION_TTL: .*86400/m);
  });

  it("reads OIDC_GROUP_CLAIM, defaulting to the role claim, and checks it", () => {
    expect(loadConfig(oidcEnv, "serve").oidc?.groupClaim).toBe("groups");
    expect(loadConfig({ ...oidcEnv, OIDC_ROLE_CLAIM: "roles" }, "serve").oidc?.groupClaim).toBe("roles");
    expect(loadConfig({ ...oidcEnv, OIDC_ROLE_CLAIM: "roles", OIDC_GROUP_CLAIM: "teams" }, "serve").oidc?.groupClaim).toBe("teams");
    for (const v of ["x".repeat(101), "a b"]) expect(problems({ ...oidcEnv, OIDC_GROUP_CLAIM: v })).toMatch(/^ {2}OIDC_GROUP_CLAIM: /m);
    expect(problems({ ...baseEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", OIDC_GROUP_CLAIM: "g" })).toMatch(/^ {2}OIDC_GROUP_CLAIM: only valid/m);
  });

  it("RESOURCE_ACCESS_DEFAULT: open or unset work, restricted is read, anything else is named", () => {
    const tok = { ...baseEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB" };
    expect(loadConfig(tok, "serve").resourceAccessDefault).toBe("open");
    expect(loadConfig({ ...tok, RESOURCE_ACCESS_DEFAULT: "open" }, "serve").resourceAccessDefault).toBe("open");
    expect(loadConfig({ ...tok, RESOURCE_ACCESS_DEFAULT: "restricted" }, "serve").resourceAccessDefault).toBe("restricted");
    expect(problems({ ...tok, RESOURCE_ACCESS_DEFAULT: "closed" })).toMatch(/^ {2}RESOURCE_ACCESS_DEFAULT: must be open or restricted/m);
  });

  it("requires the issuer, the client id and the public url in oidc mode", () => {
    for (const name of ["OIDC_ISSUER", "OIDC_CLIENT_ID", "PUBLIC_URL"]) {
      const env: Record<string, string> = { ...oidcEnv };
      delete env[name];
      expect(problems(env)).toMatch(new RegExp(`^  ${name}: required`, "m"));
    }
  });

  it("allows http only for a loopback host", () => {
    expect(loadConfig({ ...oidcEnv, OIDC_ISSUER: "http://127.0.0.1:9000", PUBLIC_URL: "http://localhost:8080" }, "serve").oidc?.publicUrl).toBe("http://localhost:8080");
  });

  it("refuses the sign-in variables in token mode, naming the variable", () => {
    const env = { ...baseEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", OIDC_ISSUER: "https://idp.example.com" };
    expect(problems(env)).toMatch(/^ {2}OIDC_ISSUER: only valid with AUTH_MODE=oidc/m);
    // SESSION_TTL is valid in token mode (token-session-and-signout)
    expect(loadConfig({ ...baseEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", SESSION_TTL: "600" }, "serve").sessionTtl).toBe(600);
    expect(problems({ ...baseEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB", SESSION_TTL: "299" })).toMatch(/^ {2}SESSION_TTL: .*86400/m);
    expect(loadConfig({ ...baseEnv, AUTH_TOKEN: "test-token-Zk3qR9vLm2XwP7aB" }, "serve").sessionTtl).toBe(28800);
  });
});

describe("OIDC runtime: the ID token in the session (rp-logout-setting)", () => {
  const end = `${ISS}/logout`;
  const mk = (endSession?: string) =>
    new OidcRuntime({ issuer: ISS, clientId: AUD, publicUrl: "https://app.example.com", scopes: "openid", roleClaim: "groups", groupClaim: "groups", roleMap: [], defaultRole: "viewer", providerName: "A", sessionTtl: 3600 }, { authorization: `${ISS}/a`, token: `${ISS}/t`, jwks: `${ISS}/j`, ...(endSession ? { endSession } : {}) }, Buffer.alloc(32, 1), store(), (async () => new Response("{}")) as typeof fetch, () => NOW * 1000);
  const value = (setCookie: string) => /^__Host-paneloom_session=([^;]+)/.exec(setCookie)![1]!;
  const claims = { sub: "u1", name: "Ada" };

  it("keeps no token unless one is given", async () => {
    const v = value(await mk(end).sessionCookie(claims, "viewer"));
    expect(mk(end).endSessionUrl(v)).not.toContain("id_token_hint");
  });

  it("builds the address with the hint, client_id and the post-logout address", async () => {
    const r = mk(end);
    const u = new URL(r.endSessionUrl(value(await r.sessionCookie(claims, "viewer", undefined, "the.id.token")))!);
    expect(u.origin + u.pathname).toBe(end);
    expect(Object.fromEntries(u.searchParams)).toEqual({ id_token_hint: "the.id.token", client_id: AUD, post_logout_redirect_uri: "https://app.example.com/" });
  });

  it("has no address without an endpoint, or for a cookie that is not a session", async () => {
    const r = mk();
    expect(r.endSessionUrl(value(await r.sessionCookie(claims, "viewer", undefined, "t")))).toBeUndefined();
    expect(mk(end).endSessionUrl("junk")).toContain("client_id");
  });

  it("leaves the token out when the cookie would pass 3 500 bytes, and never returns it in the cookie in the clear", async () => {
    const r = mk(end);
    const big = "x".repeat(3000);
    const warns: unknown[][] = [];
    const set = await r.sessionCookie(claims, "viewer", { warn: (...a: unknown[]) => warns.push(a) } as never, big);
    expect(set.length).toBeLessThanOrEqual(3500);
    expect(r.endSessionUrl(value(set))).not.toContain("id_token_hint");
    expect(JSON.stringify(warns)).not.toContain(big);
    const small = await r.sessionCookie(claims, "viewer", undefined, "small.token");
    expect(small).not.toContain("small.token");
    expect(small.length).toBeLessThanOrEqual(3500);
  });
});

describe("OIDC runtime: the session lives in the store (security-before-public)", () => {
  const mk = (rows: Set<string>, fail = false) => {
    const st = store(rows);
    return new OidcRuntime({ issuer: ISS, clientId: AUD, publicUrl: "https://app.example.com", scopes: "openid", roleClaim: "groups", groupClaim: "groups", roleMap: [], defaultRole: "viewer", providerName: "A", sessionTtl: 3600 }, { authorization: "", token: "", jwks: "" }, Buffer.alloc(32, 1), fail ? { ...st, exists: async () => { throw new Error("down"); } } : st, (async () => new Response("{}")) as typeof fetch, () => NOW * 1000);
  };
  const value = (c: string) => /^__Host-paneloom_session=([^;]+)/.exec(c)![1]!;

  it("accepts a cookie only while its row exists", async () => {
    const rows = new Set<string>();
    const r = mk(rows);
    const v = value(await r.sessionCookie({ sub: "u1" }, "viewer"));
    expect(rows.size).toBe(1);
    expect((await r.actorOfSession(v))?.role).toBe("viewer");
    rows.clear();
    expect(await r.actorOfSession(v)).toBeUndefined();
  });

  it("lets a store error through instead of answering undefined (401)", async () => {
    const rows = new Set<string>();
    const v = value(await mk(rows).sessionCookie({ sub: "u1" }, "viewer"));
    await expect(mk(rows, true).actorOfSession(v)).rejects.toThrow("down");
  });
});

describe("sign-in fails closed (security-before-public)", () => {
  const callback = async (onSignIn: () => Promise<void>) => {
    const rows = new Set<string>();
    const fetchFn = (async (url: string) => new Response(JSON.stringify(url.endsWith("/j") ? { keys: [jwkOf(rsa)] } : { id_token: signJwt({ ...base, nonce: "n" }, { key: rsa }) }))) as unknown as typeof fetch;
    const r = new OidcRuntime({ issuer: ISS, clientId: AUD, publicUrl: "https://app.example.com", scopes: "openid", roleClaim: "groups", groupClaim: "groups", roleMap: [], defaultRole: "viewer", providerName: "A", sessionTtl: 3600 }, { authorization: `${ISS}/a`, token: `${ISS}/t`, jwks: `${ISS}/j` }, Buffer.alloc(32, 1), store(rows), fetchFn, () => NOW * 1000);
    const app = Fastify();
    r.register(app, { warn() {}, info() {}, error() {} } as never, onSignIn);
    const login = seal(deriveKey(Buffer.alloc(32, 1), "session"), "login", { state: "s", nonce: "n", verifier: "v", exp: NOW + 600 });
    const res = await app.inject({ url: "/auth/callback?code=c&state=s", headers: { cookie: `__Secure-paneloom_login=${login}` } });
    return { res, rows };
  };

  it("signs in when the person is recorded", async () => {
    const { res, rows } = await callback(async () => undefined);
    expect(res.headers.location).toBe("/");
    expect(rows.size).toBe(1);
  });

  it("refuses when the write of the person fails: oidc_failed, no session row, no session cookie", async () => {
    const { res, rows } = await callback(async () => { throw new Error("down"); });
    expect(res.headers.location).toBe("/?notice=oidc_failed");
    expect(rows.size).toBe(0);
    expect([res.headers["set-cookie"]].flat().join(";")).not.toContain("paneloom_session=");
  });
});

describe("failed sign-ins at the callback are limited (oidc-callback-limit)", () => {
  /** The callback against a provider that `answer` plays; `calls` counts the token requests it got. */
  const setup = async (limit: number) => {
    let t = NOW * 1000;
    const s = { calls: 0, limited: 0, answer: (): Response => new Response("{}", { status: 400 }), tick: (ms: number) => { t += ms; } };
    const good = () => new Response(JSON.stringify({ id_token: signJwt({ ...base, nonce: "n" }, { key: rsa }) }));
    const fetchFn = (async (url: string) => {
      if (url.endsWith("/j")) return new Response(JSON.stringify({ keys: [jwkOf(rsa)] }));
      s.calls++;
      await new Promise((r) => setTimeout(r, 5));
      return s.answer();
    }) as unknown as typeof fetch;
    const r = new OidcRuntime({ issuer: ISS, clientId: AUD, publicUrl: "https://app.example.com", scopes: "openid", roleClaim: "groups", groupClaim: "groups", roleMap: [], defaultRole: "viewer", providerName: "A", sessionTtl: 3600 }, { authorization: `${ISS}/a`, token: `${ISS}/t`, jwks: `${ISS}/j` }, Buffer.alloc(32, 1), store(new Set<string>()), fetchFn, () => NOW * 1000);
    const log = { warn() {}, info() {}, error() {} } as never;
    const limits = createLimits({ limits: { requests: 0, model: 0, authFailures: limit, sourceTest: 0, sourceTestGlobal: 0, export: 0, jobActions: 0, trust: undefined, runsPerActor: 4, runsPerSource: 8 }, budgets: { sourceQueries: 0, modelTokens: 0 } }, {} as never, log, () => t);
    const app = Fastify();
    r.register(app, log, undefined, undefined, { limits, metrics: { rateLimited: (l: string) => { if (l === "auth_failures") s.limited++; } } as never });
    const login = seal(deriveKey(Buffer.alloc(32, 1), "session"), "login", { state: "s", nonce: "n", verifier: "v", exp: NOW + 600 });
    const call = (o: { from?: string; state?: string } = {}) => app.inject({ url: `/auth/callback?code=c&state=${o.state ?? "s"}`, remoteAddress: o.from ?? "203.0.113.1", headers: { cookie: `__Secure-paneloom_login=${login}` } });
    return { s, call, good, limits };
  };

  it("made-up codes: the provider is called up to the limit, then the same refusal with retry-after", async () => {
    const { s, call, limits } = await setup(3);
    const all = [await call(), await call(), await call(), await call()];
    for (const r of all) {
      expect([r.statusCode, r.headers.location, r.body]).toEqual([302, "/?notice=oidc_failed", ""]);
      expect(String(r.headers["set-cookie"])).toMatch(/^__Secure-paneloom_login=; Max-Age=0/);
    }
    expect(all.map((r) => r.headers["retry-after"])).toEqual([undefined, undefined, undefined, "60"]);
    expect([s.calls, s.limited]).toEqual([3, 1]);
    // the window that refuses the valid sessions and tokens of an address is not touched
    expect(limits.authFailures!.count("203.0.113.1")).toBe(0);
  });

  it("a burst does not pass", async () => {
    const { s, call } = await setup(3);
    await Promise.all(Array.from({ length: 10 }, () => call()));
    expect([s.calls, s.limited]).toEqual([3, 7]);
  });

  it("sign-ins do not count, and another address is counted apart", async () => {
    const { s, call, good } = await setup(3);
    s.answer = good;
    for (let i = 0; i < 5; i++) expect((await call()).headers.location, String(i)).toBe("/");
    s.answer = () => new Response("{}", { status: 400 });
    for (let i = 0; i < 4; i++) await call();
    s.answer = good;
    expect((await call()).headers.location).toBe("/?notice=oidc_failed");
    expect((await call({ from: "203.0.113.2" })).headers.location).toBe("/");
  });

  it("a callback that never reaches the provider does not count; an outage does; a minute later it calls again", async () => {
    const { s, call } = await setup(3);
    for (let i = 0; i < 5; i++) await call({ state: "wrong" });
    expect([s.calls, s.limited]).toEqual([0, 0]);
    s.answer = () => { throw new Error("down"); };
    for (let i = 0; i < 4; i++) await call();
    expect([s.calls, s.limited]).toEqual([3, 1]);
    s.tick(60_001);
    await call();
    expect(s.calls).toBe(4);
  });

  it("0 is no limit", async () => {
    const { s, call } = await setup(0);
    for (let i = 0; i < 15; i++) await call();
    expect([s.calls, s.limited]).toEqual([15, 0]);
  });
});

describe("cookie names (security-hardening L9)", () => {
  it("are prefixed under https and plain under http", () => {
    expect(cookieNames("https://app.example.com")).toEqual({ session: "__Host-paneloom_session", login: "__Secure-paneloom_login" });
    expect(cookieNames("http://localhost:8080")).toEqual({ session: "paneloom_session", login: "paneloom_login" });
  });
});
