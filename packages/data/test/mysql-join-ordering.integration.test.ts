// An order by an alias that is also a column name of a joined table, on MySQL and MariaDB (error 1052 before): the fixture's `orders` and `customers`
// both have an `id`. Skipped when MYSQL_TEST_URL and MARIADB_TEST_URL are not set (mysql-env.ts).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, type Connection, type Schema } from "../src/index.js";
import { READER, seedFixture, servers } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const Q = (o: object) => ({ source: "x", table: "orders", joins: [{ table: "customers" }], measures: [], dimensions: [], filters: [], orderBy: [], limit: 20, ...o });

for (const server of servers) {
  describe(`ordering with joins on ${server.label}`, () => {
    let conn: Connection;
    let schema: Schema;
    beforeAll(async () => {
      await seedFixture(server);
      conn = await adapter.connect({ url: READER(server), schema: "fx" });
      schema = await adapter.introspect(conn, { relations: true });
    });
    afterAll(async () => {
      await conn?.close();
    });
    const rows = async (spec: object) => (await adapter.execute(conn, adapter.compile(spec, schema), { timeoutMs: 5000, maxRows: 100 })).rows;

    it("an alias equal to a column of both tables: ascending puts NULL last, descending reverses", async () => {
      const dims = [{ field: "id", alias: "id" }, { field: "region", table: "customers", alias: "region" }];
      expect((await rows(Q({ dimensions: dims, orderBy: [{ by: "id", dir: "asc" }] }))).map((r) => r["id"])).toEqual([1, 2, 3, 4, 5, 6]);
      expect((await rows(Q({ dimensions: dims, orderBy: [{ by: "id", dir: "desc" }] }))).map((r) => r["id"])).toEqual([6, 5, 4, 3, 2, 1]);
    });
    it("the joined table's own column, grouped, with NULL (the order with no customer) last", async () => {
      const r = await rows(Q({ dimensions: [{ field: "id", table: "customers", alias: "id" }], measures: [{ agg: "count", alias: "n" }], orderBy: [{ by: "id", dir: "asc" }] }));
      expect(r.map((x) => x["id"])).toEqual([1, 2, 3, null]);
      expect(r.map((x) => x["n"])).toEqual([2, 1, 1, 2]); // customers 1, 2, 3 and the NULL key plus the orphan
    });
    it("a measure named like a column", async () => {
      const r = await rows(Q({ dimensions: [{ field: "region", table: "customers", alias: "r" }], measures: [{ agg: "max", field: "id", alias: "id" }], orderBy: [{ by: "id", dir: "asc" }] }));
      expect(r.map((x) => x["id"])).toEqual([...r.map((x) => x["id"] as number)].sort((a, b) => a - b));
      expect(r).toHaveLength(3); // EU, US, no region
    });
  });
}

if (servers.length === 0) it.skip("MySQL join ordering: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
