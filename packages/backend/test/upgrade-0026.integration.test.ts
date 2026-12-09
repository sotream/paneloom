import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-third generation of the upgrade fixture: a store with migrations up to 0026 (fixtures/upgrade/README.md).
// Migration 0027 adds `dashboards.layout_revision integer NOT NULL DEFAULT 0` (widget-rows); old dashboards start at revision 0.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0026-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0027", () => {
  it("applies 0027: every dashboard is at layout revision 0 and the old rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 26 }, (_, i) => i + 1));
    const cols = "id, source_id, title, current_version, access, chat_from_seq";
    const before = await q(`SELECT ${cols} FROM dashboards ORDER BY id`);
    const versions = await q("SELECT dashboard_id, version, document FROM dashboard_versions ORDER BY dashboard_id, version");
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 26 ORDER BY version")).toEqual(sums);

    expect(await q(`SELECT ${cols} FROM dashboards ORDER BY id`)).toEqual(before);
    expect(await q("SELECT dashboard_id, version, document FROM dashboard_versions ORDER BY dashboard_id, version")).toEqual(versions);
    expect(await q("SELECT DISTINCT layout_revision FROM dashboards")).toEqual([{ layout_revision: 0 }]);
  });
});
