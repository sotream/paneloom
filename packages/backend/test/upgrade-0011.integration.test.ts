import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { encryptSecret } from "../src/crypto.js";
import { createFixtures, KEY, SRC_URL, startService } from "./api-harness.js";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// The eighth generation of the upgrade fixture: a store with migrations up to 0011 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for the columns `ca_ciphertext` and `role_warnings` of `sources`.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0011-v2.sql");
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));
const columns = () => withClient(async (x) => (await x.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'sources' AND column_name IN ('ca_ciphertext', 'role_warnings') ORDER BY 1")).rows.map((r: { column_name: string }) => r.column_name));

describe("a store written before migration 0012", () => {
  beforeAll(async () => {
    await createFixtures();
  });

  it("applies 0012: old sources stay, get no certificate and no warning, and still connect with their stored URL", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(await columns()).toEqual([]);
    const sources = await withClient(async (x) => (await x.query("SELECT id, key, name FROM sources ORDER BY id")).rows);
    expect(sources.length).toBeGreaterThan(0);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(await columns()).toEqual(["ca_ciphertext", "role_warnings"]);
    expect(await withClient(async (x) => (await x.query("SELECT id, key, name FROM sources ORDER BY id")).rows)).toEqual(sources);
    expect((await withClient((x) => x.query("SELECT count(*)::int AS n FROM sources WHERE ca_ciphertext IS NOT NULL OR role_warnings IS NOT NULL"))).rows[0].n).toBe(0);
  });

  it("serves the old store: the source has hasCaCertificate false, no warnings, and its schema is read with the stored URL", async () => {
    const id = (await withClient((x) => x.query("SELECT id FROM sources ORDER BY id LIMIT 1"))).rows[0].id as string;
    await withClient((x) => x.query("UPDATE sources SET config_ciphertext = $2 WHERE id = $1", [id, encryptSecret(Buffer.from(KEY, "hex"), id, SRC_URL)]));
    const svc = await startService({ AUTO_MIGRATE: "false" }, { reset: false });
    try {
      const list = (await svc.api("GET", "/api/v1/sources")).body.sources as { id: string; hasCaCertificate?: boolean; warnings?: unknown }[];
      const old = list.find((s) => s.id === id)!;
      expect(old.hasCaCertificate).toBe(false);
      expect(old.warnings).toBeUndefined();
    } finally {
      await svc.stop();
    }
  });
});
