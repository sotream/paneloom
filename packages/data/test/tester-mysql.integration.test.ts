import fs, { mkdtempSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assertSingleSelect, createMysqlAdapter, DataError, mysqlCapabilities, postgresCapabilities } from "../src/index.js";
import { injectionCorpus } from "../src/conformance/index.js";
import { unsafeExecuteForTests } from "../src/testing/index.js";

/*
 * Black-box tests of the MySQL and MariaDB adapter at the data-package level, written by the tester from
 * openspec/changes/mysql-adapter and mysql-adapter-corrections only. Every database, user and role made here starts with
 * `pt_` and is dropped at the end. Servers come from MYSQL_TEST_URL and MARIADB_TEST_URL (the suite of an unset one is skipped).
 * A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const SERVERS = [
  ...(process.env["MYSQL_TEST_URL"] ? [{ label: "mysql" as const, admin: process.env["MYSQL_TEST_URL"] }] : []),
  ...(process.env["MARIADB_TEST_URL"] ? [{ label: "mariadb" as const, admin: process.env["MARIADB_TEST_URL"] }] : []),
];
const PW = "pt-test-only-pw";
const adapter = createMysqlAdapter();
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "resolved";
  } catch (e) {
    return e instanceof DataError ? e.code : `not a DataError: ${String(e)}`;
  }
};
const err = async (p: Promise<unknown>): Promise<Any> => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error("resolved");
};

// ---------------------------------------------------------------- layer 3, no server
describe("assertSingleSelect(sql, \"mysql\")", () => {
  const ok = (sql: string) => expect(() => assertSingleSelect(sql, "mysql"), sql).not.toThrow();
  const no = (sql: unknown) => {
    let e: Any;
    try {
      assertSingleSelect(sql as string, "mysql");
    } catch (x) {
      e = x;
    }
    expect(e, String(sql).slice(0, 60)).toBeInstanceOf(DataError);
    expect(e.code).toBe("not_a_select");
    for (const part of ["events", "fx", "OUTFILE", "secret-part"]) if (typeof sql === "string" && sql.includes(part)) expect(e.message).not.toContain(part);
  };

  it("accepts the spec's strings, case-insensitive keywords and functions, and doubled backticks", () => {
    ok("SELECT count(*) AS `n` FROM `fx`.`events` LIMIT 1");
    ok("select `a;b'--` from `x`");
    ok("SELECT `kind` AS `kind` FROM `fx`.`events` GROUP BY 1 ORDER BY ISNULL(`kind`), `kind` ASC LIMIT 10");
    ok("SeLeCt COUNT(*) FrOm `t`");
    ok("SELECT `we``ird` FROM `t`");
    ok("SELECT `a` - - 1 FROM `t`"); // two minus tokens, not a comment
    ok("SELECT `a`\tFROM\n`t`\r\nLIMIT ?");
    ok("SELECT date_sub(`d`, INTERVAL 1 DAY) FROM `t` WHERE `a` IN (?, ?) AND `b` BETWEEN ? AND ? AND `c` IS NOT NULL AND lower(`x`) LIKE ?");
  });

  it("refuses one string of every class of the corrected spec, and the message holds no part of it", () => {
    for (const s of [
      "SELECT 1; DROP TABLE `events`", "SELECT `a` FROM `t`;",
      "INSERT INTO `fx`.`events` VALUES (1)", "UPDATE `fx`.`events` SET `kind` = ?", "DELETE FROM `fx`.`events`", "REPLACE INTO `t` SELECT 1", "TRUNCATE TABLE x", "DROP TABLE x", "CALL p()", "LOAD DATA INFILE 'x' INTO TABLE `t`",
      "SELECT `a` INTO OUTFILE '/tmp/x' FROM `t`", "SELECT `a` INTO DUMPFILE '/tmp/x' FROM `t`", "SELECT LOAD_FILE(?)", "SELECT GET_LOCK(?, 10)", "SELECT `a` FROM `t` FOR UPDATE", "SELECT `a` FROM `t` LOCK IN SHARE MODE", "SELECT `a` FROM `t` FOR SHARE",
      "SELECT SLEEP(10)", "SELECT BENCHMARK(1000000, MD5(1))",
      "SELECT @a := 1", "SELECT @@version", "SELECT @@global.read_only", "SELECT 1 INTO @a",
      "SELECT `a` FROM `t` -- x", "SELECT `a` FROM `t` # x", "SELECT /* x */ `a` FROM `t`", "SELECT /*! 1 */ `a` FROM `t`", "SELECT /*+ MAX_EXECUTION_TIME(1) */ `a` FROM `t`", "SELECT `a`--1 FROM `t`",
      "SELECT `a` FROM `t` WHERE `a` = 'x'", "SELECT `a` FROM `t` WHERE `a` = \"x\"", "SELECT `a` FROM `t` WHERE `a` = x'41'", "SELECT `a` FROM `t` WHERE `a` = 0x41", "SELECT `a` FROM `t` WHERE `a` = 1e3", "SELECT `a` FROM `t` WHERE `a` = _utf8mb4'x'",
      "SELECT `db`.`f`(1)", "SELECT `f`(1)", "SELECT `sleep`(5)", "SELECT `db`.`f` (1)", "SELECT `f`\n(1)",
      "SELECT `db`.count(`a`) FROM `t`", "SELECT myfunc(`a`) FROM `t`", "SELECT version()", "SELECT database()", "SELECT user()", "SELECT md5(?)", "SELECT sysdate()", "SELECT 1 FROM dual",
      "SELECT `a` FROM `t` UNION SELECT 1", "SELECT `a` FROM `t` JOIN `u`", "WITH x AS (SELECT 1) SELECT * FROM x", "SELECT (SELECT 1) FROM `t`", "SELECT `a` FROM `t` WHERE `a` IN (SELECT 1)", "SELECT `a` FROM (SELECT 1) AS `d`", "SELECT `a` FROM `t` HAVING 1", "SELECT `a` FROM `t` PROCEDURE ANALYSE()", "SELECT SQL_NO_CACHE `a` FROM `t`",
      "SELECT a FROM t", "SELECT `a` FROM `db`.t",
      "", "   ", "SELECT `x` FROM `t`; SELECT 1", "SELECT `x", "SELECT `a\u0000b` FROM `t`", "SELECT `` FROM `t`",
      "SELECT 1a FROM `t`", "SELECT count (*) FROM `t`", "SELECT `a` FROM `t` WHERE `a` = 1.5", "SELECT `a` FROM `t` WHERE `a` = $1", "SELECT `a` FROM `t` WHERE `a` != 1", "SELECT `a` FROM `t` WHERE `a` || 1", "SELECT `a` FROM `t` WHERE `a` = ?secret-part",
    ]) no(s);
    for (const v of [5, null, undefined, {}, ["SELECT 1"]]) no(v);
  });

  it("the length boundary: 100000 characters accepted, 100001 refused", () => {
    const head = "SELECT `a` FROM `t`";
    ok(head + " ".repeat(100000 - head.length));
    no(head + " ".repeat(100001 - head.length));
  });

  it("Postgres outcomes do not depend on passing the dialect explicitly", () => {
    for (const s of ['SELECT "a" FROM "t"', "SELECT 1; DROP TABLE x", 'SELECT "a" FROM "t" -- x']) {
      let a: unknown;
      let b: unknown;
      try { assertSingleSelect(s); } catch (e) { a = (e as Any).code; }
      try { assertSingleSelect(s, "postgres"); } catch (e) { b = (e as Any).code; }
      expect(a, s).toBe(b);
    }
  });

  it("capabilities are frozen and the same as Postgres'", () => {
    expect(Object.isFrozen(mysqlCapabilities)).toBe(true);
    expect(Object.isFrozen(mysqlCapabilities.aggregations)).toBe(true);
    for (const k of ["aggregations", "operators", "buckets"] as const) expect(mysqlCapabilities[k]).toEqual(postgresCapabilities[k]);
    expect(mysqlCapabilities.features).toEqual({ ilike: true, percentile: false, windowFunctions: true });
  });
});

// ---------------------------------------------------------------- connect validation, no server
describe("connect refuses a bad configuration before any network access", () => {
  it("the spec's invalid configurations and URL parameters are invalid_config", async () => {
    const hits: number[] = [];
    const srv = net.createServer((s) => { hits.push(1); s.destroy(); });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    const port = (srv.address() as net.AddressInfo).port;
    const H = `127.0.0.1:${port}`;
    const bad: unknown[] = [
      {}, { url: `postgres://u:p@${H}/db` }, { url: `mariadb://u:p@${H}/db` }, { url: `mysql://u:p@${H}` }, { url: `mysql://u:p@${H}/` }, { url: `mysql://u@${H}/db` },
      { url: "mysql://u:p@%2Ftmp%2Fm.sock/db" }, { url: `mysql://u:p@${H}/db`, schema: "other" }, { url: `mysql://u:p@${H}/db`, extra: 1 }, { url: 5 }, null,
      { url: `mysql://u:p@${H}/${"d".repeat(65)}` }, { url: `mysql://u:p@${H}/db`, maxConnections: 0 }, { url: `mysql://u:p@${H}/db`, maxConnections: 101 },
      { url: `mysql://u:p@${H}/db?sslmode=require` }, { url: `mysql://u:p@${H}/db?sslmode=disable`, ca: "x" },
      ...["flags=%2BLOCAL_FILES", "multipleStatements=true", "ssl=%7B%7D", "socketPath=%2Ftmp%2Fm.sock", "localInfile=1", "charset=latin1", "timezone=local", "host=evil", "database=other", "infileStreamFactory=x"].map((q) => ({ url: `mysql://u:p@${H}/db?${q}` })),
    ];
    for (const cfg of bad) expect(await code(adapter.connect(cfg as Any)), JSON.stringify(cfg)).toBe("invalid_config");
    expect(hits).toHaveLength(0);
    srv.close();
  });

  it("nothing listens: connection_failed host_unreachable within 15 s, no canary in the error", async () => {
    const t0 = Date.now();
    const e = await err(adapter.connect({ url: "mysql://user-canary:pw-canary-1@127.0.0.1:1/db-canary" }));
    expect(Date.now() - t0).toBeLessThan(15_000);
    expect(e.code).toBe("connection_failed");
    expect(e.details?.reason).toBe("host_unreachable");
    const text = JSON.stringify(e) + e.message + JSON.stringify(e.details ?? {});
    for (const c of ["user-canary", "pw-canary-1", "db-canary", "127.0.0.1", "mysql://"]) expect(text, c).not.toContain(c);
  });
});

// ---------------------------------------------------------------- a fake server: handshake, LOCAL INFILE, a stalled server
type FakeOpts = { onQuery?: (sql: string, sock: net.Socket, seq: number) => boolean; stallAfterAuth?: boolean };
async function fakeMysql(opts: FakeOpts = {}) {
  const state = { clientFlags: -1, received: [] as Buffer[], closed: 0, sockets: new Set<net.Socket>() };
  const packet = (seq: number, payload: Buffer) => {
    const h = Buffer.alloc(4);
    h.writeUIntLE(payload.length, 0, 3);
    h[3] = seq;
    return Buffer.concat([h, payload]);
  };
  const ok = (seq: number) => packet(seq, Buffer.from([0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00]));
  const srv = net.createServer((sock) => {
    state.sockets.add(sock);
    sock.on("close", () => { state.closed++; state.sockets.delete(sock); });
    sock.on("error", () => undefined);
    const scramble = Buffer.from("abcdefghijklmnopqrst");
    const hs = Buffer.concat([
      Buffer.from([0x0a]), Buffer.from("8.4.0-fake\0"), Buffer.from([1, 0, 0, 0]), scramble.subarray(0, 8), Buffer.from([0]),
      Buffer.from([0xff, 0xf7]), Buffer.from([0x21]), Buffer.from([0x02, 0x00]), Buffer.from([0x08, 0x00]), Buffer.from([21]), Buffer.alloc(10),
      scramble.subarray(8, 20), Buffer.from([0]), Buffer.from("mysql_native_password\0"),
    ]);
    sock.write(packet(0, hs));
    let buf = Buffer.alloc(0);
    let authed = false;
    sock.on("data", (d: Buffer) => {
      state.received.push(d);
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 4) {
        const len = buf.readUIntLE(0, 3);
        if (buf.length < 4 + len) return;
        const seq = buf[3]!;
        const payload = buf.subarray(4, 4 + len);
        buf = buf.subarray(4 + len);
        if (!authed) {
          authed = true;
          state.clientFlags = payload.readUInt32LE(0);
          if (opts.stallAfterAuth) return;
          sock.write(ok(seq + 1));
          continue;
        }
        const cmd = payload[0];
        if (cmd === 0x03) {
          const sql = payload.subarray(1).toString("utf8");
          if (opts.onQuery?.(sql, sock, seq)) continue;
          sock.write(ok(seq + 1));
        } else if (cmd === 0x01) sock.end();
        else sock.write(ok(seq + 1));
      }
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  return {
    port: (srv.address() as net.AddressInfo).port, state, packet,
    close: () => { for (const s of state.sockets) s.destroy(); return new Promise<void>((r) => srv.close(() => r())); },
  };
}

describe("a hostile or stalled server (in-process)", () => {
  it("a LOCAL INFILE request reads no file and sends none; the client does not announce LOCAL_FILES", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pt-infile-"));
    const file = join(dir, "secret.txt");
    writeFileSync(file, "CANARY-FILE-CONTENT");
    const spies = ["createReadStream", "openSync", "open", "readFileSync", "readFile"].map((m) => vi.spyOn(fs, m as Any));
    const f = await fakeMysql({
      onQuery: (_sql, sock, seq) => {
        sock.write(f.packet(seq + 1, Buffer.concat([Buffer.from([0xfb]), Buffer.from(file)])));
        return true;
      },
    });
    try {
      const r = await Promise.race([code(adapter.connect({ url: `mysql://u:p@127.0.0.1:${f.port}/db` })), new Promise((res) => setTimeout(() => res("hung"), 16_000))]);
      expect(r).not.toBe("resolved");
      await new Promise((res) => setTimeout(res, 300));
      expect(Buffer.concat(f.state.received).toString("latin1")).not.toContain("CANARY-FILE-CONTENT");
      expect(f.state.clientFlags & 0x80, "CLIENT_LOCAL_FILES must not be set").toBe(0);
      for (const s of spies) for (const call of s.mock.calls) expect(String(call[0])).not.toContain("secret.txt");
    } finally {
      spies.forEach((s) => s.mockRestore());
      await f.close();
    }
  }, 30_000);

  it.fails("BUG: a server that stops answering after the handshake: connect does not reject within 15 s", async () => {
    const f = await fakeMysql({ onQuery: () => true });
    try {
      const t0 = Date.now();
      const c = await Promise.race([code(adapter.connect({ url: `mysql://u:p@127.0.0.1:${f.port}/db` })), new Promise<string>((r) => setTimeout(() => r("still pending after 20 s"), 20_000))]);
      expect(c).not.toBe("still pending after 20 s");
      expect(Date.now() - t0).toBeLessThan(15_000);
      expect(c).not.toBe("resolved");
      await new Promise((r) => setTimeout(r, 500));
      expect(f.state.sockets.size).toBe(0);
    } finally {
      await f.close();
    }
  }, 40_000);
});

// ---------------------------------------------------------------- against real servers
for (const server of SERVERS) {
  describe(`${server.label} (${server.admin.replace(/:[^:@/]*@/, ":***@")})`, () => {
    const A = new URL(server.admin);
    const url = (user: string, db: string, query = "") => `mysql://${encodeURIComponent(user)}:${encodeURIComponent(PW)}@${A.hostname}:${A.port}/${db}${query}`;
    let root: mysql.Connection;
    const q = (sql: string, params?: unknown[]) => root.query(sql, params) as Promise<Any>;
    const users: string[] = [];
    const roles: string[] = [];
    let version = "";
    let serverTls = false;
    const isMaria = () => /mariadb/i.test(version);
    const mkUser = async (name: string, grants: string[], db = "pt_fx") => {
      await q(`DROP USER IF EXISTS '${name}'@'%'`);
      await q(`CREATE USER '${name}'@'%' IDENTIFIED BY '${PW}'`);
      users.push(name);
      for (const g of grants) {
        const m = /^(.*?)(\s+WITH GRANT OPTION)?$/i.exec(g)!;
        await q(`GRANT ${m[1]!.replaceAll("{db}", db)} TO '${name}'@'%'${m[2] ?? ""}`);
      }
      return url(name, db);
    };
    const conns: Any[] = [];
    const open = async (u: string, extra: Record<string, unknown> = {}) => {
      const c = await adapter.connect({ url: u, ...extra } as Any);
      conns.push(c);
      return c;
    };
    const count = async (t = "accounts") => (await q(`SELECT count(*) AS n FROM \`pt_fx\`.\`${t}\``))[0][0].n as number;

    beforeAll(async () => {
      root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), multipleStatements: false });
      version = (await q("SELECT VERSION() AS v"))[0][0].v;
      serverTls = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), ssl: { rejectUnauthorized: false } }).then(async (c) => { await c.end(); return true; }, () => false);
      for (const db of ["pt_fx", "pt_f_x1", "pt_other"]) {
        await q(`DROP DATABASE IF EXISTS \`${db}\``);
        await q(`CREATE DATABASE \`${db}\``);
      }
      await q("CREATE TABLE `pt_fx`.`accounts` (`id` int primary key, `email` varchar(255) not null)");
      await q("INSERT INTO `pt_fx`.`accounts` VALUES (1, 'a@example.com'), (2, 'b@example.com')");
      await q("CREATE TABLE `pt_fx`.`events` (`id` int primary key, `kind` varchar(32) not null, `amount` decimal(12,2) not null, `happened_at` datetime not null, `ok` boolean not null, `note` text)");
      const kinds = ["signup", "purchase", "refund"];
      for (let i = 1; i <= 12; i++) await q("INSERT INTO `pt_fx`.`events` VALUES (?, ?, ?, ?, ?, ?)", [i, kinds[i % 3], i * 10.5, `2026-01-${String(i + 1).padStart(2, "0")} 10:00:00`, i % 2, i === 1 ? "first" : null]);
      await q("CREATE TABLE `pt_fx`.`scratch` (`a` int)");
      await q("CREATE TABLE `pt_other`.`secret` (`a` int)");
      await mkUser("pt_owner", ["ALL PRIVILEGES ON `{db}`.*"]);
      await mkUser("pt_reader", ["SELECT ON `{db}`.*"]);
    }, 120_000);

    afterAll(async () => {
      for (const c of conns) await c.close?.().catch(() => undefined);
      if (!root) return;
      if (!isMaria()) await q("SET GLOBAL activate_all_roles_on_login = OFF").catch(() => undefined);
      for (const u of users) await q(`DROP USER IF EXISTS '${u}'@'%'`).catch(() => undefined);
      for (const r of roles) await q(`DROP ROLE IF EXISTS ${isMaria() ? `\`${r}\`` : `'${r}'`}`).catch(() => undefined);
      for (const db of ["pt_fx", "pt_f_x1", "pt_other", "pt_x"]) await q(`DROP DATABASE IF EXISTS \`${db}\``).catch(() => undefined);
      await root.end();
    }, 120_000);

    describe("connect and the session", () => {
      it("connects, detects the flavor, and the session is read-only, UTC and with a safe sql_mode", async () => {
        const c = await open(url("pt_reader", "pt_fx"), { schema: "pt_fx" });
        expect(c.adapterType).toBe("mysql");
        const s = await adapter.describeSession!(c);
        expect((s as Any).flavor).toBe(isMaria() ? "mariadb" : "mysql");
        expect(s.serverVersion.startsWith(version.split("-")[0]!.split(".").slice(0, 2).join("."))).toBe(true);
        expect((s as Any).transactionReadOnly).toBe(true);
        expect((s as Any).timezone).toBe("+00:00");
        expect((s as Any).sqlMode).toContain("ONLY_FULL_GROUP_BY");
        for (const bad of ["ANSI_QUOTES", "NO_BACKSLASH_ESCAPES", "PIPES_AS_CONCAT", "IGNORE_SPACE"]) expect((s as Any).sqlMode, bad).not.toContain(bad);
        expect(s.roleCanChangeData).toBe(false);
        expect(s.roleWritable).toBe(false);
        expect(JSON.stringify(s)).not.toContain(PW);
        await c.close();
        await c.close(); // idempotent
      });

      it("the reasons: wrong password, unknown database, an invisible database, TLS cases", async () => {
        const e1 = await err(adapter.connect({ url: `mysql://pt_reader:pw-canary-2@${A.hostname}:${A.port}/pt_fx` }));
        expect([e1.code, e1.details?.reason]).toEqual(["connection_failed", "auth_failed"]);
        expect(JSON.stringify(e1) + e1.message).not.toMatch(/pw-canary-2|pt_reader/);
        const e2 = await err(adapter.connect({ url: url("root", "pt_no_such_db").replace(encodeURIComponent(PW), A.password) }));
        expect([e2.code, e2.details?.reason]).toEqual(["connection_failed", "database_missing"]);
        // a database the account cannot see
        const e3 = await err(adapter.connect({ url: url("pt_reader", "pt_other") }));
        expect(e3.details?.reason === "schema_missing" || e3.details?.reason === "auth_failed" || e3.details?.reason === "database_missing").toBe(true);
        if (!serverTls) {
          const tls = await err(adapter.connect({ url: url("pt_reader", "pt_fx", "?sslmode=verify-full") }));
          expect([tls.code, tls.details?.reason]).toEqual(["connection_failed", "ssl_unsupported"]);
        } else {
          expect(await code(open(url("pt_reader", "pt_fx", "?sslmode=no-verify")))).toBe("resolved");
        }
      });

      it.fails("BUG: verify-full against a self-signed certificate gives reason other, not certificate_untrusted (servers with TLS)", async () => {
        if (!serverTls) throw new Error("this server has no TLS: the case does not apply"); // keeps the expected failure on servers without TLS
        const tls = await err(adapter.connect({ url: url("pt_reader", "pt_fx", "?sslmode=verify-full") }));
        expect([tls.code, tls.details?.reason]).toEqual(["connection_failed", "certificate_untrusted"]);
      });

      it("concurrent queries and the row cap", async () => {
        const c = await open(url("pt_reader", "pt_fx"));
        const schema = await adapter.introspect(c);
        const compiled = adapter.compile({ source: "pt_fx", table: "events", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, schema);
        const rs = await Promise.all(Array.from({ length: 4 }, () => adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10 })));
        for (const r of rs) expect(r.rows).toEqual([{ n: 12 }]);
        const raw = (limit: number) => adapter.compile({ source: "pt_fx", table: "events", measures: [], dimensions: [{ field: "id", alias: "id" }], filters: [], orderBy: [{ by: "id", dir: "asc" }], limit }, schema);
        const a = await adapter.execute(c, raw(100), { timeoutMs: 5000, maxRows: 3 });
        expect(a.rows).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
        expect(a.truncated).toBe(true);
        const b = await adapter.execute(c, raw(100), { timeoutMs: 5000, maxRows: 12 });
        expect([b.rows.length, b.truncated]).toEqual([12, false]);
        const d = await adapter.execute(c, raw(5), { timeoutMs: 5000, maxRows: 12 });
        expect([d.rows.length, d.truncated]).toEqual([5, false]);
      });
    });

    describe("layers 1 and 2", () => {
      it("the corpus' write forms are invalid_query with their paths", async () => {
        const c = await open(url("pt_reader", "pt_fx"));
        const schema = await adapter.introspect(c);
        const entries = injectionCorpus.filter((e) => /^(w|k|g|p|s)-/.test(e.id));
        expect(entries.length).toBeGreaterThan(0);
        for (const e of entries) {
          const spec = JSON.parse(JSON.stringify(e.spec).replaceAll('"fx"', '"pt_fx"'));
          let got: Any;
          try {
            adapter.compile(spec, schema);
          } catch (x) {
            got = x;
          }
          expect(got?.code, e.id).toBe((e.expect as Any).code ?? "invalid_query");
          if ((e.expect as Any).path) expect(got?.path, e.id).toBe((e.expect as Any).path);
        }
      });

      it("forgeries are invalid_compiled and nothing reaches the server", async () => {
        const c = await open(url("pt_owner", "pt_fx"));
        const schema = await adapter.introspect(c);
        const compiled = adapter.compile({ source: "pt_fx", table: "accounts", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, schema);
        const status = async () => Object.fromEntries(((await q("SHOW GLOBAL STATUS LIKE 'Com_delete'"))[0] as Any[]).map((r) => [r.Variable_name, Number(r.Value)]));
        const before = await status();
        for (const forged of [{ ...compiled }, { ...compiled, sql: "DELETE FROM `pt_fx`.`accounts`" }, JSON.parse(JSON.stringify(compiled)), Object.create(compiled), new Proxy(compiled, {}), { sql: "DELETE FROM `pt_fx`.`accounts`", params: [], columns: [] }]) {
          expect(await code(adapter.execute(c, forged as Any, { timeoutMs: 5000, maxRows: 10 }))).toBe("invalid_compiled");
        }
        expect(await status()).toEqual(before);
        expect(await count()).toBe(2);
        expect((await adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10 })).rows).toEqual([{ n: 2 }]);
      });

      it("hostile names are quoted with doubled backticks, pass the check, run and change nothing", async () => {
        // MySQL refuses a table or column name that ends with a space, so the spec's names end with "x" here
        const t = "we`ird; DROP TABLE x; --x";
        const col = "c`; SELECT 1; --x";
        await q(`CREATE TABLE \`pt_fx\`.\`${t.replaceAll("`", "``")}\` (\`${col.replaceAll("`", "``")}\` int)`);
        await q(`INSERT INTO \`pt_fx\`.\`${t.replaceAll("`", "``")}\` VALUES (7)`);
        await q("GRANT SELECT ON `pt_fx`.* TO 'pt_reader'@'%'");
        const c = await open(url("pt_reader", "pt_fx"));
        const schema = await adapter.introspect(c);
        const compiled = adapter.compile({ source: "pt_fx", table: t, measures: [], dimensions: [{ field: col, alias: "v" }], filters: [], orderBy: [], limit: 10 }, schema);
        expect(compiled.sql).toContain(t.replaceAll("`", "``"));
        expect(() => assertSingleSelect(compiled.sql, "mysql")).not.toThrow();
        expect((await adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10 })).rows).toEqual([{ v: 7 }]);
        expect(await count()).toBe(2);
      });
    });

    describe("layer 4", () => {
      it("writes inside the transaction are read_only_violation 25006, and nothing changed", async () => {
        const c = await open(url("pt_owner", "pt_fx"));
        for (const sql of [
          "INSERT INTO `pt_fx`.`accounts` VALUES (3, 'c@example.com')", "UPDATE `pt_fx`.`accounts` SET `email` = 'z'", "DELETE FROM `pt_fx`.`accounts`",
          "CREATE TABLE `pt_fx`.`t` (`a` int)", "DROP TABLE `pt_fx`.`accounts`", "ALTER TABLE `pt_fx`.`accounts` ADD COLUMN `c` int", "TRUNCATE TABLE `pt_fx`.`accounts`", "RENAME TABLE `pt_fx`.`accounts` TO `pt_fx`.`a2`",
        ]) {
          const e = await err(unsafeExecuteForTests(c, sql));
          expect(e.code, sql).toBe("read_only_violation");
          expect(e.sqlState, sql).toBe("25006");
        }
        expect(await count()).toBe(2);
        const tables = ((await q("SELECT TABLE_NAME AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = 'pt_fx'"))[0] as Any[]).map((r) => r.n);
        expect(tables).not.toContain("t");
        expect(tables).not.toContain("a2");
      });

      it("what the transaction alone does not stop is refused by the SQL check", async () => {
        const c = await open(url("pt_owner", "pt_fx"));
        const outcomes: Record<string, string> = {};
        for (const sql of ["CREATE TEMPORARY TABLE `pt_fx`.`tmp` (`a` int)", "SELECT `kind` INTO OUTFILE '/tmp/paneloom-out' FROM `pt_fx`.`events`", "SELECT GET_LOCK('paneloom', 1)", "SELECT @a := 1"]) {
          outcomes[sql] = await code(unsafeExecuteForTests(c, sql, [], { readOnlyTransaction: false }));
          expect(() => assertSingleSelect(sql, "mysql"), sql).toThrow();
        }
        expect(Object.keys(outcomes)).toHaveLength(4); // recorded; the server and the account decide them
      });

      it("leaving read-only mode does not open a write", async () => {
        const c = await open(url("pt_owner", "pt_fx"), { maxConnections: 1 });
        expect(await code(unsafeExecuteForTests(c, "SET TRANSACTION READ WRITE"))).not.toBe("resolved");
        await code(unsafeExecuteForTests(c, "SET SESSION TRANSACTION READ WRITE"));
        expect((await adapter.describeSession!(c) as Any).transactionReadOnly).toBe(true);
        expect(await code(unsafeExecuteForTests(c, "INSERT INTO `pt_fx`.`accounts` VALUES (9, 'x')"))).toBe("read_only_violation");
        expect(await count()).toBe(2);
      });

      it("a pooled session that ran SET SESSION ... READ WRITE and an empty sql_mode is set up again on the next checkout", async () => {
        const c = await open(url("pt_owner", "pt_fx"), { maxConnections: 1 });
        await code(unsafeExecuteForTests(c, "SET SESSION TRANSACTION READ WRITE"));
        await code(unsafeExecuteForTests(c, "SET SESSION sql_mode = ''"));
        const s = (await adapter.describeSession!(c)) as Any;
        expect(s.transactionReadOnly).toBe(true);
        expect(s.sqlMode).toContain("ONLY_FULL_GROUP_BY");
        expect(await code(unsafeExecuteForTests(c, "INSERT INTO `pt_fx`.`accounts` VALUES (9, 'x')"))).toBe("read_only_violation");
        expect(await count()).toBe(2);
      });

      it("implicit commits, COMMIT and ROLLBACK, and two statements", async () => {
        const c = await open(url("pt_owner", "pt_fx"));
        expect(await code(unsafeExecuteForTests(c, "CREATE TABLE `pt_fx`.`t2` (`a` int)"))).toBe("read_only_violation");
        expect(await code(unsafeExecuteForTests(c, "TRUNCATE TABLE `pt_fx`.`accounts`"))).toBe("read_only_violation");
        for (const sql of ["COMMIT", "ROLLBACK"]) {
          await code(unsafeExecuteForTests(c, sql));
          expect((await adapter.describeSession!(c) as Any).transactionReadOnly).toBe(true);
        }
        expect(await code(unsafeExecuteForTests(c, "SELECT 1; DELETE FROM `pt_fx`.`accounts`"))).toBe("execution_failed");
        expect(await count()).toBe(2);
        const busy = ((await q("SELECT COUNT(*) AS n FROM information_schema.INNODB_TRX t JOIN information_schema.PROCESSLIST p ON p.ID = t.trx_mysql_thread_id WHERE p.USER = 'pt_owner'"))[0] as Any[])[0].n;
        expect(Number(busy)).toBe(0);
      });

      it("the harness can write when the layers are off, and not through the hook", async () => {
        const plain = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: "pt_owner", password: PW, database: "pt_fx" });
        try {
          await plain.query("START TRANSACTION READ WRITE");
          await plain.query("INSERT INTO `scratch` VALUES (1)");
          await plain.query("COMMIT");
        } finally {
          await plain.end();
        }
        expect(await count("scratch")).toBe(1);
        const c = await open(url("pt_owner", "pt_fx"));
        expect(await code(unsafeExecuteForTests(c, "INSERT INTO `pt_fx`.`scratch` VALUES (2)"))).toBe("read_only_violation");
        expect(await count("scratch")).toBe(1);
      });
    });

    describe("execute: timeout, cancel, errors", () => {
      const countQuery = async (c: Any) => adapter.compile({ source: "pt_fx", table: "events", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, await adapter.introspect(c));

      it("a lock: timeout between 400 and 3000 ms; a cancel is cancelled within 3 s and leaves nothing running; usable afterwards", async () => {
        const c = await open(url("pt_reader", "pt_fx"));
        const compiled = await countQuery(c);
        const locker = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
        try {
          await locker.query("LOCK TABLES `pt_fx`.`events` WRITE");
          const t0 = Date.now();
          expect(await code(adapter.execute(c, compiled, { timeoutMs: 500, maxRows: 10 }))).toBe("timeout");
          const dt = Date.now() - t0;
          expect(dt).toBeGreaterThanOrEqual(400);
          expect(dt).toBeLessThan(3000);
          const ac = new AbortController();
          const p = code(adapter.execute(c, compiled, { timeoutMs: 60_000, maxRows: 10, signal: ac.signal }));
          await new Promise((r) => setTimeout(r, 300));
          const t1 = Date.now();
          ac.abort();
          expect(await p).toBe("cancelled");
          expect(Date.now() - t1).toBeLessThan(3000);
          await new Promise((r) => setTimeout(r, 2000));
          const running = ((await q("SELECT COUNT(*) AS n FROM information_schema.PROCESSLIST WHERE USER = 'pt_reader' AND COMMAND = 'Execute'"))[0] as Any[])[0].n;
          expect(Number(running)).toBe(0);
        } finally {
          await locker.query("UNLOCK TABLES").catch(() => undefined);
          await locker.end();
        }
        expect((await adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10 })).rows).toEqual([{ n: 12 }]);
        const ac = new AbortController();
        ac.abort();
        expect(await code(adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10, signal: ac.signal }))).toBe("cancelled");
      }, 60_000);

      it("a permission error is permission_denied; invalid limits are invalid_limits; the cost guard and estimate", async () => {
        await q("CREATE TABLE IF NOT EXISTS `pt_fx`.`locked` (`a` int)");
        const u = await mkUser("pt_cols", ["SELECT ON `{db}`.`events`"]);
        const c = await open(u);
        const schema = await adapter.introspect(c);
        expect(schema.tables.map((t) => t.name)).toEqual(["events"]);
        const compiled = adapter.compile({ source: "pt_fx", table: "events", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, schema);
        for (const limits of [{ timeoutMs: 0, maxRows: 1 }, { timeoutMs: 1000, maxRows: 0 }, { timeoutMs: "1", maxRows: 1 }]) expect(await code(adapter.execute(c, compiled, limits as Any))).toBe("invalid_limits");
        expect(typeof adapter.estimate).toBe("function");
        const off = await adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10, guard: { maxCost: 0, maxRows: 0, explainTimeoutMs: 1000 } });
        expect(off.rows).toEqual([{ n: 12 }]);
        if (isMaria()) {
          // MariaDB has no total cost: a cost limit alone cannot refuse
          expect(await code(adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10, guard: { maxCost: 1, maxRows: 0, explainTimeoutMs: 1000 } }))).toBe("resolved");
        } else {
          const e = await err(adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10, guard: { maxCost: 1, maxRows: 0, explainTimeoutMs: 1000 } }));
          expect(e.code).toBe("too_expensive");
          expect(e.details).toMatchObject({ reason: "cost", limit: 1 });
          expect(JSON.stringify(e) + e.message).not.toMatch(/events|pt_fx|SELECT/);
        }
        const est = await adapter.estimate!(c, compiled, { timeoutMs: 3000 });
        expect(est.planRows).toBeGreaterThanOrEqual(0);
        expect(est.heldRows).toBeGreaterThanOrEqual(0);
      });
    });

    describe("introspection and values", () => {
      it("the shape, only what the account may read, and not another database", async () => {
        const u = await mkUser("pt_partial", ["SELECT ON `{db}`.`events`", "SELECT (`id`) ON `{db}`.`accounts`"]);
        const c = await open(u);
        const s = await adapter.introspect(c);
        expect(s.namespace).toBe("pt_fx");
        const ev = s.tables.find((t) => t.name === "events")!;
        expect(ev.columns.map((x: Any) => [x.name, x.type])).toEqual([["id", "number"], ["kind", "text"], ["amount", "number"], ["happened_at", "timestamp"], ["ok", "boolean"], ["note", "text"]]);
        expect(s.tables.find((t) => t.name === "accounts")!.columns.map((x: Any) => x.name)).toEqual(["id"]);
        expect(s.tables.map((t) => t.name)).not.toContain("secret");
        expect(JSON.stringify(s)).not.toMatch(/"samples"|"values"|"distinct"|"redacted"/);
        expect(await code(Promise.resolve().then(() => adapter.compile({ source: "pt_fx", table: "secret", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, s)))).toBe("unknown_table");
        const usage = await open(await mkUser("pt_usage", ["USAGE ON *.*"]).then(() => url("pt_usage", "pt_fx")).catch(() => url("pt_usage", "pt_fx"))).catch((e: Any) => e);
        if (!(usage instanceof Error)) expect((await adapter.introspect(usage)).tables).toEqual([]);
      });

      it("type mapping and value mapping", async () => {
        await q("DROP TABLE IF EXISTS `pt_fx`.`types`");
        const json = isMaria() ? "`j` json" : "`j` json";
        await q(`CREATE TABLE \`pt_fx\`.\`types\` (\`id\` int primary key, \`big\` bigint, \`dec\` decimal(30,10), \`d\` date, \`dt\` datetime(3), \`ts\` timestamp NULL, ${json}, \`b\` blob, \`z\` date, \`a\` boolean, \`b1\` tinyint(1), \`c\` tinyint(4), \`bt1\` bit(1), \`bt8\` bit(8), \`y\` year, \`e\` enum('x','y'), \`tm\` time, \`ub\` tinyint(1) unsigned)`);
        const s0 = await root.query("SELECT @@SESSION.sql_mode AS m");
        await q("SET SESSION sql_mode = ''");
        await q("SET SESSION time_zone = '+05:00'");
        await q("INSERT INTO `pt_fx`.`types` VALUES (1, 9007199254740993, 12345678901234567890.0123456789, '2026-03-01', '2026-03-01 14:30:00.123', '2026-03-01 19:30:00', '{\"k\": 1}', x'0102ff', '0000-00-00', true, 5, 7, b'1', b'10101010', 2026, 'y', '01:02:03', 1)");
        await q(`SET SESSION sql_mode = '${(s0 as Any)[0][0].m}'`);
        await q("SET SESSION time_zone = '+00:00'");
        const c = await open(url("pt_reader", "pt_fx"));
        const s = await adapter.introspect(c);
        const t = s.tables.find((x) => x.name === "types")!;
        const type = Object.fromEntries(t.columns.map((x: Any) => [x.name, x.type]));
        expect(type).toMatchObject({ big: "number", dec: "number", d: "date", dt: "timestamp", ts: "timestamp", z: "date", a: "boolean", b1: "boolean", c: "number", bt1: "boolean", y: "number", e: "text", b: "other", bt8: "other", tm: "other" });
        expect(type.j).toBe(isMaria() ? "text" : "other");
        const native = Object.fromEntries(((await q("SELECT COLUMN_NAME AS n, COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = 'pt_fx' AND TABLE_NAME = 'types'"))[0] as Any[]).map((r) => [r.n, r.t]));
        for (const col of t.columns as Any[]) expect(col.nativeType, col.name).toBe(native[col.name]);
        const fields = ["big", "dec", "d", "dt", "ts", "a", "b1", "c", "z"];
        const compiled = adapter.compile({ source: "pt_fx", table: "types", measures: [], dimensions: fields.map((f) => ({ field: f, alias: f })), filters: [], orderBy: [], limit: 1 }, s);
        const row = (await adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 1 })).rows[0] as Any;
        expect(typeof row.big).toBe("number");
        expect(row.dec).toBeCloseTo(Number("12345678901234567890.0123456789"), -6);
        expect(row.d).toBe("2026-03-01");
        expect(row.dt).toBe("2026-03-01T14:30:00.123Z");
        expect(row.ts).toBe("2026-03-01T14:30:00.000Z"); // written as 19:30 at +05:00
        expect([row.a, row.b1]).toEqual([true, true]);
        expect(row.c).toBe(7);
        expect(row.z).toBeNull();
      });

      it("tinyint(1) unsigned follows the server's COLUMN_TYPE (MySQL 8.4 stores it as tinyint unsigned)", async () => {
        // spec issue reported: "The width of tinyint(1)" expects boolean on every server, but MySQL 8.4 drops the width of an
        // unsigned tinyint(1) from COLUMN_TYPE ("tinyint unsigned"), so the rule "COLUMN_TYPE starts with tinyint(1)" gives number there
        const c = await open(url("pt_reader", "pt_fx"));
        const t = (await adapter.introspect(c)).tables.find((x) => x.name === "types")!;
        const native = t.columns.find((x: Any) => x.name === "ub")!.nativeType as string;
        expect(t.columns.find((x: Any) => x.name === "ub")!.type).toBe(native.startsWith("tinyint(1)") ? "boolean" : "number");
        if (isMaria()) expect(native).toBe("tinyint(1) unsigned");
      });

      it("the fixture's types through a run", async () => {
        const c = await open(url("pt_reader", "pt_fx"));
        const s = await adapter.introspect(c);
        const compiled = adapter.compile({ source: "pt_fx", table: "events", measures: [], dimensions: ["id", "amount", "happened_at", "ok", "note"].map((f) => ({ field: f, alias: f })), filters: [], orderBy: [{ by: "id", dir: "asc" }], limit: 2 }, s);
        const r = await adapter.execute(c, compiled, { timeoutMs: 5000, maxRows: 10 });
        expect(r.columns.map((x) => x.type)).toEqual(["number", "number", "timestamp", "boolean", "text"]);
        expect(r.rows[0]).toEqual({ id: 1, amount: 10.5, happened_at: "2026-01-02T10:00:00.000Z", ok: true, note: "first" });
        expect(r.rows[1]).toEqual({ id: 2, amount: 21, happened_at: "2026-01-03T10:00:00.000Z", ok: false, note: null });
      });
    });

    describe("layer 5: the account's grants", () => {
      const session = async (u: string) => (await adapter.describeSession!(await open(u))) as Any;
      const cases: [string, string[], boolean, boolean][] = [
        ["pt_g_select", ["SELECT ON `{db}`.*"], false, false],
        ["pt_g_insert", ["SELECT, INSERT ON `{db}`.*"], true, false],
        ["pt_g_colupd", ["SELECT ON `{db}`.*", "UPDATE (`email`) ON `{db}`.`accounts`"], true, false],
        ["pt_g_delete", ["SELECT ON `{db}`.*", "DELETE ON `{db}`.`accounts`"], true, false],
        ["pt_g_drop", ["SELECT, DROP ON `{db}`.*"], true, false],
        ["pt_g_alter", ["SELECT, ALTER ON `{db}`.*"], true, false],
        ["pt_g_trigger", ["SELECT, TRIGGER ON `{db}`.*"], true, false],
        ["pt_g_all", ["ALL PRIVILEGES ON `{db}`.*"], true, false], // ALL is in the third class only
        ["pt_g_grantopt", ["SELECT ON `{db}`.* WITH GRANT OPTION"], true, false],
        ["pt_g_file", ["SELECT ON `{db}`.*", "FILE ON *.*"], true, false],
        ["pt_g_super", ["SELECT ON `{db}`.*", "SUPER ON *.*"], true, false],
        ["pt_g_globsel", ["SELECT, PROCESS ON *.*"], false, false],
        ["pt_g_other", ["SELECT ON `{db}`.*", "INSERT ON `pt_other`.*"], false, false],
        ["pt_g_nomatch", ["SELECT ON `{db}`.*", "INSERT ON `pt\\_zz%`.*"], false, false],
        ["pt_g_create", ["SELECT, CREATE ON `{db}`.*"], false, true],
        ["pt_g_temp", ["SELECT, CREATE TEMPORARY TABLES ON `{db}`.*"], false, true],
        ["pt_g_lock", ["SELECT, LOCK TABLES, EXECUTE ON `{db}`.*"], false, true],
        // more members of each class
        ["pt_g_cview", ["SELECT, CREATE VIEW ON `{db}`.*"], false, true],
        ["pt_g_croutine", ["SELECT, CREATE ROUTINE ON `{db}`.*"], false, true],
        ["pt_g_index", ["SELECT, INDEX ON `{db}`.*"], false, true],
        ["pt_g_harmless", ["SELECT, SHOW VIEW, REFERENCES, EXECUTE ON `{db}`.*", "SHOW DATABASES ON *.*"], false, false],
        ["pt_g_event", ["SELECT, EVENT ON `{db}`.*"], true, false],
        ["pt_g_reload", ["SELECT ON `{db}`.*", "RELOAD ON *.*"], true, false],
        ["pt_g_shutdown", ["SELECT ON `{db}`.*", "SHUTDOWN ON *.*"], true, false],
        ["pt_g_cuser", ["SELECT ON `{db}`.*", "CREATE USER ON *.*"], true, false],
        ["pt_g_colins", ["SELECT ON `{db}`.*", "INSERT (`email`) ON `{db}`.`accounts`"], true, false],
        ["pt_g_globins", ["SELECT ON `{db}`.*", "INSERT ON *.*"], true, false],
        ["pt_g_any_", ["SELECT ON `{db}`.*", "INSERT ON `pt_f_`.*"], true, false], // _ is any one character: pt_fx matches pt_f_
        ["pt_g_pct", ["SELECT ON `{db}`.*", "INSERT ON `pt%`.*"], true, false],
      ];
      for (const [name, grants, change, create] of cases) {
        it(`${name}: roleCanChangeData ${change}, roleCanCreate ${create}`, async () => {
          const s = await session(await mkUser(name, grants));
          expect(s.roleCanChangeData, name).toBe(change);
          expect(s.roleCanCreate, name).toBe(create);
          expect(s.roleWritable).toBe(change || create);
          expect(JSON.stringify(s)).not.toContain(PW);
        });
      }

      it("REPLICATION CLIENT: harmless on MySQL; on MariaDB the server shows it as BINLOG MONITOR, which the spec's list does not name", async () => {
        // spec issue reported: MariaDB 10.5+ shows REPLICATION CLIENT as BINLOG MONITOR, so by "every other privilege name" it is in the
        // third class there; the test records what the spec as written gives
        const s1 = await session(await mkUser("pt_g_replclient", ["SELECT ON `{db}`.*", "REPLICATION CLIENT ON *.*"]));
        expect(s1.roleCanChangeData).toBe(isMaria());
      });

      it("a pattern database, both ways: `pt\\_f\\_x%` matches pt_f_x1 and not pt_fx", async () => {
        const grants = ["SELECT ON `pt_f_x1`.*", "SELECT ON `pt_fx`.*", "INSERT ON `pt\\_f\\_x%`.*"];
        await mkUser("pt_g_pattern", grants);
        expect((await session(url("pt_g_pattern", "pt_f_x1"))).roleCanChangeData).toBe(true);
        expect((await session(url("pt_g_pattern", "pt_fx"))).roleCanChangeData).toBe(false);
      });

      it("roles: a default role that can write counts, a role that is not active does not, a nested role counts", async () => {
        const mkRole = async (r: string, grants: string[]) => {
          await q(`DROP ROLE IF EXISTS ${isMaria() ? `\`${r}\`` : `'${r}'`}`);
          await q(`CREATE ROLE ${isMaria() ? `\`${r}\`` : `'${r}'`}`);
          roles.push(r);
          for (const g of grants) await q(`GRANT ${g} TO ${isMaria() ? `\`${r}\`` : `'${r}'`}`);
        };
        const R = (r: string) => (isMaria() ? `\`${r}\`` : `'${r}'`);
        await mkRole("pt_r_writer", ["SELECT, INSERT ON `pt_fx`.*"]);
        await mkUser("pt_u_default", ["SELECT ON `{db}`.*"]);
        await q(`GRANT ${R("pt_r_writer")} TO 'pt_u_default'@'%'`);
        await q(isMaria() ? "SET DEFAULT ROLE `pt_r_writer` FOR 'pt_u_default'@'%'" : "SET DEFAULT ROLE 'pt_r_writer' TO 'pt_u_default'@'%'");
        const d = await session(url("pt_u_default", "pt_fx"));
        expect(d.roleCanChangeData).toBe(true); // or fail closed, which also sets it
        await mkUser("pt_u_inactive", ["SELECT ON `{db}`.*"]);
        await q(`GRANT ${R("pt_r_writer")} TO 'pt_u_inactive'@'%'`);
        expect((await session(url("pt_u_inactive", "pt_fx"))).roleCanChangeData).toBe(false);
        // a role inside a role
        await mkRole("pt_r_outer", []);
        await q(`GRANT ${R("pt_r_writer")} TO ${R("pt_r_outer")}`);
        await mkUser("pt_u_nested", ["SELECT ON `{db}`.*"]);
        await q(`GRANT ${R("pt_r_outer")} TO 'pt_u_nested'@'%'`);
        await q(isMaria() ? "SET DEFAULT ROLE `pt_r_outer` FOR 'pt_u_nested'@'%'" : "SET DEFAULT ROLE 'pt_r_outer' TO 'pt_u_nested'@'%'");
        expect((await session(url("pt_u_nested", "pt_fx"))).roleCanChangeData).toBe(true);
      });

      it("MySQL: activate_all_roles_on_login makes a granted role active", async () => {
        if (isMaria()) return;
        await q("SET GLOBAL activate_all_roles_on_login = ON");
        try {
          expect((await session(url("pt_u_inactive", "pt_fx"))).roleCanChangeData).toBe(true);
        } finally {
          await q("SET GLOBAL activate_all_roles_on_login = OFF");
        }
      });
    });
  });
}
