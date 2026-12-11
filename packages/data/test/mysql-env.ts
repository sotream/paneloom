// The MySQL and MariaDB servers of the integration tests come from the environment, as `PA_DATA_PORT` does for PostgreSQL:
//   MYSQL_TEST_URL    a `mysql://` URL of the root account of a MySQL 8.4 server, database `mysql` (user root, the password of the server, 127.0.0.1)
//   MARIADB_TEST_URL  the same for a MariaDB server (run again for 10.11 and 11.8)
// A suite whose variable is unset is skipped. The servers are started by the lead from `images/compose.yaml`; the tests never pull an image.
// Everything the tests create is named `fx*`, `f_x1`, `acct_*` or `role_*`, with test-only passwords, and is dropped before it is made again.
import mysql from "mysql2/promise";
import { conformanceFixture } from "../src/conformance/fixture.js";

export type Server = { label: "mysql" | "mariadb"; admin: string };
export const servers: Server[] = [
  ...(process.env["MYSQL_TEST_URL"] ? [{ label: "mysql" as const, admin: process.env["MYSQL_TEST_URL"] }] : []),
  ...(process.env["MARIADB_TEST_URL"] ? [{ label: "mariadb" as const, admin: process.env["MARIADB_TEST_URL"] }] : []),
];
// In CI a missing server fails the run instead of skipping every MySQL suite (the script that runs the tests starts the servers there).
if (process.env["CI"] && servers.length === 0) throw new Error("CI is set and neither MYSQL_TEST_URL nor MARIADB_TEST_URL is: the MySQL suites need a server");
/** `describe.skipIf(!ran(label))`: only the servers that are configured run. */
export const configured = (label: Server["label"]) => servers.some((s) => s.label === label);

export const PASSWORDS = { fx_owner: "test-only-fx-owner", fx_reader: "test-only-fx-reader", acct: "test-only-acct" } as const;

/** The URL of an account of the server (never the admin's). */
export function urlFor(server: Server, user: string, password: string, database: string, query = ""): string {
  const u = new URL(server.admin);
  u.username = user;
  u.password = password;
  u.pathname = `/${database}`;
  u.search = query;
  return u.toString();
}
export const OWNER = (s: Server) => urlFor(s, "fx_owner", PASSWORDS.fx_owner, "fx");
export const READER = (s: Server) => urlFor(s, "fx_reader", PASSWORDS.fx_reader, "fx");
export const ACCOUNT = (s: Server, name: string, db = "fx") => urlFor(s, name, PASSWORDS.acct, db);

export async function adminConnection(server: Server): Promise<mysql.Connection> {
  const u = new URL(server.admin);
  return mysql.createConnection({ host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), multipleStatements: false, allowPublicKeyRetrieval: true /* test servers on loopback */ });
}

const lit = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;

const TYPES: Record<string, string> = { id: "int primary key", kind: "varchar(32) not null", amount: "decimal(12,2) not null", happened_at: "datetime not null", ok: "boolean not null", note: "text", ticket_no: "varchar(16) not null", email: "varchar(255) not null", name: "varchar(64) not null", region: "varchar(16) not null", city: "varchar(64) not null", customer_id: "int", billing_id: "int not null", shipping_id: "int not null" };
const toSql = (v: unknown): unknown => (typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) ? v.slice(0, 19).replace("T", " ") : v);

/** Drops and creates the fixture database `fx` from `conformanceFixture` in MySQL types, the owner (all privileges, and LOCK TABLES) and the reader (SELECT only). */
export async function seedFixture(server: Server): Promise<void> {
  const a = await adminConnection(server);
  try {
    for (const db of ["fx", "f_x1", "other"]) await a.query(`DROP DATABASE IF EXISTS \`${db}\``);
    for (const user of ["fx_owner", "fx_reader"]) await a.query(`DROP USER IF EXISTS '${user}'@'%'`);
    await a.query(`CREATE USER 'fx_owner'@'%' IDENTIFIED BY ${lit(PASSWORDS.fx_owner)}`);
    await a.query(`CREATE USER 'fx_reader'@'%' IDENTIFIED BY ${lit(PASSWORDS.fx_reader)}`);
    for (const db of ["fx", "f_x1", "other"]) await a.query(`CREATE DATABASE \`${db}\``);
    await a.query("GRANT ALL PRIVILEGES ON `fx`.* TO 'fx_owner'@'%'");
    await a.query("GRANT SELECT ON `fx`.* TO 'fx_reader'@'%'");
    for (const t of conformanceFixture.tables) {
      const cols = t.columns.map((c) => `\`${c.name}\` ${TYPES[c.name] ?? "text"}`).join(", ");
      await a.query(`CREATE TABLE \`fx\`.\`${t.name}\` (${cols})`);
      const marks = t.columns.map(() => "?").join(", ");
      for (const row of t.rows) await a.execute(`INSERT INTO \`fx\`.\`${t.name}\` VALUES (${marks})`, row.map(toSql) as never);
    }
    // the foreign keys after the rows, with the check off, so the orphan order (customer 99) stays; the index on customer_id is explicit, InnoDB adds one for each of the others
    await a.query("CREATE INDEX `orders_customer_idx` ON `fx`.`orders` (`customer_id`)");
    await a.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const [name, col, to] of [["orders_customer_fk", "customer_id", "customers"], ["orders_billing_fk", "billing_id", "addresses"], ["orders_shipping_fk", "shipping_id", "addresses"]])
      await a.query(`ALTER TABLE \`fx\`.\`orders\` ADD CONSTRAINT \`${name}\` FOREIGN KEY (\`${col}\`) REFERENCES \`fx\`.\`${to}\` (\`id\`)`);
    await a.query("SET FOREIGN_KEY_CHECKS = 1");
  } finally {
    await a.end();
  }
}

/**
 * An account with `grants`: each is the text after `GRANT ` up to the `ON ...` object, optionally followed by `WITH GRANT OPTION`, which belongs after the
 * `TO` clause and is moved there. The account has a test-only password.
 */
export async function createAccount(server: Server, name: string, grants: string[]): Promise<void> {
  const a = await adminConnection(server);
  try {
    await a.query(`DROP USER IF EXISTS '${name}'@'%'`);
    await a.query(`CREATE USER '${name}'@'%' IDENTIFIED BY ${lit(PASSWORDS.acct)}`);
    for (const g of grants) {
      const m = /^(.*?)(\s+WITH GRANT OPTION)?$/i.exec(g)!;
      await a.query(`GRANT ${m[1]} TO '${name}'@'%'${m[2] ?? ""}`);
    }
  } finally {
    await a.end();
  }
}
export async function dropAccounts(server: Server, names: string[]): Promise<void> {
  const a = await adminConnection(server);
  try {
    for (const n of names) await a.query(`DROP USER IF EXISTS '${n}'@'%'`);
  } finally {
    await a.end();
  }
}
