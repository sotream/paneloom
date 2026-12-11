// Value variants on PostgreSQL (value-variants): the dirty cities as a CSV in the sandbox, bounds, hidden, unique, view and non-text columns, a slow column.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, dropDataset, loadCsv, type Connection, type Schema } from "../src/index.js";
import { READER_URL, SB_READER_URL, WRITER_URL } from "./env.js";
import { adminQuery, lockEvents } from "./pg.js";

const adapter = createPostgresAdapter();
let conn: Connection;
const table = (s: Schema, name: string) => s.tables.find((t) => t.name === name)!;
const col = (s: Schema, t: string, c: string) => table(s, t).columns.find((x) => x.name === c)!;

beforeAll(async () => {
  await adminQuery(`DROP SCHEMA IF EXISTS vv CASCADE; CREATE SCHEMA vv;
    CREATE TABLE vv.t (id text PRIMARY KEY, city text, first_name text, password_hint text, n integer, over text, longv text, ci text);
    INSERT INTO vv.t VALUES ('a', 'Anna', 'Anna', 'x', 1, 'v0', 'short', 'Lviv'), ('A', 'anna', 'anna', 'X', 2, 'v1', 'short', 'lviv'), ('b', 'Anna', 'Bo', 'y', 3, 'v2', 'short', 'Lviv'),
      ('c', '', ' ', 'y', 4, 'v3', repeat('y', 101), 'lviv'), ('d', E'\\u00a0', NULL, 'y', 5, 'v4', 'SHORT', 'lviv');
    INSERT INTO vv.t SELECT 'g' || g, NULL, NULL, NULL, g, 'w' || g, NULL, NULL FROM generate_series(1, 1000) g;
    CREATE TYPE vv.mood AS ENUM ('happy', 'sad'); CREATE TABLE vv.e (m vv.mood, u uuid);
    INSERT INTO vv.e VALUES ('happy', '11111111-1111-4111-8111-111111111111'), ('sad', '22222222-2222-4222-8222-222222222222'), ('happy', NULL), (NULL, NULL);
    CREATE VIEW vv.v AS SELECT city FROM vv.t;
    CREATE TABLE vv.big (c text);
    INSERT INTO vv.big SELECT CASE WHEN g % 2 = 0 THEN 'Kyiv' ELSE 'kyiv' END FROM generate_series(1, 100500) g;
    GRANT USAGE ON SCHEMA vv TO fx_reader; GRANT SELECT ON ALL TABLES IN SCHEMA vv TO fx_reader`);
  conn = await adapter.connect({ url: READER_URL(), schema: "vv" });
});
afterAll(async () => {
  await conn.close();
  await adminQuery("DROP SCHEMA IF EXISTS vv CASCADE");
});

describe("a value rule on an enum and a uuid column (PostgreSQL)", () => {
  it("compiles and runs: the name is text, not the column's type; unlisted values and NULL stay", async () => {
    const schema = await adapter.introspect(conn);
    const run = async (column: string, values: string[], name: string) => {
      const compiled = adapter.compile(
        { source: "x", table: "e", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: column, alias: "v" }], filters: [], orderBy: [{ by: "n", dir: "desc" }], limit: 10 },
        { ...schema, valueRules: [{ table: "e", column, name, values }] },
      );
      return (await adapter.execute(conn, compiled, { timeoutMs: 10000, maxRows: 100 })).rows.map((r) => [r["v"], Number(r["n"])]);
    };
    expect(await run("m", ["happy", "sad"], "Mood")).toEqual([["Mood", 3], [null, 1]]);
    expect(await run("u", ["11111111-1111-4111-8111-111111111111"], "One")).toEqual([[null, 2], ["One", 1], ["22222222-2222-4222-8222-222222222222", 1]].sort((a, b) => Number(b[1]) - Number(a[1])));
  });
});

describe("readValues on PostgreSQL", () => {
  it("the distinct raw values of one column with their counts, as stored; undefined over the caps or for a column that is not there", async () => {
    const got = await adapter.readValues!(conn, "t", "city");
    expect(got?.sort((a, b) => a.value.localeCompare(b.value))).toEqual([{ value: "", rows: 1 }, { value: "\u00a0", rows: 1 }, { value: "Anna", rows: 2 }, { value: "anna", rows: 1 }].sort((a, b) => a.value.localeCompare(b.value)));
    expect(await adapter.readValues!(conn, "t", "over")).toBeUndefined(); // 1 005 distinct values
    expect(await adapter.readValues!(conn, "t", "longv")).toBeUndefined(); // a value of 101 characters
    expect(await adapter.readValues!(conn, "t", "nope")).toBeUndefined();
  });
});

describe("value variants on PostgreSQL", () => {
  it("groups by key, keeps the raw strings, reads PERSONAL names, skips hidden, unique, view and number columns", async () => {
    const s = await adapter.introspect(conn, { variants: true, redactColumns: [] });
    expect(col(s, "t", "city").variants).toEqual({ rows: 5, groups: [{ name: "Anna", rows: 3, values: [{ value: "Anna", rows: 2 }, { value: "anna", rows: 1 }] }] });
    expect(col(s, "t", "first_name").variants?.groups[0]).toMatchObject({ name: "Anna" });
    expect(col(s, "t", "password_hint")).not.toHaveProperty("variants"); // hidden by the default pattern
    expect(col(s, "t", "password_hint").redacted).toBe(true);
    expect(col(s, "t", "id")).not.toHaveProperty("variants"); // the primary key
    expect(col(s, "t", "n")).not.toHaveProperty("variants");
    expect(col(s, "t", "over")).not.toHaveProperty("variants"); // 1 005 distinct values
    expect(col(s, "t", "longv")).not.toHaveProperty("variants"); // a value of 101 characters
    expect(col(s, "t", "ci").variants?.groups[0]).toMatchObject({ name: "lviv", rows: 5 }); // Lviv 2, lviv 3
    expect(col(s, "v", "city")).not.toHaveProperty("variants");
    // nothing else changed: no data-check field appears
    expect(JSON.stringify(s)).not.toMatch(/"(rowsMore|unique|duplicates|hasNegative|hasZero)":/);
    expect(table(s, "t")).not.toHaveProperty("rows");
  });
  it("a hidden column setting", async () => {
    const s = await adapter.introspect(conn, { variants: true, redactColumns: ["*.city"] });
    expect(col(s, "t", "city")).toMatchObject({ redacted: true });
    expect(col(s, "t", "city")).not.toHaveProperty("variants");
  });
  it("a big table is partial and counts at most 100 001 rows", async () => {
    const s = await adapter.introspect(conn, { variants: true });
    const v = col(s, "big", "c").variants!;
    expect(v.partial).toBe(true);
    expect(v.groups[0]!.rows).toBe(100001);
  });
  it("without variants nothing is added", async () => {
    expect(JSON.stringify(await adapter.introspect(conn))).not.toContain('"variants"');
  });
  it("the dirty cities CSV: one group of 4 values with the trailing space; Kiev and Київ in none", async () => {
    const id = "vvcities";
    try {
      await loadCsv({ writerUrl: WRITER_URL(), datasetId: id, input: readFileSync(new URL("./fixtures/orders_dirty_cities.csv", import.meta.url)), filename: "orders_dirty_cities.csv", grantTo: "sb_reader" } as never);
      const c = await adapter.connect({ url: SB_READER_URL(), schema: `csv_${id}` });
      try {
        const s = await adapter.introspect(c, { variants: true });
        expect(s.tables[0]!.columns.find((x) => x.name === "city")!.variants).toEqual({
          rows: 30,
          groups: [{ name: "Kyiv", rows: 11, values: [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }] }],
        });
      } finally {
        await c.close();
      }
    } finally {
      await dropDataset(WRITER_URL(), id).catch(() => undefined);
    }
  });
  it("a slow column does not fail the introspection", async () => {
    const fx = await adapter.connect({ url: READER_URL(), schema: "fx" });
    const lock = await lockEvents();
    try {
      const s = await adapter.introspect(fx, { variants: true });
      expect(col(s, "events", "kind")).not.toHaveProperty("variants");
      expect(table(s, "customers").columns.length).toBeGreaterThan(0);
    } finally {
      await lock.release();
      await fx.close();
    }
  }, 30000);
});
