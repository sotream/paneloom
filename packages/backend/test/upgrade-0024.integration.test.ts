import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-first generation of the upgrade fixture: a store with migrations up to 0024 (fixtures/upgrade/README.md).
// Migration 0025 rebuilds `audit_kind_check` so that the kind `settings` is accepted; old entries are unchanged.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0024-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0025", () => {
  it("applies 0025: an audit entry of kind settings can be written and the old rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
    ]);
    await q("INSERT INTO audit (id, kind, status, duration_ms, text) VALUES (gen_random_uuid(), 'access', 'ok', 0, 'Old entry')");
    await expect(q("INSERT INTO audit (id, kind, status, duration_ms) VALUES (gen_random_uuid(), 'settings', 'ok', 0)")).rejects.toThrow(/audit_kind_check/);
    const cols = "id, kind, status, duration_ms, text";
    const before = await q(`SELECT ${cols} FROM audit ORDER BY id`);
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 24 ORDER BY version")).toEqual(sums);

    expect(await q(`SELECT ${cols} FROM audit ORDER BY id`)).toEqual(before);
    await q("INSERT INTO audit (id, kind, status, duration_ms, text) VALUES (gen_random_uuid(), 'settings', 'ok', 0, 'Sample values: on')");
    expect(await q("SELECT count(*)::int AS n FROM audit WHERE kind = 'settings'")).toEqual([{ n: 1 }]);
  });
});
