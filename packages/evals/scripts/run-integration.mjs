// Runs the integration tests against a PostgreSQL container that this script owns.
//
// The container is removed synchronously before this process exits: on a normal end, on a failure, and on
// SIGINT, SIGTERM or SIGHUP (also when the signal goes to the whole process group, as pnpm does). Only a
// container created here, by name, is ever removed.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { setTimeout } from "node:timers";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
let config = process.env.PA_EVALS_VITEST_CONFIG ?? "vitest.integration.config.ts";
if (args[0] === "--config") {
  config = args[1];
  args.splice(0, 2);
}

let container;
let child;
let removed = false;

function removeContainer() {
  if (!container || removed) return;
  removed = true;
  spawnSync("docker", ["rm", "-f", "-v", container], { stdio: "ignore" });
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

async function main() {
  const compose = readFileSync(new URL("../../../deploy/compose.yaml", import.meta.url), "utf8");
  const image = /image:\s*(postgres:\S+@sha256:[0-9a-f]{64})/.exec(compose)?.[1];
  if (!image) throw new Error("no pinned postgres image in deploy/compose.yaml");
  if (!docker(["version", "--format", "{{.Server.Version}}"]).ok) throw new Error("docker is not available");

  const name = `pa-evals-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(16).toString("hex");
  container = name; // set before the container exists, so every exit path removes it
  const run = docker(["run", "-d", "--rm", "--name", name, "-e", `POSTGRES_PASSWORD=${password}`, "-p", "127.0.0.1::5432", image]);
  if (!run.ok) throw new Error(`docker run failed: ${run.out.replace(password, "***")}`);
  const port = /:(\d+)\s*$/m.exec(docker(["port", name, "5432/tcp"]).out)?.[1];
  if (!port) throw new Error("could not read the published port");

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

  child = spawn("vitest", ["run", "-c", config, ...args], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PA_EVALS_CONTAINER: name, PA_EVALS_PORT: port, PA_EVALS_ADMIN_PASSWORD: password },
  });
  const status = await new Promise((resolve) => {
    child.on("error", (err) => {
      console.error(`integration run failed: ${err.message}`);
      resolve(1);
    });
    child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
  removeContainer();
  process.exit(status);
}

main().catch((err) => {
  console.error(`integration setup failed: ${err.message}`);
  removeContainer();
  process.exit(1);
});
