import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { createFixtures, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, migrationVersions, resetDatabase, spawnCli, withClient } from "./helpers.js";

/*
 * Black-box test of change-source-in-chat 1.1 ("upgrade test from the previous store"): a store of migration 0024 restored from
 * fixtures/upgrade/store-0024-v2.sql and migrated (the migration of this change comes after 0025_audit_settings). Afterwards
 * `dashboards.chat_from_seq` exists, is nullable, and holds no value for any dashboard of the old store (dashboards-api "A source
 * change keeps the conversation": no value for a dashboard that never changed its source); the old checksums are unchanged; an old
 * dashboard's chat reaches the model whole (no cut), and the source change works on it.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const q = <T = Any>(sql: string, args: unknown[] = []) => withClient(async (x) => (await x.query(sql, args)).rows as T[]);
let s: Service | undefined;
afterAll(async () => {
  await s?.stop();
});

describe("a store written before the change", () => {
  it("migrates: the column is there, nullable, NULL for every old dashboard; checksums of the old migrations are unchanged", async () => {
    await createFixtures();
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(resolve(import.meta.dirname, "fixtures/upgrade/store-0024-v2.sql"), "utf8"));
    } finally {
      await c.end();
    }
    expect(await q("SELECT column_name FROM information_schema.columns WHERE table_name = 'dashboards' AND column_name = 'chat_from_seq'")).toEqual([]);
    const dashboards = await q("SELECT id, title, source_id, current_version FROM dashboards ORDER BY id");
    expect(dashboards.length).toBeGreaterThan(0);
    const sums = await q("SELECT version, checksum FROM schema_migrations WHERE version <= 24 ORDER BY version");
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect((await q("SELECT version FROM schema_migrations ORDER BY version")).map((r) => r.version)).toEqual(migrationVersions());
    expect(await q("SELECT version, checksum FROM schema_migrations WHERE version <= 24 ORDER BY version")).toEqual(sums);
    const col = await q("SELECT is_nullable, column_default FROM information_schema.columns WHERE table_name = 'dashboards' AND column_name = 'chat_from_seq'");
    expect(col).toEqual([{ is_nullable: "YES", column_default: null }]);
    expect(await q("SELECT id, title, source_id, current_version FROM dashboards ORDER BY id")).toEqual(dashboards);
    expect(await q("SELECT count(*)::int AS n FROM dashboards WHERE chat_from_seq IS NOT NULL")).toEqual([{ n: 0 }]);
    // a second run of the migration changes nothing
    const again = spawnCli(["migrate"], { DATABASE_URL });
    expect(await again.exit, again.stderr()).toBe(0);
  }, 180_000);

  it("the upgraded service: an old dashboard is read as before and the new route answers for it (its source URL points nowhere, so no chat turn is sent)", async () => {
    s = await startService({}, { reset: false });
    const list = (await s.api("GET", "/api/v1/dashboards?limit=50")).body.dashboards as Any[];
    expect(list.length).toBeGreaterThan(0);
    const b = await s.api("POST", "/api/v1/sources", { name: "Upgrade target", key: "upgrade_target", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(b.status, JSON.stringify(b.body)).toBe(201);
    const d = list[0]!;
    const dash = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    const msgs = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages as Any[];
    const r = await s.api("POST", `/api/v1/dashboards/${d.id}/source`, { baseVersion: dash.version, sourceId: b.body.id });
    if (dash.sourceLocked) expect([r.status, r.body.error]).toEqual([409, "source_locked"]);
    else {
      expect([r.status, r.body.chatCleared], JSON.stringify(r.body).slice(0, 200)).toEqual([200, false]);
      expect((await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages).toEqual(msgs);
    }
    expect((await s.api("GET", `/api/v1/dashboards/${d.id}`)).body.version).toBe(dash.version);
  }, 120_000);

  it("a dashboard made after the upgrade can use the column: change, then the cut holds", async () => {
    const mkSrc = async (name: string, key: string) => (await s!.api("POST", "/api/v1/sources", { name, key, type: "postgres", url: SRC_URL, schema: "crm" })).body.id as string;
    const from = await mkSrc("Upgrade one", "upgrade_one");
    const to = await mkSrc("Upgrade two", "upgrade_two");
    const mk = await s!.api("POST", "/api/v1/dashboards", { sourceId: from, dashboard: { version: 2, title: "after upgrade", widgets: [] } });
    expect(mk.status, JSON.stringify(mk.body)).toBe(201);
    s!.script([json({ outcome: "message", text: "ans-u1" })]);
    await s!.api("POST", `/api/v1/dashboards/${mk.body.id}/chat`, { message: "req-u1", baseVersion: mk.body.version });
    expect((await s!.api("POST", `/api/v1/dashboards/${mk.body.id}/source`, { baseVersion: mk.body.version, sourceId: to })).body.chatCleared).toBe(false);
    s!.script([json({ outcome: "message", text: "ans-u2" })]);
    await s!.api("POST", `/api/v1/dashboards/${mk.body.id}/chat`, { message: "req-u2", baseVersion: mk.body.version });
    const h = (JSON.stringify(s!.fake.requests.at(-1)!.body).split("<history>").at(-1) ?? "").split("</history>")[0]!;
    expect(h).not.toContain("req-u1");
  }, 60_000);
});
