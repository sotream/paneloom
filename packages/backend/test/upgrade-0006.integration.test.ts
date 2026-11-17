import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encryptSecret } from "../src/crypto.js";
import { createFixtures, KEY, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// The third generation of the upgrade fixture: a store with migrations up to 0006 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for the column `dashboard_versions.change`.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0006-v2.sql");
const SOURCE_ID = "e2e6f4f3-dec7-44ef-906c-c6a340d9fd64";
const DASHBOARD_ID = "1915f88e-c27c-42d9-b6be-e268c5197a6d";
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));

describe("a store written before migration 0007", () => {
  let svc: Service | undefined;
  beforeAll(async () => {
    await createFixtures();
  });
  afterAll(async () => {
    await svc?.stop();
  });

  it("applies 0007; the stored versions have no change", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6]);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const rows = await withClient(async (x) => (await x.query("SELECT version, change FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [DASHBOARD_ID])).rows);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r: { change: unknown }) => r.change === null)).toBe(true);
  });

  it("serves the old store: the list shows null changes, and a new save records one", async () => {
    await withClient((x) => x.query("UPDATE sources SET config_ciphertext = $2 WHERE id = $1", [SOURCE_ID, encryptSecret(Buffer.from(KEY, "hex"), SOURCE_ID, SRC_URL)]));
    svc = await startService({ AUTO_MIGRATE: "false" }, { reset: false });
    const list = await svc.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}/versions`);
    expect(list.status).toBe(200);
    expect(list.body.versions.every((v: { change: unknown }) => v.change === null)).toBe(true);
    const read = await svc.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}`);
    const widget = read.body.dashboard.widgets[0] as { id: string };
    const saved = await svc.api("PUT", `/api/v1/dashboards/${DASHBOARD_ID}`, { baseVersion: read.body.version, dashboard: read.body.dashboard, change: { widgetId: widget.id, action: "pin", field: "title" } });
    expect(saved.status).toBe(200);
    const mine = await svc.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}/versions?widgetId=${widget.id}`);
    expect(mine.body.versions[0]).toMatchObject({ version: read.body.version + 1, widgetId: widget.id, change: { action: "pin", field: "title" } });
  });
});
