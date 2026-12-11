import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-fourth generation of the upgrade fixture: a store with migrations up to 0027 (fixtures/upgrade/README.md).
// Migration 0028 adds `value_rules` and widens the `dashboard_messages.outcome` and `dashboard_versions.reason` checks (value-merge-rules).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0027-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0028", () => {
  it("applies 0028: old rows are unchanged, value_rules exists and the new outcome and reason are allowed", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    const versions = await q("SELECT dashboard_id, version, reason, document FROM dashboard_versions ORDER BY dashboard_id, version");
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 27 ORDER BY version")).toEqual(sums);
    expect(await q("SELECT dashboard_id, version, reason, document FROM dashboard_versions ORDER BY dashboard_id, version")).toEqual(versions);

    expect(await q("SELECT count(*)::int AS n FROM value_rules")).toEqual([{ n: 0 }]);
    const d = (await q<{ id: string }>("SELECT id FROM dashboards LIMIT 1"))[0]!.id;
    await q("INSERT INTO dashboard_messages (dashboard_id, role, text, outcome) VALUES ($1, 'assistant', 'x', 'propose_merge'), ($1, 'assistant', 'y', 'merged')", [d]);
    await q("INSERT INTO dashboard_versions (dashboard_id, version, reason, document) VALUES ($1, 99, 'merge', '{}')", [d]);
    await expect(q("INSERT INTO dashboard_versions (dashboard_id, version, reason, document) VALUES ($1, 100, 'nope', '{}')", [d])).rejects.toThrow();
  });
});
