// Value variants of the MySQL adapter on each configured server (value-variants): the grouping is by the binary value, so a case-insensitive, pad-space collation does not merge raw values. Skipped when no server is set.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, type Schema } from "../src/index.js";
import { adminConnection, seedFixture, servers, urlFor } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const DB = "fx_var";
const table = (s: Schema, name: string) => s.tables.find((t) => t.name === name)!;
const col = (s: Schema, t: string, c: string) => table(s, t).columns.find((x) => x.name === c)!;

for (const server of servers) {
  describe(`value variants on ${server.label}`, () => {
    const url = () => urlFor(server, "fx_reader", "test-only-fx-reader", DB);
    beforeAll(async () => {
      await seedFixture(server);
      const a = await adminConnection(server);
      try {
        for (const s of [
          `DROP DATABASE IF EXISTS \`${DB}\``, `CREATE DATABASE \`${DB}\``, `USE \`${DB}\``,
          "CREATE TABLE t (id varchar(10) PRIMARY KEY, city varchar(20) COLLATE utf8mb4_general_ci, first_name varchar(20), password_hint varchar(20), n int) DEFAULT CHARSET utf8mb4",
          "INSERT INTO t VALUES ('a','Kyiv','Anna','x',1),('b','kyiv','anna','x',2),('c','Kyiv ','Bo','x',3),('d','Kyiv','Bo','x',4),('e','Київ','',NULL,5),('f','Kiev',NULL,NULL,6)",
          "CREATE VIEW vw AS SELECT city FROM t",
          "CREATE TABLE l1 (id int PRIMARY KEY, city varchar(20) CHARACTER SET latin1 COLLATE latin1_swedish_ci) DEFAULT CHARSET latin1",
          "INSERT INTO l1 VALUES (1,'Malmö'),(2,'malmö'),(3,'MALMÖ'),(4,'Malmö')",
          "CREATE TABLE jt (id int PRIMARY KEY, city varchar(20)) DEFAULT CHARSET utf8mb4",
          "CREATE TABLE jc (id int PRIMARY KEY, jt_id int, city varchar(20), FOREIGN KEY (jt_id) REFERENCES jt (id)) DEFAULT CHARSET utf8mb4",
          "INSERT INTO jt VALUES (1,'x'),(2,'y')",
          "INSERT INTO jc VALUES (1,1,'kyiv'),(2,1,'Kyiv'),(3,2,'Lviv'),(4,2,NULL),(5,1,'Kyiv')",
          "GRANT SELECT ON `fx_var`.* TO 'fx_reader'@'%'",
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

    it("three raw values of one group under a case-insensitive pad-space collation; hidden, unique, number and view columns get none", async () => {
      const c = await adapter.connect({ url: url(), schema: DB });
      try {
        const s = await adapter.introspect(c, { variants: true });
        expect(col(s, "t", "city").variants).toEqual({ rows: 6, groups: [{ name: "Kyiv", rows: 4, values: [{ value: "Kyiv", rows: 2 }, { value: "Kyiv ", rows: 1 }, { value: "kyiv", rows: 1 }] }] });
        expect(col(s, "t", "first_name").variants?.groups[0]).toMatchObject({ name: "Anna", rows: 2 });
        for (const name of ["password_hint", "id", "n"]) expect(col(s, "t", name)).not.toHaveProperty("variants");
        expect(col(s, "vw", "city")).not.toHaveProperty("variants");
        expect(JSON.stringify(await adapter.introspect(c))).not.toContain('"variants"');
      } finally {
        await c.close();
      }
    });

    it("a value rule is a CASE over the exact raw values: a case-insensitive pad-space collation never captures what the rule does not list (value-rules)", async () => {
      const c = await adapter.connect({ url: url(), schema: DB });
      try {
        const schema = await adapter.introspect(c);
        const limits = { timeoutMs: 10000, maxRows: 100 };
        const count = async (values: string[], name: string, op: "eq" | "in" = "eq") => {
          const spec = { source: "x", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "city", op, value: op === "eq" ? name : [name] }], orderBy: [], limit: 1 };
          const compiled = adapter.compile(spec, { ...schema, valueRules: [{ table: "t", column: "city", name, values }] });
          expect(compiled.sql).toContain("AS BINARY");
          return Number((await adapter.execute(c, compiled, limits)).rows[0]!["n"]);
        };
        // Kyiv (2 rows) is listed; kyiv and "Kyiv " are not, so they are not read as the name
        expect(await count(["Kyiv"], "K")).toBe(2);
        expect(await count(["Kyiv", "kyiv", "Kyiv "], "K")).toBe(4);
        expect(await count(["kyiv"], "K")).toBe(1);
        // grouped dimension: the merged name and the rows of its values, a null stays a null
        const by = adapter.compile({ source: "x", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", alias: "city" }], filters: [], orderBy: [{ by: "n", dir: "desc" }], limit: 10 }, { ...schema, valueRules: [{ table: "t", column: "city", name: "Київ", values: ["Київ", "Kiev"] }] });
        const rows = (await adapter.execute(c, by, limits)).rows;
        expect(rows.find((r) => r["city"] === "Київ")?.["n"]).toBe(2);
      } finally {
        await c.close();
      }
    });

    it("a ruled dimension with a join, a same-named column in the joined table and ASC order runs (no error 1052) and sorts by the merged value, NULL last", async () => {
      const c = await adapter.connect({ url: url(), schema: DB });
      try {
        const schema = await adapter.introspect(c, { relations: true });
        const spec = { source: "x", table: "jc", joins: [{ table: "jt" }], measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "city", alias: "city" }], filters: [], orderBy: [{ by: "city", dir: "asc" }], limit: 10 };
        const compiled = adapter.compile(spec, { ...schema, valueRules: [{ table: "jc", column: "city", name: "Kyiv", values: ["kyiv", "Kyiv"] }] }, { maxJoins: 2 });
        expect(compiled.sql).toContain("ISNULL(MAX(`jc`.`city`))");
        expect(compiled.sql).toContain("), `city` ASC");
        const rows = (await adapter.execute(c, compiled, { timeoutMs: 10000, maxRows: 100 })).rows;
        expect(rows.map((r) => [r["city"], Number(r["n"])])).toEqual([["Kyiv", 3], ["Lviv", 1], [null, 1]]);
      } finally {
        await c.close();
      }
    });

    it("readValues gives the distinct raw values by binary value, with counts", async () => {
      const c = await adapter.connect({ url: url(), schema: DB });
      try {
        const got = (await adapter.readValues!(c, "t", "city"))!.sort((a, b) => a.value.localeCompare(b.value));
        expect(got).toEqual([{ value: "Kiev", rows: 1 }, { value: "Kyiv", rows: 2 }, { value: "Kyiv ", rows: 1 }, { value: "kyiv", rows: 1 }, { value: "Київ", rows: 1 }].sort((a, b) => a.value.localeCompare(b.value)));
        expect(await adapter.readValues!(c, "t", "nope")).toBeUndefined();
      } finally {
        await c.close();
      }
    });

    it("a latin1 column comes back as UTF-8: the raw values keep their letters", async () => {
      const c = await adapter.connect({ url: url(), schema: DB });
      try {
        const s = await adapter.introspect(c, { variants: true });
        expect(col(s, "l1", "city").variants).toEqual({ rows: 4, groups: [{ name: "Malmö", rows: 4, values: [{ value: "Malmö", rows: 2 }, { value: "MALMÖ", rows: 1 }, { value: "malmö", rows: 1 }] }] });
      } finally {
        await c.close();
      }
    });
  });
}
if (servers.length === 0) it.skip("MySQL value variants: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
