// An abort while the pool is still waiting for a session (mysql-adapter, "Cancel": `cancelled` within 3000 ms). Everything made here is `pa_ab_*` and dropped at the end.
// Skipped without a server (mysql-env.ts).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataError, createMysqlAdapter, type Connection, type Schema } from "../src/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";
import { PASSWORDS, adminConnection, servers, urlFor } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const DB = "pa_ab_wait";
const USER = "pa_ab_reader";
const COUNT = { source: "x", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 10 };

for (const server of servers) {
  describe(`an abort while waiting for a session on ${server.label}`, () => {
    let conn: Connection;
    let schema: Schema;
    beforeAll(async () => {
      const a = await adminConnection(server);
      try {
        await a.query(`DROP DATABASE IF EXISTS \`${DB}\``);
        await a.query(`DROP USER IF EXISTS '${USER}'@'%'`);
        await a.query(`CREATE DATABASE \`${DB}\``);
        await a.query(`CREATE TABLE \`${DB}\`.orders (id int primary key)`);
        await a.query(`INSERT INTO \`${DB}\`.orders VALUES (1), (2), (3)`);
        await a.query(`CREATE USER '${USER}'@'%' IDENTIFIED BY '${PASSWORDS.acct}'`);
        await a.query(`GRANT SELECT ON \`${DB}\`.* TO '${USER}'@'%'`);
      } finally {
        await a.end();
      }
      conn = await adapter.connect({ url: urlFor(server, USER, PASSWORDS.acct, DB), schema: DB, maxConnections: 1 });
      schema = await adapter.introspect(conn);
    });
    afterAll(async () => {
      await conn?.close();
      const a = await adminConnection(server);
      try {
        await a.query(`DROP DATABASE IF EXISTS \`${DB}\``);
        await a.query(`DROP USER IF EXISTS '${USER}'@'%'`);
      } finally {
        await a.end();
      }
    });

    it("rejects cancelled within 3 s while the only session is busy, and the slot is usable afterwards", async () => {
      const q = adapter.compile(COUNT as never, schema);
      // the only session of the pool is held for 2 s
      const busy = unsafeExecuteForTests(conn, "SELECT SLEEP(2) AS s");
      await new Promise((r) => setTimeout(r, 100));
      const ac = new AbortController();
      const t0 = Date.now();
      const waiting = adapter.execute(conn, q, { timeoutMs: 10_000, maxRows: 10, signal: ac.signal }).then(
        () => "resolved",
        (e: unknown) => (e instanceof DataError ? e.code : String(e)),
      );
      setTimeout(() => ac.abort(), 300);
      expect(await waiting).toBe("cancelled");
      expect(Date.now() - t0).toBeLessThan(3000);
      // the abandoned wait takes the slot when the first query ends, destroys the session it gets, and frees the slot again
      await busy;
      const r = await adapter.execute(conn, q, { timeoutMs: 10_000, maxRows: 10 });
      expect(Number(r.rows[0]!["n"])).toBe(3);
    }, 30_000);
  });
}

// vitest needs a suite in the file: with no server configured this one is reported as skipped
if (servers.length === 0) it.skip("a MySQL abort while waiting for a session: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
