import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The nineteenth generation of the upgrade fixture: a store with migrations up to 0022 (fixtures/upgrade/README.md).
// Migration 0023 adds the nullable `audit.reason` ('budget_exceeded' or 'query_rejected'): every entry of an upgraded store reads null.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0022-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0023", () => {
  it("applies 0023: audit gains a nullable, checked reason and the old rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
    ]);
    await q("INSERT INTO audit (kind, status, duration_ms) VALUES ('run', 'rejected', 0)");
    const cols = "id, at, kind, status, duration_ms, source_id, dashboard_id, widget_id, text, sql, params, trace_id, actor_id";
    const before = await q(`SELECT ${cols} FROM audit ORDER BY id`);
    expect(before.length).toBeGreaterThan(1);
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 22 ORDER BY version")).toEqual(sums);

    expect(await q(`SELECT ${cols} FROM audit ORDER BY id`)).toEqual(before);
    expect(await q("SELECT is_nullable, data_type FROM information_schema.columns WHERE table_name = 'audit' AND column_name = 'reason'")).toEqual([{ is_nullable: "YES", data_type: "text" }]);
    expect(await q("SELECT count(*)::int AS n FROM audit WHERE reason IS NOT NULL")).toEqual([{ n: 0 }]);
    // the CHECK refuses any other value, and the two codes are accepted
    const ins = (reason: string | null) => q("INSERT INTO audit (kind, status, duration_ms, reason) VALUES ('run', 'rejected', 0, $1)", [reason]);
    await expect(ins("other")).rejects.toThrow();
    await ins("budget_exceeded");
    await ins("query_rejected");
    await ins(null);
  });
});
