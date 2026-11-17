import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encryptSecret } from "../src/crypto.js";
import { createFixtures, KEY, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, resetDatabase, spawnCli, withClient } from "./helpers.js";

// The fourth generation of the upgrade fixture: a store with migrations up to 0007 (fixtures/upgrade/README.md).
// It backs "migrations only go forward" for the actor columns of `dashboard_versions`.
const FIXTURE = resolve(import.meta.dirname, "fixtures/upgrade/store-0007-v2.sql");
const SOURCE_ID = "e2e6f4f3-dec7-44ef-906c-c6a340d9fd64";
const DASHBOARD_ID = "1915f88e-c27c-42d9-b6be-e268c5197a6d";
const versions = () => withClient(async (x) => (await x.query("SELECT version FROM schema_migrations ORDER BY version")).rows.map((r: { version: number }) => r.version));

describe("a store written before migration 0008", () => {
  let svc: Service | undefined;
  beforeAll(async () => {
    await createFixtures();
  });
  afterAll(async () => {
    await svc?.stop();
  });

  it("applies 0008; the stored versions have no actor", async () => {
    await resetDatabase();
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    try {
      await c.query(readFileSync(FIXTURE, "utf8"));
    } finally {
      await c.end();
    }
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);
    expect(await versions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const rows = await withClient(async (x) => (await x.query("SELECT actor_id, actor_kind, actor_label FROM dashboard_versions WHERE dashboard_id = $1", [DASHBOARD_ID])).rows);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r: Record<string, unknown>) => r.actor_id === null && r.actor_kind === null && r.actor_label === null)).toBe(true);
  });

  it("serves the old store: a pin from before the migration has no known actor, and a new save records its actor", async () => {
    await withClient((x) => x.query("UPDATE sources SET config_ciphertext = $2 WHERE id = $1", [SOURCE_ID, encryptSecret(Buffer.from(KEY, "hex"), SOURCE_ID, SRC_URL)]));
    svc = await startService({ AUTO_MIGRATE: "false" }, { reset: false });
    const read = await svc.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}`);
    const widgets = read.body.dashboard.widgets as { id: string; pinned?: string[] }[];
    const pinnedWidget = widgets.find((w) => (w.pinned ?? []).length > 0);
    expect(pinnedWidget, "the fixture has a pinned widget").toBeTruthy();
    const old = await svc.api("GET", `/api/v1/dashboards/${DASHBOARD_ID}/widgets/${pinnedWidget!.id}/choices`);
    expect(old.status).toBe(200);
    expect(old.body.pinned.length).toBeGreaterThan(0);
    for (const c of old.body.pinned as { by: unknown }[]) expect(c.by).toBeNull();
    const saved = await svc.api("PUT", `/api/v1/dashboards/${DASHBOARD_ID}`, { baseVersion: read.body.version, dashboard: read.body.dashboard });
    expect(saved.status).toBe(200);
    const last = await withClient(async (x) => (await x.query("SELECT actor_id, actor_kind, actor_label FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version DESC LIMIT 1", [DASHBOARD_ID])).rows[0]);
    expect(last).toEqual({ actor_id: "static", actor_kind: "static", actor_label: "static token" });
  });
});
