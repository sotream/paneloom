import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// The seventh generation of the upgrade fixture: a store with migrations up to 0010 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for the conversation table and the `chat` audit kind.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0010-v2.sql");
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));
const insert = (kind: string) => withClient((x) => x.query("INSERT INTO audit (kind, status, duration_ms) VALUES ($1, 'ok', 0)", [kind]));

describe("a store written before migration 0011", () => {
  it("applies 0011: old rows stay, the conversation table cascades with its dashboard, kind chat is allowed", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect((await withClient((x) => x.query("SELECT to_regclass('dashboard_messages') AS t"))).rows[0].t).toBeNull();
    await expect(insert("chat")).rejects.toThrow(/audit_kind_check/);
    const dashboards = await withClient(async (x) => (await x.query("SELECT id, current_version FROM dashboards ORDER BY id")).rows);
    const audit = await withClient(async (x) => (await x.query("SELECT id, kind FROM audit ORDER BY id")).rows);
    expect(dashboards.length).toBeGreaterThan(0);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(await withClient(async (x) => (await x.query("SELECT id, current_version FROM dashboards ORDER BY id")).rows)).toEqual(dashboards);
    expect(await withClient(async (x) => (await x.query("SELECT id, kind FROM audit ORDER BY id")).rows)).toEqual(audit);
    await insert("chat");
    await expect(insert("nope")).rejects.toThrow(/audit_kind_check/);
    // a message of an old dashboard goes with it
    const id = dashboards[0].id as string;
    await withClient((x) => x.query("INSERT INTO dashboard_messages (dashboard_id, role, text) VALUES ($1, 'user', 'hello'), ($1, 'assistant', 'hi')", [id]));
    await expect(withClient((x) => x.query("INSERT INTO dashboard_messages (dashboard_id, role, text) VALUES ($1, 'robot', 'x')", [id]))).rejects.toThrow(/role_check/);
    await expect(withClient((x) => x.query("INSERT INTO dashboard_messages (dashboard_id, role, text) VALUES ('00000000-0000-4000-8000-000000000000', 'user', 'x')"))).rejects.toThrow(/foreign key/);
    await withClient((x) => x.query("DELETE FROM dashboards WHERE id = $1", [id]));
    expect((await withClient((x) => x.query("SELECT count(*)::int AS n FROM dashboard_messages"))).rows[0].n).toBe(0);
  });
});
