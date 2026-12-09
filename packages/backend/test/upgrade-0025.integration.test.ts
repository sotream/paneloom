import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-second generation of the upgrade fixture: a store with migrations up to 0025 (fixtures/upgrade/README.md).
// Migration 0026 adds the nullable `dashboards.chat_from_seq`; old dashboards have no cut.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0025-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0026", () => {
  it("applies 0026: the column is added empty and the old rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    ]);
    const cols = "id, source_id, title, current_version, access";
    const before = await q(`SELECT ${cols} FROM dashboards ORDER BY id`);
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 25 ORDER BY version")).toEqual(sums);

    expect(await q(`SELECT ${cols} FROM dashboards ORDER BY id`)).toEqual(before);
    expect(await q("SELECT count(*)::int AS n FROM dashboards WHERE chat_from_seq IS NOT NULL")).toEqual([{ n: 0 }]);
  });
});
