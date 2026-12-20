import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient, migrationVersions } from "./helpers.js";

// The twenty-seventh generation of the upgrade fixture: a store with migrations up to 0030 (fixtures/upgrade/README.md).
// Migration 0031 adds `sessions.actor_kind`; a session row that exists before it is a person's (`user`) (token-session-and-signout).
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0030-v2.sql");
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);

describe("a store written before migration 0031", () => {
  it("applies 0031: a row that exists is a user session, and the new kinds can be written", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
      await c.query("INSERT INTO public.sessions (sid, person_id, expires_at) VALUES ('old', 'u_a', now() + interval '1 hour')");
    } finally {
      await c.end();
    }
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    const sums = await q("SELECT version, checksum FROM schema_migrations ORDER BY version");

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q<{ version: number }>("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 30 ORDER BY version")).toEqual(sums);
    expect(await q("SELECT sid, actor_kind FROM sessions")).toEqual([{ sid: "old", actor_kind: "user" }]);
    await q("INSERT INTO sessions (sid, person_id, actor_kind, expires_at) VALUES ('s', 'static', 'static', now() + interval '1 hour')");
    expect((await q("SELECT sid, actor_kind FROM sessions ORDER BY sid")).length).toBe(2);
  });
});
