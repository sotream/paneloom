import net from "node:net";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMysqlAdapter, DataError } from "../src/index.js";

/*
 * Black-box tests of mysql-adapter-corrections-2 (category values fold case on every collation) and of an abort during
 * the session setup or START TRANSACTION (mysql-adapter: "Cancel", a run ends as `cancelled`), written by the tester from
 * the specs only. One server per run: MYSQL_TEST_URL or MARIADB_TEST_URL (root). Every object is pt_ and dropped.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = process.env.MYSQL_TEST_URL ?? process.env.MARIADB_TEST_URL;
const A = ROOT ? new URL(ROOT) : new URL("mysql://u:p@127.0.0.1:1/x");
const PW = "reader-test-only";
const adapter = createMysqlAdapter();
let root: Any;
const codeOf = (e: unknown) => (e instanceof DataError ? e.code : `not a DataError: ${String(e)}`);
const url = (port = Number(A.port)) => `mysql://pt_creader:${PW}@${A.hostname}:${port}/pt_case?sslmode=disable`;

/** A TCP proxy to the server that, while armed, holds the first client chunk whose text matches `hold` for `ms`. */
async function holdingProxy(hold: RegExp, ms: number) {
  let armed = false;
  let held = 0;
  const sockets = new Set<net.Socket>();
  const srv = net.createServer((client) => {
    const up = net.connect(Number(A.port), A.hostname);
    for (const x of [client, up]) {
      sockets.add(x);
      x.on("error", () => undefined);
      x.on("close", () => sockets.delete(x));
    }
    up.on("data", (d) => client.write(d));
    client.on("data", (d) => {
      if (armed && held === 0 && hold.test(d.toString("latin1"))) {
        held++;
        client.pause();
        setTimeout(() => {
          if (!up.destroyed) up.write(d);
          client.resume();
        }, ms);
      } else up.write(d);
    });
    client.on("close", () => up.destroy());
    up.on("close", () => client.destroy());
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  return {
    port: (srv.address() as net.AddressInfo).port,
    arm: (on: boolean) => (armed = on),
    held: () => held,
    close: () => {
      for (const x of sockets) x.destroy();
      return new Promise<void>((r) => srv.close(() => r()));
    },
  };
}

describe.skipIf(!ROOT)("mysql-adapter-corrections-2 and an abort before the query", () => {
  let flavor = "";
  beforeAll(async () => {
    root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
    const [[v]] = await root.query("SELECT VERSION() AS v");
    flavor = /mariadb/i.test(v.v) ? "mariadb" : "mysql";
    const ci = flavor === "mysql" ? "utf8mb4_0900_ai_ci" : "utf8mb4_general_ci";
    for (const sql of [
      "DROP DATABASE IF EXISTS `pt_case`",
      "CREATE DATABASE `pt_case`",
      `CREATE TABLE \`pt_case\`.\`orders\` (\`id\` int PRIMARY KEY, \`state_ci\` varchar(16) COLLATE ${ci}, \`state_general\` varchar(16) COLLATE utf8mb4_general_ci, \`state_bin\` varchar(16) COLLATE utf8mb4_bin) DEFAULT CHARSET=utf8mb4`,
      "INSERT INTO `pt_case`.`orders` VALUES (1, 'Paid', 'Paid', 'Paid'), (2, 'paid', 'paid', 'paid'), (3, 'PAID', 'PAID', 'PAID'), (4, 'Open', 'Open', 'Open')",
      "DROP USER IF EXISTS 'pt_creader'@'%'",
      `CREATE USER 'pt_creader'@'%' IDENTIFIED BY '${PW}'`,
      "GRANT SELECT ON `pt_case`.* TO 'pt_creader'@'%'",
    ])
      await root.query(sql);
  }, 60_000);
  afterAll(async () => {
    if (!root) return;
    for (const sql of ["DROP DATABASE IF EXISTS `pt_case`", "DROP USER IF EXISTS 'pt_creader'@'%'"]) await root.query(sql);
    await root.end();
  });

  it("category values fold Paid, paid and PAID into one value on every collation, utf8mb4_bin included", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const s = await adapter.introspect(c, { values: true } as Any);
      const cols: Any[] = (s.tables as Any[]).find((t: Any) => t.name === "orders").columns;
      for (const name of ["state_ci", "state_general", "state_bin"]) {
        const col: Any = cols.find((x: Any) => x.name === name);
        expect(col.values, `${flavor} ${name}`).toHaveLength(2);
        expect(col.values.map((v: string) => v.toLowerCase()).sort(), `${flavor} ${name}`).toEqual(["open", "paid"]);
        expect(col.samples, `${flavor} ${name}`).toBeUndefined();
      }
    } finally {
      await c.close();
    }
  });

  it("while matching follows the column's collation: eq 'paid' finds three rows on ci, one on bin", async () => {
    const c = await adapter.connect({ url: url() });
    try {
      const s = await adapter.introspect(c);
      const count = async (field: string) => {
        const q = adapter.compile({ source: "pt_case", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field, op: "eq", value: "paid" }], orderBy: [], limit: 1 } as Any, s);
        return Number((await adapter.execute(c, q, { timeoutMs: 5000, maxRows: 10 })).rows[0]!.n);
      };
      expect(await count("state_ci")).toBe(3);
      expect(await count("state_bin")).toBe(1);
    } finally {
      await c.close();
    }
  });

  for (const [what, hold] of [["the session setup (control, no abort)", /SET\s+SESSION/i], ["START TRANSACTION (control, no abort)", /START\s+TRANSACTION/i]] as const) {
    it(`control: with ${what} held 3 s and no abort, the run returns its rows`, async () => {
      const p = await holdingProxy(hold, 3000);
      const c = await adapter.connect({ url: url(p.port) });
      try {
        const s = await adapter.introspect(c);
        const q = adapter.compile({ source: "pt_case", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } as Any, s);
        p.arm(true);
        const t0 = Date.now();
        const r = await adapter.execute(c, q, { timeoutMs: 20_000, maxRows: 10 }).then((x: Any) => Number(x.rows[0].n), (e) => codeOf(e));
        expect(p.held()).toBeGreaterThan(0);
        expect([r, Date.now() - t0 < 8000]).toEqual([4, true]);
      } finally {
        await c.close();
        await p.close();
      }
    }, 30_000);
  }

  for (const [what, hold] of [["the session setup", /SET\s+SESSION/i], ["START TRANSACTION", /START\s+TRANSACTION/i]] as const) {
    it(`an abort while ${what} is in flight is cancelled within 3 s, the connection is not reused`, async () => {
      const p = await holdingProxy(hold, 3000);
      const c = await adapter.connect({ url: url(p.port) });
      try {
        const s = await adapter.introspect(c);
        const q = adapter.compile({ source: "pt_case", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } as Any, s);
        p.arm(true);
        const ac = new AbortController();
        let abortedAt = 0;
        const run = adapter.execute(c, q, { timeoutMs: 10_000, maxRows: 10, signal: ac.signal } as Any).then(
          () => "resolved",
          (e) => codeOf(e),
        );
        setTimeout(() => {
          abortedAt = Date.now();
          ac.abort();
        }, 300);
        const got = await run;
        const cancelledAt = Date.now();
        expect(p.held(), `the proxy held ${what}`).toBeGreaterThan(0);
        expect(got, `${flavor}: ${what}`).toBe("cancelled");
        // "rejects with cancelled within 3000 ms after the abort", measured from the abort itself
        expect(abortedAt).toBeGreaterThan(0);
        expect(cancelledAt - abortedAt).toBeLessThan(3000);
        p.arm(false);
        await new Promise((r) => setTimeout(r, 3200));
        const ok = await adapter.execute(c, q, { timeoutMs: 5000, maxRows: 10 });
        expect(Number(ok.rows[0]!.n)).toBe(4);
      } finally {
        await c.close();
        await p.close();
      }
    }, 30_000);
  }
});
