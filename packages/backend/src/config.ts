import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BlockList } from "node:net";
import { loadModelConfig, type ModelConfig } from "@paneloom/model";
import { parseTrustProxy } from "./limits/address.js";
import { isRole, ROLES, type Role } from "./auth/roles.js";

export type Command = "serve" | "migrate" | "healthcheck";
export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Every environment variable the application reads (documented in docs/configuration.md). */
export const ENV_VARS = [
  "DATABASE_URL",
  "DATABASE_URL_FILE",
  "PORT",
  "SHUTDOWN_TIMEOUT",
  "LOG_LEVEL",
  "AUTO_MIGRATE",
  "AUTH_TOKEN",
  "AUTH_TOKEN_FILE",
  "AUTH_MODE",
  "OIDC_ISSUER",
  "OIDC_CLIENT_ID",
  "OIDC_CLIENT_SECRET",
  "OIDC_CLIENT_SECRET_FILE",
  "OIDC_SCOPES",
  "OIDC_ROLE_CLAIM",
  "OIDC_ROLE_MAP",
  "OIDC_DEFAULT_ROLE",
  "OIDC_PROVIDER_NAME",
  "PUBLIC_URL",
  "SESSION_TTL",
  "SECRET_KEY",
  "SECRET_KEY_FILE",
  "SANDBOX_WRITER_URL",
  "SANDBOX_WRITER_URL_FILE",
  "SANDBOX_READER_URL",
  "SANDBOX_READER_URL_FILE",
  "QUERY_TIMEOUT",
  "QUERY_MAX_ROWS",
  "QUERY_MAX_COST",
  "QUERY_MAX_ESTIMATED_ROWS",
  "EXPLAIN_TIMEOUT",
  "STATIC_DIR",
  "RATE_LIMIT_REQUESTS",
  "RATE_LIMIT_MODEL",
  "RATE_LIMIT_AUTH_FAILURES",
  "RATE_LIMIT_SOURCE_TEST",
  "RATE_LIMIT_SOURCE_TEST_GLOBAL",
  "RATE_LIMIT_EXPORT",
  "TRUST_PROXY",
  "RUN_CONCURRENCY_ACTOR",
  "RUN_CONCURRENCY_SOURCE",
  "SOURCE_POOL_SIZE",
  "SOURCE_QUERY_BUDGET",
  "MODEL_TOKEN_BUDGET",
  "METRICS_PORT",
] as const;

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  /** The origin the browser uses; the redirect URI is `<publicUrl>/auth/callback`. */
  publicUrl: string;
  scopes: string;
  roleClaim: string;
  /** Pairs of role and group, in the order written. */
  roleMap: [Role, string][];
  defaultRole: Role | "none";
  providerName: string;
  /** Seconds. */
  sessionTtl: number;
}

export interface Config {
  authMode: "token" | "oidc";
  oidc?: OidcConfig;
  /** The origin people use (`PUBLIC_URL`); its host is the only non-loopback `Host` the service answers. Unset: loopback only. */
  publicUrl?: string;
  databaseUrl: string;
  port: number;
  shutdownTimeout: number;
  logLevel: LogLevel;
  autoMigrate: boolean;
  /** Empty when no static token is set, which is only allowed in `oidc` mode. */
  authToken: string;
  /** 32 bytes. */
  secretKey: Buffer;
  sandbox?: { writerUrl: string; readerUrl: string };
  queryTimeoutMs: number;
  queryMaxRows: number;
  /** The cost guard: the estimate a widget query may reach before it is refused (`0` is off), and the time its `EXPLAIN` may take. */
  queryGuard: { maxCost: number; maxEstimatedRows: number; explainTimeoutMs: number };
  model: ModelConfig;
  /** Built app to serve; unset when there is none. */
  staticDir?: string;
  /** Per minute; 0 is off. `trust` lists the proxies whose `x-forwarded-for` is believed. `runsPerActor` and `runsPerSource` cap widget runs in flight (0 is off). `sourceTest` and `sourceTestGlobal` limit connection tests per actor and over all actors. `export` limits widget exports per actor. */
  limits: { requests: number; model: number; authFailures: number; sourceTest: number; sourceTestGlobal: number; export: number; trust: BlockList | undefined; runsPerActor: number; runsPerSource: number };
  /** Sessions one replica opens to one source database (the size of its shared pool). */
  sourcePoolSize: number;
  /** Units per rolling window; 0 is off. */
  budgets: { sourceQueries: number; modelTokens: number };
  /** Second listener for `/metrics`; unset is off. */
  metricsPort?: number;
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`invalid configuration: ${problems.join("; ")}`);
  }

  /** The text written to stderr: first line fixed, one indented line per problem. */
  format(): string {
    return `paneloom: invalid configuration\n${this.problems.map((p) => `  ${p}`).join("\n")}\n`;
  }
}

type Env = Record<string, string | undefined>;

const get = (env: Env, name: string): string | undefined => {
  const v = env[name];
  return v === undefined || v === "" ? undefined : v;
};

function intInRange(raw: string, min: number, max: number): number | undefined {
  if (!/^[0-9]+$/.test(raw)) return undefined;
  const n = Number(raw);
  return n >= min && n <= max ? n : undefined;
}

function validDatabaseUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return false;
  return url.hostname !== "" || (url.searchParams.get("host") ?? "") !== "";
}

/** Reads the secret from NAME or NAME_FILE. Never puts a value or file content in a problem. */
function secret(env: Env, name: string, problems: string[], optional = false): string | undefined {
  const direct = get(env, name);
  const file = get(env, `${name}_FILE`);
  if (direct !== undefined && file !== undefined) {
    problems.push(`${name}: set either ${name} or ${name}_FILE, not both`);
    return undefined;
  }
  if (file !== undefined) {
    try {
      if (!statSync(file).isFile()) {
        problems.push(`${name}: ${name}_FILE (${file}) is not a regular file`);
        return undefined;
      }
      const content = readFileSync(file, "utf8").trim();
      if (content === "") {
        problems.push(`${name}: ${name}_FILE (${file}) is empty`);
        return undefined;
      }
      return content;
    } catch {
      problems.push(`${name}: cannot read ${name}_FILE (${file})`);
      return undefined;
    }
  }
  if (direct === undefined && !optional) {
    problems.push(`${name}: required (set ${name} or ${name}_FILE)`);
  }
  return direct;
}

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function parseKey(raw: string): Buffer | undefined {
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(raw)) return undefined;
  const b = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  return b.length === 32 ? b : undefined;
}

const user = (url: string): string => decodeURIComponent(new URL(url).username);
const dbOf = (url: string): string => {
  const u = new URL(url);
  const host = u.hostname || u.searchParams.get("host") || "";
  return `${host.toLowerCase()}:${u.port || "5432"}/${decodeURIComponent(u.pathname.replace(/^\//, ""))}`;
};
const sameDatabase = (a: string, b: string): boolean => dbOf(a) === dbOf(b);

const isLoopbackHost = (h: string): boolean => h === "localhost" || h === "127.0.0.1" || h === "[::1]";

const GENERATE = "generate one with: openssl rand -hex 32";
/** Values that appear in the repository, its docs or its examples; never a real credential. */
const PLACEHOLDER = /dev-only|not-a-real|replace-me|changeme|change-me|your-token|your-secret/i;
const distinct = (v: string | Buffer): number => new Set<string | number>(v).size;

/** Why an AUTH_TOKEN must be refused, or undefined. A random 32 byte value has about 30 distinct bytes; fewer than 8 is a pattern. */
function weakToken(token: string): string | undefined {
  if (PLACEHOLDER.test(token)) return "it is a placeholder from the documentation or the examples";
  if (distinct(token) < 8) return "it has fewer than 8 distinct characters";
  return undefined;
}

/** Same for the 32 key bytes: all zeros, one repeated byte or a short pattern. */
function weakKey(key: Buffer): string | undefined {
  if (distinct(key) < 8) return "it has fewer than 8 distinct bytes (for example all zeros)";
  return undefined;
}

/** Only https, or http on a loopback host (development). */
function originOk(url: URL): boolean {
  return url.protocol === "https:" || (url.protocol === "http:" && isLoopbackHost(url.hostname));
}

/** The origin of PUBLIC_URL, or "" after a problem. `anyHttp`: http:// is allowed for any host (token mode, the operator's choice). */
function publicOrigin(raw: string, anyHttp: boolean, problems: string[]): string {
  let u: URL | undefined;
  try {
    u = new URL(raw);
  } catch {
    /* reported below */
  }
  const scheme = u && (anyHttp ? u.protocol === "https:" || u.protocol === "http:" : originOk(u));
  if (!u || !scheme || u.pathname !== "/" || u.search !== "" || u.hash !== "" || u.username !== "") {
    problems.push(`PUBLIC_URL: must be the origin of the app, https:// (${anyHttp ? "http:// is allowed" : "http:// only for localhost or 127.0.0.1"}), with no path`);
    return "";
  }
  return u.origin;
}

function oidcConfig(env: Env, problems: string[]): OidcConfig | undefined {
  const before = problems.length;
  const issuerRaw = get(env, "OIDC_ISSUER");
  let issuer = "";
  if (issuerRaw === undefined) problems.push("OIDC_ISSUER: required with AUTH_MODE=oidc");
  else {
    let u: URL | undefined;
    try {
      u = new URL(issuerRaw);
    } catch {
      /* reported below */
    }
    if (!u || !originOk(u) || u.search !== "" || u.hash !== "" || u.username !== "") problems.push("OIDC_ISSUER: must be an https:// URL (http:// only for localhost or 127.0.0.1) without a query, fragment or credentials");
    else issuer = issuerRaw;
  }
  const clientId = get(env, "OIDC_CLIENT_ID");
  if (clientId === undefined) problems.push("OIDC_CLIENT_ID: required with AUTH_MODE=oidc");
  const clientSecret = secret(env, "OIDC_CLIENT_SECRET", problems, true);
  const publicRaw = get(env, "PUBLIC_URL");
  let publicUrl = "";
  if (publicRaw === undefined) problems.push("PUBLIC_URL: required with AUTH_MODE=oidc");
  else publicUrl = publicOrigin(publicRaw, false, problems);
  const scopes = get(env, "OIDC_SCOPES") ?? "openid profile";
  if (!scopes.split(/\s+/).includes("openid") || !/^[\x21-\x7e ]+$/.test(scopes)) problems.push("OIDC_SCOPES: must be space separated scopes and include openid");
  const roleClaim = get(env, "OIDC_ROLE_CLAIM") ?? "groups";
  if (!/^[A-Za-z0-9_:./-]{1,100}$/.test(roleClaim)) problems.push("OIDC_ROLE_CLAIM: must be a claim name of 1 to 100 characters");
  const roleMap: [Role, string][] = [];
  const rawMap = get(env, "OIDC_ROLE_MAP");
  if (rawMap !== undefined) {
    for (const entry of rawMap.split(",").map((e) => e.trim()).filter((e) => e !== "")) {
      const eq = entry.indexOf("=");
      const role = entry.slice(0, eq);
      const group = entry.slice(eq + 1).trim();
      if (eq < 1 || !isRole(role) || group === "") {
        problems.push(`OIDC_ROLE_MAP: each entry must be <role>=<group> with role ${ROLES.join(", ")}`);
        break;
      }
      roleMap.push([role, group]);
    }
  }
  const rawDefault = get(env, "OIDC_DEFAULT_ROLE") ?? "none";
  let defaultRole: Role | "none" = "none";
  if (isRole(rawDefault) || rawDefault === "none") defaultRole = rawDefault;
  else problems.push(`OIDC_DEFAULT_ROLE: must be ${ROLES.join(", ")} or none`);
  const providerName = get(env, "OIDC_PROVIDER_NAME") ?? "your identity provider";
  // eslint-disable-next-line no-control-regex
  if (providerName.length > 40 || /[\u0000-\u001f\u007f]/.test(providerName)) problems.push("OIDC_PROVIDER_NAME: must be at most 40 characters without control characters");
  let sessionTtl = 28_800;
  const rawTtl = get(env, "SESSION_TTL");
  if (rawTtl !== undefined) {
    const n = intInRange(rawTtl, 300, 604_800);
    if (n === undefined) problems.push("SESSION_TTL: must be an integer from 300 to 604800");
    else sessionTtl = n;
  }
  if (problems.length > before) return undefined;
  return { issuer, clientId: clientId as string, ...(clientSecret !== undefined ? { clientSecret } : {}), publicUrl, scopes, roleClaim, roleMap, defaultRole, providerName, sessionTtl };
}

export function loadConfig(env: Env, command: Command): Config {
  const problems: string[] = [];
  const uses = {
    port: command === "serve" || command === "healthcheck",
    shutdown: command === "serve",
    level: command === "serve" || command === "migrate",
    migrate: command === "serve",
    db: command === "serve" || command === "migrate",
  };

  let port = 8080;
  const rawPort = get(env, "PORT");
  if (uses.port && rawPort !== undefined) {
    const n = intInRange(rawPort, 1, 65535);
    if (n === undefined) problems.push("PORT: must be an integer from 1 to 65535");
    else port = n;
  }

  let shutdownTimeout = 30;
  const rawTimeout = get(env, "SHUTDOWN_TIMEOUT");
  if (uses.shutdown && rawTimeout !== undefined) {
    const n = intInRange(rawTimeout, 1, 600);
    if (n === undefined) problems.push("SHUTDOWN_TIMEOUT: must be an integer from 1 to 600");
    else shutdownTimeout = n;
  }

  let logLevel: LogLevel = "info";
  const rawLevel = get(env, "LOG_LEVEL");
  if (uses.level && rawLevel !== undefined) {
    if ((LOG_LEVELS as readonly string[]).includes(rawLevel)) logLevel = rawLevel as LogLevel;
    else problems.push(`LOG_LEVEL: must be one of ${LOG_LEVELS.join(", ")}`);
  }

  let autoMigrate = false;
  const rawAuto = get(env, "AUTO_MIGRATE");
  if (uses.migrate && rawAuto !== undefined) {
    if (rawAuto === "true" || rawAuto === "false") autoMigrate = rawAuto === "true";
    else problems.push("AUTO_MIGRATE: must be exactly true or false");
  }

  let databaseUrl = "";
  if (uses.db) {
    const value = secret(env, "DATABASE_URL", problems);
    if (value !== undefined) {
      if (validDatabaseUrl(value)) databaseUrl = value;
      else {
        problems.push(
          "DATABASE_URL: must be a postgres:// or postgresql:// URL with a host (value not shown)",
        );
      }
    }
  }

  let authToken = "";
  let authMode: Config["authMode"] = "token";
  let oidc: OidcConfig | undefined;
  let secretKey: Buffer = Buffer.alloc(0);
  let sandbox: Config["sandbox"];
  let publicUrl: string | undefined;
  let queryTimeoutMs = 15_000;
  let queryMaxRows = 10_000;
  const queryGuard: Config["queryGuard"] = { maxCost: 1_000_000, maxEstimatedRows: 5_000_000, explainTimeoutMs: 3000 };
  let model: ModelConfig = { provider: "ollama", allowRemote: false, generateAttempts: 2, ollama: { host: "", model: "", timeoutMs: 0, numCtx: 0 } };
  if (command === "serve") {
    const rawMode = get(env, "AUTH_MODE");
    if (rawMode !== undefined) {
      if (rawMode === "token" || rawMode === "oidc") authMode = rawMode;
      else problems.push("AUTH_MODE: must be token or oidc");
    }
    const token = secret(env, "AUTH_TOKEN", problems, authMode === "oidc");
    if (token !== undefined) {
      const weak = /^[\x21-\x7e]{16,256}$/.test(token) ? weakToken(token) : undefined;
      if (!/^[\x21-\x7e]{16,256}$/.test(token)) problems.push("AUTH_TOKEN: must be 16 to 256 printable ASCII characters without whitespace (value not shown)");
      else if (weak) problems.push(`AUTH_TOKEN: refused, ${weak}; ${GENERATE} (value not shown)`);
      else authToken = token;
    }
    const OIDC_ONLY = ["OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET", "OIDC_CLIENT_SECRET_FILE", "OIDC_SCOPES", "OIDC_ROLE_CLAIM", "OIDC_ROLE_MAP", "OIDC_DEFAULT_ROLE", "OIDC_PROVIDER_NAME", "SESSION_TTL"];
    if (authMode === "token") {
      for (const name of OIDC_ONLY) if (get(env, name) !== undefined) problems.push(`${name}: only valid with AUTH_MODE=oidc`);
    } else {
      oidc = oidcConfig(env, problems);
    }
    publicUrl = oidc?.publicUrl;
    const rawPublic = get(env, "PUBLIC_URL");
    if (authMode === "token" && rawPublic !== undefined) publicUrl = publicOrigin(rawPublic, true, problems) || undefined;
    const rawKey = secret(env, "SECRET_KEY", problems);
    if (rawKey !== undefined) {
      const key = parseKey(rawKey);
      const weak = key ? weakKey(key) : undefined;
      if (!key) problems.push("SECRET_KEY: must be 64 hex characters or base64 of exactly 32 bytes (value not shown)");
      else if (weak) problems.push(`SECRET_KEY: refused, ${weak}; ${GENERATE} (value not shown)`);
      else secretKey = key;
    }
    const writer = secret(env, "SANDBOX_WRITER_URL", problems, true);
    const reader = secret(env, "SANDBOX_READER_URL", problems, true);
    if ((writer === undefined) !== (reader === undefined)) {
      problems.push(`${writer === undefined ? "SANDBOX_WRITER_URL" : "SANDBOX_READER_URL"}: set SANDBOX_WRITER_URL and SANDBOX_READER_URL together`);
    } else if (writer !== undefined && reader !== undefined) {
      if (!validDatabaseUrl(writer)) problems.push("SANDBOX_WRITER_URL: must be a postgres:// or postgresql:// URL with a host (value not shown)");
      else if (!validDatabaseUrl(reader)) problems.push("SANDBOX_READER_URL: must be a postgres:// or postgresql:// URL with a host (value not shown)");
      else if (user(writer) === user(reader)) problems.push("SANDBOX_READER_URL: must use another user name than SANDBOX_WRITER_URL");
      else if (databaseUrl !== "" && sameDatabase(writer, databaseUrl)) problems.push("SANDBOX_WRITER_URL: must not name the internal store database");
      else sandbox = { writerUrl: writer, readerUrl: reader };
    }
    const rawQt = get(env, "QUERY_TIMEOUT");
    if (rawQt !== undefined) {
      const n = intInRange(rawQt, 1, 300);
      if (n === undefined) problems.push("QUERY_TIMEOUT: must be an integer from 1 to 300");
      else queryTimeoutMs = n * 1000;
    }
    const rawRows = get(env, "QUERY_MAX_ROWS");
    if (rawRows !== undefined) {
      const n = intInRange(rawRows, 1, 100_000);
      if (n === undefined) problems.push("QUERY_MAX_ROWS: must be an integer from 1 to 100000");
      else queryMaxRows = n;
    }
    for (const [name, key] of [["QUERY_MAX_COST", "maxCost"], ["QUERY_MAX_ESTIMATED_ROWS", "maxEstimatedRows"]] as const) {
      const raw = get(env, name);
      if (raw === undefined) continue;
      const n = intInRange(raw, 0, 1_000_000_000_000);
      if (n === undefined) problems.push(`${name}: must be an integer from 0 to 1000000000000 (0 is off)`);
      else queryGuard[key] = n;
    }
    const rawExplain = get(env, "EXPLAIN_TIMEOUT");
    if (rawExplain !== undefined) {
      const n = intInRange(rawExplain, 1, 10);
      if (n === undefined) problems.push("EXPLAIN_TIMEOUT: must be an integer from 1 to 10");
      else queryGuard.explainTimeoutMs = n * 1000;
    }
    const m = loadModelConfig(env);
    if (m.ok) model = m.config;
    else for (const e of m.errors) problems.push(`${e.variable}: ${e.message}`);
  }

  const limits: Config["limits"] = { requests: 600, model: 20, authFailures: 10, sourceTest: 20, sourceTestGlobal: 60, export: 30, trust: undefined, runsPerActor: 4, runsPerSource: 8 };
  let sourcePoolSize = 8;
  const budgets: Config["budgets"] = { sourceQueries: 0, modelTokens: 0 };
  let metricsPort: number | undefined;
  if (command === "serve") {
    const num = (name: string, max: number): number | undefined => {
      const raw = get(env, name);
      if (raw === undefined) return undefined;
      const n = intInRange(raw, 0, max);
      if (n === undefined) problems.push(`${name}: must be an integer from 0 to ${max} (0 is off)`);
      return n;
    };
    limits.requests = num("RATE_LIMIT_REQUESTS", 100_000) ?? limits.requests;
    limits.model = num("RATE_LIMIT_MODEL", 100_000) ?? limits.model;
    limits.authFailures = num("RATE_LIMIT_AUTH_FAILURES", 100_000) ?? limits.authFailures;
    limits.sourceTest = num("RATE_LIMIT_SOURCE_TEST", 100_000) ?? limits.sourceTest;
    limits.sourceTestGlobal = num("RATE_LIMIT_SOURCE_TEST_GLOBAL", 100_000) ?? limits.sourceTestGlobal;
    limits.export = num("RATE_LIMIT_EXPORT", 100_000) ?? limits.export;
    limits.runsPerActor = num("RUN_CONCURRENCY_ACTOR", 1000) ?? limits.runsPerActor;
    limits.runsPerSource = num("RUN_CONCURRENCY_SOURCE", 1000) ?? limits.runsPerSource;
    const rawPool = get(env, "SOURCE_POOL_SIZE");
    if (rawPool !== undefined) {
      const n = intInRange(rawPool, 1, 100);
      if (n === undefined) problems.push("SOURCE_POOL_SIZE: must be an integer from 1 to 100");
      else sourcePoolSize = n;
    }
    budgets.sourceQueries = num("SOURCE_QUERY_BUDGET", 10_000_000) ?? 0;
    budgets.modelTokens = num("MODEL_TOKEN_BUDGET", 10_000_000) ?? 0;
    const proxies = get(env, "TRUST_PROXY");
    if (proxies !== undefined) {
      const r = parseTrustProxy(proxies);
      if (r.ok) limits.trust = r.list;
      else problems.push(`TRUST_PROXY: ${r.message}`);
    }
    const rawMetrics = get(env, "METRICS_PORT");
    if (rawMetrics !== undefined) {
      const n = intInRange(rawMetrics, 1, 65535);
      if (n === undefined) problems.push("METRICS_PORT: must be an integer from 1 to 65535");
      else if (n === port) problems.push("METRICS_PORT: must differ from PORT");
      else metricsPort = n;
    }
  }

  let staticDir: string | undefined;
  if (command === "serve") {
    const raw = get(env, "STATIC_DIR");
    if (raw !== undefined) {
      if (isDir(raw)) staticDir = raw;
      else problems.push(`STATIC_DIR: ${raw} is not an existing directory`);
    } else {
      // `public` next to `dist` (the installed layout), when it exists
      const installed = fileURLToPath(new URL("../public", import.meta.url));
      if (isDir(installed)) staticDir = installed;
    }
  }

  if (problems.length > 0) throw new ConfigError(problems);
  return { databaseUrl, port, shutdownTimeout, logLevel, autoMigrate, authMode, ...(oidc ? { oidc } : {}), ...(publicUrl ? { publicUrl } : {}), authToken, secretKey, ...(sandbox ? { sandbox } : {}), queryTimeoutMs, queryMaxRows, queryGuard, model, ...(staticDir ? { staticDir } : {}), limits, sourcePoolSize, budgets, ...(metricsPort ? { metricsPort } : {}) };
}
