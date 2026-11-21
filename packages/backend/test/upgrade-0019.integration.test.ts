import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The sixteenth generation of the upgrade fixture: a store with migrations up to 0019 (fixtures/upgrade/README.md).
// Migration 0020 adds `settings.quality_signals`: an upgraded store has it on.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0019-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0020", () => {
  it("applies 0020: the setting is on and the rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
    ]);
    const cols = "dashboard_id, version, reason, document, request, widget_id, change, actor_id, actor_kind, actor_label, created_at";
    const before = await q(`SELECT ${cols} FROM dashboard_versions ORDER BY dashboard_id, version`);
    expect(before.length).toBeGreaterThan(0);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());

    expect(await q(`SELECT ${cols} FROM dashboard_versions ORDER BY dashboard_id, version`)).toEqual(before);
    expect(await q("SELECT quality_signals FROM settings WHERE id = 1")).toEqual([{ quality_signals: true }]);
  });
});
