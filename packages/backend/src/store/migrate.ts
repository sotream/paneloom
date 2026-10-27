import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Log } from "../logger.js";
import { createMigrationClient } from "./pool.js";

export const MIGRATION_FILE = /^([0-9]{4})_([a-z0-9_]+)\.sql$/;
export const LOCK_TIMEOUT_MS = 60_000;

export const defaultMigrationsDir = (): string =>
  fileURLToPath(new URL("../../migrations", import.meta.url));

export interface Migration {
  version: number;
  name: string;
  sql: string;
  checksum: string;
}

export class MigrationError extends Error {}

export function loadMigrations(dir: string): Migration[] {
  const out: Migration[] = [];
  for (const file of readdirSync(dir).sort()) {
    const m = MIGRATION_FILE.exec(file);
    if (!m) continue;
    const bytes = readFileSync(join(dir, file));
    out.push({
      version: Number(m[1]),
      name: m[2] as string,
      sql: bytes.toString("utf8"),
      checksum: createHash("sha256").update(bytes).digest("hex"),
    });
  }
  return out.sort((a, b) => a.version - b.version);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LOCK_SQL = "SELECT pg_try_advisory_lock(hashtextextended('paneloom:migrate', 0)) AS ok";

export interface MigrateOptions {
  databaseUrl: string;
  dir: string;
  log: Log;
  lockTimeoutMs?: number;
}

/** Applies every pending migration, in order, one transaction each, under an advisory lock. */
export async function migrate(opts: MigrateOptions): Promise<void> {
  const { log } = opts;
  const migrations = loadMigrations(opts.dir);
  const client = createMigrationClient(opts.databaseUrl);
  client.on("error", () => {});
  await client.connect();
  try {
    const deadline = Date.now() + (opts.lockTimeoutMs ?? LOCK_TIMEOUT_MS);
    for (;;) {
      const r = await client.query<{ ok: boolean }>(LOCK_SQL);
      if (r.rows[0]?.ok) break;
      if (Date.now() >= deadline) {
        throw new MigrationError("could not get the migration lock within 60 seconds");
      }
      await sleep(200);
    }
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         version integer PRIMARY KEY,
         name text NOT NULL,
         checksum text NOT NULL,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const recorded = await client.query<{ version: number; checksum: string }>(
      "SELECT version, checksum FROM schema_migrations",
    );
    const sums = new Map(recorded.rows.map((r) => [r.version, r.checksum]));
    for (const m of migrations) {
      const have = sums.get(m.version);
      if (have !== undefined && have !== m.checksum) {
        const v = String(m.version).padStart(4, "0");
        throw new MigrationError(`migration ${v} (version ${m.version}) was changed after it was applied`);
      }
    }
    const pending = migrations.filter((m) => !sums.has(m.version));
    if (pending.length === 0) log.info("no pending migrations");
    for (const m of pending) {
      try {
        await client.query("BEGIN");
        await client.query(m.sql);
        await client.query(
          "INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)",
          [m.version, m.name, m.checksum],
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      }
      log.info({ version: m.version, name: m.name }, "migration applied");
    }
  } finally {
    await client.end().catch(() => {});
  }
}
