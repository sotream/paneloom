// security: a join never changes the rows of the base table. count and sum over base columns are the same with and without joins,
// including the order whose key is NULL and the one whose key has no parent row (fixture: orders 4 and 5).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPostgresAdapter, defaultLimits, type Connection, type Schema } from "../src/index.js";
import { READER_URL } from "./env.js";
import { joinedSpecs, withFixtureRelations } from "./join-row-count-specs.js";

const adapter = createPostgresAdapter();
let conn: Connection;
let schema: Schema;
const rows = async (spec: unknown) => (await adapter.execute(conn, adapter.compile(spec, schema), { ...defaultLimits })).rows;

beforeAll(async () => {
  conn = await adapter.connect({ url: READER_URL(), schema: "fx" });
  schema = withFixtureRelations(await adapter.introspect(conn));
});
afterAll(async () => {
  await conn.close();
});

describe("joined queries over the Postgres fixture", () => {
  it("the fixture holds the NULL key and the orphan", async () => {
    const q = (filters: unknown[]) => ({ source: "x", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters, orderBy: [], limit: 1 });
    expect(await rows(q([{ field: "customer_id", op: "is_null" }]))).toEqual([{ n: 1 }]);
    expect(await rows(q([{ field: "customer_id", op: "eq", value: 99 }]))).toEqual([{ n: 1 }]);
  });
  for (const { name, spec } of joinedSpecs())
    it(`${name}: the same as without joins`, async () => {
      const { joins: _j, ...plain } = spec;
      void _j;
      const base = await rows(plain);
      expect(base[0]).toBeDefined();
      expect(await rows(spec)).toEqual(base);
    });
  it("a filter on a joined column is a WHERE: it removes the base rows with no match", async () => {
    const eu = { source: "x", table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }], orderBy: [], limit: 1 };
    expect(await rows(eu)).toEqual([{ n: 3 }]);
  });
});
