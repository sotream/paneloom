import { describe, expect, it } from "vitest";
import { DATABASE_URL, spawnCli, withClient } from "./helpers.js";
import { createLeaseStore } from "../src/jobs/lease.js";
import { addJob, freshStore, newPool } from "./jobs-db.js";

/*
 * Black-box test of security-before-public, resource-access "Existing jobs keep running through the upgrade". The store is migrated, then the
 * effects of 0030 are undone and the migration is run again over seeded rows. Fails on main: there is no migration to run.
 */
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));

describe("the sessions migration over a store with people and jobs", () => {
  it.fails("backfills role and groups from the newest job stamp of a person with a NULL role, leaves a person with a role alone, and the first claim does not pause", async () => {
    const { dashboardId } = await freshStore();
    // undo 0030 (version 30)
    await sql("DROP TABLE IF EXISTS sessions");
    await sql("ALTER TABLE people DROP COLUMN IF EXISTS groups");
    await sql("DELETE FROM schema_migrations WHERE version >= 30");
    await sql("INSERT INTO people (id, label, role) VALUES ('u_null', 'Null', NULL), ('u_set', 'Set', 'viewer')");
    const stamp = async (by: string, role: string, groups: string[], ageDays: number) => {
      const id = await addJob(dashboardId, { createdBy: { id: by, kind: "user" }, kind: "report" });
      await sql("UPDATE jobs SET created_by_role = $2, created_by_groups = $3, created_at = now() - ($4::int * interval '1 day') WHERE id = $1", [id, role, groups, ageDays]);
      return id;
    };
    await stamp("u_null", "viewer", ["old"], 10);
    const newest = await stamp("u_null", "editor", ["finance"], 1);
    await stamp("u_set", "admin", ["x"], 1);

    const m = spawnCli(["migrate"], { DATABASE_URL });
    expect(await m.exit, m.stderr()).toBe(0);

    const people = (await sql("SELECT id, role, groups FROM people ORDER BY id")).rows;
    expect(people[0]).toEqual({ id: "u_null", role: "editor", groups: ["finance"] });
    expect(people[1]!.role).toBe("viewer"); // a person with a role keeps it (their groups are ambiguous in the spec: not asserted)

    const pool = newPool();
    try {
      const got = (await createLeaseStore(pool, 60_000).claim("r", 10, ["alert", "report"])).find((j) => j.id === newest)!;
      expect(got.creatorLost).toBe(false);
    } finally {
      await pool.end();
    }
  });
});
