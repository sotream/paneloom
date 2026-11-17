import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encryptSecret } from "../src/crypto.js";
import { createFixtures, KEY, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// The second generation of the upgrade fixture: a store written by the code before migration 0006 (dashboards already at version 2).
// It backs "migrations only go forward" for the setting `category_values` (fixtures/upgrade/README.md).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0005-v2.sql");
const SOURCE_ID = "e2e6f4f3-dec7-44ef-906c-c6a340d9fd64";
const DASHBOARD_ID = "1915f88e-c27c-42d9-b6be-e268c5197a6d";

describe("a store written before migration 0006", () => {
  let svc: Service | undefined;
  beforeAll(async () => {
    await createFixtures();
  });
  afterAll(async () => {
    await svc?.stop();
  });

  it("applies 0006 and the existing settings row sends category values", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect((await withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows)).map((r: { version: number }) => r.version)).toEqual([1, 2, 3, 4, 5]);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    const settings = await withClient(async (x) => (await x.query("SELECT include_samples, redact_columns, category_values FROM settings WHERE id = 1")).rows[0]);
    expect(settings).toEqual({ include_samples: false, redact_columns: [], category_values: true });
    expect((await withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows)).map((r: { version: number }) => r.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });

  it("serves the old store: the dashboard reads, its widgets run and the settings say category values are on", async () => {
    await withClient((x) => x.query("UPDATE sources SET config_ciphertext = $2 WHERE id = $1", [SOURCE_ID, encryptSecret(Buffer.from(KEY, "hex"), SOURCE_ID, SRC_URL)]));
    svc = await startService({ AUTO_MIGRATE: "false" }, { reset: false });
    const read = await svc.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}`);
    expect([read.status, read.body.dashboard.version]).toEqual([200, 2]);
    for (const w of read.body.dashboard.widgets as { id: string }[]) {
      const r = await svc.api("POST", `/api/v1/dashboards/${DASHBOARD_ID}/widgets/${w.id}/run`);
      expect([r.status, w.id], JSON.stringify(r.body).slice(0, 200)).toEqual([200, w.id]);
    }
    const s = await svc.api("GET", "/api/v1/settings");
    expect(s.body).toMatchObject({ includeSamples: false, categoryValues: true, model: { categories: { categoryValues: true } } });
  });
});
