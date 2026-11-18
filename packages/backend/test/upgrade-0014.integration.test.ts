import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The eleventh generation of the upgrade fixture: a store with migrations up to 0014 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for the `mysql` source type and `sources.flavor`.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0014-v2.sql");
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));
const insert = (type: string, flavor: string | null) =>
  withClient((x) => x.query("INSERT INTO sources (key, name, type, flavor) VALUES ($1, 'n', $2, $3)", [`k_${Math.random().toString(36).slice(2, 8)}`, type, flavor]));

describe("a store written before migration 0015", () => {
  it("applies 0015: old sources stay with a null flavor, a mysql source can be stored, an unknown type or flavor cannot", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    await expect(withClient((x) => x.query("INSERT INTO sources (key, name, type) VALUES ('k_before', 'n', 'mysql')"))).rejects.toThrow(/sources_type_check/);
    const sources = await withClient(async (x) => (await x.query("SELECT id, key, type, config_ciphertext FROM sources ORDER BY id")).rows);
    expect(sources.length).toBeGreaterThan(0);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual(migrationVersions());
    expect(await withClient(async (x) => (await x.query("SELECT id, key, type, config_ciphertext FROM sources ORDER BY id")).rows)).toEqual(sources);
    expect((await withClient(async (x) => (await x.query("SELECT flavor FROM sources")).rows)).every((r: { flavor: string | null }) => r.flavor === null)).toBe(true);
    await insert("mysql", "mysql");
    await insert("mysql", "mariadb");
    await insert("postgres", null);
    await expect(insert("oracle", null)).rejects.toThrow(/sources_type_check/);
    await expect(insert("mysql", "percona")).rejects.toThrow(/sources_flavor_check/);
  });
});
