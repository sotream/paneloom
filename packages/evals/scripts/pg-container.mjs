// A throwaway PostgreSQL container for the eval scripts (run-integration.mjs, adventureworks.mjs).
//
// The container runs the pinned image of deploy/compose.yaml, published on 127.0.0.1 only, with a random password and --rm.
// It is removed synchronously before this process exits: on a normal end, on a failure, and on SIGINT, SIGTERM or SIGHUP
// (also when the signal goes to the whole process group, as pnpm does). Only the container created here, by name, is ever removed.
// No volume is created (`docker rm -v` also drops the image's anonymous data volume).
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { setTimeout } from "node:timers";

let container;
let child;
let removed = false;

export function removeContainer() {
  if (!container || removed) return;
  removed = true;
  spawnSync("docker", ["rm", "-f", "-v", container], { stdio: "ignore" });
}

function stop(signal, code) {
  child?.kill(signal);
  removeContainer();
  process.exit(code);
}

let handlers = false;
/** Removes the container on exit and on SIGINT, SIGTERM or SIGHUP; idempotent. A caller may install them early (before a download). */
export function installExitHandlers() {
  if (handlers) return;
  handlers = true;
  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(signal, () => stop(signal, code));
  process.on("exit", removeContainer);
}

export function docker(list, options = {}) {
  const r = spawnSync("docker", list, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...options });
  if (r.error) throw new Error(`docker is not available: ${r.error.message}`);
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}`.trim() };
}

/** Starts the container `<prefix>-<hex>` and waits until it accepts TCP connections. */
export async function startPostgres(prefix) {
  const compose = readFileSync(new URL("../../../deploy/compose.yaml", import.meta.url), "utf8");
  const image = /image:\s*(postgres:\S+@sha256:[0-9a-f]{64})/.exec(compose)?.[1];
  if (!image) throw new Error("no pinned postgres image in deploy/compose.yaml");
  if (!docker(["version", "--format", "{{.Server.Version}}"]).ok) throw new Error("docker is not available");

  const name = `${prefix}-${randomBytes(4).toString("hex")}`;
  const password = randomBytes(16).toString("hex");
  container = name; // set before the container exists, so every exit path removes it
  installExitHandlers();
  const run = docker(["run", "-d", "--rm", "--name", name, "-e", `POSTGRES_PASSWORD=${password}`, "-p", "127.0.0.1::5432", image]);
  if (!run.ok) throw new Error(`docker run failed: ${run.out.replaceAll(password, "***")}`);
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
  return { name, port, password };
}

/** Runs a command with inherited stdio; a signal to this process goes to it too. Resolves with its exit code. */
export async function runChild(command, args, options) {
  child = spawn(command, args, { stdio: "inherit", ...options });
  return await new Promise((resolve) => {
    child.on("error", (err) => {
      console.error(`${command} failed: ${err.message}`);
      resolve(1);
    });
    child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
}
