import mysql from "mysql2/promise";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, createPostgresAdapter } from "../src/index.js";
import type { Schema } from "../src/index.js";

/*
 * Black-box tests of "A join never changes the rows of the base table" (fk-joins, query-joins), written by the tester from the spec
 * only. Postgres comes from TEST_DATABASE_URL, MySQL or MariaDB from MYSQL_TEST_URL or MARIADB_TEST_URL; a missing one is skipped.
 * Everything made here is named `pt_` and dropped at the end. Relations are given by hand (relation introspection is a later PR).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const PW = "pt-test-only-pw";
// child rows: two with a parent, one with a NULL key, one whose key has no parent row (no constraint), one more with a parent
const ROWS: [number, number | null, number][] = [[1, 1, 10], [2, 2, 20], [3, null, 30], [4, 99, 40], [5, 1, 50]];
const PARENTS: [number, string][] = [[1, "EU"], [2, "US"]];
const REL = [{ name: "pt_orders_customer_fk", from: "orders", to: "customers", columns: [{ from: "customer_id", to: "id" }], childIndexed: false }];
const Q = (o: Record<string, unknown>) => ({ source: "pt_joins", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 100, ...o });
const specs = {
  count: Q({ measures: [{ agg: "count", alias: "n" }] }),
  sum: Q({ measures: [{ agg: "sum", field: "amount", alias: "s" }, { agg: "avg", field: "amount", alias: "a" }, { agg: "min", field: "amount", alias: "lo" }, { agg: "max", field: "amount", alias: "hi" }, { agg: "count", field: "customer_id", alias: "c" }, { agg: "count_distinct", field: "customer_id", alias: "d" }] }),
};
const withJoin = (s: Any) => ({ ...s, joins: [{ table: "customers" }] });

type Target = { label: string; adapter: Any; url: string; setup: () => Promise<void>; teardown: () => Promise<void> };
const targets: Target[] = [];
if (process.env.TEST_DATABASE_URL) {
  const admin = process.env.TEST_DATABASE_URL;
  const run = async (sql: string, db?: string) => {
    const u = new URL(admin);
    if (db) u.pathname = `/${db}`;
    const c = new pg.Client({ connectionString: u.toString() });
    await c.connect();
    try {
      await c.query(sql);
    } finally {
      await c.end();
    }
  };
  const u = new URL(admin);
  targets.push({
    label: "postgres",
    adapter: createPostgresAdapter(),
    url: `postgres://pt_reader:${PW}@${u.hostname}:${u.port}/pt_joins?sslmode=disable`,
    setup: async () => {
      await run("DROP DATABASE IF EXISTS pt_joins WITH (FORCE)");
      await run("DROP ROLE IF EXISTS pt_reader");
      await run(`CREATE ROLE pt_reader LOGIN PASSWORD '${PW}'`);
      await run("CREATE DATABASE pt_joins");
      await run(
        `CREATE SCHEMA pt_joins;
         CREATE TABLE pt_joins.customers (id int PRIMARY KEY, region text);
         CREATE TABLE pt_joins.orders (id int PRIMARY KEY, customer_id int, amount numeric);
         INSERT INTO pt_joins.customers VALUES ${PARENTS.map(([i, r]) => `(${i}, '${r}')`).join(", ")};
         INSERT INTO pt_joins.orders VALUES ${ROWS.map(([i, c, a]) => `(${i}, ${c ?? "NULL"}, ${a})`).join(", ")};
         GRANT USAGE ON SCHEMA pt_joins TO pt_reader; GRANT SELECT ON ALL TABLES IN SCHEMA pt_joins TO pt_reader;`,
        "pt_joins",
      );
    },
    teardown: async () => {
      await run("DROP DATABASE IF EXISTS pt_joins WITH (FORCE)");
      await run("DROP ROLE IF EXISTS pt_reader");
    },
  });
}
const myAdmin = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
if (myAdmin) {
  const A = new URL(myAdmin);
  const conn = () => mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
  targets.push({
    label: process.env.MYSQL_TEST_URL ? "mysql" : "mariadb",
    adapter: createMysqlAdapter(),
    url: `mysql://pt_reader:${PW}@${A.hostname}:${A.port}/pt_joins?sslmode=disable`,
    setup: async () => {
      const c = await conn();
      try {
        await c.query("DROP DATABASE IF EXISTS `pt_joins`");
        await c.query("CREATE DATABASE `pt_joins`");
        await c.query("CREATE TABLE `pt_joins`.`customers` (`id` int primary key, `region` varchar(8))");
        await c.query("CREATE TABLE `pt_joins`.`orders` (`id` int primary key, `customer_id` int, `amount` decimal(10,2))");
        for (const [i, r] of PARENTS) await c.query("INSERT INTO `pt_joins`.`customers` VALUES (?, ?)", [i, r]);
        for (const [i, cu, a] of ROWS) await c.query("INSERT INTO `pt_joins`.`orders` VALUES (?, ?, ?)", [i, cu, a]);
        await c.query("DROP USER IF EXISTS 'pt_reader'@'%'");
        await c.query(`CREATE USER 'pt_reader'@'%' IDENTIFIED BY '${PW}'`);
        await c.query("GRANT SELECT ON `pt_joins`.* TO 'pt_reader'@'%'");
      } finally {
        await c.end();
      }
    },
    teardown: async () => {
      const c = await conn();
      try {
        await c.query("DROP DATABASE IF EXISTS `pt_joins`");
        await c.query("DROP USER IF EXISTS 'pt_reader'@'%'");
      } finally {
        await c.end();
      }
    },
  });
}

for (const t of targets) {
  describe(`${t.label}: a join never changes the rows of the base table`, () => {
    let conn: Any;
    let schema: Schema;
    beforeAll(async () => {
      await t.setup();
      conn = await t.adapter.connect({ url: t.url, ...(t.label === "postgres" ? { schema: "pt_joins" } : {}) });
      schema = { ...(await t.adapter.introspect(conn)), relations: REL };
    }, 60_000);
    afterAll(async () => {
      await conn?.close?.();
      await t.teardown();
    }, 60_000);
    const run = async (spec: Any) => (await t.adapter.execute(conn, t.adapter.compile(spec, schema), { timeoutMs: 5000, maxRows: 100 })).rows;

    it("count(*) and the aggregates of base columns are equal with and without the join", async () => {
      for (const s of Object.values(specs)) expect(await run(withJoin(s))).toEqual(await run(s));
      expect((await run(specs.count))[0]).toEqual({ n: 5 });
    });

    it("rows with a NULL key or a key with no parent stay, with an empty joined column", async () => {
      // the alias differs from every column name, so the order is not ambiguous on MySQL (see the next test)
      const rows = await run(withJoin(Q({ dimensions: [{ field: "id", alias: "order_id" }, { field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "order_id", dir: "asc" }] })));
      expect(rows).toEqual([{ order_id: 1, region: "EU" }, { order_id: 2, region: "US" }, { order_id: 3, region: null }, { order_id: 4, region: null }, { order_id: 5, region: "EU" }]);
    });

    // MySQL and MariaDB read `id` inside ORDER BY ISNULL(`id`), `id` as a column, and both tables have one (error 1052)
    it(`an order by an alias that is also a column of a joined table runs (every query that compiles runs)`, async () => {
      const rows = await run(withJoin(Q({ dimensions: [{ field: "id", alias: "id" }, { field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "id", dir: "asc" }] })));
      expect(rows.map((r: Any) => r.id)).toEqual([1, 2, 3, 4, 5]);
    });

    it("a condition on a joined column filters in WHERE: rows with no match are not in the result", async () => {
      const spec = withJoin(Q({ measures: [{ agg: "count", alias: "n" }, { agg: "sum", field: "amount", alias: "s" }], filters: [{ field: "region", table: "customers", op: "eq", value: "EU" }] }));
      expect(await run(spec)).toEqual([{ n: 2, s: 60 }]);
      const nul = withJoin(Q({ measures: [{ agg: "count", alias: "n" }], filters: [{ field: "region", table: "customers", op: "is_null" }] }));
      expect(await run(nul)).toEqual([{ n: 2 }]); // the NULL key and the orphan: "empty or has no match"
    });

    it("grouping by a joined column keeps every base row in some group", async () => {
      const rows = await run(withJoin(Q({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], orderBy: [{ by: "region", dir: "asc" }] })));
      expect(rows.reduce((a: number, r: Any) => a + r.n, 0)).toBe(5);
    });
  });
}

// vitest needs a suite in the file: with no database configured this one is reported as skipped
if (targets.length === 0) it.skip("joins on real databases: set TEST_DATABASE_URL, MYSQL_TEST_URL or MARIADB_TEST_URL to run", () => undefined);
