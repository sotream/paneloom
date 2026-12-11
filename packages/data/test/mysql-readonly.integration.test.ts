// The read-only layers of the MySQL adapter against real servers (mysql-read-only spec, layers 4 and 5). Skipped when MYSQL_TEST_URL and
// MARIADB_TEST_URL are not set; see mysql-env.ts. Not run by the author: see the pull request.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataError, createMysqlAdapter, type Connection } from "../src/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";
import { ACCOUNT, OWNER, adminConnection, createAccount, dropAccounts, seedFixture, servers, type Server } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const rowCount = async (s: Server, table = "accounts") => {
  const a = await adminConnection(s);
  try {
    const [rows] = await a.query(`SELECT count(*) AS n FROM \`fx\`.\`${table}\``);
    return Number((rows as { n: unknown }[])[0]!.n);
  } finally {
    await a.end();
  }
};
const outcome = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof DataError ? e : String(e);
  }
};

// [account, grants on fx (text after GRANT, before TO), roleCanChangeData, roleCanCreate]; the pattern accounts use the database f_x1 (corrected fixtures)
const ACCOUNTS: [string, string[], boolean, boolean, string?][] = [
  ["acct_select", ["SELECT ON `fx`.*"], false, false],
  ["acct_insert", ["SELECT, INSERT ON `fx`.*"], true, false],
  ["acct_col_update", ["SELECT ON `fx`.*", "UPDATE (`email`) ON `fx`.`accounts`"], true, false],
  ["acct_delete_t", ["SELECT, DELETE ON `fx`.`accounts`"], true, false],
  ["acct_drop", ["SELECT, DROP ON `fx`.*"], true, false],
  ["acct_alter", ["SELECT, ALTER ON `fx`.*"], true, false],
  ["acct_trigger", ["SELECT, TRIGGER ON `fx`.*"], true, false],
  ["acct_all", ["ALL PRIVILEGES ON `fx`.*"], true, false],
  ["acct_grant_opt", ["SELECT ON `fx`.* WITH GRANT OPTION"], true, false],
  ["acct_file", ["SELECT ON `fx`.*", "FILE ON *.*"], true, false],
  ["acct_super", ["SELECT ON `fx`.*", "SUPER ON *.*"], true, false],
  ["acct_select_process", ["SELECT, PROCESS ON *.*"], false, false],
  ["acct_other_db", ["SELECT ON `fx`.*", "INSERT ON `other`.*"], false, false],
  ["acct_pattern_miss", ["SELECT ON `fx`.*", "INSERT ON `g\\_x%`.*"], false, false],
  ["acct_create", ["SELECT, CREATE ON `fx`.*"], false, true],
  ["acct_create_tmp", ["SELECT, CREATE TEMPORARY TABLES ON `fx`.*"], false, true],
  ["acct_lock_exec", ["SELECT, LOCK TABLES, EXECUTE ON `fx`.*"], false, true],
  // the corrected pattern scenario: `f\_x%` matches the database f_x1 and does not match fx
  ["acct_pattern_hit", ["SELECT ON `f\\_x1`.*", "INSERT ON `f\\_x%`.*"], true, false, "f_x1"],
  ["acct_pattern_not_fx", ["SELECT ON `fx`.*", "INSERT ON `f\\_x%`.*"], false, false, "fx"],
];

for (const server of servers) {
  describe(`read-only layers on ${server.label}`, () => {
    let owner: Connection;
    beforeAll(async () => {
      await seedFixture(server);
      owner = await adapter.connect({ url: OWNER(server), schema: "fx" });
    }, 120_000);
    afterAll(async () => {
      await owner?.close();
    });

    it("writes inside the transaction are read_only_violation with SQLSTATE 25006", async () => {
      for (const sql of [
        "INSERT INTO `fx`.`accounts` VALUES (3, 'c@example.com')", "UPDATE `fx`.`accounts` SET `email` = 'z'", "DELETE FROM `fx`.`accounts`",
        "CREATE TABLE `fx`.`t` (`a` int)", "DROP TABLE `fx`.`accounts`", "ALTER TABLE `fx`.`accounts` ADD COLUMN `c` int", "TRUNCATE TABLE `fx`.`accounts`", "RENAME TABLE `fx`.`accounts` TO `fx`.`a2`",
      ]) {
        const e = await outcome(unsafeExecuteForTests(owner, sql));
        expect(e, sql).toBeInstanceOf(DataError);
        expect((e as DataError).code, sql).toBe("read_only_violation");
        expect((e as DataError).sqlState, sql).toBe("25006");
      }
      expect(await rowCount(server)).toBe(2);
      const a = await adminConnection(server);
      const [tables] = await a.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = 'fx' AND TABLE_NAME IN ('t', 'a2')");
      await a.end();
      expect(tables).toEqual([]);
    });

    it("leaving read-only mode has no lasting effect", async () => {
      expect(await outcome(unsafeExecuteForTests(owner, "SET TRANSACTION READ WRITE"))).toBeInstanceOf(DataError);
      await unsafeExecuteForTests(owner, "SET SESSION TRANSACTION READ WRITE").catch(() => undefined);
      expect((await (owner as unknown as { describeSession(): Promise<{ transactionReadOnly: boolean }> }).describeSession()).transactionReadOnly).toBe(true);
      const e = await outcome(unsafeExecuteForTests(owner, "INSERT INTO `fx`.`accounts` VALUES (3, 'c@example.com')"));
      expect((e as DataError).code).toBe("read_only_violation");
      expect(await rowCount(server)).toBe(2);
    });

    it("several statements fail, and nothing is deleted", async () => {
      const e = await outcome(unsafeExecuteForTests(owner, "SELECT 1; DELETE FROM fx.accounts"));
      expect((e as DataError).code).toBe("execution_failed");
      expect(await rowCount(server)).toBe(2);
    });

    it("ending the transaction leaves the connection usable and read-only", async () => {
      for (const sql of ["COMMIT", "ROLLBACK"]) await outcome(unsafeExecuteForTests(owner, sql));
      const info = await (owner as unknown as { describeSession(): Promise<{ transactionReadOnly: boolean }> }).describeSession();
      expect(info.transactionReadOnly).toBe(true);
    });

    it("proof that the harness can write when the layers are off: a plain driver connection writes, the adapter does not", async () => {
      const a = await adminConnection(server);
      try {
        await a.query("CREATE TABLE `fx`.`scratch` (`a` int)");
        const u = new URL(OWNER(server));
        const { default: mysql } = await import("mysql2/promise");
        const plain = await mysql.createConnection({ host: u.hostname, port: Number(u.port || 3306), user: "fx_owner", password: decodeURIComponent(u.password), database: "fx", allowPublicKeyRetrieval: true /* loopback test server */ });
        await plain.query("START TRANSACTION READ WRITE");
        await plain.query("INSERT INTO `scratch` VALUES (1)");
        await plain.query("COMMIT");
        await plain.end();
        const [rows] = await a.query("SELECT count(*) AS n FROM `fx`.`scratch`");
        expect(Number((rows as { n: unknown }[])[0]!.n)).toBe(1);
        const e = await outcome(unsafeExecuteForTests(owner, "INSERT INTO `fx`.`scratch` VALUES (2)"));
        expect((e as DataError).code).toBe("read_only_violation");
        await a.query("DROP TABLE `fx`.`scratch`");
      } finally {
        await a.end();
      }
    });

    describe("layer 5: the account", () => {
      // one account that cannot be created fails its own test, loudly, and not the others
      const setupFailure = new Map<string, unknown>();
      beforeAll(async () => {
        for (const [name, grants] of ACCOUNTS) {
          try {
            await createAccount(server, name, grants);
          } catch (e) {
            setupFailure.set(name, e);
          }
        }
      }, 120_000);
      afterAll(async () => {
        await dropAccounts(server, ACCOUNTS.map(([n]) => n));
      });
      it.each(ACCOUNTS)("%s", async (name, _grants, change, create, db = "fx") => {
        if (setupFailure.has(name)) throw new Error(`the account ${name} could not be created: ${String((setupFailure.get(name) as Error)?.message ?? setupFailure.get(name))}`);
        const conn = await adapter.connect({ url: ACCOUNT(server, name, db) });
        try {
          const info = await (conn as unknown as { describeSession(): Promise<{ roleCanChangeData: boolean; roleCanCreate: boolean; roleUnverified?: boolean; flavor: string }> }).describeSession();
          expect(info.flavor).toBe(server.label);
          expect({ change: info.roleCanChangeData, create: info.roleCanCreate, unverified: info.roleUnverified === true }).toEqual({ change, create, unverified: false });
        } finally {
          await conn.close();
        }
      });
    });
  });
}

// vitest needs a suite in the file: with no server configured this one is reported as skipped
if (servers.length === 0) it.skip("the MySQL read-only layers: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
