import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isIP, type BlockList } from "node:net";
import { loadModelConfig, type ModelConfig } from "@paneloom/model";
import { parseTrustProxy } from "./limits/address.js";
import { parseNetworks, parseSourceNetworks, type Networks } from "./notify/address.js";
import { isRole, ROLES, type Role } from "./auth/roles.js";

export type Command = "serve" | "migrate" | "healthcheck" | "rekey";
export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Every environment variable the application reads (documented in docs/configuration.md). */
export const ENV_VARS = [
  "DATABASE_URL",
  "DATABASE_URL_FILE",
  "PORT",
  "HOST",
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
  "OIDC_GROUP_CLAIM",
  "RESOURCE_ACCESS_DEFAULT",
  "OIDC_ROLE_MAP",
  "OIDC_DEFAULT_ROLE",
  "OIDC_PROVIDER_NAME",
  "PUBLIC_URL",
  "SESSION_TTL",
  "SECRET_KEY",
  "SECRET_KEY_FILE",
  "SECRET_KEY_PREVIOUS",
  "SECRET_KEY_PREVIOUS_FILE",
  "SANDBOX_WRITER_URL",
  "SANDBOX_WRITER_URL_FILE",
  "SANDBOX_READER_URL",
  "SANDBOX_READER_URL_FILE",
  "QUERY_TIMEOUT",
  "QUERY_MAX_ROWS",
  "QUERY_MAX_COST",
  "QUERY_MAX_ESTIMATED_ROWS",
  "QUERY_MAX_JOINS",
  "QUERY_INDEX_HINT_ROWS",
  "EXPLAIN_TIMEOUT",
  "STATIC_DIR",
  "RATE_LIMIT_REQUESTS",
  "RATE_LIMIT_MODEL",
  "RATE_LIMIT_AUTH_FAILURES",
  "RATE_LIMIT_SOURCE_TEST",
  "RATE_LIMIT_SOURCE_TEST_GLOBAL",
  "RATE_LIMIT_EXPORT",
  "RATE_LIMIT_JOB_ACTIONS",
  "TRUST_PROXY",
  "RUN_CONCURRENCY_ACTOR",
  "RUN_CONCURRENCY_SOURCE",
  "SOURCE_POOL_SIZE",
  "SOURCE_QUERY_BUDGET",
  "MODEL_TOKEN_BUDGET",
  "METRICS_PORT",
  "SCHEDULER_ENABLED",
  "SCHEDULER_CONCURRENCY",
  "JOBS_MAX",
  "JOBS_MIN_PERIOD",
  "JOBS_MISFIRE_GRACE",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_TLS",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "SMTP_PASSWORD_FILE",
  "SMTP_FROM",
  "SMTP_ALLOWED_DOMAINS",
  "SMTP_TIMEOUT",
  "WEBHOOK_ALLOWED_HOSTS",
  "WEBHOOK_ALLOWED_NETWORKS",
  "WEBHOOK_TIMEOUT",
  "SOURCE_ALLOWED_NETWORKS",
  "METRICS_HOST",
  "NOTIFY_EMAIL_PER_HOUR",
  "NOTIFY_EMAIL_PER_RECIPIENT_DAY",
  "NOTIFY_WEBHOOK_PER_HOUR",
] as const;

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  /** The origin the browser uses; the redirect URI is `<publicUrl>/auth/callback`. */
  publicUrl: string;
  scopes: string;
  roleClaim: string;
  /** The claim that holds the groups of a person (`OIDC_GROUP_CLAIM`, default `roleClaim`). */
  groupClaim: string;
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
  /** The mode of resources created from now on (`RESOURCE_ACCESS_DEFAULT`). */
  resourceAccessDefault: "open" | "restricted";
  /** The origin people use (`PUBLIC_URL`); its host is the only non-loopback `Host` the service answers. Unset: loopback only. */
  publicUrl?: string;
  databaseUrl: string;
  port: number;
  /** The IP address `serve` listens on (`HOST`; `0.0.0.0` is all interfaces). */
  host: string;
  shutdownTimeout: number;
  logLevel: LogLevel;
  autoMigrate: boolean;
  /** Empty when no static token is set, which is only allowed in `oidc` mode. */
  authToken: string;
  /** 32 bytes. */
  secretKey: Buffer;
  /** Opens old values during a rotation; nothing is encrypted with it, no derived key uses it. */
  secretKeyPrevious?: Buffer;
  /** The life of a cookie session in seconds (`SESSION_TTL`), in both auth modes. */
  sessionTtl: number;
  sandbox?: { writerUrl: string; readerUrl: string };
  queryTimeoutMs: number;
  queryMaxRows: number;
  /** The cost guard: the estimate a widget query may reach before it is refused (`0` is off), and the time its `EXPLAIN` may take. */
  queryGuard: { maxCost: number; maxEstimatedRows: number; explainTimeoutMs: number };
  /** `maxJoins`: the most joins a query may have, from 0 to 4; 0 turns joins off (no relation is read or accepted). `indexHintRows`: a full scan of a table with at least this many rows, under a join whose key has no index, gets an index hint; 0 turns the hint off. */
  queryJoins: { maxJoins: number; indexHintRows: number };
  model: ModelConfig;
  /** Built app to serve; unset when there is none. */
  staticDir?: string;
  /** Per minute; 0 is off. `trust` lists the proxies whose `x-forwarded-for` is believed. `runsPerActor` and `runsPerSource` cap widget runs in flight (0 is off). `sourceTest` and `sourceTestGlobal` limit connection tests per actor and over all actors. `export` limits widget exports per actor. */
  limits: { requests: number; model: number; authFailures: number; sourceTest: number; sourceTestGlobal: number; export: number; jobActions: number; trust: BlockList | undefined; runsPerActor: number; runsPerSource: number };
  /** Sessions one replica opens to one source database (the size of its shared pool). */
  sourcePoolSize: number;
  /** Units per rolling window; 0 is off. */
  budgets: { sourceQueries: number; modelTokens: number };
  /** Second listener for `/metrics`; unset is off. */
  metricsPort?: number;
  /** The address the metrics listener binds (`METRICS_HOST`, default `host`). */
  metricsHost: string;
  /** `SOURCE_ALLOWED_NETWORKS`: when set, every address of a source host must lie in one entry. */
  sourceAllowedNetworks?: Networks;
  /** Jobs, mail, webhooks and the send limits (`serve` only; the defaults elsewhere). */
  jobs: JobsConfig;
}

export interface JobsConfig {
  scheduler: { enabled: boolean; concurrency: number };
  /** The most jobs (alerts and reports together; 0 refuses every creation), the shortest period between two runs of a job (minutes) and the lateness (minutes) up to which a report still runs. */
  max: number;
  minPeriodMinutes: number;
  misfireGraceMinutes: number;
  /** Unset: email is unavailable. `password` comes from SMTP_PASSWORD or its file and is never logged. */
  smtp?: { host: string; port: number; tls: "starttls" | "tls" | "none"; user?: string; password?: string; from: string; allowedDomains: string[]; timeoutMs: number };
  /** Unset `allowedHosts`: webhooks are off. Entries are lower-cased `host` or `host:port`. `allowedNetworks` are private or loopback only. */
  webhook: { allowedHosts: string[]; allowedNetworks: Networks | undefined; timeoutMs: number };
  /** Sends per window, shared by replicas; 0 is off. */
  notify: { emailPerHour: number; emailPerRecipientDay: number; webhookPerHour: number };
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
  const groupClaim = get(env, "OIDC_GROUP_CLAIM") ?? roleClaim;
  if (!/^[A-Za-z0-9_:./-]{1,100}$/.test(groupClaim)) problems.push("OIDC_GROUP_CLAIM: must be a claim name of 1 to 100 characters");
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
  const sessionTtl = sessionTtlOf(env, problems);
  if (problems.length > before) return undefined;
  return { issuer, clientId: clientId as string, ...(clientSecret !== undefined ? { clientSecret } : {}), publicUrl, scopes, roleClaim, groupClaim, roleMap, defaultRole, providerName, sessionTtl };
}

/** `SESSION_TTL` in seconds (300 to 86400, default 28800), the life of a cookie session in both auth modes. */
function sessionTtlOf(env: Env, problems: string[]): number {
  const raw = get(env, "SESSION_TTL");
  if (raw === undefined) return 28_800;
  const n = intInRange(raw, 300, 86_400);
  if (n === undefined) problems.push("SESSION_TTL: must be an integer from 300 to 86400");
  return n ?? 28_800;
}

const HOST_NAME = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
const ADDR_SPEC = /^(?=.{3,254}$)[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$/;
const csv = (raw: string): string[] => raw.split(",").map((e) => e.trim()).filter((e) => e !== "");

/** The variables of jobs, mail, webhooks and the send limits (`serve` only). Every problem names its variable and never shows a secret. */
function jobsConfig(env: Env, problems: string[]): JobsConfig {
  const int = (name: string, min: number, max: number, def: number): number => {
    const raw = get(env, name);
    if (raw === undefined) return def;
    const n = intInRange(raw, min, max);
    if (n === undefined) {
      problems.push(`${name}: must be an integer from ${min} to ${max}`);
      return def;
    }
    return n;
  };
  const rawSched = get(env, "SCHEDULER_ENABLED");
  if (rawSched !== undefined && rawSched !== "true" && rawSched !== "false") problems.push("SCHEDULER_ENABLED: must be true or false");
  const scheduler = { enabled: rawSched !== "false", concurrency: int("SCHEDULER_CONCURRENCY", 1, 16, 2) };
  const max = int("JOBS_MAX", 0, 1000, 100);
  const minPeriodMinutes = int("JOBS_MIN_PERIOD", 1, 1440, 5);
  const misfireGraceMinutes = int("JOBS_MISFIRE_GRACE", 0, 1440, 360);

  let smtp: JobsConfig["smtp"];
  const host = get(env, "SMTP_HOST");
  const others = ["SMTP_PORT", "SMTP_TLS", "SMTP_USER", "SMTP_PASSWORD", "SMTP_PASSWORD_FILE", "SMTP_FROM", "SMTP_ALLOWED_DOMAINS", "SMTP_TIMEOUT"];
  if (host === undefined) {
    for (const name of others) if (get(env, name) !== undefined) problems.push(`${name}: set only with SMTP_HOST`);
  } else {
    if (!HOST_NAME.test(host.toLowerCase()) || isIP(host) !== 0) problems.push("SMTP_HOST: must be a host name");
    const port = int("SMTP_PORT", 1, 65535, 587);
    const tls = get(env, "SMTP_TLS") ?? "starttls";
    if (tls !== "starttls" && tls !== "tls" && tls !== "none") problems.push("SMTP_TLS: must be starttls, tls or none");
    const user = get(env, "SMTP_USER");
    const password = secret(env, "SMTP_PASSWORD", problems, true);
    if (user !== undefined && password === undefined && get(env, "SMTP_PASSWORD_FILE") === undefined) problems.push("SMTP_USER: needs SMTP_PASSWORD or SMTP_PASSWORD_FILE");
    if (user === undefined && password !== undefined) problems.push("SMTP_PASSWORD: needs SMTP_USER");
    // eslint-disable-next-line no-control-regex
    if (user !== undefined && /[\u0000-\u001f\u007f]/.test(user)) problems.push("SMTP_USER: must not contain control characters");
    const from = get(env, "SMTP_FROM");
    if (from === undefined) problems.push("SMTP_FROM: required with SMTP_HOST");
    else if (!ADDR_SPEC.test(from)) problems.push("SMTP_FROM: must be one address, with no display name");
    const domains = csv(get(env, "SMTP_ALLOWED_DOMAINS") ?? "").map((d) => d.toLowerCase());
    if (domains.some((d) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d))) problems.push("SMTP_ALLOWED_DOMAINS: must be a comma list of domains such as example.test (no @, space or wildcard)");
    const timeout = int("SMTP_TIMEOUT", 1, 120, 20);
    if (from !== undefined && ADDR_SPEC.test(from) && (tls === "starttls" || tls === "tls" || tls === "none"))
      smtp = { host: host.toLowerCase(), port, tls, ...(user !== undefined ? { user } : {}), ...(password !== undefined ? { password } : {}), from, allowedDomains: domains, timeoutMs: timeout * 1000 };
  }

  // lower case, and at most one trailing dot removed from the host part (a second one stays and is refused below)
  const hosts = csv(get(env, "WEBHOOK_ALLOWED_HOSTS") ?? "").map((h) => h.toLowerCase().replace(/^([^:]*?)\.(?=:|$)/, "$1"));
  const badHost = (h: string): boolean => {
    const [name = "", port, extra] = h.split(":") as [string, string | undefined, string | undefined];
    return extra !== undefined || !HOST_NAME.test(name) || isIP(name) !== 0 || (port !== undefined && intInRange(port, 1, 65535) === undefined);
  };
  if (hosts.some(badHost)) problems.push("WEBHOOK_ALLOWED_HOSTS: must be a comma list of host or host:port (a name, no scheme, path or address)");
  let allowedNetworks: Networks | undefined;
  const nets = get(env, "WEBHOOK_ALLOWED_NETWORKS") ?? "";
  if (csv(nets).length > 0) {
    const r = parseNetworks(nets);
    if (!r.ok) problems.push("WEBHOOK_ALLOWED_NETWORKS: must be a comma list of CIDR ranges or addresses inside the private or loopback ranges, holding no metadata address");
    else allowedNetworks = r.networks;
  }
  const webhook = { allowedHosts: hosts, allowedNetworks, timeoutMs: int("WEBHOOK_TIMEOUT", 1, 60, 10) * 1000 };
  const notify = { emailPerHour: int("NOTIFY_EMAIL_PER_HOUR", 0, 1_000_000, 100), emailPerRecipientDay: int("NOTIFY_EMAIL_PER_RECIPIENT_DAY", 0, 100_000, 20), webhookPerHour: int("NOTIFY_WEBHOOK_PER_HOUR", 0, 1_000_000, 120) };
  return { scheduler, max, minPeriodMinutes, misfireGraceMinutes, ...(smtp ? { smtp } : {}), webhook, notify };
}

export function loadConfig(env: Env, command: Command): Config {
  const problems: string[] = [];
  const uses = {
    port: command === "serve" || command === "healthcheck",
    host: command === "serve",
    shutdown: command === "serve",
    level: command !== "healthcheck",
    migrate: command === "serve",
    db: command !== "healthcheck",
  };

  let port = 8080;
  const rawPort = get(env, "PORT");
  if (uses.port && rawPort !== undefined) {
    const n = intInRange(rawPort, 1, 65535);
    if (n === undefined) problems.push("PORT: must be an integer from 1 to 65535");
    else port = n;
  }

  let host = "0.0.0.0";
  const rawHost = get(env, "HOST");
  if (uses.host && rawHost !== undefined) {
    if (isIP(rawHost) === 0) problems.push("HOST: must be an IP address");
    else host = rawHost;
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

  let resourceAccessDefault: Config["resourceAccessDefault"] = "open";
  const rawAccess = get(env, "RESOURCE_ACCESS_DEFAULT");
  if (rawAccess === "restricted") resourceAccessDefault = "restricted";
  else if (rawAccess !== undefined && rawAccess !== "open") problems.push("RESOURCE_ACCESS_DEFAULT: must be open or restricted");
  let authToken = "";
  let authMode: Config["authMode"] = "token";
  let oidc: OidcConfig | undefined;
  let secretKey: Buffer = Buffer.alloc(0);
  let secretKeyPrevious: Buffer | undefined;
  /** SECRET_KEY and SECRET_KEY_PREVIOUS: same rules for both; a previous key equal to the current one is refused. */
  const readKeys = (): void => {
    const rawKey = secret(env, "SECRET_KEY", problems);
    if (rawKey !== undefined) {
      const key = parseKey(rawKey);
      const weak = key ? weakKey(key) : undefined;
      if (!key) problems.push("SECRET_KEY: must be 64 hex characters or base64 of exactly 32 bytes (value not shown)");
      else if (weak) problems.push(`SECRET_KEY: refused, ${weak}; ${GENERATE} (value not shown)`);
      else secretKey = key;
    }
    const rawPrev = secret(env, "SECRET_KEY_PREVIOUS", problems, true);
    if (rawPrev !== undefined) {
      const key = parseKey(rawPrev);
      const weak = key ? weakKey(key) : undefined;
      if (!key) problems.push("SECRET_KEY_PREVIOUS: must be 64 hex characters or base64 of exactly 32 bytes (value not shown)");
      else if (weak) problems.push(`SECRET_KEY_PREVIOUS: refused, ${weak}; ${GENERATE} (value not shown)`);
      else if (secretKey.length > 0 && key.equals(secretKey)) problems.push("SECRET_KEY_PREVIOUS: refused, it is the same key as SECRET_KEY; remove it or set the old key (value not shown)");
      else secretKeyPrevious = key;
    }
  };
  if (command === "rekey") readKeys();
  let sandbox: Config["sandbox"];
  let publicUrl: string | undefined;
  let sessionTtl = 28_800;
  let queryTimeoutMs = 15_000;
  let queryMaxRows = 10_000;
  const queryGuard: Config["queryGuard"] = { maxCost: 1_000_000, maxEstimatedRows: 5_000_000, explainTimeoutMs: 3000 };
  const queryJoins: Config["queryJoins"] = { maxJoins: 4, indexHintRows: 100_000 };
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
    const OIDC_ONLY = ["OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET", "OIDC_CLIENT_SECRET_FILE", "OIDC_SCOPES", "OIDC_ROLE_CLAIM", "OIDC_GROUP_CLAIM", "OIDC_ROLE_MAP", "OIDC_DEFAULT_ROLE", "OIDC_PROVIDER_NAME"];
    if (authMode === "token") {
      for (const name of OIDC_ONLY) if (get(env, name) !== undefined) problems.push(`${name}: only valid with AUTH_MODE=oidc`);
      sessionTtl = sessionTtlOf(env, problems);
    } else {
      oidc = oidcConfig(env, problems);
    }
    publicUrl = oidc?.publicUrl;
    if (oidc) sessionTtl = oidc.sessionTtl;
    const rawPublic = get(env, "PUBLIC_URL");
    if (authMode === "token" && rawPublic !== undefined) publicUrl = publicOrigin(rawPublic, true, problems) || undefined;
    readKeys();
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
    const rawJoins = get(env, "QUERY_MAX_JOINS");
    if (rawJoins !== undefined) {
      const n = intInRange(rawJoins, 0, 4);
      if (n === undefined) problems.push("QUERY_MAX_JOINS: must be an integer from 0 to 4 (0 is off)");
      else queryJoins.maxJoins = n;
    }
    const rawHint = get(env, "QUERY_INDEX_HINT_ROWS");
    if (rawHint !== undefined) {
      const n = intInRange(rawHint, 0, 1_000_000_000_000);
      if (n === undefined) problems.push("QUERY_INDEX_HINT_ROWS: must be an integer from 0 to 1000000000000 (0 is off)");
      else queryJoins.indexHintRows = n;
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

  const limits: Config["limits"] = { requests: 600, model: 20, authFailures: 10, sourceTest: 20, sourceTestGlobal: 60, export: 30, jobActions: 10, trust: undefined, runsPerActor: 4, runsPerSource: 8 };
  let sourcePoolSize = 8;
  const budgets: Config["budgets"] = { sourceQueries: 0, modelTokens: 0 };
  let metricsPort: number | undefined;
  let sourceAllowedNetworks: Networks | undefined;
  let metricsHost = host;
  if (command === "serve") {
    const rawMetricsHost = get(env, "METRICS_HOST");
    if (rawMetricsHost !== undefined) {
      if (isIP(rawMetricsHost) === 0) problems.push("METRICS_HOST: must be an IP address");
      else metricsHost = rawMetricsHost;
    }
    const rawNets = get(env, "SOURCE_ALLOWED_NETWORKS");
    if (rawNets !== undefined) {
      const r = parseSourceNetworks(rawNets);
      if (!r.ok) problems.push("SOURCE_ALLOWED_NETWORKS: must be a comma list of CIDR ranges or addresses, holding no metadata address");
      else if (r.networks.length > 0) sourceAllowedNetworks = r.networks;
    }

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
    limits.jobActions = num("RATE_LIMIT_JOB_ACTIONS", 100_000) ?? limits.jobActions;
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

  const jobs = command === "serve" ? jobsConfig(env, problems) : jobsConfig({}, []);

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
  return { databaseUrl, port, host, shutdownTimeout, logLevel, autoMigrate, authMode, resourceAccessDefault, ...(oidc ? { oidc } : {}), ...(publicUrl ? { publicUrl } : {}), authToken, secretKey, ...(secretKeyPrevious ? { secretKeyPrevious } : {}), sessionTtl, ...(sandbox ? { sandbox } : {}), queryTimeoutMs, queryMaxRows, queryGuard, queryJoins, model, ...(staticDir ? { staticDir } : {}), limits, sourcePoolSize, budgets, ...(metricsPort ? { metricsPort } : {}), metricsHost, ...(sourceAllowedNetworks ? { sourceAllowedNetworks } : {}), jobs };
}
