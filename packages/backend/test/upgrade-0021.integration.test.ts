import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The eighteenth generation of the upgrade fixture: a store with migrations up to 0021 (fixtures/upgrade/README.md).
// Migration 0022 adds the nullable `sources.table_count` (0 or more): every source of an upgraded store reads null.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0021-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0022", () => {
  it("applies 0022: sources gain a nullable table_count and the rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 21 }, (_, i) => i + 1));
    const cols = "id, key, name, type, pg_schema, currency";
    const before = await q(`SELECT ${cols} FROM sources ORDER BY id`);
    expect(before.length).toBeGreaterThan(0);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());

    expect(await q(`SELECT ${cols} FROM sources ORDER BY id`)).toEqual(before);
    expect(await q("SELECT is_nullable, data_type FROM information_schema.columns WHERE table_name = 'sources' AND column_name = 'table_count'")).toEqual([{ is_nullable: "YES", data_type: "integer" }]);
    expect(await q("SELECT count(*)::int AS n FROM sources WHERE table_count IS NOT NULL")).toEqual([{ n: 0 }]);
    const id = before[0]!.id;
    await expect(q("UPDATE sources SET table_count = -1 WHERE id = $1", [id])).rejects.toThrow();
    await q("UPDATE sources SET table_count = 0 WHERE id = $1", [id]);
    expect(await q("SELECT table_count FROM sources WHERE id = $1", [id])).toEqual([{ table_count: 0 }]);
  });
});
