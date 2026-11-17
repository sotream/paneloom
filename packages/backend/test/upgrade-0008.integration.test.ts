import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encryptSecret } from "../src/crypto.js";
import { createFixtures, KEY, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// The fifth generation of the upgrade fixture: a store with migrations up to 0008 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for `sources.currency`.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0008-v2.sql");
const SOURCE_ID = "e2e6f4f3-dec7-44ef-906c-c6a340d9fd64";
const DASHBOARD_ID = "1915f88e-c27c-42d9-b6be-e268c5197a6d";
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));

describe("a store written before migration 0009", () => {
  let svc: Service | undefined;
  beforeAll(async () => {
    await createFixtures();
  });
  afterAll(async () => {
    await svc?.stop();
  });

  it("applies 0009; the existing source has no currency", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect((await withClient(async (x) => (await x.query("SELECT currency FROM sources")).rows)).every((r: { currency: unknown }) => r.currency === null)).toBe(true);
  });

  it("serves the old store: the source reads with a null currency, can be given one, and its widgets run", async () => {
    await withClient((x) => x.query("UPDATE sources SET config_ciphertext = $2 WHERE id = $1", [SOURCE_ID, encryptSecret(Buffer.from(KEY, "hex"), SOURCE_ID, SRC_URL)]));
    svc = await startService({ AUTO_MIGRATE: "false" }, { reset: false });
    expect((await svc.api("GET", `/api/v1/sources/${SOURCE_ID}`)).body.currency).toBeNull();
    expect((await svc.api("PATCH", `/api/v1/sources/${SOURCE_ID}`, { currency: "EUR" })).body.currency).toBe("EUR");
    const read = await svc.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}`);
    const w = (read.body.dashboard.widgets as { id: string }[])[0]!.id;
    const run = await svc.api("POST", `/api/v1/dashboards/${DASHBOARD_ID}/widgets/${w}/run`);
    expect([run.status, run.body.currency]).toEqual([200, "EUR"]);
  });
});
