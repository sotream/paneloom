import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import type { TestCert } from "./certs.js";

const compose = readFileSync(new URL("../../../deploy/compose.yaml", import.meta.url), "utf8");
const IMAGE = /image:\s*(postgres:\S+@sha256:[0-9a-f]{64})/.exec(compose)?.[1];

export const TLS_ROLE = { name: "rd", password: "rd-test-only" } as const;
/** A role that `pg_hba.conf` lets in over TLS only (`hostnossl ... reject`). */
export const TLS_ONLY_ROLE = { name: "tlsonly", password: "tlsonly-test-only" } as const;

const INIT_SQL = `
CREATE ROLE rd LOGIN PASSWORD '${TLS_ROLE.password}';
CREATE ROLE tlsonly LOGIN PASSWORD '${TLS_ONLY_ROLE.password}';
CREATE SCHEMA s;
CREATE TABLE s.t (id integer PRIMARY KEY, v text);
INSERT INTO s.t VALUES (1, 'a'), (2, 'b'), (3, 'c');
CREATE SCHEMA closed;
CREATE TABLE closed.t (id integer);
GRANT USAGE ON SCHEMA s TO rd, tlsonly;
GRANT SELECT ON ALL TABLES IN SCHEMA s TO rd, tlsonly;`;
const HBA = "local all all trust\nhostnossl all tlsonly all reject\nhost all all all scram-sha-256";
const SCRIPT = [
  "set -e",
  "mkdir -p /tls",
  'printf "%s\\n" "$TLS_CRT" > /tls/server.crt',
  'printf "%s\\n" "$TLS_KEY" > /tls/server.key',
  'printf "%s\\n" "$HBA" > /tls/hba.conf',
  'printf "%s\\n" "$INIT_SQL" > /docker-entrypoint-initdb.d/10-init.sql',
  "chmod 600 /tls/server.key",
  "chown postgres /tls/server.key /tls/server.crt /tls/hba.conf",
  "exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tls/server.crt -c ssl_key_file=/tls/server.key -c hba_file=/tls/hba.conf",
].join("\n");

export type TlsServer = { port: number; stop: () => void };

/**
 * A PostgreSQL container of the pinned image that serves TLS with the given certificate (made by the test, never committed). The
 * certificate and the key go in through the environment of the `docker` process, not its command line. Roles `rd` and `tlsonly`,
 * schema `s` (table `t`, 3 rows) and schema `closed` (no USAGE for them). The caller stops it; only this container is ever removed.
 */
export async function startTlsPostgres(cert: TestCert): Promise<TlsServer> {
  if (!IMAGE) throw new Error("no pinned postgres image in deploy/compose.yaml");
  const name = `paneloom-cn-be-tls-${randomBytes(4).toString("hex")}`;
  const stop = () => void spawnSync("docker", ["rm", "-f", "-v", name], { stdio: "ignore" });
  process.once("exit", stop);
  const run = spawnSync(
    "docker",
    ["run", "-d", "--rm", "--name", name, "-e", "TLS_CRT", "-e", "TLS_KEY", "-e", "HBA", "-e", "INIT_SQL", "-e", `POSTGRES_PASSWORD=${randomBytes(8).toString("hex")}`, "-p", "127.0.0.1::5432", "--entrypoint", "sh", IMAGE, "-c", SCRIPT],
    { encoding: "utf8", env: { ...process.env, TLS_CRT: cert.cert, TLS_KEY: cert.key, HBA, INIT_SQL } },
  );
  if (run.status !== 0) {
    stop();
    throw new Error(`docker run failed: ${run.stderr}`);
  }
  try {
    const port = Number(/:(\d+)\s*$/m.exec(spawnSync("docker", ["port", name, "5432/tcp"], { encoding: "utf8" }).stdout)?.[1]);
    if (!port) throw new Error("could not read the published port");
    const deadline = Date.now() + 60_000;
    for (;;) {
      const c = new pg.Client({ host: "127.0.0.1", port, user: TLS_ROLE.name, password: TLS_ROLE.password, database: "postgres", ssl: { rejectUnauthorized: false } });
      c.on("error", () => undefined);
      try {
        await c.connect();
        await c.end();
        return { port, stop };
      } catch {
        await c.end().catch(() => undefined);
        if (Date.now() > deadline) throw new Error("the TLS PostgreSQL did not become ready within 60 seconds");
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  } catch (err) {
    stop();
    throw err;
  }
}
