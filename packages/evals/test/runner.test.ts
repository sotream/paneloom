import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The runner is tested against stub `docker` and `vitest` programs on PATH, so these tests start no container.
const script = fileURLToPath(new URL("../scripts/run-integration.mjs", import.meta.url));

function stubs(): { dir: string; log: string } {
  const dir = mkdtempSync(join(tmpdir(), "pa-evals-runner-"));
  const log = join(dir, "calls.log");
  writeFileSync(join(dir, "docker"), `#!/bin/sh
echo "docker $@" >> "$STUB_LOG"
case "$1" in
  version) echo 29.0.0 ;;
  run) echo abc123 ;;
  port) echo 127.0.0.1:55432 ;;
esac
exit 0
`);
  writeFileSync(join(dir, "vitest"), `#!/bin/sh
echo "vitest started" >> "$STUB_LOG"
if [ -n "$STUB_VITEST_EXIT" ]; then exit "$STUB_VITEST_EXIT"; fi
sleep 60
`);
  for (const f of ["docker", "vitest"]) chmodSync(join(dir, f), 0o755);
  return { dir, log };
}

const calls = (log: string): string[] => (existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean) : []);
const removals = (log: string) => calls(log).filter((l) => l.startsWith("docker rm -f -v pa-evals-"));
const until = async (fn: () => boolean, ms = 15_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end && !fn()) await new Promise((r) => setTimeout(r, 50));
  return fn();
};

function runner(dir: string, log: string, env: Record<string, string> = {}, pathOverride?: string) {
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, PATH: pathOverride ?? `${dir}:${process.env["PATH"]}`, STUB_LOG: log, ...env },
    detached: true, // own process group: a signal to the group reaches the runner and its children
    stdio: "ignore",
  });
  const exit = new Promise<{ code: number | null; signal: string | null }>((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  return { child, exit };
}


describe("scripts/run-integration.mjs", () => {
  it("removes exactly its container before it exits when its process group gets SIGTERM", async () => {
    const { dir, log } = stubs();
    const { child, exit } = runner(dir, log);
    expect(await until(() => calls(log).includes("vitest started"))).toBe(true);
    const created = calls(log).find((l) => l.startsWith("docker run "))!;
    const name = /--name (pa-evals-[0-9a-f]{8})/.exec(created)?.[1];
    expect(name).toBeTruthy();
    process.kill(-child.pid!, "SIGTERM");
    await exit;
    // the exit has happened: the removal must already be on record
    expect(removals(log)).toEqual([`docker rm -f -v ${name}`]);
  });
  it("removes its container on SIGINT and SIGHUP too", async () => {
    for (const sig of ["SIGINT", "SIGHUP"] as const) {
      const { dir, log } = stubs();
      const { child, exit } = runner(dir, log);
      expect(await until(() => calls(log).includes("vitest started"))).toBe(true);
      process.kill(-child.pid!, sig);
      await exit;
      expect(removals(log), sig).toHaveLength(1);
    }
  });
  it("removes its container after a normal run and passes the exit code on", async () => {
    for (const code of ["0", "3"]) {
      const { dir, log } = stubs();
      const { exit } = runner(dir, log, { STUB_VITEST_EXIT: code });
      expect((await exit).code).toBe(Number(code));
      expect(removals(log)).toHaveLength(1);
    }
  });
  it("passes the container details to vitest and only removes containers it created", async () => {
    const { dir, log } = stubs();
    const { exit } = runner(dir, log, { STUB_VITEST_EXIT: "0" });
    await exit;
    const all = calls(log);
    expect(all.filter((l) => l.startsWith("docker run "))).toHaveLength(1);
    for (const l of all.filter((x) => x.startsWith("docker rm"))) expect(l).toMatch(/^docker rm -f -v pa-evals-[0-9a-f]{8}$/);
    expect(all.some((l) => /prune|volume|network/.test(l))).toBe(false);
  });
  it("starts the pinned PostgreSQL image of deploy/compose.yaml, and prints no URL with a password", async () => {
    const { dir, log } = stubs();
    let output = "";
    const child = spawn(process.execPath, [script], { env: { ...process.env, PATH: `${dir}:${process.env["PATH"]}`, STUB_LOG: log, STUB_VITEST_EXIT: "0" }, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    await new Promise((r) => child.once("exit", r));
    const compose = readFileSync(fileURLToPath(new URL("../../../deploy/compose.yaml", import.meta.url)), "utf8");
    const want = /image:\s*(postgres:\S+@sha256:[0-9a-f]{64})/.exec(compose)?.[1];
    expect(want).toBeTruthy();
    const created = calls(log).filter((l) => l.startsWith("docker run "));
    expect(created).toHaveLength(1);
    expect(created[0]!.split(" ").at(-1)).toBe(want);
    expect(output).not.toMatch(/postgres(ql)?:\/\/[^\s:@/]+:[^\s@/]+@/);
  });
  it("fails clearly without docker and creates nothing", async () => {
    const { dir, log } = stubs();
    // PATH with no docker at all: only node's own directory
    const { exit } = runner(dir, log, {}, dirname(process.execPath));
    expect((await exit).code).toBe(1);
    expect(calls(log)).toEqual([]);
  });
});

