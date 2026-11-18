import { createRequire } from "node:module";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of layer 5 for MySQL at the API level, written by the tester from mysql-read-only (and its
 * corrections): "a name that fails makes the check fail closed" (a role whose name holds a backtick), the refusal "the
 * same code with the message 'Paneloom could not confirm that this database user can only read. Use an account with
 * direct grants and no roles.'", in registration and in the Test route; and "The model and the logs never see a grant"
 * (a password hash in the grant lines of MariaDB). One server per run: MYSQL_TEST_URL or MARIADB_TEST_URL (root).
 * Every database, user and role is pt_ and dropped.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ADMIN = process.env["MYSQL_TEST_URL"] ?? process.env["MARIADB_TEST_URL"];
const mysql = createRequire(resolve(import.meta.dirname, "../../data/package.json"))("mysql2/promise");
const PW = "pt-test-only-pw";
const A = ADMIN ? new URL(ADMIN) : new URL("mysql://u:p@127.0.0.1:1/x");
const FAIL_CLOSED = "Paneloom could not confirm that this database user can only read. Use an account with direct grants and no roles.";
const ROLE = "pt_r`q";
let s: Service | undefined;
let root: Any;
let isMaria = false;
const hashes: string[] = [];
const q = (sql: string, params?: unknown[]) => root.query(sql, params);
const fields = (user: string) => ({ type: "mysql", host: A.hostname, port: Number(A.port), database: "pt_ro", user, password: PW, sslmode: "disable" });
const roleRef = () => (isMaria ? `'${ROLE}'` : `'${ROLE}'@'%'`);

beforeAll(async () => {
  if (!ADMIN) return;
  root = await mysql.createConnection({ host: A.hostname, port: Number(A.port), user: decodeURIComponent(A.username), password: decodeURIComponent(A.password) });
  isMaria = /mariadb/i.test((await q("SELECT VERSION() AS v"))[0][0].v);
  await q("DROP DATABASE IF EXISTS `pt_ro`");
  await q("CREATE DATABASE `pt_ro`");
  await q("CREATE TABLE `pt_ro`.`items` (`id` int PRIMARY KEY, `name` varchar(32))");
  await q("INSERT INTO `pt_ro`.`items` VALUES (1, 'one')");
  for (const u of ["pt_direct", "pt_frole", "pt_hash_r", "pt_hash_w"]) {
    await q(`DROP USER IF EXISTS '${u}'@'%'`);
    await q(`CREATE USER '${u}'@'%' IDENTIFIED BY '${PW}'`);
  }
  await q(`DROP ROLE IF EXISTS ${roleRef()}`);
  await q(`CREATE ROLE ${roleRef()}`);
  await q(`GRANT SELECT ON \`pt_ro\`.* TO ${roleRef()}`);
  await q(`GRANT ${roleRef()} TO 'pt_frole'@'%'`);
  if (isMaria) await q(`SET DEFAULT ROLE '${ROLE}' FOR 'pt_frole'@'%'`);
  else await q("SET DEFAULT ROLE ALL TO 'pt_frole'@'%'");
  for (const u of ["pt_direct", "pt_hash_r"]) await q(`GRANT SELECT ON \`pt_ro\`.* TO '${u}'@'%'`);
  await q("GRANT SELECT, INSERT ON `pt_ro`.* TO 'pt_hash_w'@'%'");
  // the password hash as the server shows it in a grant line (MariaDB); MySQL 8 shows none
  for (const u of ["pt_hash_r", "pt_hash_w"]) {
    const [lines] = await q(`SHOW GRANTS FOR '${u}'@'%'`);
    for (const l of lines as Any[]) {
      const m = /PASSWORD '(\*[0-9A-F]{40})'/i.exec(String(Object.values(l)[0]));
      if (m) hashes.push(m[1]!);
    }
  }
  await createFixtures();
  s = await startService();
}, 180_000);
afterAll(async () => {
  await s?.stop();
  if (!root) return;
  for (const u of ["pt_direct", "pt_frole", "pt_hash_r", "pt_hash_w"]) await q(`DROP USER IF EXISTS '${u}'@'%'`).catch(() => undefined);
  await q(`DROP ROLE IF EXISTS ${roleRef()}`).catch(() => undefined);
  await q("DROP DATABASE IF EXISTS `pt_ro`").catch(() => undefined);
  await root.end();
});

describe.skipIf(!ADMIN)("mysql-read-only layer 5 over the API", () => {
  it("control: an account with a direct SELECT grant is registered (201)", async () => {
    const r = await s!.api("POST", "/api/v1/sources", { name: "pt direct", ...fields("pt_direct") });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  });

  it("a role whose name holds a backtick makes the check fail closed: registration and Test are 422 source_role_writable with the second message", async () => {
    const reg = await s!.api("POST", "/api/v1/sources", { name: "pt role", ...fields("pt_frole") });
    expect([reg.status, reg.body.error, reg.body.message], JSON.stringify(reg.body)).toEqual([422, "source_role_writable", FAIL_CLOSED]);
    const test = await s!.api("POST", "/api/v1/sources/test", fields("pt_frole"));
    expect(test.body.error ?? test.body.reason ?? test.body.code, JSON.stringify(test.body)).toBe("source_role_writable");
    expect(JSON.stringify(test.body)).toContain(FAIL_CLOSED);
    for (const b of [reg.body, test.body]) expect(JSON.stringify(b)).not.toContain("pt_r");
  });

  it("no response, log line or audit entry holds a grant line or the password hash of the account", async () => {
    if (isMaria) expect(hashes.length, "MariaDB shows the hash in SHOW GRANTS, so the canary is real").toBeGreaterThan(0);
    const mark = s!.proc.stdout().length + s!.proc.stderr().length;
    const bodies: string[] = [];
    for (const u of ["pt_hash_r", "pt_hash_w"]) {
      const reg = await s!.api("POST", "/api/v1/sources", { name: `pt ${u}`, ...fields(u) });
      bodies.push(JSON.stringify(reg.body));
      bodies.push(JSON.stringify((await s!.api("POST", "/api/v1/sources/test", fields(u))).body));
      if (u === "pt_hash_w") expect(reg.body.error, "the writable account is refused").toBe("source_role_writable");
      else expect(reg.status).toBe(201);
    }
    const log = (s!.proc.stdout() + s!.proc.stderr()).slice(mark);
    const audit = JSON.stringify((await s!.api("GET", "/api/v1/runs?limit=200")).body);
    for (const [label, text] of [["responses", bodies.join("\n")], ["log", log], ["audit", audit]] as const) {
      for (const h of hashes) expect(text, `${label}: the hash`).not.toContain(h);
      expect(text, `${label}: a grant line`).not.toMatch(/GRANT\s+(SELECT|USAGE|INSERT|ALL)\b|IDENTIFIED BY PASSWORD/i);
    }
  });
});
