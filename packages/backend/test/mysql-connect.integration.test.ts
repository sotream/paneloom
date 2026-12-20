// Register, Test, read and run for `type: "mysql"` sources against real MySQL and MariaDB servers (mysql-adapter group 3, backend).
// The servers come from MYSQL_TEST_URL and MARIADB_TEST_URL (a mysql:// URL of the server's root account, database `mysql`); a suite whose variable is unset is skipped.
// Everything made here is named `pa_g3_*` and dropped afterwards. Needs the PostgreSQL of the other integration tests too (the internal store).
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decryptSecret } from "../src/crypto.js";
import { D, KEY, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// the driver is a dependency of @paneloom/data, not of this package: the test reaches it through that package
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const mysql = createRequire(new URL("../../data/package.json", import.meta.url))("mysql2/promise") as Any;

const servers = [
  ...(process.env["MYSQL_TEST_URL"] ? [{ label: "mysql", admin: process.env["MYSQL_TEST_URL"] }] : []),
  ...(process.env["MARIADB_TEST_URL"] ? [{ label: "mariadb", admin: process.env["MARIADB_TEST_URL"] }] : []),
];
const DB = "pa_g3_src";
const PW = "pa-g3-test-only";
const USERS = { reader: "pa_g3_reader", writer: "pa_g3_writer", creator: "pa_g3_creator" } as const;

const adminConn = async (admin: string) => {
  const u = new URL(admin);
  return mysql.createConnection({ host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), allowPublicKeyRetrieval: true /* loopback test server */ });
};
const adminCredentials = (admin: string) => ({ user: decodeURIComponent(new URL(admin).username), password: decodeURIComponent(new URL(admin).password) });
const parts = (admin: string) => {
  const u = new URL(admin);
  return { host: u.hostname, port: Number(u.port || 3306) };
};

for (const server of servers) {
  describe(`mysql sources on ${server.label}`, () => {
    let svc: Service;
    const fields = (user: string, over: Record<string, unknown> = {}) => ({ name: "Shop", type: "mysql", ...parts(server.admin), database: DB, user, password: PW, sslmode: "disable", ...over });

    beforeAll(async () => {
      const a = await adminConn(server.admin);
      try {
        await a.query(`DROP DATABASE IF EXISTS ${DB}`);
        for (const u of Object.values(USERS)) await a.query(`DROP USER IF EXISTS '${u}'@'%'`);
        await a.query(`CREATE DATABASE ${DB}`);
        await a.query(`CREATE TABLE ${DB}.leads (id int primary key, name varchar(80), stage varchar(20), amount decimal(12,2), created_at datetime, closed boolean)`);
        for (let g = 1; g <= 30; g++)
          await a.execute(`INSERT INTO ${DB}.leads VALUES (?, ?, ?, ?, ?, ?)`, [g, `CANARY-SAMPLE ${g}`, ["new", "qualified", "won", "lost"][g % 4], g * 10, new Date(Date.UTC(2026, 0, 15 + g * 9)).toISOString().slice(0, 19).replace("T", " "), g % 5 === 0 ? 1 : 0]);
        for (const u of Object.values(USERS)) await a.query(`CREATE USER '${u}'@'%' IDENTIFIED BY '${PW}'`);
        await a.query(`GRANT SELECT ON ${DB}.* TO '${USERS.reader}'@'%'`);
        await a.query(`GRANT SELECT, INSERT ON ${DB}.* TO '${USERS.writer}'@'%'`);
        await a.query(`GRANT SELECT, CREATE ON ${DB}.* TO '${USERS.creator}'@'%'`);
      } finally {
        await a.end();
      }
      svc = await startService();
    }, 120_000);
    afterAll(async () => {
      await svc?.stop();
      const a = await adminConn(server.admin);
      try {
        await a.query(`DROP DATABASE IF EXISTS ${DB}`);
        for (const u of Object.values(USERS)) await a.query(`DROP USER IF EXISTS '${u}'@'%'`);
      } finally {
        await a.end();
      }
    });

    it("tests a connection: 200 with the number of tables, and nothing is stored", async () => {
      const before = await withClient(async (c) => (await c.query("SELECT (SELECT count(*) FROM sources) AS s, (SELECT count(*) FROM audit) AS a")).rows[0]);
      const { name: _n, ...body } = fields(USERS.reader);
      void _n;
      const r = await svc.api("POST", "/api/v1/sources/test", body);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toEqual({ ok: true, tables: 1 });
      expect(await withClient(async (c) => (await c.query("SELECT (SELECT count(*) FROM sources) AS s, (SELECT count(*) FROM audit) AS a")).rows[0])).toEqual(before);
    });

    it("the reasons of a failed test, and nothing of the connection in the answer", async () => {
      const { name: _n, ...ok } = fields(USERS.reader);
      void _n;
      const cases: [string, Record<string, unknown>][] = [
        ["auth_failed", { ...ok, password: "wrong-pw-canary" }],
        // an account that may not open a database it has no grant on is refused as a wrong password (error 1044); the root account sees that it is missing
        ["auth_failed", { ...ok, database: "pa_g3_missing" }],
        ["database_missing", { ...ok, ...adminCredentials(server.admin), database: "pa_g3_missing" }],
        ["host_unreachable", { ...ok, host: "127.0.0.1", port: 1 }],
        ["host_unreachable", { ...ok, host: "nonexistent.invalid" }],
      ];
      for (const [reason, body] of cases) {
        const r = await svc.api("POST", "/api/v1/sources/test", body);
        expect(r.status, reason).toBe(422);
        expect(r.body, reason).toEqual({ error: "source_unreachable", message: "The data source could not be reached.", reason });
        const text = JSON.stringify(r.body);
        for (const secret of [PW, "wrong-pw-canary", USERS.reader, "nonexistent.invalid", DB, adminCredentials(server.admin).password]) expect(text).not.toContain(secret);
      }
    });

    it("TLS without verification connects where the server has TLS, and says ssl_unsupported where it has none", async () => {
      const { name: _n, ...body } = fields(USERS.reader, { sslmode: "no-verify" });
      void _n;
      const r = await svc.api("POST", "/api/v1/sources/test", body);
      if (r.status === 200) expect(r.body.ok).toBe(true);
      else expect(r.body).toMatchObject({ error: "source_unreachable", reason: "ssl_unsupported" });
    });

    it("a role that can change data is refused, one that can only create is accepted with a warning", async () => {
      const { name: _n, ...writer } = fields(USERS.writer);
      void _n;
      const test = await svc.api("POST", "/api/v1/sources/test", writer);
      expect(test.status).toBe(422);
      expect(test.body.error).toBe("source_role_writable");
      const refused = await svc.api("POST", "/api/v1/sources", fields(USERS.writer, { key: "w" }));
      expect(refused.status).toBe(422);
      expect(refused.body).toMatchObject({ error: "source_role_writable", message: "This database user can change data. Use a read-only role." });
      expect(await withClient(async (c) => (await c.query("SELECT count(*)::int AS n FROM sources WHERE key = 'w'")).rows[0].n)).toBe(0);

      const created = await svc.api("POST", "/api/v1/sources", fields(USERS.creator, { key: "creator" }));
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(created.body.warnings).toEqual([{ code: "role_can_create", schema: DB }]);
      const listed = (await svc.api("GET", "/api/v1/sources")).body.sources as { key: string; warnings?: unknown }[];
      expect(listed.find((s) => s.key === "creator")?.warnings).toEqual([{ code: "role_can_create", schema: DB }]);
      await svc.api("DELETE", `/api/v1/sources/${created.body.id}`);
    });

    it("registers, shows the flavor, stores the URL sealed, and refuses what the spec lists", async () => {
      const r = await svc.api("POST", "/api/v1/sources", fields(USERS.reader));
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      expect(r.body).toMatchObject({ type: "mysql", key: "shop", flavor: server.label, hasCaCertificate: false });
      expect(r.body.warnings).toBeUndefined();
      expect(r.body.capabilities).toBeUndefined(); // the adapter can estimate
      const text = JSON.stringify(r.body);
      for (const secret of [PW, USERS.reader, DB]) expect(text).not.toContain(secret);

      const row = await withClient(async (c) => (await c.query("SELECT type, flavor, config_ciphertext, ca_ciphertext, pg_schema FROM sources WHERE id = $1", [r.body.id])).rows[0]);
      expect(row).toMatchObject({ type: "mysql", flavor: server.label, ca_ciphertext: null, pg_schema: DB });
      expect(row.config_ciphertext).toMatch(/^v2\./);
      const url = new URL(decryptSecret({ current: Buffer.from(KEY, "hex") }, r.body.id, row.config_ciphertext));
      expect([url.protocol, url.searchParams.get("sslmode"), url.pathname]).toEqual(["mysql:", "disable", `/${DB}`]);
      expect(() => decryptSecret({ current: Buffer.from(KEY, "hex") }, `${r.body.id}:ca`, row.config_ciphertext)).toThrow();
      expect((await svc.api("GET", `/api/v1/sources/${r.body.id}`)).body).toMatchObject({ flavor: server.label, type: "mysql" });

      // the derived key: a second source with the same name
      const second = await svc.api("POST", "/api/v1/sources", fields(USERS.reader));
      expect(second.body.key).toBe("shop_2");
      await svc.api("DELETE", `/api/v1/sources/${second.body.id}`);

      const bad: [string, Record<string, unknown>, string][] = [
        ["a schema", { ...fields(USERS.reader, { key: "x1" }), schema: "shop" }, "/schema"],
        ["a mariadb url", { name: "N", type: "mysql", key: "x2", url: "mariadb://u:p@h/db" }, "/url"],
        ["a postgres url", { name: "N", type: "mysql", key: "x3", url: "postgres://u:p@h/db" }, "/url"],
        ["no database in the url", { name: "N", type: "mysql", key: "x4", url: "mysql://u:p@h" }, "/url"],
        ["a flags parameter", { name: "N", type: "mysql", key: "x5", url: "mysql://u:p@h/db?flags=%2BLOCAL_FILES" }, "/url"],
        ["an ssl parameter", { name: "N", type: "mysql", key: "x6", url: "mysql://u:p@h/db?ssl=1" }, "/url"],
        ["a socketPath parameter", { name: "N", type: "mysql", key: "x7", url: "mysql://u:p@h/db?socketPath=%2Ftmp%2Fm" }, "/url"],
        ["sslmode require", { name: "N", type: "mysql", key: "x8", url: "mysql://u:p@h/db?sslmode=require" }, "/url"],
        ["a database of 65 characters", { ...fields(USERS.reader, { key: "x9" }), database: "d".repeat(65) }, "/database"],
        ["a user of 81 characters", { ...fields(USERS.reader, { key: "x10" }), user: "u".repeat(81) }, "/user"],
        ["port 0", { ...fields(USERS.reader, { key: "x11" }), port: 0 }, "/port"],
        ["port 65536", { ...fields(USERS.reader, { key: "x12" }), port: 65536 }, "/port"],
        ["both forms", { ...fields(USERS.reader, { key: "x13" }), url: "mysql://u:p@h/db" }, "/url"],
        ["a CA with disable", { ...fields(USERS.reader, { key: "x14" }), sslmode: "disable", caCertificate: "x" }, "/caCertificate"],
      ];
      for (const [what, body, path] of bad) {
        const x = await svc.api("POST", "/api/v1/sources", body);
        expect(x.status, what).toBe(400);
        expect((x.body.issues as { path: string }[]).map((i) => i.path), what).toContain(path);
        expect(JSON.stringify(x.body), what).not.toMatch(/LOCAL_FILES|socketPath|\/tmp\/m/);
      }
      expect(await withClient(async (c) => (await c.query("SELECT count(*)::int AS n FROM sources WHERE key LIKE 'x%'")).rows[0].n)).toBe(0);
      // the test route: the field form only, and type is postgres or mysql
      expect((await svc.api("POST", "/api/v1/sources/test", { type: "mysql", url: "mysql://u:p@h/db" })).status).toBe(400);
      expect((await svc.api("POST", "/api/v1/sources/test", { ...fields(USERS.reader), name: undefined, type: "csv" })).status).toBe(400);
    });

    it("the URL form registers, and reads the schema and runs a widget through the adapter of its type", async () => {
      const u = new URL(server.admin);
      const url = `mysql://${USERS.reader}:${PW}@${u.hostname}:${u.port || 3306}/${DB}?sslmode=disable`;
      const r = await svc.api("POST", "/api/v1/sources", { name: "CRM", type: "mysql", key: "crm", url });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      const schema = await svc.api("GET", `/api/v1/sources/${r.body.id}/schema`);
      expect(schema.status).toBe(200);
      expect(JSON.stringify(schema.body)).toContain("leads");
      const dash = await svc.api("POST", "/api/v1/dashboards", { sourceId: r.body.id, dashboard: D });
      expect(dash.status, JSON.stringify(dash.body)).toBe(201);
      for (const w of D.widgets) {
        const run = await svc.api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${w.id}/run`, {});
        expect(run.status, `${w.id}: ${JSON.stringify(run.body).slice(0, 300)}`).toBe(200);
        expect(run.body.sql).toContain("`");
        expect(run.body.sql).not.toContain('"');
        expect(run.body.displaySql.split("\n").length).toBeGreaterThan(2);
      }
      const total = await svc.api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${D.widgets[0]!.id}/run`, {});
      expect(total.body.rowCount).toBe(1);
      const copy = await svc.api("POST", `/api/v1/dashboards/${dash.body.id}/widgets/${D.widgets[2]!.id}/copy`, {});
      expect(copy.status).toBe(200);
      expect(copy.body.sql).toContain("`");
      expect(copy.body.forAi).not.toContain("CANARY-SAMPLE");
    });
  });
}

if (process.env["CI"] && servers.length === 0) throw new Error("CI is set and neither MYSQL_TEST_URL nor MARIADB_TEST_URL is: the MySQL suites need a server");
if (servers.length === 0) describe("mysql sources", () => it.skip("set MYSQL_TEST_URL and/or MARIADB_TEST_URL to run (see the header of this file)", () => undefined));
