import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLeaseStore } from "../src/jobs/lease.js";
import { withClient } from "./helpers.js";
import { addJob, freshStore, newPool } from "./jobs-db.js";

/*
 * Black-box tests of security-before-public, resource-access "A job's creator is checked live", "The creator's role and groups are read from the
 * store", "Open dashboards are checked too". The claim's verdict (creatorLost) for a person creator whose `people` row is changed with SQL.
 * Tests that fail on main are marked it.fails.
 */
const pool = newPool();
const store = createLeaseStore(pool, 60_000);
let dash = "";
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const access = (a: "open" | "restricted") => sql("UPDATE dashboards SET access = $2 WHERE id = $1", [dash, a]);
const person = async (id: string, role: string | null) => {
  await sql("DELETE FROM people WHERE id = $1", [id]);
  await sql("INSERT INTO people (id, label, role) VALUES ($1, 'Pat', $2)", [id, role]);
};
const groups = (id: string, g: string[]) => sql("UPDATE people SET groups = $2 WHERE id = $1", [id, g]);
const grant = (kind: string, id: string, level = "edit") => sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, $4)", [dash, kind, id, level]);
/** A job whose creation stamp says editor + finance (as a creation would write it), claimed; the claim's verdict. */
const verdict = async (by: { id: string; kind: string }): Promise<boolean> => {
  const id = await addJob(dash, { createdBy: by, kind: "report" });
  await sql("UPDATE jobs SET created_by_role = 'editor', created_by_groups = '{finance}' WHERE id = $1", [id]);
  const got = (await store.claim("r", 10, ["alert", "report"])).find((j) => j.id === id)!;
  expect(got, "claimed").toBeDefined();
  await store.release(got);
  return got.creatorLost;
};
const P = "u_live_creator";
const me = { id: P, kind: "user" };

beforeAll(async () => {
  ({ dashboardId: dash } = await freshStore());
});
afterAll(() => pool.end());

describe.each(["open", "restricted"] as const)("%s dashboard", (mode) => {
  const setup = async (role: string | null) => {
    await access(mode);
    await sql("DELETE FROM dashboard_grants");
    await person(P, role);
    if (mode === "restricted") await grant("user", P);
  };

  it("a creator who is still an editor runs", async () => {
    await setup("editor");
    expect(await verdict(me)).toBe(false);
  });

  it.fails("a creator demoted to viewer in people is lost, whatever the stamp says", async () => {
    await setup("editor");
    await sql("UPDATE people SET role = 'viewer' WHERE id = $1", [P]);
    expect(await verdict(me)).toBe(true);
  });

  it("a creator promoted to admin in people runs", async () => {
    await setup("editor");
    await sql("UPDATE people SET role = 'admin' WHERE id = $1", [P]);
    expect(await verdict(me)).toBe(false);
  });

  it.fails("a NULL people.role fails closed", async () => {
    await setup(null);
    expect(await verdict(me)).toBe(true);
  });

  it.fails("a creator with no people row fails closed", async () => {
    await setup("editor");
    await sql("DELETE FROM people WHERE id = $1", [P]);
    expect(await verdict(me)).toBe(true);
  });

  it("a static creator is not affected", async () => {
    await setup("editor");
    expect(await verdict({ id: "static", kind: "static" })).toBe(false);
  });

  it("a token creator is read from api_tokens as before", async () => {
    await access(mode);
    await sql("DELETE FROM dashboard_grants");
    const t = (await sql("INSERT INTO api_tokens (name, role, token_hash, created_by) VALUES ('t', 'editor', gen_random_uuid()::text, 'x') RETURNING id")).rows[0].id as string;
    if (mode === "restricted") await grant("token", t);
    expect(await verdict({ id: t, kind: "token" })).toBe(false);
    if (mode === "restricted") {
      await sql("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [t]);
      expect(await verdict({ id: t, kind: "token" })).toBe(true);
    }
  });
});

describe("groups", () => {
  it.fails("edit through a group grant: lost when people.groups no longer has the group, kept while it has", async () => {
    await access("restricted");
    await sql("DELETE FROM dashboard_grants");
    await person(P, "editor");
    await grant("group", "finance");
    await groups(P, ["finance"]);
    expect(await verdict(me)).toBe(false);
    await groups(P, []);
    expect(await verdict(me)).toBe(true); // the stamp still says finance and is not read
  });
});
