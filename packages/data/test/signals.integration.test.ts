// Data checks of the PostgreSQL adapter (schema-quality-signals, group 1): a big table (no estimate, no uniqueness found on a cut), hidden, personal and view
// columns, a unique key from the catalog, and a table that times out.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, type Connection, type Schema } from "../src/index.js";
import { READER_URL } from "./env.js";
import { adminQuery, lockEvents } from "./pg.js";

const adapter = createPostgresAdapter();
let conn: Connection;
const table = (s: Schema, name: string) => s.tables.find((t) => t.name === name)!;
const col = (s: Schema, t: string, c: string) => table(s, t).columns.find((x) => x.name === c)!;

beforeAll(async () => {
  await adminQuery(`DROP SCHEMA IF EXISTS sig CASCADE; CREATE SCHEMA sig;
    CREATE TABLE sig.big (id integer PRIMARY KEY, ref integer, amount integer, salary integer, hidden_n integer);
    INSERT INTO sig.big SELECT g, g, CASE WHEN g = 50 THEN -1 ELSE g END, -1, -1 FROM generate_series(1, 100500) g;
    UPDATE sig.big SET ref = 7 WHERE id = 100500;
    ANALYZE sig.big;
    CREATE TABLE sig.small (id integer PRIMARY KEY, code text UNIQUE, n integer);
    INSERT INTO sig.small VALUES (1, 'a', 0), (2, 'b', 3);
    CREATE VIEW sig.v AS SELECT id, n FROM sig.small;
    GRANT USAGE ON SCHEMA sig TO fx_reader; GRANT SELECT ON ALL TABLES IN SCHEMA sig TO fx_reader`);
  conn = await adapter.connect({ url: READER_URL(), schema: "sig" });
});
afterAll(async () => {
  await conn.close();
  await adminQuery("DROP SCHEMA IF EXISTS sig CASCADE");
});

describe("data checks on PostgreSQL", () => {
  it("a big table: capped rows, catalog uniqueness only, flags from the first 100 000 rows", async () => {
    const s = await adapter.introspect(conn, { signals: true, redactColumns: ["hidden_n"] });
    expect(table(s, "big")).toMatchObject({ rows: 100000, rowsMore: true });
    expect(JSON.stringify(s)).not.toContain("100500");
    expect(col(s, "big", "id").unique).toBe(true);
    expect(col(s, "big", "ref")).not.toHaveProperty("unique");
    expect(col(s, "big", "ref")).not.toHaveProperty("duplicates");
    expect(col(s, "big", "amount")).toMatchObject({ hasNegative: true });
    expect(col(s, "big", "amount")).not.toHaveProperty("hasZero");
    // personal-looking and hidden columns get none
    for (const c of ["salary", "hidden_n"]) expect(Object.keys(col(s, "big", c)).sort()).toEqual(["name", "nativeType", "nullable", "type", ...(c === "hidden_n" ? ["hiddenBy", "redacted"] : [])].sort());
  });
  it("a unique key, a view and zero", async () => {
    const s = await adapter.introspect(conn, { signals: true });
    expect(table(s, "small")).toMatchObject({ rows: 2 });
    expect(col(s, "small", "code").unique).toBe(true);
    expect(col(s, "small", "n")).toMatchObject({ hasZero: true });
    expect(col(s, "small", "n")).not.toHaveProperty("hasNegative");
    expect(table(s, "v")).not.toHaveProperty("rows");
    expect(Object.keys(col(s, "v", "n"))).toEqual(["name", "type", "nativeType", "nullable"]);
  });
  it("without signals nothing is added", async () => {
    expect(JSON.stringify(await adapter.introspect(conn))).not.toMatch(/"(rows|rowsMore|unique|duplicates|hasNegative|hasZero)"/);
  });
  it("a table that times out does not fail the introspection", async () => {
    const fx = await adapter.connect({ url: READER_URL(), schema: "fx" });
    const lock = await lockEvents();
    try {
      const s = await adapter.introspect(fx, { signals: true });
      expect(table(s, "events")).not.toHaveProperty("rows");
      expect(col(s, "events", "id").unique).toBe(true); // the catalog still says
      expect(table(s, "accounts")).toMatchObject({ rows: 2 });
    } finally {
      await lock.release();
      await fx.close();
    }
  }, 30000);
});
