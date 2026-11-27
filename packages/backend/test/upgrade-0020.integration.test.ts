import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The seventeenth generation of the upgrade fixture: a store with migrations up to 0020 (fixtures/upgrade/README.md).
// Migration 0021 adds the nullable `deliveries.http_status` (100 to 599): every delivery of an upgraded store reads null.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0020-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0021", () => {
  it("applies 0021: deliveries gain a nullable http_status and the rows are unchanged", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
    const cols = "dashboard_id, version, reason, document, request, widget_id, change, actor_id, actor_kind, actor_label, created_at";
    const before = await q(`SELECT ${cols} FROM dashboard_versions ORDER BY dashboard_id, version`);
    expect(before.length).toBeGreaterThan(0);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());

    expect(await q(`SELECT ${cols} FROM dashboard_versions ORDER BY dashboard_id, version`)).toEqual(before);
    expect(await q("SELECT is_nullable, data_type FROM information_schema.columns WHERE table_name = 'deliveries' AND column_name = 'http_status'")).toEqual([{ is_nullable: "YES", data_type: "integer" }]);
    expect(await q("SELECT count(*)::int AS n FROM deliveries WHERE http_status IS NOT NULL")).toEqual([{ n: 0 }]);
    const run = await q<{ id: string; job_id: string }>("SELECT id, job_id FROM job_runs LIMIT 1");
    if (run[0]) {
      const ins = (code: number) => q("INSERT INTO deliveries (run_id, job_id, channel, target, event, http_status) VALUES ($1, $2, 'webhook', gen_random_uuid()::text, 'e', $3)", [run[0]!.id, run[0]!.job_id, code]);
      await expect(ins(99)).rejects.toThrow();
      await expect(ins(600)).rejects.toThrow();
      await ins(502);
    }
  });
});
