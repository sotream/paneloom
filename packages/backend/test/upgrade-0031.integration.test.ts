import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-eighth generation of the upgrade fixture: a store with migrations up to 0031 (fixtures/upgrade/README.md).
// Migration 0032 adds `row_rules` and the chat outcomes of a row finding (add-leave-out-rows).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0031-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0032", () => {
  it("applies 0032: the row rules table and the two outcomes", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    const [source] = await q<{ id: string }>("SELECT id FROM sources LIMIT 1");
    const insert = () => q("INSERT INTO row_rules (source_id, table_name, column_name, test, kind) VALUES ($1, 'leads', 'created_at', 'after_today', 'leave_out')", [source!.id]);
    await insert();
    await expect(insert()).rejects.toThrow(/unique/i);
    const [dashboard] = await q<{ id: string }>("SELECT id FROM dashboards LIMIT 1");
    for (const outcome of ["propose_rows", "rows_decided"]) await q("INSERT INTO dashboard_messages (dashboard_id, role, text, outcome) VALUES ($1, 'assistant', 't', $2)", [dashboard!.id, outcome]);
  });
});
