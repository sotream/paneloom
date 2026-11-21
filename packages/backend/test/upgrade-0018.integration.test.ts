import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The fifteenth generation of the upgrade fixture: a store with migrations up to 0018 (fixtures/upgrade/README.md).
// Migration 0019 adds `dashboard_versions.restored_from` and `restored_from_at`: every stored version has neither.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0018-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0019", () => {
  it("applies 0019: existing versions have no restored version, the rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
    ]);
    const cols = "dashboard_id, version, reason, document, request, widget_id, change, actor_id, actor_kind, actor_label, created_at";
    const before = await q(`SELECT ${cols} FROM dashboard_versions ORDER BY dashboard_id, version`);
    expect(before.length).toBeGreaterThan(0);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());

    expect(await q(`SELECT ${cols} FROM dashboard_versions ORDER BY dashboard_id, version`)).toEqual(before);
    expect(await q("SELECT count(*)::int AS n FROM dashboard_versions WHERE restored_from IS NOT NULL OR restored_from_at IS NOT NULL")).toEqual([{ n: 0 }]);
  });
});
