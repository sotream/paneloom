import { createRequire } from "node:module";
import net from "node:net";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, KEY, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { openSealed } from "./tester-pg-fakes.js";

/*
 * Black-box tests of the MySQL and MariaDB sources at the API level (group 3), written by the tester from
 * openspec/changes/mysql-adapter (sources-api) and mysql-adapter-corrections only. The MySQL server comes from MYSQL_TEST_URL or
 * MARIADB_TEST_URL (one per run; the suite is skipped without one). Every database and user made here starts with `pt_` and is
 * dropped at the end. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ADMIN = process.env["MYSQL_TEST_URL"] ?? process.env["MARIADB_TEST_URL"];
const LABEL = process.env["MYSQL_TEST_URL"] ? "mysql" : "mariadb";
const mysql = createRequire(resolve(import.meta.dirname, "../../data/package.json"))("mysql2/promise");
const PW = "pt-test-only-pw";
const A = ADMIN ? new URL(ADMIN) : new URL("mysql://u:p@127.0.0.1:1/x");
const HOST = A.hostname;
const PORT = Number(A.port);

let s: Service | undefined;
const svc = () => s!;
let root: Any;
let serverTls = false;
let isMaria = false;
const users: string[] = [];
const q = (sql: string, params?: unknown[]) => root.query(sql, params);
const mkUser = async (name: string, grants: string[]) => {
  await q(`DROP USER IF EXISTS '${name}'@'%'`);
  await q(`CREATE USER '${name}'@'%' IDENTIFIED BY '${PW}'`);
  users.push(name);
  for (const g of grants) await q(`GRANT ${g} TO '${name}'@'%'`);
};
const fields = (o: Record<string, unknown> = {}) => ({ type: "mysql", host: HOST, port: PORT, database: "pt_shop", user: "pt_reader", password: PW, sslmode: "disable", ...o });
const reg = (name: string, o: Record<string, unknown> = {}) => svc().api("POST", "/api/v1/sources", { name, ...fields(o) });
const test = (o: Record<string, unknown> = {}) => svc().api("POST", "/api/v1/sources/test", fields(o));
const sourceCount = () => withClient(async (c) => (await c.query("SELECT count(*)::int AS n FROM sources")).rows[0].n as number);
const rowOf = (id: string) => withClient(async (c) => (await c.query("SELECT * FROM sources WHERE id = $1", [id])).rows[0] as Any);
const out = () => svc().proc.stdout() + svc().proc.stderr();
const issuePaths = (r: Any) => ((r.body?.issues ?? []) as Any[]).map((i) => i.path);

/** A stand-in MySQL server: a handshake, then (by mode) an auth switch to an unknown plugin, or silence after the auth. */
async function standIn(mode: "unknown-plugin" | "silent") {
  const sockets = new Set<net.Socket>();
  const packet = (seq: number, payload: Buffer) => {
    const h = Buffer.alloc(4);
    h.writeUIntLE(payload.length, 0, 3);
    h[3] = seq;
    return Buffer.concat([h, payload]);
  };
  const srv = net.createServer((sock) => {
    sockets.add(sock);
    sock.on("close", () => sockets.delete(sock));
    sock.on("error", () => undefined);
    const scramble = Buffer.from("abcdefghijklmnopqrst");
    sock.write(packet(0, Buffer.concat([
      Buffer.from([0x0a]), Buffer.from("8.4.0-standin\0"), Buffer.from([1, 0, 0, 0]), scramble.subarray(0, 8), Buffer.from([0]),
      Buffer.from([0xff, 0xf7]), Buffer.from([0x21]), Buffer.from([0x02, 0x00]), Buffer.from([0x08, 0x00]), Buffer.from([21]), Buffer.alloc(10),
      scramble.subarray(8, 20), Buffer.from([0]), Buffer.from("mysql_native_password\0"),
    ])));
    let first = true;
    sock.on("data", (d: Buffer) => {
      if (!first) return; // silent: never answer a query
      first = false;
      const seq = d[3]!;
      if (mode === "unknown-plugin") sock.write(packet(seq + 1, Buffer.concat([Buffer.from([0xfe]), Buffer.from("x_plugin\0"), scramble, Buffer.from([0])])));
      else sock.write(packet(seq + 1, Buffer.from([0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00])));
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  return { port: (srv.address() as net.AddressInfo).port, open: () => sockets.size, close: () => { for (const x of sockets) x.destroy(); return new Promise<void>((r) => srv.close(() => r())); } };
}

beforeAll(async () => {
  if (!ADMIN) return;
  root = await mysql.createConnection({ host: HOST, port: PORT, user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
  isMaria = /mariadb/i.test((await q("SELECT VERSION() AS v"))[0][0].v);
  serverTls = await mysql.createConnection({ host: HOST, port: PORT, user: decodeURIComponent(A.username), password: decodeURIComponent(A.password), ssl: { rejectUnauthorized: false } }).then(async (c: Any) => { await c.end(); return true; }, () => false);
  await q("DROP DATABASE IF EXISTS `pt_shop`");
  await q("CREATE DATABASE `pt_shop`");
  await q("CREATE TABLE `pt_shop`.`leads` (`id` int primary key, `name` text, `stage` varchar(32), `amount` decimal(12,2), `created_at` datetime, `closed` boolean)");
  await q("CREATE VIEW `pt_shop`.`won` AS SELECT `id` FROM `pt_shop`.`leads` WHERE `stage` = 'won'");
  await createFixtures();
  // the same rows as the PostgreSQL fixture crm.leads
  // read as the fixture's reader through SRC_URL (built by the harness from TEST_DATABASE_URL), so no admin user is named here
  const pg = (await import("pg")).default;
  const pc = new pg.Client({ connectionString: SRC_URL });
  await pc.connect();
  const rows = (await pc.query("SELECT id, name, stage, amount, created_at, closed FROM crm.leads ORDER BY id")).rows;
  await pc.end();
  for (const r of rows) await q("INSERT INTO `pt_shop`.`leads` VALUES (?, ?, ?, ?, ?, ?)", [r.id, r.name, r.stage, r.amount, new Date(r.created_at).toISOString().slice(0, 19).replace("T", " "), r.closed]);
  await mkUser("pt_reader", ["SELECT ON `pt_shop`.*"]);
  await mkUser("pt_writer", ["SELECT, INSERT ON `pt_shop`.*"]);
  await mkUser("pt_creator", ["SELECT, CREATE ON `pt_shop`.*"]);
  await mkUser("pt_globsel", ["SELECT ON *.*"]);
  s = await startService();
}, 180_000);
afterAll(async () => {
  await s?.stop();
  if (!root) return;
  for (const n of users) await q(`DROP USER IF EXISTS '${n}'@'%'`).catch(() => undefined);
  await q("DROP DATABASE IF EXISTS `pt_shop`").catch(() => undefined);
  await root.end();
});

describe.skipIf(!ADMIN)(`MySQL sources over the API (${LABEL})`, () => {
  describe("register", () => {
    it("with the fields: 201, type mysql, the flavor, the derived key after a PostgreSQL Shop, no connection field", async () => {
      const pgShop = await svc().api("POST", "/api/v1/sources", { name: "Shop", type: "postgres", url: SRC_URL, schema: "crm" });
      expect(pgShop.status).toBe(201);
      expect(pgShop.body.key).toBe("shop");
      const r = await reg("Shop");
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      expect(r.body).toMatchObject({ type: "mysql", key: "shop_2", flavor: isMaria ? "mariadb" : "mysql", hasCaCertificate: false });
      expect(r.body).not.toHaveProperty("warnings");
      const text = JSON.stringify(r.body);
      for (const w of [PW, "pt_reader", "pt_shop", HOST, String(PORT), "password", "host"]) expect(text, w).not.toContain(w);
      const list = await svc().api("GET", "/api/v1/sources");
      expect(list.body.sources.find((x: Any) => x.id === r.body.id)).toMatchObject({ type: "mysql", flavor: r.body.flavor });
      expect((await svc().api("GET", `/api/v1/sources/${r.body.id}`)).body).toMatchObject({ type: "mysql", flavor: r.body.flavor });
    });

    // it.fails until secret-key-rotation is merged: a new value is v2.<kid>.<iv>.<data>.
    it.fails("stored sealed: v2. ciphertext, no CA, type, flavor, the database as pg_schema; moved ciphertexts do not open", async () => {
      const a = await reg("Sealed A");
      const b = await reg("Sealed B");
      const row = await rowOf(a.body.id);
      expect(String(row.config_ciphertext)).toMatch(/^v2\.[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
      expect(row.ca_ciphertext).toBeNull();
      expect(row.type).toBe("mysql");
      expect(row.flavor).toBe(isMaria ? "mariadb" : "mysql");
      expect(row.pg_schema).toBe("pt_shop");
      const stored = openSealed(row.config_ciphertext, KEY, a.body.id);
      expect(stored.startsWith("mysql://")).toBe(true);
      expect(stored).toContain("sslmode=disable");
      expect(() => openSealed(row.config_ciphertext, KEY, b.body.id)).toThrow();
      expect(() => openSealed(row.config_ciphertext, KEY, `${a.body.id}:ca`)).toThrow();
    });

    it("the URL form: 201; url with host, or neither, is 400 with paths", async () => {
      const r = await svc().api("POST", "/api/v1/sources", { name: "Url shop", type: "mysql", url: `mysql://pt_reader:${PW}@${HOST}:${PORT}/pt_shop?sslmode=disable` });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      const both = await svc().api("POST", "/api/v1/sources", { name: "Both", type: "mysql", url: `mysql://pt_reader:${PW}@${HOST}:${PORT}/pt_shop?sslmode=disable`, host: HOST });
      expect(both.status).toBe(400);
      expect(issuePaths(both)).toEqual(expect.arrayContaining(["/url", "/host"]));
      const neither = await svc().api("POST", "/api/v1/sources", { name: "Neither", type: "mysql" });
      expect(neither.status).toBe(400);
      expect(issuePaths(neither)).toContain("/url");
    });

    it("refusals: 400 invalid_request at the first problem's path, a sentence with no value, nothing stored", async () => {
      const n = await sourceCount();
      const U = (q: string, path = "pt_shop", scheme = "mysql") => `${scheme}://pt_reader:${PW}@${HOST}:${PORT}/${path}${q}`;
      const cases: [string, Record<string, unknown>, string][] = [
        ["schema", { schema: "pt_shop" }, "/schema"],
        ["mariadb scheme", { url: U("", "pt_shop", "mariadb") }, "/url"],
        ["postgres scheme", { url: U("", "pt_shop", "postgres") }, "/url"],
        ["no database path", { url: `mysql://pt_reader:${PW}@${HOST}:${PORT}` }, "/url"],
        ...["?flags=%2BLOCAL_FILES", "?ssl=1", "?socketPath=%2Ftmp%2Fm", "?multipleStatements=true", "?host=other", "?database=other", "?charset=latin1", "?sslmode=require", "?sslmode=disable&sslmode=disable", "#x"].map((x) => [x, { url: U(x) }, "/url"] as [string, Record<string, unknown>, string]),
        ["database 65", { database: "d".repeat(65) }, "/database"],
        ["user 81", { user: "u".repeat(81) }, "/user"],
        ["port 0", { port: 0 }, "/port"],
        ["port 65536", { port: 65536 }, "/port"],
        ["database with /", { database: "a/b" }, "/database"],
        ["database ..", { database: ".." }, "/database"],
        ["password with NUL", { password: "a\u0000b" }, "/password"],
        ["user with control", { user: "a\u0007b" }, "/user"],
        ["host with scheme", { host: "mysql://h" }, "/host"],
        ["host with port", { host: "h:3306" }, "/host"],
        ["sslmode prefer", { sslmode: "prefer" }, "/sslmode"],
      ];
      for (const [label, o, path] of cases) {
        const body: Record<string, unknown> = { name: "Refused", ...("url" in o ? { type: "mysql" } : fields()), ...o };
        const r = await svc().api("POST", "/api/v1/sources", body);
        expect(r.status, label).toBe(400);
        expect(r.body.error, label).toBe("invalid_request");
        expect(issuePaths(r)[0], label).toBe(path);
        const text = JSON.stringify(r.body);
        for (const w of [PW, "pt_reader", "latin1", "/tmp/m"]) expect(text, `${label}: ${w}`).not.toContain(w);
      }
      const sch = await reg("Schema", { schema: "x" });
      expect(sch.body.issues.find((i: Any) => i.path === "/schema").message).toBe("A MySQL or MariaDB source has no schema: the database is its schema.");
      expect(await sourceCount()).toBe(n);
    });

    it("the SSL mode: localhost defaults to disable, a remote host to verification, a CA only with verify-full", async () => {
      const r = await reg("Localhost", { host: "localhost", sslmode: undefined });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      expect(openSealed((await rowOf(r.body.id)).config_ciphertext, KEY, r.body.id)).toContain("sslmode=disable");
      // a host that is not one of the local names (it reaches this machine) asks for TLS with verification
      const remote = await reg("Remote", { host: "::ffff:127.0.0.1", sslmode: undefined });
      expect(remote.status).toBe(422);
      expect(remote.body.reason).toBe(serverTls ? "certificate_untrusted" : "ssl_unsupported");
      const { makeCert } = await import("./certs.js");
      const ca = makeCert("ca", "DNS:ca").cert;
      for (const sslmode of ["disable", "no-verify"]) {
        const x = await reg("Ca", { sslmode, caCertificate: ca });
        expect(x.status, sslmode).toBe(400);
        expect(issuePaths(x)).toContain("/caCertificate");
      }
    });
  });

  describe("reasons", () => {
    const expectReason = (r: Any, reason: string, label = reason) => {
      expect(r.status, label).toBe(422);
      expect(r.body.error, label).toBe("source_unreachable");
      expect(r.body.reason, label).toBe(reason);
    };

    it("wrong password, missing database, closed port, on both routes; nothing of the connection in the answer or the log", async () => {
      const n = await sourceCount();
      const start = out().length;
      // a missing database is database_missing only for an account that may see it: the server answers 1044 (access denied, auth_failed)
      // to an account with no right on that name, so the case uses an account with a global SELECT
      for (const [o, reason] of [[{ password: "pw-canary-2" }, "auth_failed"], [{ database: "pt_no_such_db", user: "pt_globsel" }, "database_missing"], [{ port: 1 }, "host_unreachable"]] as const) {
        expectReason(await reg("Bad", o), reason, `register ${reason}`);
        expectReason(await test(o), reason, `test ${reason}`);
      }
      expect(await sourceCount()).toBe(n);
      const log = out().slice(start);
      for (const w of ["pw-canary-2", "pt_reader", "pt_globsel", "pt_no_such_db", "mysql://"]) expect(log, w).not.toContain(w);
    });

    it("TLS: a server without TLS gives ssl_unsupported for no-verify and verify-full", async () => {
      if (serverTls) return;
      for (const sslmode of ["no-verify", "verify-full"]) expectReason(await test({ sslmode }), "ssl_unsupported", sslmode);
    });

    it(
      "verify-full against a self-signed certificate is certificate_untrusted (servers with TLS)",
      async () => {
        if (!serverTls) return;
        expectReason(await test({ sslmode: "verify-full" }), "certificate_untrusted");
      },
    );

    it("an authentication plugin the driver does not implement: auth_unsupported with plugin, on both routes, nothing stored", async () => {
      const f = await standIn("unknown-plugin");
      try {
        const n = await sourceCount();
        for (const r of [await reg("Plugin", { host: "127.0.0.1", port: f.port, database: "pt_db_canary", user: "pt_user_canary" }), await test({ host: "127.0.0.1", port: f.port, database: "pt_db_canary", user: "pt_user_canary" })]) {
          expectReason(r, "auth_unsupported");
          expect(r.body.plugin).toBe("x_plugin");
          expect(Object.keys(r.body).sort()).toEqual(["error", "message", "plugin", "reason"]);
          for (const w of ["pt_db_canary", "pt_user_canary", PW, "127.0.0.1", "unknown plugin"]) expect(JSON.stringify(r.body), w).not.toContain(w);
        }
        expect(await sourceCount()).toBe(n);
      } finally {
        await f.close();
      }
    });

    it("a stalled server: the test route answers 422 other within 21 s and no connection stays open", async () => {
      const f = await standIn("silent");
      try {
        const t0 = Date.now();
        const r = await test({ host: "127.0.0.1", port: f.port });
        expect(Date.now() - t0).toBeLessThan(21_000);
        expectReason(r, "other");
        await new Promise((x) => setTimeout(x, 1000));
        expect(f.open()).toBe(0);
      } finally {
        await f.close();
      }
    }, 40_000);
  });

  describe("the account", () => {
    it("a role that can change data is 422 source_role_writable on both routes; a creator is 201 with the warning, shown again", async () => {
      const n = await sourceCount();
      for (const r of [await reg("Writer", { user: "pt_writer" }), await test({ user: "pt_writer" })]) {
        expect(r.status).toBe(422);
        expect(r.body).toEqual({ error: "source_role_writable", message: "This database user can change data. Use a read-only role." });
      }
      expect(await sourceCount()).toBe(n);
      const c = await reg("Creator", { user: "pt_creator" });
      expect(c.status).toBe(201);
      expect(c.body.warnings).toEqual([{ code: "role_can_create", schema: "pt_shop" }]);
      expect((await svc().api("GET", "/api/v1/sources")).body.sources.find((x: Any) => x.id === c.body.id).warnings).toEqual([{ code: "role_can_create", schema: "pt_shop" }]);
      expect((await test({ user: "pt_creator" })).body).toMatchObject({ ok: true });
    });
  });

  describe("the test route", () => {
    it("200 with the number of tables and views; nothing stored, no audit row", async () => {
      const counts = () => withClient(async (c) => ({ s: (await c.query("SELECT count(*)::int n FROM sources")).rows[0].n, a: (await c.query("SELECT count(*)::int n FROM audit")).rows[0].n }));
      const before = await counts();
      const r = await test();
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toEqual({ ok: true, tables: 2 }); // leads and the view won
      expect(await counts()).toEqual(before);
    });

    it("the field form only: url, name, key, currency and schema are 400; another type is 400; no type means postgres", async () => {
      for (const [k, v] of [["url", `mysql://pt_reader:${PW}@${HOST}:${PORT}/pt_shop`], ["name", "N"], ["key", "k"], ["currency", "EUR"], ["schema", "pt_shop"]] as const) {
        const r = await svc().api("POST", "/api/v1/sources/test", { ...fields(), [k]: v });
        expect(r.status, k).toBe(400);
        expect(issuePaths(r), k).toContain(`/${k}`);
      }
      expect((await svc().api("POST", "/api/v1/sources/test", { ...fields(), type: "csv" })).status).toBe(400);
      const u = new URL(SRC_URL);
      const pgBody = { host: u.hostname, port: Number(u.port), database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm", sslmode: "disable" };
      expect((await svc().api("POST", "/api/v1/sources/test", pgBody)).status).toBe(200);
    });

    it("the per-actor limit counts both types: the 21st test in a minute is 429", async () => {
      await s?.stop();
      s = await startService({ RATE_LIMIT_SOURCE_TEST: undefined, RATE_LIMIT_SOURCE_TEST_GLOBAL: undefined }, { reset: false });
      const u = new URL(SRC_URL);
      const pgBody = { host: u.hostname, port: Number(u.port), database: "pa_src", user: "pa_reader", password: "reader-test-only", schema: "crm", sslmode: "disable" };
      for (let i = 0; i < 20; i++) {
        const r = await svc().api("POST", "/api/v1/sources/test", i % 2 ? fields() : pgBody);
        expect(r.status, String(i)).toBe(200);
      }
      const last = await test();
      expect(last.status).toBe(429);
      expect(Number(last.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
      await s?.stop();
      s = await startService({}, { reset: false });
    }, 120_000);
  });

  describe("reads through the adapter of the type", () => {
    it("the same widgets over a PostgreSQL and a MySQL source give the same rows; the SQL is each dialect's", async () => {
      const pgSrc = (await svc().api("POST", "/api/v1/sources", { name: "Pg crm", type: "postgres", url: SRC_URL, schema: "crm" })).body;
      const mySrc = (await reg("My crm")).body;
      const W = (src: Any, table: string) => [
        { id: "count", component: "KpiCard", props: { title: "Leads" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 }, query: { source: src.key, table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } },
        { id: "by-stage", component: "BarChart", props: { title: "By stage" }, confidence: 0.9, layout: { col: 3, row: 0, w: 6, h: 4 }, query: { source: src.key, table, measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [{ by: "stage", dir: "asc" }], limit: 20 } },
        { id: "per-month", component: "LineChart", props: { title: "Per month" }, confidence: 0.9, layout: { col: 0, row: 4, w: 12, h: 4 }, query: { source: src.key, table, measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", bucket: "month", alias: "month" }], filters: [], orderBy: [{ by: "month", dir: "asc" }], limit: 120 } },
        { id: "stage-f", component: "Filter", props: { label: "Stage", control: "select", targets: ["count", "by-stage"] }, confidence: 0.9, layout: { col: 9, row: 0, w: 3, h: 1 }, query: { source: src.key, table, measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 } },
      ];
      const mk = async (src: Any, table: string) => {
        const d = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: `On ${src.key}`, widgets: W(src, table) } });
        expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
        return d.body.id as string;
      };
      const dp = await mk(pgSrc, "leads");
      const dm = await mk(mySrc, "leads");
      const run = (d: string, w: string, body: unknown = {}) => svc().api("POST", `/api/v1/dashboards/${d}/widgets/${w}/run`, body);
      for (const w of ["count", "by-stage", "per-month", "stage-f"]) {
        const a = await run(dp, w);
        const b = await run(dm, w);
        expect([a.status, b.status], w).toEqual([200, 200]);
        expect(b.body.columns, w).toEqual(a.body.columns);
        expect(b.body.rows, w).toEqual(a.body.rows);
        expect(b.body.rowCount, w).toBe(a.body.rowCount);
        expect(b.body.sql, w).toContain("`");
        expect(b.body.sql, w).not.toContain("$1");
        expect(a.body.sql, w).toContain('"');
        expect(b.body.displaySql.split("\n").length, w).toBeGreaterThan(1);
      }
      const f = { filters: [{ filterId: "stage-f", value: "won" }] };
      const fa = await run(dp, "by-stage", f);
      const fb = await run(dm, "by-stage", f);
      expect(fb.body.rows).toEqual(fa.body.rows);
      expect(fb.body.dashboardFilters).toEqual(fa.body.dashboardFilters);
      const runs = (await svc().api("GET", "/api/v1/runs?kind=run")).body;
      const list = (runs.runs ?? runs.items ?? runs) as Any[];
      expect(list.some((x: Any) => x.dashboardId === dm && String(x.sql).includes("`"))).toBe(true);
    });

    it("the pool: ten runs at once open at most SOURCE_POOL_SIZE sessions; a delete closes them", async () => {
      await s?.stop();
      s = await startService({ SOURCE_POOL_SIZE: "2", RUN_CONCURRENCY_ACTOR: "0", RUN_CONCURRENCY_SOURCE: "0" }, { reset: false });
      const src = (await reg("Pool src")).body;
      const d = await svc().api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title: "Pool", widgets: [{ id: "c", component: "KpiCard", props: { title: "C" }, confidence: 0.9, layout: { col: 0, row: 0, w: 3, h: 2 }, query: { source: src.key, table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } }] } });
      const sessions = async () => ((await q("SELECT COUNT(*) AS n FROM information_schema.PROCESSLIST WHERE USER = 'pt_reader'"))[0] as Any[])[0].n as number;
      let max = 0;
      let stop = false;
      const watch = (async () => { while (!stop) { max = Math.max(max, Number(await sessions())); await new Promise((r) => setTimeout(r, 50)); } })();
      const rs = await Promise.all(Array.from({ length: 10 }, () => svc().api("POST", `/api/v1/dashboards/${d.body.id}/widgets/c/run`, {})));
      stop = true;
      await watch;
      expect(rs.every((r) => r.status === 200)).toBe(true);
      expect(max).toBeLessThanOrEqual(2 + 1); // the pool, plus the connect check's own session at most
      expect((await svc().api("DELETE", `/api/v1/sources/${src.id}?dashboards=1`)).status).toBe(204);
      const t0 = Date.now();
      while (Number(await sessions()) > 0 && Date.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 200));
      expect(Number(await sessions())).toBe(0);
      await s?.stop();
      s = await startService({}, { reset: false });
    }, 120_000);

    it("the cost guard: no capabilities when it is off; with it on, a source that can estimate has none", async () => {
      await s?.stop();
      s = await startService({ QUERY_MAX_COST: "0", QUERY_MAX_ESTIMATED_ROWS: "0" }, { reset: false });
      expect((await svc().api("GET", "/api/v1/sources")).body.sources.every((x: Any) => !("capabilities" in x))).toBe(true);
      await s?.stop();
      s = await startService({ QUERY_MAX_COST: "1000000" }, { reset: false });
      const list = (await svc().api("GET", "/api/v1/sources")).body.sources as Any[];
      for (const x of list.filter((y) => y.type === "postgres" || y.type === "csv")) expect(x, x.name).not.toHaveProperty("capabilities");
      for (const x of list.filter((y) => y.type === "mysql")) {
        if ("capabilities" in x) expect(x.capabilities).toEqual({ estimate: false }); // the spike decides for MariaDB
        else expect(x.flavor === "mysql" || x.flavor === "mariadb").toBe(true);
      }
      await s?.stop();
      s = await startService({}, { reset: false });
    }, 60_000);
  });

  it("the OpenAPI document lists the ten reasons and plugin", async () => {
    const doc = JSON.stringify((await svc().api("GET", "/api/v1/openapi.json")).body);
    for (const r of ["host_unreachable", "auth_failed", "database_missing", "schema_missing", "ssl_required", "ssl_unsupported", "certificate_untrusted", "ssl_failed", "auth_unsupported", "other", "plugin"]) expect(doc, r).toContain(r);
  });
});
