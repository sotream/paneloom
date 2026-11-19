import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";
import { waitReady, type Proc } from "./helpers.js";

/** A process running `js` with the Proc shape of spawnCli. */
function proc(js: string): Proc {
  const child = spawn("node", ["-e", js]);
  let out = "";
  let err = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (err += d));
  return { child, stdout: () => out, stderr: () => err, exit: new Promise((r) => child.on("exit", (c) => r(c))), startedAt: Date.now() };
}

describe("waitReady", () => {
  it("fails at once when the process has exited, with what it wrote", async () => {
    const p = proc('console.error("cannot listen"); process.exit(1)');
    const t = Date.now();
    await expect(waitReady(p, async () => false, { idleMs: 10_000 })).rejects.toThrow(/exited \(1\) before it was ready[\s\S]*cannot listen/);
    expect(Date.now() - t).toBeLessThan(5000);
  });

  it("goes on past the idle limit while the process keeps writing, and returns when the probe is true", async () => {
    const p = proc('let i = 0; const t = setInterval(() => console.log("step", i++), 100); setTimeout(() => clearInterval(t), 3000); setTimeout(() => {}, 5000)');
    const start = Date.now();
    await waitReady(p, async () => Date.now() - start > 1500, { idleMs: 500 });
    p.child.kill("SIGKILL");
  });

  it("fails when the process writes nothing for the idle limit", async () => {
    const p = proc("setTimeout(() => {}, 30000)");
    await expect(waitReady(p, async () => false, { idleMs: 600 })).rejects.toThrow(/wrote nothing for 600 ms/);
    p.child.kill("SIGKILL");
  });
});
