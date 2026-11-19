import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The fourteenth generation of the upgrade fixture: a store with migrations up to 0017 (fixtures/upgrade/README.md).
// Migration 0018 adds `people.role`: every person of the fixture is listed with no role until they sign in again.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0017-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0018", () => {
  it("applies 0018: people get a role column, existing people have no role, the grant lists are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
    ]);
    await q("INSERT INTO people (id, label) VALUES ('u_before_0018', 'before')");
    // a grant of each table, written by the code before 0018, so the snapshot is not empty
    const dash = (await q<{ id: string }>("SELECT id FROM dashboards ORDER BY id LIMIT 1"))[0]!.id;
    const src = (await q<{ id: string }>("SELECT id FROM sources ORDER BY id LIMIT 1"))[0]!.id;
    await q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, principal_label, level) VALUES ($1, 'user', 'u_before_0018', 'before', 'edit')", [dash]);
    await q("INSERT INTO source_grants (source_id, principal_kind, principal_id, principal_label, level) VALUES ($1, 'group', 'analytics', 'analytics', 'use')", [src]);
    const grantsOf = () =>
      Promise.all([
        q("SELECT id, dashboard_id, principal_kind, principal_id, principal_label, level, created_at, updated_at FROM dashboard_grants ORDER BY id"),
        q("SELECT id, source_id, principal_kind, principal_id, principal_label, level, created_at, updated_at FROM source_grants ORDER BY id"),
      ]);
    const before = { people: await q("SELECT id, label FROM people ORDER BY id"), grants: await grantsOf() };
    expect(before.grants[0]).toHaveLength(1);
    expect(before.grants[1]).toHaveLength(1);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());

    expect(await q("SELECT id, label, role FROM people ORDER BY id")).toEqual(before.people.map((r) => ({ ...r, role: null })));
    // the grant rows are the same rows, byte for byte in the columns they had
    expect(await grantsOf()).toEqual(before.grants);
    expect(await q("SELECT count(*)::int AS n FROM dashboards WHERE access <> 'open'")).toEqual([{ n: 0 }]);
  });
});
