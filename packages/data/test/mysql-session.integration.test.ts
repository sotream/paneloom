// Two scenarios of the mysql-adapter change that need a real MySQL or MariaDB: case variants in the category values (mysql-introspection, as corrected by mysql-adapter-corrections-2) and a late
// KILL QUERY that must not hit the next query (mysql-adapter). Everything made here is named `pa_ma_*` and dropped at the end. Skipped without a server (mysql-env.ts).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataError, createMysqlAdapter, defaultLimits, type Connection, type Schema } from "../src/index.js";
import { PASSWORDS, adminConnection, servers, urlFor } from "./mysql-env.js";

const adapter = createMysqlAdapter();
const DB = "pa_ma_session";
const USER = "pa_ma_reader";
const COUNT = { source: "x", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 10 };

for (const server of servers) {
  describe(`collation and a late kill on ${server.label}`, () => {
    let conn: Connection;
    let schema: Schema;
    beforeAll(async () => {
      const a = await adminConnection(server);
      try {
        await a.query(`DROP DATABASE IF EXISTS \`${DB}\``);
        await a.query(`DROP USER IF EXISTS '${USER}'@'%'`);
        await a.query(`CREATE DATABASE \`${DB}\``);
        // three spellings of one word in a column of the server's default (case-insensitive) collation and in one with a binary collation
        await a.query(`CREATE TABLE \`${DB}\`.orders (id int primary key, state varchar(16) not null, state_bin varchar(16) character set utf8mb4 collate utf8mb4_bin not null)`);
        for (const [id, v] of [[1, "Paid"], [2, "paid"], [3, "PAID"]] as const) await a.query(`INSERT INTO \`${DB}\`.orders VALUES (${id}, '${v}', '${v}')`);
        await a.query(`CREATE USER '${USER}'@'%' IDENTIFIED BY '${PASSWORDS.acct}'`);
        await a.query(`GRANT SELECT ON \`${DB}\`.* TO '${USER}'@'%'`);
      } finally {
        await a.end();
      }
      conn = await adapter.connect({ url: urlFor(server, USER, PASSWORDS.acct, DB), schema: DB });
      schema = await adapter.introspect(conn, { values: true });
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

    it("Paid, paid and PAID are one value in the profile on every collation, a binary one included (the profile reads CAST(c AS CHAR))", () => {
      const cols = schema.tables.find((t) => t.name === "orders")!.columns;
      for (const name of ["state", "state_bin"]) {
        const values = cols.find((c) => c.name === name)!.values;
        expect(values, name).toHaveLength(1);
        expect(values![0]!.toLowerCase(), name).toBe("paid");
      }
    });

    it("a query aborted as it ends never spoils the next one on the same connection", async () => {
      const compiled = adapter.compile(COUNT, schema);
      for (const delay of [0, 0, 1, 1, 2, 2, 3, 5, 8, 0, 1, 2, 0, 1, 3, 0, 0, 1, 2, 4]) {
        const ac = new AbortController();
        const first = adapter.execute(conn, compiled, { ...defaultLimits, signal: ac.signal });
        setTimeout(() => ac.abort(), delay);
        await first.then(
          () => undefined,
          (e) => expect((e as DataError).code).toBe("cancelled"),
        );
        const next = await adapter.execute(conn, compiled, defaultLimits);
        expect(next.rows).toEqual([{ n: 3 }]);
      }
    });
  });
}

if (servers.length === 0) it.skip("MySQL collation and late kill: set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see mysql-env.ts)", () => undefined);
