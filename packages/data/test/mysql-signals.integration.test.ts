// Data checks of the MySQL adapter on each configured server (schema-quality-signals, group 1). Skipped when MYSQL_TEST_URL and MARIADB_TEST_URL are not set.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, type Schema } from "../src/index.js";
import { adminConnection, seedFixture, servers, urlFor } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const DB = "fx_sig";
const table = (s: Schema, name: string) => s.tables.find((t) => t.name === name)!;
const col = (s: Schema, t: string, c: string) => table(s, t).columns.find((x) => x.name === c)!;

for (const server of servers) {
  describe(`data checks on ${server.label}`, () => {
    const url = () => urlFor(server, "fx_reader", "test-only-fx-reader", DB);
    beforeAll(async () => {
      await seedFixture(server);
      const a = await adminConnection(server);
      try {
        for (const s of [
          `DROP DATABASE IF EXISTS \`${DB}\``, `CREATE DATABASE \`${DB}\``, `USE \`${DB}\``,
          "CREATE TABLE tk (id int PRIMARY KEY, ticket_no varchar(10), code varchar(10) UNIQUE, amount int, salary int)",
          "INSERT INTO tk VALUES (1,'T1','a',-5,-1),(2,'T2','b',0,-1),(3,'T3','c',7,-1),(4,'T4','d',7,-1),(5,'T5','e',7,-1),(6,'T6','f',7,-1),(7,'T7','g',7,-1),(8,'T8','h',7,-1),(9,'T9','i',7,-1),(10,'T9','j',7,-1)",
          "CREATE VIEW vw AS SELECT id, amount FROM tk",
          "GRANT SELECT ON `fx_sig`.* TO 'fx_reader'@'%'",
        ]) await a.query(s);
      } finally {
        await a.end();
      }
    });
    afterAll(async () => {
      const a = await adminConnection(server);
      try {
        await a.query(`DROP DATABASE IF EXISTS \`${DB}\``);
      } finally {
        await a.end();
      }
    });

    it("counts, flags and catalog keys; none for personal columns or views; none without signals", async () => {
      const c = await adapter.connect({ url: url(), schema: DB });
      try {
        const s = await adapter.introspect(c, { signals: true });
        expect(table(s, "tk")).toMatchObject({ rows: 10 });
        expect(col(s, "tk", "id").unique).toBe(true);
        expect(col(s, "tk", "code").unique).toBe(true);
        expect(col(s, "tk", "ticket_no")).toMatchObject({ duplicates: 1 });
        expect(col(s, "tk", "amount")).toMatchObject({ hasNegative: true, hasZero: true });
        expect(Object.keys(col(s, "tk", "salary")).sort()).toEqual(["name", "nativeType", "nullable", "type"]);
        expect(table(s, "vw")).not.toHaveProperty("rows");
        expect(JSON.stringify(await adapter.introspect(c))).not.toMatch(/"(rows|rowsMore|unique|duplicates|hasNegative|hasZero)"/);
      } finally {
        await c.close();
      }
    });

    it("a table that times out does not fail the introspection", async () => {
      const c = await adapter.connect({ url: url(), schema: DB });
      const a = await adminConnection(server);
      try {
        await a.query(`LOCK TABLES \`${DB}\`.\`tk\` WRITE`);
        const s = await adapter.introspect(c, { signals: true });
        expect(table(s, "tk")).not.toHaveProperty("rows");
        expect(col(s, "tk", "id").unique).toBe(true);
      } finally {
        await a.query("UNLOCK TABLES").catch(() => undefined);
        await a.end();
        await c.close();
      }
    }, 30000);
  });
}
if (servers.length === 0) it.skip("MySQL data checks: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
