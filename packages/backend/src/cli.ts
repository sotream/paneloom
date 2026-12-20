#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ConfigError, loadConfig, type Command } from "./config.js";
import { keyringOf } from "./crypto.js";
import { serve } from "./lifecycle.js";
import { createLogger, redact } from "./logger.js";
import { rekey } from "./rekey.js";
import { defaultMigrationsDir, migrate } from "./store/migrate.js";

export const USAGE = `Usage: paneloom [command]

Commands:
  serve                                      start the service (default)
  healthcheck [livez|readyz|startupz]        exit 0 if the local service answers 200
  migrate                                    apply pending database migrations
  rekey [--dry-run]                          re-encrypt stored credentials under SECRET_KEY

Options:
  -h, --help                                 show this help
`;

export interface Io {
  out: (s: string) => void;
  err: (s: string) => void;
}

const TARGETS = ["livez", "readyz", "startupz"];

async function healthcheck(env: NodeJS.ProcessEnv, target: string, io: Io): Promise<number> {
  const { port } = loadConfig(env, "healthcheck");
  try {
    const res = await fetch(`http://127.0.0.1:${port}/${target}`, {
      signal: AbortSignal.timeout(3000),
    });
    await res.body?.cancel();
    if (res.status === 200) return 0;
    io.err(`healthcheck failed: /${target} answered ${res.status}\n`);
  } catch (err) {
    io.err(`healthcheck failed: /${target} ${(err as Error).name}\n`);
  }
  return 1;
}

/** Runs one command. `serve` only returns on startup failure; it normally exits via signals. */
export async function run(argv: string[], env: NodeJS.ProcessEnv, io: Io): Promise<number> {
  const [first, ...rest] = argv;
  if (first === "--help" || first === "-h") {
    io.out(USAGE);
    return 0;
  }
  const command = first ?? "serve";
  if (!["serve", "healthcheck", "migrate", "rekey"].includes(command)) {
    io.err(`paneloom: unknown command "${command}"\n\n${USAGE}`);
    return 2;
  }
  const target = rest[0] ?? "livez";
  const dryRun = command === "rekey" && rest[0] === "--dry-run";
  if (rest.length > (command === "healthcheck" || dryRun ? 1 : 0) || (command === "healthcheck" && !TARGETS.includes(target))) {
    io.err(`paneloom: unexpected argument\n\n${USAGE}`);
    return 2;
  }
  try {
    if (command === "healthcheck") return await healthcheck(env, target, io);
    const config = loadConfig(env, command as Command);
    if (command === "serve") {
      await serve(config);
      return await new Promise<number>(() => {}); // runs until a signal exits the process
    }
    const log = createLogger(config.logLevel);
    if (command === "rekey") {
      try {
        return await rekey({ databaseUrl: config.databaseUrl, ring: keyringOf(config), dryRun, log, out: io.out, err: io.err });
      } catch (err) {
        io.err(`paneloom: rekey failed: ${redact((err as Error).message, config.databaseUrl)}\n`);
        return 1;
      }
    }
    try {
      await migrate({ databaseUrl: config.databaseUrl, dir: defaultMigrationsDir(), log });
    } catch (err) {
      io.err(`paneloom: migrate failed: ${redact((err as Error).message, config.databaseUrl)}\n`);
      return 1;
    }
    return 0;
  } catch (err) {
    if (err instanceof ConfigError) {
      io.err(err.format());
      return 1;
    }
    throw err;
  }
}

const isMain = (() => {
  try {
    return process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isMain) {
  const code = await run(process.argv.slice(2), process.env, {
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
  });
  process.exit(code);
}
