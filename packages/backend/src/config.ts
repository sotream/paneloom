import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BlockList } from "node:net";
import { loadModelConfig, type ModelConfig } from "@paneloom/model";
import { parseTrustProxy } from "./limits/address.js";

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
  "SECRET_KEY",
  "SECRET_KEY_FILE",
  "SANDBOX_WRITER_URL",
  "SANDBOX_WRITER_URL_FILE",
  "SANDBOX_READER_URL",
  "SANDBOX_READER_URL_FILE",
  "QUERY_TIMEOUT",
  "QUERY_MAX_ROWS",
  "STATIC_DIR",
  "RATE_LIMIT_REQUESTS",
  "RATE_LIMIT_MODEL",
  "RATE_LIMIT_AUTH_FAILURES",
  "TRUST_PROXY",
  "SOURCE_QUERY_BUDGET",
  "MODEL_TOKEN_BUDGET",
  "METRICS_PORT",
] as const;

export interface Config {
  databaseUrl: string;
  port: number;
  shutdownTimeout: number;
  logLevel: LogLevel;
  autoMigrate: boolean;
  authToken: string;
  /** 32 bytes. */
  secretKey: Buffer;
  sandbox?: { writerUrl: string; readerUrl: string };
  queryTimeoutMs: number;
  queryMaxRows: number;
  model: ModelConfig;
  /** Built app to serve; unset when there is none. */
  staticDir?: string;
  /** Per minute; 0 is off. `trust` lists the proxies whose `x-forwarded-for` is believed. */
  limits: { requests: number; model: number; authFailures: number; trust: BlockList | undefined };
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
  let secretKey: Buffer = Buffer.alloc(0);
  let sandbox: Config["sandbox"];
  let queryTimeoutMs = 15_000;
  let queryMaxRows = 10_000;
  let model: ModelConfig = { provider: "ollama", allowRemote: false, ollama: { host: "", model: "", timeoutMs: 0, numCtx: 0 } };
  if (command === "serve") {
    const token = secret(env, "AUTH_TOKEN", problems);
    if (token !== undefined) {
      if (/^[\x21-\x7e]{16,256}$/.test(token)) authToken = token;
      else problems.push("AUTH_TOKEN: must be 16 to 256 printable ASCII characters without whitespace (value not shown)");
    }
    const rawKey = secret(env, "SECRET_KEY", problems);
    if (rawKey !== undefined) {
      const key = parseKey(rawKey);
      if (key) secretKey = key;
      else problems.push("SECRET_KEY: must be 64 hex characters or base64 of exactly 32 bytes (value not shown)");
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
    const m = loadModelConfig(env);
    if (m.ok) model = m.config;
    else for (const e of m.errors) problems.push(`${e.variable}: ${e.message}`);
  }

  const limits: Config["limits"] = { requests: 600, model: 20, authFailures: 10, trust: undefined };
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
  return { databaseUrl, port, shutdownTimeout, logLevel, autoMigrate, authToken, secretKey, ...(sandbox ? { sandbox } : {}), queryTimeoutMs, queryMaxRows, model, ...(staticDir ? { staticDir } : {}), limits, budgets, ...(metricsPort ? { metricsPort } : {}) };
}
