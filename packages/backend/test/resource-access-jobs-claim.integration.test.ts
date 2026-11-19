import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLeaseStore } from "../src/jobs/lease.js";
import { withClient } from "./helpers.js";
import { addJob, freshStore, newPool } from "./jobs-db.js";

// per-resource-access 1f, corrections group 5.1: the claim computes the creator's live level on a RESTRICTED dashboard (restricted and grants set through SQL:
// no API sets them yet; tokens are demoted with SQL: no route changes a role).
const pool = newPool();
const store = createLeaseStore(pool, 60_000);
const KINDS = ["alert", "report"] as const;
let dash = "";
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const token = async (role: string) => (await sql("INSERT INTO api_tokens (name, role, token_hash, created_by) VALUES ('t', $1, gen_random_uuid()::text, 'x') RETURNING id", [role])).rows[0].id as string;
const grant = (kind: string, id: string, level: string) => sql("INSERT INTO dashboard_grants (dashboard_id, principal_kind, principal_id, level) VALUES ($1, $2, $3, $4)", [dash, kind, id, level]);
const restrict = (access = "restricted") => sql("UPDATE dashboards SET access = $2 WHERE id = $1", [dash, access]);
const own = (kind: string, id: string) => sql("UPDATE dashboards SET owner_id = $2, owner_kind = $3 WHERE id = $1", [dash, id, kind]);
/** A job by a creator, claimed; the claim's verdict. */
const verdict = async (by: { id: string; kind: string } | null, stamp: { groups?: string[]; role?: string | null } = {}): Promise<boolean> => {
  const id = await addJob(dash, { ...(by ? { createdBy: by } : {}), kind: "report" });
  await sql("UPDATE jobs SET created_by_groups = $2, created_by_role = $3 WHERE id = $1", [id, stamp.groups ?? [], stamp.role ?? null]);
  const got = (await store.claim("r", 10, KINDS)).find((j) => j.id === id)!;
  expect(got, "claimed").toBeDefined();
  await store.release(got);
  return got.creatorLost;
};
const person = { id: "u_creator", kind: "user" };

beforeAll(async () => {
  ({ dashboardId: dash } = await freshStore());
});
afterAll(() => pool.end());

describe("the claim checks the creator on a restricted dashboard only", () => {
  it("the grant is revoked, lowered on the same row, and a group grant through the stamped groups", async () => {
    await restrict();
    await grant("user", person.id, "edit");
    expect(await verdict(person, { role: "editor" })).toBe(false);
    await sql("UPDATE dashboard_grants SET level = 'view' WHERE principal_id = $1", [person.id]);
    expect(await verdict(person, { role: "editor" })).toBe(true);
    await sql("DELETE FROM dashboard_grants WHERE principal_id = $1", [person.id]);
    expect(await verdict(person, { role: "editor" })).toBe(true);
    await grant("group", "finance", "edit");
    expect(await verdict(person, { role: "editor", groups: ["finance"] })).toBe(false);
    expect(await verdict(person, { role: "editor", groups: ["ops"] })).toBe(true);
    await sql("DELETE FROM dashboard_grants");
  });

  it("an open dashboard later restricted: runs while open, pauses once restricted with no grant", async () => {
    await restrict("open");
    expect(await verdict(person, { role: "editor" })).toBe(false);
    expect(await verdict(null)).toBe(false); // NULL kind: not rechecked on an open dashboard
    await restrict();
    expect(await verdict(person, { role: "editor" })).toBe(true);
  });

  it("an owner's job survives the removal of every grant; a stored role below editor or NULL does not", async () => {
    await own("user", person.id);
    expect(await verdict(person, { role: "editor" })).toBe(false);
    expect(await verdict(person, { role: "viewer" })).toBe(true);
    expect(await verdict(person, { role: null })).toBe(true);
    // the owner matched by kind AND id: a token with the same id is not the owner
    expect(await verdict({ id: person.id, kind: "token" })).toBe(true);
    await sql("UPDATE dashboards SET owner_id = NULL, owner_kind = NULL");
  });

  it("an unknown, NULL or job creator kind fails closed; the static creator is admin", async () => {
    expect(await verdict(null)).toBe(true);
    expect(await verdict({ id: "x", kind: "job" }, { role: "admin" })).toBe(true);
    expect(await verdict({ id: "x", kind: "robot" }, { role: "admin" })).toBe(true);
    expect(await verdict({ id: "static", kind: "static" })).toBe(false);
  });

  it("a demoted admin token, a demoted owner token and a demoted grantee token", async () => {
    const admin = await token("admin");
    expect(await verdict({ id: admin, kind: "token" })).toBe(false);
    await sql("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [admin]);
    expect(await verdict({ id: admin, kind: "token" })).toBe(true);

    const owner = await token("editor");
    await own("token", owner);
    expect(await verdict({ id: owner, kind: "token" })).toBe(false); // created_by_role is ignored for a token
    await sql("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [owner]);
    expect(await verdict({ id: owner, kind: "token" })).toBe(true);
    await sql("UPDATE dashboards SET owner_id = NULL, owner_kind = NULL");

    const grantee = await token("editor");
    await grant("token", grantee, "edit");
    expect(await verdict({ id: grantee, kind: "token" })).toBe(false);
    await sql("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [grantee]);
    expect(await verdict({ id: grantee, kind: "token" })).toBe(true);
  });

  it("an open dashboard is not rechecked for a demoted token; a revoked one still pauses by creatorRevoked", async () => {
    const t = await token("editor");
    await sql("UPDATE api_tokens SET role = 'viewer' WHERE id = $1", [t]);
    await restrict("open");
    expect(await verdict({ id: t, kind: "token" })).toBe(false);
    await sql("UPDATE api_tokens SET revoked_at = now() WHERE id = $1", [t]);
    const id = await addJob(dash, { createdBy: { id: t, kind: "token" } });
    const got = (await store.claim("r", 10, KINDS)).find((j) => j.id === id)!;
    expect(got).toMatchObject({ creatorRevoked: true, creatorLost: false });
  });
});
