import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twentieth generation of the upgrade fixture: a store with migrations up to 0023 (fixtures/upgrade/README.md).
// Migration 0024 adds the nullable `dashboard_messages.base_version`: every message of an upgraded store reads null.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0023-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0024", () => {
  it("applies 0024: messages gain a nullable base_version and the old rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
    ]);
    const dash = (await q<{ id: string }>("SELECT id FROM dashboards LIMIT 1"))[0]!.id;
    await q("INSERT INTO dashboard_messages (dashboard_id, role, text, widget_id) VALUES ($1, 'user', 'Old message', 'w1')", [dash]);
    const cols = "id, seq, dashboard_id, role, text, outcome, widget_id, version, detail, actor_id, actor_kind, actor_label, at";
    const before = await q(`SELECT ${cols} FROM dashboard_messages ORDER BY seq`);
    expect(before.length).toBe(1);
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 23 ORDER BY version")).toEqual(sums);

    expect(await q(`SELECT ${cols} FROM dashboard_messages ORDER BY seq`)).toEqual(before);
    expect(await q("SELECT is_nullable, data_type FROM information_schema.columns WHERE table_name = 'dashboard_messages' AND column_name = 'base_version'")).toEqual([{ is_nullable: "YES", data_type: "integer" }]);
    expect(await q("SELECT count(*)::int AS n FROM dashboard_messages WHERE base_version IS NOT NULL")).toEqual([{ n: 0 }]);
  });
});
