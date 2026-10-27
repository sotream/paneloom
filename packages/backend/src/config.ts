import { readFileSync, statSync } from "node:fs";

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
] as const;

export interface Config {
  databaseUrl: string;
  port: number;
  shutdownTimeout: number;
  logLevel: LogLevel;
  autoMigrate: boolean;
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
function secret(env: Env, name: string, problems: string[]): string | undefined {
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
  if (direct === undefined) {
    problems.push(`${name}: required (set ${name} or ${name}_FILE)`);
  }
  return direct;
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

  if (problems.length > 0) throw new ConfigError(problems);
  return { databaseUrl, port, shutdownTimeout, logLevel, autoMigrate };
}
