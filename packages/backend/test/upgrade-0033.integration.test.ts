import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The thirtieth generation of the upgrade fixture: a store with migrations up to 0033 (fixtures/upgrade/README.md).
// Migration 0034 adds `value_rules.previous` (merge-values-on-rules-page).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0033-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0034", () => {
  it("applies 0034: a rule written before has nothing to undo", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 33 }, (_, i) => i + 1));
    const [source] = await q<{ id: string }>("SELECT id FROM sources LIMIT 1");
    await q("INSERT INTO value_rules (source_id, kind, table_name, column_name, name, \"values\") VALUES ($1, 'merge', 'leads', 'status', 'new', '[\"new\"]')", [source!.id]);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT previous FROM value_rules")).toEqual([{ previous: null }]);
  });
});
