import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, migrationVersions, resetDatabase, spawnCli, withClient } from "./helpers.js";

/*
 * Black-box test of ask-ai-source-select 1b.1 ("the fixture of the store before it"): a store of migration 0021 restored
 * from fixtures/upgrade/store-0021-v2.sql and migrated; the API then lists every source with no `tableCount` (the count
 * is null until the next introspection), and the other fields are as before.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service | undefined;
afterAll(async () => {
  await s?.stop();
});

describe("the API after the upgrade from 0021", () => {
  it("every source of the upgraded store is listed with no tableCount, and with its other fields", async () => {
    await createFixtures();
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(resolve(import.meta.dirname, "fixtures/upgrade/store-0021-v2.sql"), "utf8"));
    } finally {
      await c.end();
    }
    const rows = (await withClient((x) => x.query("SELECT id, name, type FROM sources ORDER BY id"))).rows as Any[];
    expect(rows.length).toBeGreaterThan(0);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await withClient((x) => x.query("SELECT version FROM schema_migrations ORDER BY version"))).rows.map((r: Any) => r.version)).toEqual(migrationVersions());
    s = await startService({}, { reset: false });
    const list = (await s.api("GET", "/api/v1/sources")).body.sources as Any[];
    expect(list.map((x) => x.id).sort()).toEqual(rows.map((r) => r.id).sort());
    for (const v of list) {
      expect(Object.keys(v), v.name).not.toContain("tableCount");
      expect(rows.find((r) => r.id === v.id)).toMatchObject({ name: v.name, type: v.type });
    }
  }, 180_000);
});
