import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-sixth generation of the upgrade fixture: a store with migrations up to 0029 (fixtures/upgrade/README.md).
// Migration 0030 adds `sessions` and `people.groups`, and copies role and groups from the newest job stamp of a person with no role (security-before-public).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0029-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0030", () => {
  it("applies 0030: sessions exist and the people take the newest stamp of their jobs", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 29 }, (_, i) => i + 1));
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");
    const dash = (await q<{ id: string }>("SELECT id FROM dashboards LIMIT 1"))[0]!.id;
    // a person with no role and two jobs with different stamps, a person who has a role, a person with no job
    await q("INSERT INTO people (id, label, role) VALUES ('u_none', 'None', NULL), ('u_has', 'Has', 'admin'), ('u_idle', 'Idle', NULL)");
    const job = (name: string, by: string, role: string, groups: string[], at: string) =>
      q("INSERT INTO jobs (kind, name, dashboard_id, widget_id, schedule, created_by_id, created_by_kind, created_by_label, created_by_role, created_by_groups, created_at) VALUES ('alert', $1, $2, 'w', '{}', $3, 'user', 'x', $4, $5, $6)", [name, dash, by, role, groups, at]);
    await job("old", "u_none", "viewer", ["a"], "2026-01-01");
    await job("new", "u_none", "editor", ["finance"], "2026-02-01");
    await job("other", "u_has", "viewer", ["z"], "2026-03-01");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 29 ORDER BY version")).toEqual(sums);

    expect(await q("SELECT count(*)::int AS n FROM sessions")).toEqual([{ n: 0 }]);
    expect(await q("SELECT id, role, groups FROM people ORDER BY id")).toEqual([
      { id: "u_has", role: "admin", groups: ["z"] },
      { id: "u_idle", role: null, groups: [] },
      { id: "u_none", role: "editor", groups: ["finance"] },
    ]);
  });
});
