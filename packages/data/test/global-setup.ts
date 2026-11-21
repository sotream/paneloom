import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { conformanceFixture } from "../src/conformance/fixture.js";
import { DATA_DB, PASSWORDS, SANDBOX_DB } from "./env.js";

const compose = readFileSync(new URL("../../../deploy/compose.yaml", import.meta.url), "utf8");
const IMAGE = /image:\s*(postgres:\S+@sha256:[0-9a-f]{64})/.exec(compose)?.[1];

function docker(args: string[]): { ok: boolean; out: string } {
  const r = spawnSync("docker", args, { encoding: "utf8" });
  if (r.error) throw new Error(`docker is not available: ${r.error.message}`);
  return { ok: r.status === 0, out: (r.stdout + r.stderr).trim() };
}

// A SIGTERM sent to the whole process group (pnpm and its children) can end this process before it cleans up.
// The watchdog is detached into its own group, waits for this process to be gone and then removes exactly this container.
const WATCHDOG = `
const { spawnSync } = require("node:child_process");
const [parent, name] = process.argv.slice(1);
setInterval(() => {
  try { process.kill(Number(parent), 0); } catch {
    spawnSync("docker", ["rm", "-f", "-v", name], { stdio: "ignore" });
    process.exit(0);
  }
}, 250);
`;
function startWatchdog(name: string): void {
  spawn(process.execPath, ["-e", WATCHDOG, String(process.pid), name], { detached: true, stdio: "ignore" }).unref();
}

let container: string | undefined;
function removeContainer(): void {
  if (!container) return;
  const name = container;
  container = undefined;
  spawnSync("docker", ["rm", "-f", "-v", name], { stdio: "ignore" });
}

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

async function admin(db: string, user: string, password: string, port: string): Promise<pg.Client> {
  const c = new pg.Client({ host: "127.0.0.1", port: Number(port), user, password, database: db });
  await c.connect();
  return c;
}

async function seed(port: string, adminPassword: string): Promise<void> {
  const a = await admin("postgres", "postgres", adminPassword, port);
  for (const role of ["fx_owner", "fx_reader", "sb_writer", "sb_reader"] as const)
    await a.query(`CREATE ROLE ${role} LOGIN PASSWORD ${lit(PASSWORDS[role])}`);
  await a.query(`CREATE DATABASE ${DATA_DB} OWNER fx_owner`);
  await a.query(`CREATE DATABASE ${SANDBOX_DB} OWNER sb_writer`);
  await a.end();

  const o = await admin(DATA_DB, "fx_owner", PASSWORDS.fx_owner, port);
  await o.query("CREATE SCHEMA fx");
  await o.query(`CREATE TABLE fx.events (id integer PRIMARY KEY, kind text NOT NULL, amount numeric(12,2) NOT NULL, happened_at timestamptz NOT NULL, ok boolean NOT NULL, note text)`);
  await o.query(`CREATE TABLE fx.accounts (id integer PRIMARY KEY, email text NOT NULL)`);
  await o.query(`CREATE TABLE fx.tickets (id integer PRIMARY KEY, ticket_no text NOT NULL)`);
  await o.query(`CREATE TABLE fx.customers (id integer PRIMARY KEY, name text NOT NULL, region text NOT NULL)`);
  await o.query(`CREATE TABLE fx.addresses (id integer PRIMARY KEY, city text NOT NULL)`);
  await o.query(`CREATE TABLE fx.orders (id integer PRIMARY KEY, customer_id integer, billing_id integer NOT NULL, shipping_id integer NOT NULL, amount numeric(12,2) NOT NULL)`);
  for (const t of conformanceFixture.tables) {
    for (const row of t.rows) {
      const ph = row.map((_, i) => `$${i + 1}`).join(", ");
      await o.query(`INSERT INTO fx.${t.name} VALUES (${ph})`, row);
    }
  }
  // the constraints after the rows, NOT VALID, so the orphan order (customer 99) is loaded and the constraints are still enforced from here on
  await o.query("CREATE INDEX orders_customer_idx ON fx.orders (customer_id)");
  for (const [name, col, to] of [["orders_customer_fk", "customer_id", "customers"], ["orders_billing_fk", "billing_id", "addresses"], ["orders_shipping_fk", "shipping_id", "addresses"]])
    await o.query(`ALTER TABLE fx.orders ADD CONSTRAINT ${name} FOREIGN KEY (${col}) REFERENCES fx.${to} (id) NOT VALID`);
  await o.query("CREATE VIEW fx.recent_events AS SELECT id, kind FROM fx.events WHERE id > 6");
  await o.query("CREATE MATERIALIZED VIEW fx.kind_counts AS SELECT kind, count(*) AS n FROM fx.events GROUP BY kind");
  await o.query("CREATE SEQUENCE fx.some_seq");
  await o.query("CREATE TABLE fx.scratch (a int)");
  await o.query("CREATE TYPE fx.mood AS ENUM ('sad', 'ok', 'happy')");
  await o.query("CREATE DOMAIN fx.posint AS integer CHECK (VALUE > 0)");
  await o.query(`CREATE TABLE fx.kitchen_sink (
    c_smallint smallint, c_bigint bigint, c_real real, c_double double precision, c_numeric numeric(10,2), c_money money,
    c_varchar varchar(20), c_char char(3), c_uuid uuid, c_date date, c_ts timestamp, c_tstz timestamptz, c_time time,
    c_interval interval, c_bool boolean, c_json json, c_jsonb jsonb, c_bytea bytea, c_arr text[], c_inet inet,
    c_mood fx.mood, c_posint fx.posint)`);
  await o.query(`INSERT INTO fx.kitchen_sink VALUES (7, 9007199254740993, 'NaN', 1.5, 1.25, '$3.50', 'v', 'abc',
    '123e4567-e89b-12d3-a456-426614174000', '2026-02-03', '2026-02-03 04:05:06.789', '2026-02-03 04:05:06+02', '04:05',
    '1 day', true, '{"a":1}', '{"a":1}', '\\xdeadbeef', '{a,b}', '10.0.0.1', 'ok', 5)`);
  await o.query("GRANT USAGE ON SCHEMA fx TO fx_reader");
  await o.query("GRANT SELECT ON ALL TABLES IN SCHEMA fx TO fx_reader");
  await o.end();
}

export default async function setup(): Promise<() => void> {
  try {
    return await start();
  } catch (err) {
    // vitest can hide the message of a failing global setup, so say it here
    console.error(`integration setup failed: ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  }
}

async function start(): Promise<() => void> {
  // Started by scripts/run-integration.mjs: that script owns the container and removes it.
  if (process.env["PA_DATA_CONTAINER"] && process.env["PA_DATA_PORT"] && process.env["PA_DATA_ADMIN_PASSWORD"]) {
    await seed(process.env["PA_DATA_PORT"], process.env["PA_DATA_ADMIN_PASSWORD"]);
    return () => undefined;
  }
  if (!IMAGE) throw new Error("no pinned postgres image in deploy/compose.yaml");
  const version = docker(["version", "--format", "{{.Server.Version}}"]);
  if (!version.ok) throw new Error(`docker is not available: ${version.out}`);
  const name = `pa-data-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(16).toString("hex");
  for (const sig of ["SIGINT", "SIGTERM"] as const)
    process.once(sig, () => {
      removeContainer();
      process.exit(1);
    });
  process.once("exit", removeContainer);
  container = name;
  startWatchdog(name);
  const run = docker(["run", "-d", "--rm", "--name", name, "-e", `POSTGRES_PASSWORD=${password}`, "-p", "127.0.0.1::5432", IMAGE]);
  if (!run.ok) {
    removeContainer();
    throw new Error(`docker run failed: ${run.out.replace(password, "***")}`);
  }
  try {
    const mapping = docker(["port", name, "5432/tcp"]);
    const port = /:(\d+)\s*$/m.exec(mapping.out)?.[1];
    if (!port) throw new Error(`could not read the published port: ${mapping.out}`);
    const deadline = Date.now() + 60_000;
    for (;;) {
      try {
        const c = await admin("postgres", "postgres", password, port);
        await c.query("SELECT 1");
        await c.end();
        break;
      } catch {
        if (Date.now() > deadline) throw new Error("PostgreSQL did not become ready within 60 seconds");
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    process.env["PA_DATA_PORT"] = port;
    process.env["PA_DATA_ADMIN_PASSWORD"] = password;
    await seed(port, password);
  } catch (err) {
    removeContainer();
    throw err;
  }
  return () => removeContainer();
}
