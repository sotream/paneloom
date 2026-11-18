// The join-row-count property on each configured MySQL or MariaDB server (see mysql-env.ts); skipped when none is set.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, defaultLimits, type Connection, type Schema } from "../src/index.js";
import { READER, seedFixture, servers } from "./mysql-env.js";
import { joinedSpecs, withFixtureRelations } from "./join-row-count-specs.js";

const adapter = createMysqlAdapter();

for (const server of servers) {
  describe(`joined queries over the fixture on ${server.label}`, () => {
    let conn: Connection;
    let schema: Schema;
    const rows = async (spec: unknown) => (await adapter.execute(conn, adapter.compile(spec, schema), { ...defaultLimits })).rows;
    beforeAll(async () => {
      await seedFixture(server);
      conn = await adapter.connect({ url: READER(server), schema: "fx" });
      schema = withFixtureRelations(await adapter.introspect(conn));
    });
    afterAll(async () => {
      await conn.close();
    });
    for (const { name, spec } of joinedSpecs())
      it(`${name}: the same as without joins`, async () => {
        const { joins: _j, ...plain } = spec;
        void _j;
        const base = await rows(plain);
        expect(await rows(spec)).toEqual(base);
        expect(base[0]).toBeDefined();
      });
    it("a filter on a joined column removes the base rows with no match", async () => {
      const eu = { source: "x", table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }], orderBy: [], limit: 1 };
      expect(await rows(eu)).toEqual([{ n: 3 }]);
    });
  });
}
if (servers.length === 0) it.skip("the MySQL join-row-count: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
