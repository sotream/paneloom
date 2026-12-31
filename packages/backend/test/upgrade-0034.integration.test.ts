import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The thirty-first generation of the upgrade fixture: a store with migrations up to 0034 (fixtures/upgrade/README.md).
// Migration 0035 adds `sources.replaced_at`, filled from the audit log (designer-answers-1280).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0034-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0035", () => {
  it("applies 0035: a replaced CSV takes the time of its newest successful replacement, others stay null", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 34 }, (_, i) => i + 1));
    const csv = async (key: string) => (await q<{ id: string }>("INSERT INTO sources (key, name, type) VALUES ($1, $1, 'csv') RETURNING id", [key]))[0]!.id;
    const replaced = await csv("replaced");
    await csv("untouched");
    const [fixture] = await q<{ id: string }>("SELECT id FROM sources WHERE type = 'postgres' LIMIT 1");
    const log = (source: string, at: string, status = "ok", kind = "replace") => q("INSERT INTO audit (source_id, at, status, kind, duration_ms) VALUES ($1, $2, $3, $4, 1)", [source, at, status, kind]);
    await log(replaced, "2026-01-01T00:00:00Z");
    await log(replaced, "2026-02-01T00:00:00Z");
    await log(replaced, "2026-03-01T00:00:00Z", "error");
    await log(replaced, "2026-04-01T00:00:00Z", "ok", "run");
    await log(fixture!.id, "2026-05-01T00:00:00Z"); // not a CSV source

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    const rows = await q<{ key: string; replaced_at: Date | null }>("SELECT key, replaced_at FROM sources WHERE replaced_at IS NOT NULL");
    expect(rows.map((r) => [r.key, r.replaced_at!.toISOString()])).toEqual([["replaced", "2026-02-01T00:00:00.000Z"]]);
  });
});
