import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-eighth generation of the upgrade fixture: a store with migrations up to 0031 (fixtures/upgrade/README.md).
// Migration 0032 adds `value_rules.renamed_by_*`, empty on a rule that exists before it (merged-spelling-fixes).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0031-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0032", () => {
  it("applies 0032: a rule that exists has no renamer and keeps its name", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
      await c.query("INSERT INTO public.value_rules (source_id, kind, table_name, column_name, name, \"values\") SELECT id, 'merge', 't', 'city', 'Kyiv', '[\"kyiv\"]' FROM public.sources LIMIT 1");
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 31 ORDER BY version")).toEqual(sums);
    expect(await q("SELECT name, renamed_by_id, renamed_by_kind, renamed_by_label FROM value_rules")).toEqual([{ name: "Kyiv", renamed_by_id: null, renamed_by_kind: null, renamed_by_label: null }]);
  });
});
