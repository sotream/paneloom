import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encryptSecret } from "../src/crypto.js";
import { createFixtures, KEY, SRC_URL, startService, type Service } from "./api-harness.js";
import { appWithMigrations, DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// A store written by the previous version (fixtures/upgrade/README.md), restored into an empty database and
// opened by the current build. This is what backs "migrations only go forward" in docs/upgrade.md.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0004-v1.sql");
const MIGRATIONS = resolve(import.meta.dirname, "../migrations");
const FIXTURE_LAST_MIGRATION = 4;
const SOURCE_ID = "09b3440d-ee3e-4190-9939-e373cc49110b";
const DASHBOARD_ID = "a413afcb-cef6-4a48-800e-b434d0a513b7";

const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const files = () => readdirSync(MIGRATIONS).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();

/** The dump is plain SQL, so a restore needs no pg_restore: one client runs it. */
async function restore(): Promise<void> {
  await resetDatabase();
  const c = new pg.Client({ connectionString: DATABASE_URL });
  await c.connect();
  try {
    await c.query(readFileSync(FIXTURE, "utf8"));
  } finally {
    await c.end();
  }
}

const versions = () =>
  withClient(async (c) => (await c.query("SELECT dashboard_id, version, reason, document::text AS text FROM dashboard_versions ORDER BY dashboard_id, version")).rows);

const migrateCli = async (cli?: string) => {
  const p = cli ? spawnCli(["migrate"], { DATABASE_URL }, cli) : spawnCli(["migrate"], { DATABASE_URL });
  const code = await p.exit;
  return { code, out: p.stdout(), err: p.stderr() };
};

describe("a store written by the previous version", () => {
  let svc: Service | undefined;
  beforeAll(async () => {
    await createFixtures();
  });
  afterAll(async () => {
    await svc?.stop();
  });

  it("keeps the stored checksums, applies the newer migrations and becomes ready", async () => {
    await restore();
    const before = await withClient(async (c) => (await c.query("SELECT version, name, checksum FROM schema_migrations ORDER BY version")).rows);
    expect(before.map((r: { version: number }) => r.version)).toEqual([1, 2, 3, 4]);

    const m = await migrateCli();
    expect(m.code, m.err).toBe(0);

    const after = await withClient(async (c) => (await c.query("SELECT version, name, checksum FROM schema_migrations ORDER BY version")).rows);
    // the migrations of the fixture are untouched ...
    expect(after.slice(0, before.length)).toEqual(before);
    // ... and they are the files of this repository, byte for byte
    const onDisk = files().map((f) => ({ version: Number(f.slice(0, 4)), name: f.slice(5, -4), checksum: sha256(readFileSync(join(MIGRATIONS, f))) }));
    expect(after).toEqual(onDisk);
    expect(after.length).toBeGreaterThan(FIXTURE_LAST_MIGRATION);
    // 0005 added columns to the version rows; the rows of the fixture have neither
    const cols = await withClient(async (c) => (await c.query("SELECT request, widget_id FROM dashboard_versions")).rows);
    expect(cols.every((r: { request: unknown; widget_id: unknown }) => r.request === null && r.widget_id === null)).toBe(true);
  });

  it("serves the old store: reads version 1 as version 2, runs, saves and reverts without touching old rows", async () => {
    // the dump points at a throwaway source that is gone: store the URL of this run's source, encrypted the way the service does
    const ciphertext = encryptSecret(Buffer.from(KEY, "hex"), SOURCE_ID, SRC_URL);
    await withClient((c) => c.query("UPDATE sources SET config_ciphertext = $2 WHERE id = $1", [SOURCE_ID, ciphertext]));
    const stored = await versions();
    expect(stored.map((r: { version: number }) => r.version)).toEqual([1, 2, 3]);
    for (const r of stored) expect(JSON.parse(r.text).version).toBe(1);

    svc = await startService({ AUTO_MIGRATE: "false" }, { reset: false });
    const api = svc.api;

    const read = await api("GET", `/api/v1/dashboards/${DASHBOARD_ID}`);
    expect(read.status).toBe(200);
    expect([read.body.version, read.body.dashboard.version]).toEqual([3, 2]);
    // the pinned field survived, the bar chart lost the removed `variant`, the table's alias list became column objects
    const bar = read.body.dashboard.widgets.find((w: { component: string }) => w.component === "BarChart");
    expect(bar.pinned).toEqual(["/props/title"]);
    expect(bar.props.variant).toBeUndefined();
    const table = read.body.dashboard.widgets.find((w: { component: string }) => w.component === "DataTable");
    expect(table.props.columns[0]).toMatchObject({ field: expect.any(String), label: expect.any(String), priority: 1 });

    // every stored version reads, as version 2
    for (const v of [1, 2, 3]) {
      const r = await api("GET", `/api/v1/dashboards/${DASHBOARD_ID}/versions/${v}`);
      expect([r.status, r.body.dashboard.version], `version ${v}`).toEqual([200, 2]);
    }
    // every widget still runs
    for (const w of read.body.dashboard.widgets as { id: string }[]) {
      const r = await api("POST", `/api/v1/dashboards/${DASHBOARD_ID}/widgets/${w.id}/run`);
      expect([r.status, w.id], JSON.stringify(r.body).slice(0, 200)).toEqual([200, w.id]);
    }
    // the audit trail written by the old version is still listed, with the runs of this one
    const runs = await api("GET", "/api/v1/runs?limit=200");
    expect(runs.status).toBe(200);
    expect(runs.body.runs.length).toBeGreaterThanOrEqual(2);
    // the readiness probe answers
    expect((await fetch(`http://127.0.0.1:${svc.port}/readyz`)).status).toBe(200);
    // reading stored nothing
    expect((await versions()).slice(0, 3)).toEqual(stored);

    // a save writes a version 2 row and leaves the version 1 rows as they were
    const saved = await api("PUT", `/api/v1/dashboards/${DASHBOARD_ID}`, { baseVersion: 3, dashboard: { ...read.body.dashboard, title: "Saved after upgrade" } });
    expect([saved.status, saved.body.version, saved.body.dashboard.version]).toEqual([200, 4, 2]);
    let rows = await versions();
    expect(rows.slice(0, 3)).toEqual(stored);
    expect(JSON.parse(rows[3]!.text).version).toBe(2);

    // a revert to a version 1 row writes a new version 2 row
    const reverted = await api("POST", `/api/v1/dashboards/${DASHBOARD_ID}/revert`, { toVersion: 1 });
    expect([reverted.status, reverted.body.version, reverted.body.dashboard.version]).toEqual([200, 5, 2]);
    rows = await versions();
    expect(rows.slice(0, 3)).toEqual(stored);
    expect(rows.map((r: { text: string }) => JSON.parse(r.text).version)).toEqual([1, 1, 1, 2, 2]);
    expect(rows[4]!.reason).toBe("revert");

    // the history is intact: five versions, newest first
    const list = await api("GET", `/api/v1/dashboards/${DASHBOARD_ID}/versions`);
    expect(list.body.versions.map((v: { version: number }) => v.version)).toEqual([5, 4, 3, 2, 1]);
  });

  it("answers migration_failed for one broken document and leaves the other dashboards alone", async () => {
    const badId = "00000000-0000-4000-8000-0000000000b1";
    const broken = { version: 1, title: "broken", widgets: [{ id: "x", component: "BarChart", props: {}, query: { nope: 1 }, layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 0.5 }] };
    await withClient(async (c) => {
      await c.query("INSERT INTO dashboards (id, source_id, title, current_version) VALUES ($1, $2, 'broken', 1)", [badId, SOURCE_ID]);
      await c.query("INSERT INTO dashboard_versions (dashboard_id, version, reason, document) VALUES ($1, 1, 'create', $2)", [badId, JSON.stringify(broken)]);
    });
    const bad = await svc!.api("GET", `/api/v1/dashboards/${badId}`);
    expect([bad.status, bad.body.error]).toEqual([500, "migration_failed"]);
    expect((await svc!.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}`)).status).toBe(200);
  });

  it("refuses an edited released migration", async () => {
    await svc?.stop();
    svc = undefined;
    await restore();
    const edited: Record<string, string> = {};
    for (const f of files()) edited[f] = readFileSync(join(MIGRATIONS, f), "utf8") + (f.startsWith("0002_") ? "\n-- edited after release\n" : "");
    const r = await migrateCli(appWithMigrations(edited));
    expect(r.code).toBe(1);
    expect(r.err).toContain("migration 0002 (version 2) was changed after it was applied");
    const applied = await withClient(async (c) => (await c.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((x: { version: number }) => x.version));
    expect(applied).toEqual([1, 2, 3, 4]);
  });
});
