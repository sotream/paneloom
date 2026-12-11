// Runs the integration tests against a PostgreSQL container that this script owns.
//
// With CI set and no MYSQL_TEST_URL or MARIADB_TEST_URL, it also starts the MySQL and MariaDB servers of test/images/compose.yaml (the same
// digest-pinned images): MySQL 8.4 and MariaDB 11.8 for the whole run, then MariaDB 10.11 (the floor) for the MySQL suites alone. Outside CI the
// servers come from the two variables (the lead starts them from that file) and a suite whose variable is unset is skipped.
//
// The containers are removed synchronously before this process exits: on a normal end, on a failure, and on
// SIGINT, SIGTERM or SIGHUP (also when the signal goes to the whole process group, as pnpm does). Only a
// container created here, by name, is ever removed.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { setTimeout } from "node:timers";
import mysql from "mysql2/promise";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
let config = process.env.PA_DATA_VITEST_CONFIG ?? "vitest.integration.config.ts";
if (args[0] === "--config") {
  config = args[1];
  args.splice(0, 2);
}

const containers = new Set();
let child;

function removeContainer() {
  for (const name of containers) spawnSync("docker", ["rm", "-f", "-v", name], { stdio: "ignore" });
  containers.clear();
}

function stop(signal, code) {
  child?.kill(signal);
  removeContainer();
  process.exit(code);
}
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(signal, () => stop(signal, code));
process.on("exit", removeContainer);

function docker(list) {
  const r = spawnSync("docker", list, { encoding: "utf8" });
  if (r.error) throw new Error(`docker is not available: ${r.error.message}`);
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}`.trim() };
}

/** The services of the compose file of the MySQL and MariaDB servers: name, image and the variable that holds the root password. */
function mysqlServices() {
  const file = readFileSync(new URL("../test/images/compose.yaml", import.meta.url), "utf8");
  return [...file.matchAll(/^ {2}(\w+):\n {4}image: ((mysql|mariadb):\S+@sha256:[0-9a-f]{64})/gm)].map((m) => ({
    name: m[1],
    image: m[2],
    variable: m[3] === "mysql" ? "MYSQL_ROOT_PASSWORD" : "MARIADB_ROOT_PASSWORD",
    // the variable of the tests: MySQL has one, MariaDB the other
    urlVariable: m[3] === "mysql" ? "MYSQL_TEST_URL" : "MARIADB_TEST_URL",
  }));
}

/** Starts one server and waits until it answers over TCP twice in a row (the first start of the image listens on a socket only). Returns its URL. */
async function startServer(service) {
  const name = `pa-data-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(16).toString("hex");
  containers.add(name); // before the container exists, so every exit path removes it
  const run = docker(["run", "-d", "--rm", "--name", name, "-e", `${service.variable}=${password}`, "-p", "127.0.0.1::3306", service.image]);
  if (!run.ok) throw new Error(`docker run failed for ${service.name}: ${run.out.replaceAll(password, "***")}`);
  const port = /:(\d+)\s*$/m.exec(docker(["port", name, "3306/tcp"]).out)?.[1];
  if (!port) throw new Error(`could not read the published port of ${service.name}`);
  const deadline = Date.now() + 120_000;
  for (let ready = 0; ready < 2; ) {
    try {
      const c = await mysql.createConnection({ host: "127.0.0.1", port: Number(port), user: "root", password, connectTimeout: 2000, allowPublicKeyRetrieval: true /* loopback only */ });
      await c.query("SELECT 1");
      await c.end();
      ready++;
    } catch {
      ready = 0;
      if (Date.now() > deadline) throw new Error(`${service.name} did not become ready within 120 seconds`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return `mysql://root:${encodeURIComponent(password)}@127.0.0.1:${port}/mysql`;
}

/** One run of vitest: a fresh PostgreSQL container and the given database servers (`urls` are variables of the tests). */
async function leg(image, servers, vitestArgs) {
  const name = `pa-data-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(16).toString("hex");
  containers.add(name);
  const run = docker(["run", "-d", "--rm", "--name", name, "-e", `POSTGRES_PASSWORD=${password}`, "-p", "127.0.0.1::5432", image]);
  if (!run.ok) throw new Error(`docker run failed: ${run.out.replace(password, "***")}`);
  const port = /:(\d+)\s*$/m.exec(docker(["port", name, "5432/tcp"]).out)?.[1];
  if (!port) throw new Error("could not read the published port");
  const urls = {};
  for (const service of servers) urls[service.urlVariable] = await startServer(service);

  // the image's first start listens on a unix socket only; TCP readiness means the real server is up
  const deadline = Date.now() + 60_000;
  let ready = 0;
  while (ready < 2) {
    if (docker(["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]).ok) ready++;
    else ready = 0;
    if (ready >= 2) break;
    if (Date.now() > deadline) throw new Error("PostgreSQL did not become ready within 60 seconds");
    await new Promise((r) => setTimeout(r, 500));
  }

  child = spawn("vitest", ["run", "-c", config, ...vitestArgs, ...args], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...urls, PA_DATA_CONTAINER: name, PA_DATA_PORT: port, PA_DATA_ADMIN_PASSWORD: password },
  });
  const status = await new Promise((resolve) => {
    child.on("error", (err) => {
      console.error(`integration run failed: ${err.message}`);
      resolve(1);
    });
    child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
  removeContainer();
  return status;
}

async function main() {
  const compose = readFileSync(new URL("../../../deploy/compose.yaml", import.meta.url), "utf8");
  const image = /image:\s*(postgres:\S+@sha256:[0-9a-f]{64})/.exec(compose)?.[1];
  if (!image) throw new Error("no pinned postgres image in deploy/compose.yaml");
  if (!docker(["version", "--format", "{{.Server.Version}}"]).ok) throw new Error("docker is not available");

  if (!process.env.CI || process.env.MYSQL_TEST_URL || process.env.MARIADB_TEST_URL) process.exit(await leg(image, [], []));
  const services = mysqlServices();
  const pick = (names) => names.map((n) => services.find((s) => s.name === n) ?? (() => { throw new Error(`no ${n} in test/images/compose.yaml`); })());
  // MySQL 8.4 and MariaDB 11.8 with everything, then MariaDB 10.11 with the MySQL suites alone (one MariaDB variable per run)
  const first = await leg(image, pick(["mysql84", "mariadb118"]), []);
  if (first !== 0) process.exit(first);
  process.exit(await leg(image, pick(["mariadb1011"]), ["mysql"]));
}

main().catch((err) => {
  console.error(`integration setup failed: ${err.message}`);
  removeContainer();
  process.exit(1);
});
