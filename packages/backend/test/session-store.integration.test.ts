import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pgSessionStore } from "../src/auth/sessions.js";
import { withClient } from "./helpers.js";
import { freshStore, newPool } from "./jobs-db.js";

// security-before-public: the SQL of the session store (the HTTP flow is covered by the oidc-provider and tester files).
const pool = newPool();
const store = pgSessionStore(pool);
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));

beforeAll(async () => {
  await freshStore();
});
afterAll(() => pool.end());

describe("the session store", () => {
  it("a row exists until it is deleted, and the expiry is the store's clock", async () => {
    await store.insert("s1", "u_a", 600);
    expect(await store.exists("s1")).toBe(true);
    const left = (await sql("SELECT extract(epoch FROM expires_at - now())::float8 AS s FROM sessions WHERE sid = 's1'")).rows[0].s as number;
    expect(left).toBeGreaterThan(590);
    expect(left).toBeLessThanOrEqual(600);
    await store.delete("s1");
    expect(await store.exists("s1")).toBe(false);
    expect(await store.exists("never")).toBe(false);
  });

  it("an expired row does not count, and the next insert removes it", async () => {
    await store.insert("old", "u_a", 600);
    await sql("UPDATE sessions SET expires_at = now() - interval '1 second' WHERE sid = 'old'");
    expect(await store.exists("old")).toBe(false);
    await store.insert("fresh", "u_b", 600);
    expect((await sql("SELECT sid FROM sessions ORDER BY sid")).rows.map((r) => r.sid)).toEqual(["fresh"]);
  });

  it("deleting one person's rows leaves the others", async () => {
    await store.insert("a1", "u_a", 600);
    await store.insert("a2", "u_a", 600);
    await sql("DELETE FROM sessions WHERE person_id = 'u_a'");
    expect(await store.exists("a1")).toBe(false);
    expect(await store.exists("fresh")).toBe(true);
  });

  it("get reads the person and the kind of a live row; a user row is the default kind", async () => {
    await store.insert("k1", "static", 600, "static");
    await store.insert("k2", "u_x", 600);
    expect(await store.get("k1")).toEqual({ personId: "static", actorKind: "static" });
    expect(await store.get("k2")).toEqual({ personId: "u_x", actorKind: "user" });
    await sql("UPDATE sessions SET expires_at = now() - interval '1 second' WHERE sid = 'k1'");
    expect(await store.get("k1")).toBeUndefined();
    expect(await store.get("never")).toBeUndefined();
  });

  it("a store error is thrown, not answered false", async () => {
    const dead = pgSessionStore({ query: async () => { throw new Error("down"); } } as never);
    await expect(dead.exists("x")).rejects.toThrow("down");
  });
});
