import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-fifth generation of the upgrade fixture: a store with migrations up to 0028 (fixtures/upgrade/README.md).
// Migration 0029 adds `settings.rp_logout boolean NOT NULL DEFAULT false` (rp-logout-setting); the setting is off for an existing installation.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0028-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0029", () => {
  it("applies 0029: old rows are unchanged and rp_logout is false", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    const versions = await q("SELECT dashboard_id, version, reason, document FROM dashboard_versions ORDER BY dashboard_id, version");
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 28 ORDER BY version")).toEqual(sums);
    expect(await q("SELECT dashboard_id, version, reason, document FROM dashboard_versions ORDER BY dashboard_id, version")).toEqual(versions);

    expect(await q("SELECT rp_logout FROM settings")).toEqual([{ rp_logout: false }]);
  });
});
