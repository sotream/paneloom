import mysql from "mysql2/promise";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, createPostgresAdapter, toSourceSchema } from "../src/index.js";

/*
 * Black-box tests of relation introspection (fk-joins, schema-introspection), written by the tester from the spec only.
 * Postgres comes from TEST_DATABASE_URL, MySQL or MariaDB from MYSQL_TEST_URL or MARIADB_TEST_URL; a missing one is skipped.
 * Everything made here is named `pt_` and dropped at the end.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const PW = "pt-test-only-pw";
// one schema, in both dialects: customers <- orders (indexed key), addresses <- orders twice (no index), pairs <- orders (composite,
// index on the first column only), cards <- orders (a hidden key by the default pattern), secret <- orders (a table the reader cannot read),
// colpriv <- orders (a key column the reader cannot read)
const TABLES = ["customers", "addresses", "pairs", "cards", "secret", "colpriv", "orders"];

type Target = { label: "postgres" | "mysql" | "mariadb"; adapter: Any; url: string; setup: () => Promise<void>; teardown: () => Promise<void>; exec: (sql: string) => Promise<void> };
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
    label: "postgres", adapter: createPostgresAdapter(), url: `postgres://pt_reader:${PW}@${u.hostname}:${u.port}/pt_rel?sslmode=disable`, exec: (sql) => run(sql, "pt_rel"),
    setup: async () => {
      await run("DROP DATABASE IF EXISTS pt_rel WITH (FORCE)");
      await run("DROP ROLE IF EXISTS pt_reader");
      await run("DROP ROLE IF EXISTS pt_colreader");
      await run(`CREATE ROLE pt_reader LOGIN PASSWORD '${PW}'`);
      await run(`CREATE ROLE pt_colreader LOGIN PASSWORD '${PW}'`);
      await run("CREATE DATABASE pt_rel");
      await run(
        `CREATE SCHEMA s; CREATE SCHEMA other;
         CREATE TABLE s.customers (id int PRIMARY KEY, region text);
         CREATE TABLE s.addresses (id int PRIMARY KEY, city text);
         CREATE TABLE s.pairs (x int, y int, label text, UNIQUE (x, y));
         CREATE TABLE s.cards (id int PRIMARY KEY);
         CREATE TABLE s.secret (id int PRIMARY KEY);
         CREATE TABLE s.colpriv (id int PRIMARY KEY);
         CREATE TABLE other.far (id int PRIMARY KEY);
         CREATE TABLE s.orders (id int PRIMARY KEY,
           customer_id int CONSTRAINT orders_customer_fk REFERENCES s.customers(id),
           billing_id int CONSTRAINT orders_billing_fk REFERENCES s.addresses(id),
           shipping_id int CONSTRAINT orders_shipping_fk REFERENCES s.addresses(id),
           a int, b int, CONSTRAINT orders_pair_fk FOREIGN KEY (a, b) REFERENCES s.pairs(x, y),
           card_id int CONSTRAINT orders_card_fk REFERENCES s.cards(id),
           secret_id int CONSTRAINT orders_secret_fk REFERENCES s.secret(id),
           priv_id int CONSTRAINT orders_priv_fk REFERENCES s.colpriv(id),
           far_id int CONSTRAINT orders_far_fk REFERENCES other.far(id),
           lower_ref text);
         CREATE INDEX ON s.orders (customer_id);
         CREATE INDEX ON s.orders (a);
         CREATE INDEX ON s.orders (billing_id) WHERE billing_id > 0;
         CREATE VIEW s.orders_view AS SELECT * FROM s.orders;
         GRANT USAGE ON SCHEMA s TO pt_reader;
         GRANT SELECT ON s.customers, s.addresses, s.pairs, s.cards, s.colpriv, s.orders_view TO pt_reader;
         GRANT SELECT ON s.orders TO pt_reader;
         GRANT USAGE ON SCHEMA s TO pt_colreader;
         GRANT SELECT ON s.customers, s.addresses, s.pairs, s.cards, s.colpriv TO pt_colreader;
         GRANT SELECT (id, customer_id, billing_id, shipping_id, a, b, card_id, secret_id, far_id, lower_ref) ON s.orders TO pt_colreader;`,
        "pt_rel",
      );
    },
    teardown: async () => {
      await run("DROP DATABASE IF EXISTS pt_rel WITH (FORCE)");
      await run("DROP ROLE IF EXISTS pt_reader");
      await run("DROP ROLE IF EXISTS pt_colreader");
    },
  });
}
const myAdmin = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
if (myAdmin) {
  const A = new URL(myAdmin);
  const conn = () => mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
  const exec = async (sql: string) => {
    const c = await conn();
    try {
      await c.query(sql);
    } finally {
      await c.end();
    }
  };
  targets.push({
    label: process.env.MYSQL_TEST_URL ? "mysql" : "mariadb", adapter: createMysqlAdapter(), url: `mysql://pt_reader:${PW}@${A.hostname}:${A.port}/pt_rel?sslmode=disable`, exec,
    setup: async () => {
      for (const sql of [
        "DROP DATABASE IF EXISTS `pt_rel`", "DROP DATABASE IF EXISTS `pt_other`", "CREATE DATABASE `pt_rel`", "CREATE DATABASE `pt_other`",
        "CREATE TABLE `pt_rel`.`customers` (`id` int primary key, `region` varchar(8))",
        "CREATE TABLE `pt_rel`.`addresses` (`id` int primary key, `city` varchar(8))",
        "CREATE TABLE `pt_rel`.`pairs` (`x` int, `y` int, `label` varchar(8), UNIQUE KEY (`x`, `y`))",
        "CREATE TABLE `pt_rel`.`cards` (`id` int primary key)",
        "CREATE TABLE `pt_rel`.`secret` (`id` int primary key)",
        "CREATE TABLE `pt_rel`.`colpriv` (`id` int primary key)",
        "CREATE TABLE `pt_other`.`far` (`id` int primary key)",
        // MySQL adds an index for every foreign key, so childIndexed is true for all; the composite one gets its own two-column index
        "CREATE TABLE `pt_rel`.`orders` (`id` int primary key, `customer_id` int, `billing_id` int, `shipping_id` int, `a` int, `b` int, `card_id` int, `secret_id` int, `priv_id` int, `far_id` int," +
          " CONSTRAINT `orders_customer_fk` FOREIGN KEY (`customer_id`) REFERENCES `pt_rel`.`customers`(`id`)," +
          " CONSTRAINT `orders_billing_fk` FOREIGN KEY (`billing_id`) REFERENCES `pt_rel`.`addresses`(`id`)," +
          " CONSTRAINT `orders_shipping_fk` FOREIGN KEY (`shipping_id`) REFERENCES `pt_rel`.`addresses`(`id`)," +
          " CONSTRAINT `orders_pair_fk` FOREIGN KEY (`a`, `b`) REFERENCES `pt_rel`.`pairs`(`x`, `y`)," +
          " CONSTRAINT `orders_card_fk` FOREIGN KEY (`card_id`) REFERENCES `pt_rel`.`cards`(`id`)," +
          " CONSTRAINT `orders_secret_fk` FOREIGN KEY (`secret_id`) REFERENCES `pt_rel`.`secret`(`id`)," +
          " CONSTRAINT `orders_priv_fk` FOREIGN KEY (`priv_id`) REFERENCES `pt_rel`.`colpriv`(`id`)," +
          " CONSTRAINT `orders_far_fk` FOREIGN KEY (`far_id`) REFERENCES `pt_other`.`far`(`id`))",
        "DROP USER IF EXISTS 'pt_reader'@'%'", `CREATE USER 'pt_reader'@'%' IDENTIFIED BY '${PW}'`,
        ...["customers", "addresses", "pairs", "cards", "colpriv"].map((t) => `GRANT SELECT ON \`pt_rel\`.\`${t}\` TO 'pt_reader'@'%'`),
        "GRANT SELECT ON `pt_rel`.`orders` TO 'pt_reader'@'%'",
        // a second reader with column grants on orders that leave out priv_id
        "DROP USER IF EXISTS 'pt_colreader'@'%'", `CREATE USER 'pt_colreader'@'%' IDENTIFIED BY '${PW}'`,
        ...["customers", "addresses", "pairs", "cards", "colpriv"].map((t) => `GRANT SELECT ON \`pt_rel\`.\`${t}\` TO 'pt_colreader'@'%'`),
        "GRANT SELECT (`id`, `customer_id`, `billing_id`, `shipping_id`, `a`, `b`, `card_id`, `secret_id`, `far_id`) ON `pt_rel`.`orders` TO 'pt_colreader'@'%'",
        // the same column grants plus a table-level REFERENCES on orders, which reads no data
        "DROP USER IF EXISTS 'pt_refreader'@'%'", `CREATE USER 'pt_refreader'@'%' IDENTIFIED BY '${PW}'`,
        ...["customers", "addresses", "pairs", "cards", "colpriv"].map((t) => `GRANT SELECT ON \`pt_rel\`.\`${t}\` TO 'pt_refreader'@'%'`),
        "GRANT SELECT (`id`, `customer_id`, `billing_id`, `shipping_id`, `a`, `b`, `card_id`, `secret_id`, `far_id`) ON `pt_rel`.`orders` TO 'pt_refreader'@'%'",
        "GRANT REFERENCES ON `pt_rel`.`orders` TO 'pt_refreader'@'%'",
      ]) await exec(sql);
    },
    teardown: async () => {
      for (const sql of ["DROP DATABASE IF EXISTS `pt_rel`", "DROP DATABASE IF EXISTS `pt_other`", "DROP USER IF EXISTS 'pt_reader'@'%'", "DROP USER IF EXISTS 'pt_colreader'@'%'", "DROP USER IF EXISTS 'pt_refreader'@'%'"]) await exec(sql);
    },
  });
}

for (const t of targets) {
  describe(`${t.label}: relations`, () => {
    let conn: Any;
    beforeAll(async () => {
      await t.setup();
      conn = await t.adapter.connect({ url: t.url, ...(t.label === "postgres" ? { schema: "s" } : {}) });
    }, 60_000);
    afterAll(async () => {
      await conn?.close?.();
      await t.teardown();
    }, 60_000);

    it("without the option there is no relations key; a non-boolean option is invalid_config", async () => {
      expect(await t.adapter.introspect(conn)).not.toHaveProperty("relations");
      let code = "resolved";
      try {
        await t.adapter.introspect(conn, { relations: "yes" });
      } catch (e) {
        code = (e as Any).code;
      }
      expect(code).toBe("invalid_config");
    });

    it("the usable relations, in from-then-name order, with their key columns; the unusable ones are absent and not named", async () => {
      const s = await t.adapter.introspect(conn, { relations: true });
      const names = s.relations.map((r: Any) => r.name);
      expect(names).toEqual(["orders_billing_fk", "orders_customer_fk", "orders_pair_fk", "orders_priv_fk", "orders_shipping_fk"]);
      const by = Object.fromEntries(s.relations.map((r: Any) => [r.name, r]));
      expect(by.orders_customer_fk).toEqual({ name: "orders_customer_fk", from: "orders", to: "customers", columns: [{ from: "customer_id", to: "id" }], childIndexed: true });
      expect(by.orders_pair_fk.columns).toEqual([{ from: "a", to: "x" }, { from: "b", to: "y" }]);
      if (t.label === "postgres") {
        // an index on (a) alone does not cover (a, b); a partial index is not an index
        expect(by.orders_pair_fk.childIndexed).toBe(false);
        expect(by.orders_billing_fk.childIndexed).toBe(false);
        expect(by.orders_shipping_fk.childIndexed).toBe(false);
      }
      // the card key is hidden by the default pattern, secret is not readable, far is in another namespace
      const text = JSON.stringify(s);
      for (const w of ["orders_card_fk", "orders_secret_fk", "orders_far_fk"]) expect(text, w).not.toContain(w);
    });

    // The amended schema-introspection requirement (fk-joins-corrections-2): on MariaDB a foreign key is listed only when the account has a table-level privilege
    // (SELECT, SHOW VIEW or REFERENCES) on the child table, so with column-level grants alone it is not listed and nothing is said about it; MySQL and PostgreSQL
    // list the keys whose key columns the account may read.
    it(`an account with column grants only: ${t.label === "mariadb" ? "MariaDB lists no relation of the child table (a table-level privilege is needed)" : "the relations whose key columns it may read are listed, and not the one whose key it may not"}`, async () => {
      const c = await t.adapter.connect({ url: t.url.replace("pt_reader", "pt_colreader"), ...(t.label === "postgres" ? { schema: "s" } : {}) });
      try {
        const s = await t.adapter.introspect(c, { relations: true });
        expect(s.relations.map((r: Any) => r.name)).toEqual(t.label === "mariadb" ? [] : ["orders_billing_fk", "orders_customer_fk", "orders_pair_fk", "orders_shipping_fk"]);
        expect(JSON.stringify(s)).not.toContain("orders_priv_fk");
      } finally {
        await c.close();
      }
    });

    // fk-joins-corrections-2: on MariaDB a table-level REFERENCES grant on the child table makes the key listed
    // (a table-level REFERENCES also makes every column of orders visible, priv_id included, so its key is usable too)
    (t.label === "postgres" ? it.skip : it)("column grants plus a table-level REFERENCES on the child table: every key whose columns are returned is listed", async () => {
      const c = await t.adapter.connect({ url: t.url.replace("pt_reader", "pt_refreader") });
      try {
        const s = await t.adapter.introspect(c, { relations: true });
        const cols = new Set(s.tables.find((x: Any) => x.name === "orders").columns.map((x: Any) => x.name));
        const expected = ["orders_billing_fk", "orders_customer_fk", "orders_pair_fk", ...(cols.has("priv_id") ? ["orders_priv_fk"] : []), "orders_shipping_fk"];
        expect(s.relations.map((r: Any) => r.name)).toEqual(expected);
        expect(JSON.stringify(s)).not.toMatch(/orders_(card|secret|far)_fk/);
      } finally {
        await c.close();
      }
    });

    it("a key hidden by Settings takes its relation out", async () => {
      const s = await t.adapter.introspect(conn, { relations: true, redactColumns: ["orders.customer_id"] });
      expect(s.relations.map((r: Any) => r.name)).not.toContain("orders_customer_fk");
      // a hidden referenced column (the parent side) takes the relation out too: hide each table's id, and only the composite key, on x and y, stays
      const ids = ["customers", "addresses", "pairs", "cards", "colpriv", "orders"].map((x) => `${x}.id`);
      const p = await t.adapter.introspect(conn, { relations: true, redactColumns: ids });
      expect(p.relations.map((r: Any) => r.name)).toEqual(["orders_pair_fk"]);
    });

    it("a bare column name in redactColumns hides that column in every table (\"a bare name or table.column\")", async () => {
      const p = await t.adapter.introspect(conn, { redactColumns: ["region"] });
      expect(p.tables.find((x: Any) => x.name === "customers").columns.find((c: Any) => c.name === "region").redacted).toBe(true);
    });

    it("toSourceSchema carries name, from and to only, and nothing without relations", async () => {
      const s = await t.adapter.introspect(conn, { relations: true });
      const src = (toSourceSchema(t.label === "postgres" ? "s" : "pt_rel", s) as Any).sources;
      const entry = Object.values(src)[0] as Any;
      expect(entry.relations).toHaveLength(5);
      for (const r of entry.relations) expect(Object.keys(r).sort()).toEqual(["from", "name", "to"]);
      expect(JSON.stringify(entry.relations)).not.toMatch(/customer_id|childIndexed/);
      const plain = Object.values((toSourceSchema("x", await t.adapter.introspect(conn)) as Any).sources)[0] as Any;
      expect(plain).not.toHaveProperty("relations");
    });

    it("a dropped constraint is gone at the next introspection", async () => {
      await t.exec(t.label === "postgres" ? "ALTER TABLE s.orders DROP CONSTRAINT orders_shipping_fk" : "ALTER TABLE `pt_rel`.`orders` DROP FOREIGN KEY `orders_shipping_fk`");
      const s = await t.adapter.introspect(conn, { relations: true });
      expect(s.relations.map((r: Any) => r.name)).not.toContain("orders_shipping_fk");
    });
  });
}

void TABLES;

// vitest needs a suite in the file: with no database configured this one is reported as skipped
if (targets.length === 0) it.skip("relations on real databases: set TEST_DATABASE_URL, MYSQL_TEST_URL or MARIADB_TEST_URL to run", () => undefined);
