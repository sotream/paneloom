import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

/*
 * Black-box test of run-history-panel jobs-api "Older rows": the store before migration 0021 (the committed fixture
 * store-0020-v2.sql) gets the migration; the older migrations keep their checksums, every existing job, run and delivery
 * survives unchanged, and every delivery reads http_status null. A delivery written after the upgrade can hold a status.
 */
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0020-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) =>
  withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("run-history-panel: upgrade from a store before 0021", () => {
  it("keeps checksums and rows; deliveries read httpStatus null; a new one holds a status", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    // rows written by the version before: a job with a run and a webhook and an email delivery
    await q(`
      INSERT INTO sources (id, key, name, type) VALUES ('11111111-1111-4111-8111-111111111111', 'pt_old', 'old', 'csv');
      INSERT INTO dashboards (id, source_id, title, current_version) VALUES ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'old', 1);
      INSERT INTO jobs (id, kind, name, dashboard_id, widget_id, config, schedule) VALUES ('33333333-3333-4333-8333-333333333333', 'alert', 'old alert', '22222222-2222-4222-8222-222222222222', 'w', '{}', '{"everyMinutes":15}');
      INSERT INTO job_runs (id, job_id, scheduled_for, trigger, status, attempts) VALUES ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', now() - interval '1 day', 'scheduled', 'ok', 1);
      INSERT INTO deliveries (run_id, job_id, channel, target, event, status, attempts, error_class) VALUES
        ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', 'webhook', 'dest-1', 'alert.triggered', 'failed', 3, '5xx'),
        ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', 'email', 'hash-1', 'alert.triggered', 'sent', 1, NULL);
    `);
    const sums = () =>
      q<{ version: number; name: string; checksum: string }>(
        "SELECT version, name, checksum FROM schema_migrations ORDER BY version",
      );
    const old = await sums();
    expect(old.at(-1)!.version).toBe(20);
    const runsBefore = await q(
      "SELECT id, job_id, scheduled_for, trigger, status, attempts, error_class FROM job_runs ORDER BY id",
    );
    const delBefore = await q(
      "SELECT id, run_id, job_id, channel, target, event, status, attempts, error_class FROM deliveries ORDER BY id",
    );
    const jobsBefore = await q("SELECT id, name, state FROM jobs ORDER BY id");
    expect(
      jobsBefore.length + runsBefore.length + delBefore.length,
      "the fixture holds job rows",
    ).toBeGreaterThan(0);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    const now = await sums();
    expect(now.map((r) => r.version)).toEqual(migrationVersions());
    expect(now.slice(0, old.length)).toEqual(old);
    const file = readFileSync(
      resolve(import.meta.dirname, "../migrations/0021_delivery_http_status.sql"),
    );
    expect(now.find((r) => r.version === 21)!.checksum).toBe(
      createHash("sha256").update(file).digest("hex"),
    );

    expect(
      await q(
        "SELECT id, job_id, scheduled_for, trigger, status, attempts, error_class FROM job_runs ORDER BY id",
      ),
    ).toEqual(runsBefore);
    expect(
      await q(
        "SELECT id, run_id, job_id, channel, target, event, status, attempts, error_class FROM deliveries ORDER BY id",
      ),
    ).toEqual(delBefore);
    expect(await q("SELECT id, name, state FROM jobs ORDER BY id")).toEqual(jobsBefore);
    expect(
      await q("SELECT count(*)::int AS n FROM deliveries WHERE http_status IS NOT NULL"),
    ).toEqual([{ n: 0 }]);
    expect(await q("SELECT count(*)::int AS n FROM deliveries")).toEqual([{ n: delBefore.length }]);
    expect(delBefore.length).toBe(2);
    await q("UPDATE deliveries SET http_status = 502 WHERE channel = 'webhook'");
    expect(await q("SELECT channel, http_status FROM deliveries ORDER BY channel")).toEqual([
      { channel: "email", http_status: null },
      { channel: "webhook", http_status: 502 },
    ]);
  });
});
