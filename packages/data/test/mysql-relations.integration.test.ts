// Relations of the MySQL adapter on each configured server (fk-joins, group 2): the foreign keys of the fixture, composite keys, indexes, a key to a
// non-unique column, hidden and unreadable keys, hostile names and the cap. Skipped when MYSQL_TEST_URL and MARIADB_TEST_URL are not set (mysql-env.ts).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, type IntrospectOptions, type Schema } from "../src/index.js";
import { ACCOUNT, READER, adminConnection, createAccount, dropAccounts, seedFixture, servers, urlFor } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const DB = "fx_rel";
const rels = async (url: string, schema: string, o: IntrospectOptions = {}) => {
  const c = await adapter.connect({ url, schema });
  try {
    return (await adapter.introspect(c, { relations: true, ...o })).relations;
  } finally {
    await c.close();
  }
};
const names = (r: Schema["relations"]) => (r ?? []).map((x) => x.name);

for (const server of servers) {
  describe(`relations on ${server.label}`, () => {
    const reader = () => urlFor(server, "fx_reader", "test-only-fx-reader", DB);
    const run = async (sql: string[]) => {
      const a = await adminConnection(server);
      try {
        for (const s of sql) await a.query(s);
      } finally {
        await a.end();
      }
    };
    beforeAll(async () => {
      await seedFixture(server);
      const a = await adminConnection(server);
      try {
        await a.query(`DROP DATABASE IF EXISTS \`${DB}\``);
        await a.query(`CREATE DATABASE \`${DB}\``);
        await a.query(`USE \`${DB}\``);
        await a.query("SET SESSION restrict_fk_on_non_standard_key = 0").catch(() => undefined); // MySQL 8.4 refuses a key to a non-unique column by default; not a MariaDB variable
        for (const stmt of [
          "CREATE TABLE cust (id int PRIMARY KEY, name text)",
          "CREATE TABLE ord (id int PRIMARY KEY, cust_id int, pay_id int, note text)",
          "CREATE TABLE pay (id int PRIMARY KEY)",
          "ALTER TABLE ord ADD CONSTRAINT ord_cust_fk FOREIGN KEY (cust_id) REFERENCES cust (id)",
          "ALTER TABLE ord ADD CONSTRAINT ord_pay_fk FOREIGN KEY (pay_id) REFERENCES pay (id)",
          // a composite key to a unique (x, y); an index on (a) only
          "CREATE TABLE par (x int, y int, UNIQUE KEY par_xy (x, y))",
          "CREATE TABLE chi (a int, b int, c int, KEY chi_a_idx (a))",
          "ALTER TABLE chi ADD CONSTRAINT chi_par_fk FOREIGN KEY (a, b) REFERENCES par (x, y)",
          // a key to a unique column that is not the primary key, and one to a non-unique column (InnoDB accepts it)
          "CREATE TABLE tgt (id int PRIMARY KEY, code varchar(20) NOT NULL UNIQUE)",
          "CREATE TABLE byc (id int PRIMARY KEY, code varchar(20))",
          "ALTER TABLE byc ADD CONSTRAINT byc_code_fk FOREIGN KEY (code) REFERENCES tgt (code)",
          "CREATE TABLE nu (id int PRIMARY KEY, k int, KEY nu_k (k))",
          "CREATE TABLE nu_child (id int PRIMARY KEY, k int)",
          "ALTER TABLE nu_child ADD CONSTRAINT nu_child_fk FOREIGN KEY (k) REFERENCES nu (k)",
          // a hidden key by Settings, and keys with names of the default pattern
          "CREATE TABLE hid (id int PRIMARY KEY, secret_ref int, plain_ref int)",
          "ALTER TABLE hid ADD CONSTRAINT hid_secret_fk FOREIGN KEY (secret_ref) REFERENCES cust (id)",
          "ALTER TABLE hid ADD CONSTRAINT hid_plain_fk FOREIGN KEY (plain_ref) REFERENCES cust (id)",
          "CREATE TABLE tok (id int PRIMARY KEY, card_no int UNIQUE)",
          "CREATE TABLE tok_child (id int PRIMARY KEY, card_ref int, token_ref int)",
          "ALTER TABLE tok_child ADD CONSTRAINT tc_card_fk FOREIGN KEY (card_ref) REFERENCES tok (card_no)",
          "ALTER TABLE tok_child ADD CONSTRAINT tc_tok_fk FOREIGN KEY (token_ref) REFERENCES tok (id)",
          // hostile names
          "CREATE TABLE `o\"rd ers'--` (id int PRIMARY KEY, `c``ol` int)",
          "ALTER TABLE `o\"rd ers'--` ADD CONSTRAINT `fk \"x'; DROP TABLE cust; --` FOREIGN KEY (`c``ol`) REFERENCES cust (id)",
        ])
          await a.query(stmt);
        await a.query(`GRANT SELECT ON \`${DB}\`.* TO 'fx_reader'@'%'`);
      } finally {
        await a.end();
      }
    });
    afterAll(async () => {
      await dropAccounts(server, ["acct_rel"]);
      await run([`DROP DATABASE IF EXISTS \`${DB}\``]);
    });

    it("lists the three foreign keys of the conformance fixture, every one indexed by InnoDB", async () => {
      expect(await rels(READER(server), "fx")).toEqual([
        { name: "orders_billing_fk", from: "orders", to: "addresses", columns: [{ from: "billing_id", to: "id" }], childIndexed: true },
        { name: "orders_customer_fk", from: "orders", to: "customers", columns: [{ from: "customer_id", to: "id" }], childIndexed: true },
        { name: "orders_shipping_fk", from: "orders", to: "addresses", columns: [{ from: "shipping_id", to: "id" }], childIndexed: true },
      ]);
    });
    it("is absent without the option", async () => {
      const c = await adapter.connect({ url: READER(server), schema: "fx" });
      try {
        expect("relations" in (await adapter.introspect(c))).toBe(false);
        await expect(adapter.introspect(c, { relations: 1 } as never)).rejects.toMatchObject({ code: "invalid_config" });
      } finally {
        await c.close();
      }
    });
    it("a composite key keeps the constraint's order (InnoDB gave it an index on (a, b) although (a) existed)", async () => {
      expect((await rels(reader(), DB))!.find((x) => x.name === "chi_par_fk")).toEqual({
        name: "chi_par_fk", from: "chi", to: "par", columns: [{ from: "a", to: "x" }, { from: "b", to: "y" }], childIndexed: true,
      });
    });
    it("a key to a unique column that is not the primary key is listed; a key to a non-unique column is not", async () => {
      const all = names(await rels(reader(), DB));
      expect(all).toContain("byc_code_fk");
      expect(all).not.toContain("nu_child_fk");
    });
    it("a hidden key column, by Settings or by the default pattern, takes its relation away without a trace", async () => {
      const bySettings = await rels(reader(), DB, { redactColumns: ["hid.secret_ref"] });
      expect(names(bySettings)).not.toContain("hid_secret_fk");
      expect(names(bySettings)).toContain("hid_plain_fk");
      expect(JSON.stringify(bySettings)).not.toContain("secret_ref");
      const everyId = await rels(reader(), DB, { redactColumns: ["*.id"] });
      expect(names(everyId)).toEqual(["byc_code_fk", "chi_par_fk"]); // the keys that do not end in `id`
      const byDefault = await rels(reader(), DB);
      expect(names(byDefault).filter((n) => n.startsWith("tc_"))).toEqual([]);
      expect(JSON.stringify(byDefault)).not.toMatch(/card_ref|card_no|token_ref|tc_card|tc_tok/);
      expect(names(await rels(reader(), DB, { redactDefaults: false })).filter((n) => n.startsWith("tc_"))).toEqual(["tc_card_fk", "tc_tok_fk"]);
    });
    it("hostile table, column and constraint names come back as they are", async () => {
      const r = (await rels(reader(), DB))!.find((x) => x.from === `o"rd ers'--`);
      expect(r).toMatchObject({ name: `fk "x'; DROP TABLE cust; --`, from: `o"rd ers'--`, to: "cust", columns: [{ from: "c`ol", to: "id" }] });
    });
    // Security: a parent without privilege and a key column without privilege give no relation and no mention
    it("a table or a key column the account cannot read", async () => {
      await createAccount(server, "acct_rel", [`SELECT ON \`${DB}\`.ord`, `SELECT ON \`${DB}\`.cust`]);
      const url = ACCOUNT(server, "acct_rel", DB);
      let out = await rels(url, DB);
      // `ord` references `pay` (not granted): its relation is gone, `ord_cust_fk` stays
      expect(names(out).filter((n) => n.startsWith("ord_"))).toEqual(["ord_cust_fk"]);
      expect(JSON.stringify(out)).not.toMatch(/ord_pay_fk|"pay"/);
      await createAccount(server, "acct_rel", [`SELECT (id, note) ON \`${DB}\`.ord`, `SELECT ON \`${DB}\`.cust`]);
      out = await rels(url, DB);
      expect(names(out).filter((n) => n.startsWith("ord_"))).toEqual([]);
      expect(JSON.stringify(out)).not.toMatch(/ord_cust_fk|cust_id/);
    });
    it("returns 500 of 502 relations, in order", async () => {
      const a = await adminConnection(server);
      try {
        await a.query("DROP DATABASE IF EXISTS `fx_rel_cap`");
        await a.query("CREATE DATABASE `fx_rel_cap`");
        await a.query("USE `fx_rel_cap`");
        await a.query("CREATE TABLE p (id int PRIMARY KEY)");
        for (let i = 0; i < 251; i++) {
          const n = String(i).padStart(3, "0");
          await a.query(`CREATE TABLE c${n} (a int, b int, CONSTRAINT c${n}_a FOREIGN KEY (a) REFERENCES p (id), CONSTRAINT c${n}_b FOREIGN KEY (b) REFERENCES p (id))`);
        }
        await a.query("GRANT SELECT ON `fx_rel_cap`.* TO 'fx_reader'@'%'");
        const out = (await rels(urlFor(server, "fx_reader", "test-only-fx-reader", "fx_rel_cap"), "fx_rel_cap"))!;
        expect(out).toHaveLength(500);
        expect(out[0]).toMatchObject({ from: "c000", name: "c000_a" });
        expect(out[499]).toMatchObject({ from: "c249", name: "c249_b" });
      } finally {
        await a.query("DROP DATABASE IF EXISTS `fx_rel_cap`").catch(() => undefined);
        await a.end();
      }
    }, 120_000);
  });
}

if (servers.length === 0) it.skip("MySQL relations: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
