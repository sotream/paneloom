import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The thirteenth generation of the upgrade fixture: a store with migrations up to 0016 (fixtures/upgrade/README.md).
// The dump is a pure pg_dump, so the rows it lacks (jobs, a first version with an actor) are inserted here, before 0017 runs.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0016-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);
const one = async <T>(sql: string, args: unknown[] = []) => (await q<T>(sql, args))[0] as T;
const DOC = JSON.stringify({ title: "t", version: 2, widgets: [] });

describe("a store written before migration 0017", () => {
  it("applies 0017: every row open, owners backfilled, jobs get the creator columns, lists unchanged, access audit kind allowed", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    await expect(q("INSERT INTO audit (kind, status, duration_ms) VALUES ('access', 'ok', 0)")).rejects.toThrow(/audit_kind_check/);

    const { source_id } = await one<{ source_id: string }>("SELECT source_id FROM dashboards LIMIT 1");
    // rows the dump lacks: a dashboard whose first version has an actor, one whose first version has none, and two jobs
    const ins = async (title: string, actor: string | null) => {
      const { id } = await one<{ id: string }>("INSERT INTO dashboards (source_id, title, current_version) VALUES ($1, $2, 1) RETURNING id", [source_id, title]);
      await q("INSERT INTO dashboard_versions (dashboard_id, version, reason, document, actor_id, actor_kind, actor_label) VALUES ($1, 1, 'create', $2, $3, $4, $5)", [id, DOC, actor, actor && "user", actor && "ann"]);
      return id;
    };
    const withActor = await ins("with actor", "u_0123456789abcdef0123456789abcdef");
    const noActor = await ins("no actor", null);
    const oddKind = await ins("odd kind", "u_other");
    await q("UPDATE dashboard_versions SET actor_kind = 'job' WHERE dashboard_id = $1", [oddKind]);
    const job = (name: string, by: [string, string, string] | [null, null, null]) =>
      q("INSERT INTO jobs (kind, name, dashboard_id, schedule, created_by_id, created_by_kind, created_by_label) VALUES ('alert', $1, $2, '{}', $3, $4, $5) RETURNING id", [name, withActor, ...by]).then((r) => (r[0] as { id: string }).id);
    const withCreator = await job("with creator", ["u_0123456789abcdef0123456789abcdef", "user", "ann"]);
    const nullCreator = await job("null creator", [null, null, null]);

    const before = {
      dashboards: await q("SELECT id, source_id, title, current_version FROM dashboards ORDER BY id"),
      sources: await q("SELECT id, key, name, type FROM sources ORDER BY id"),
      audit: await q("SELECT id, kind FROM audit ORDER BY id"),
      firstActors: await q("SELECT dashboard_id AS id, actor_id, actor_kind FROM dashboard_versions WHERE version = 1 ORDER BY dashboard_id"),
    };
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());

    // lists equal, everything open
    expect(await q("SELECT id, source_id, title, current_version FROM dashboards ORDER BY id")).toEqual(before.dashboards);
    expect(await q("SELECT id, key, name, type FROM sources ORDER BY id")).toEqual(before.sources);
    expect(await q("SELECT id, kind FROM audit ORDER BY id")).toEqual(before.audit);
    expect(await q("SELECT count(*)::int AS n FROM dashboards WHERE access <> 'open'")).toEqual([{ n: 0 }]);
    expect(await q("SELECT count(*)::int AS n FROM sources WHERE access <> 'open'")).toEqual([{ n: 0 }]);

    // owner_id is the actor of version 1, NULL when there is none
    const known = (r: Record<string, unknown>) => r.actor_id !== null && ["user", "token", "static"].includes(r.actor_kind as string);
    expect(await q("SELECT id, owner_id, owner_kind FROM dashboards ORDER BY id")).toEqual(
      before.firstActors.map((r) => ({ id: r.id, owner_id: known(r) ? r.actor_id : null, owner_kind: known(r) ? r.actor_kind : null })),
    );
    expect(await q("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [withActor])).toEqual([{ owner_id: "u_0123456789abcdef0123456789abcdef", owner_kind: "user" }]);
    expect(await q("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [noActor])).toEqual([{ owner_id: null, owner_kind: null }]);

    expect(await q("SELECT owner_id, owner_kind FROM dashboards WHERE id = $1", [oddKind])).toEqual([{ owner_id: null, owner_kind: null }]);

    // jobs that existed before: no groups, no role, creator columns untouched
    expect(await q("SELECT id, created_by_groups, created_by_role, created_by_id FROM jobs ORDER BY name")).toEqual([
      { id: nullCreator, created_by_groups: [], created_by_role: null, created_by_id: null },
      { id: withCreator, created_by_groups: [], created_by_role: null, created_by_id: "u_0123456789abcdef0123456789abcdef" },
    ]);

    // the new tables exist and are empty; the access audit kind is allowed, an unknown one is not
    for (const t of ["dashboard_grants", "source_grants", "people"]) expect(await q(`SELECT count(*)::int AS n FROM ${t}`)).toEqual([{ n: 0 }]);
    await q("INSERT INTO audit (kind, status, duration_ms) VALUES ('access', 'ok', 0)");
    await expect(q("INSERT INTO audit (kind, status, duration_ms) VALUES ('nope', 'ok', 0)")).rejects.toThrow(/audit_kind_check/);
  });

  it("owner_id and owner_kind are both set or both NULL; kinds and grant levels are checked", async () => {
    const { id } = await one<{ id: string }>("SELECT id FROM dashboards LIMIT 1");
    await expect(q("UPDATE dashboards SET owner_id = 'x', owner_kind = NULL WHERE id = $1", [id])).rejects.toThrow(/dashboards_owner_pair/);
    await expect(q("UPDATE dashboards SET owner_id = 'x', owner_kind = 'job' WHERE id = $1", [id])).rejects.toThrow(/owner_kind_check/);
    await expect(q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, 'user', 'p', 'use')", [id])).rejects.toThrow(/level_check/);
    await expect(q("INSERT INTO source_grants (source_id, principal_kind, principal_id, level) SELECT id, 'user', 'p', 'view' FROM sources LIMIT 1")).rejects.toThrow(/level_check/);
  });

  it("grants are unique per principal and go with their resource", async () => {
    const { id } = await one<{ id: string }>("SELECT id FROM dashboards LIMIT 1");
    const g = (kind: string) => q("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, 'p1', 'view')", [id, kind]);
    await g("user");
    await g("group");
    await expect(g("user")).rejects.toThrow(/dashboard_grants_dashboard_id_principal_kind_principal_id_key/);
    await q("DELETE FROM dashboards WHERE id = $1", [id]);
    expect(await q("SELECT count(*)::int AS n FROM dashboard_grants")).toEqual([{ n: 0 }]);
  });
});
