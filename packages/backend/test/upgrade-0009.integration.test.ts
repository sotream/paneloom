import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// The sixth generation of the upgrade fixture: a store with migrations up to 0009 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for the `delete` audit kind.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0009-v2.sql");
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));
const insert = (kind: string) =>
  withClient((x) => x.query("INSERT INTO audit (kind, status, duration_ms) VALUES ($1, 'ok', 0)", [kind]));

describe("a store written before migration 0010", () => {
  it("applies 0010: old audit rows stay, kind delete is allowed, an unknown kind is still refused", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    await expect(insert("delete")).rejects.toThrow(/audit_kind_check/);
    const before = await withClient(async (x) => (await x.query("SELECT id, kind FROM audit ORDER BY id")).rows);
    expect(before.length).toBeGreaterThan(0);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(await withClient(async (x) => (await x.query("SELECT id, kind FROM audit ORDER BY id")).rows)).toEqual(before);
    await insert("delete");
    await expect(insert("nope")).rejects.toThrow(/audit_kind_check/);
  });
});
