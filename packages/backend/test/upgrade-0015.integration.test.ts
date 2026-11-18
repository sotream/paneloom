import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twelfth generation of the upgrade fixture: a store with migrations up to 0015 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for the job audit kinds.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0015-v2.sql");
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));
const insert = (kind: string) => withClient((x) => x.query("INSERT INTO audit (kind, status, duration_ms) VALUES ($1, 'ok', 0)", [kind]));

describe("a store written before migration 0016", () => {
  it("applies 0016: old rows stay, the new tables are empty, the job audit kinds are allowed, an unknown kind is not", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    await expect(insert("alert")).rejects.toThrow(/audit_kind_check/);
    const dashboards = await withClient(async (x) => (await x.query("SELECT id, current_version FROM dashboards ORDER BY id")).rows);
    const audit = await withClient(async (x) => (await x.query("SELECT id, kind FROM audit ORDER BY id")).rows);
    expect(dashboards.length).toBeGreaterThan(0);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual(migrationVersions());
    expect(await withClient(async (x) => (await x.query("SELECT id, current_version FROM dashboards ORDER BY id")).rows)).toEqual(dashboards);
    expect(await withClient(async (x) => (await x.query("SELECT id, kind FROM audit ORDER BY id")).rows)).toEqual(audit);
    for (const t of ["jobs", "job_runs", "deliveries", "job_webhooks", "webhook_destinations"]) {
      expect(await withClient(async (x) => (await x.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n)).toBe(0);
    }
    for (const k of ["export", "replace", "alert", "report", "notify", "job"]) await insert(k);
    await expect(insert("nope")).rejects.toThrow(/audit_kind_check/);
  });
});
