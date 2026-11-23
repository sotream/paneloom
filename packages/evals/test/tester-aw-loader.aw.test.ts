// Black-box: the loader command itself (download pin, container removal on normal end, a failing command, and SIGINT; exit code; no secrets in output).
// Runs under test:aw (include **/*.aw.test.ts). It starts its own loader processes (and containers) and removes them. Needs the cache at
// PANELOOM_AW_CACHE or ~/.cache/paneloom/adventureworks (it never downloads for these tests except possibly on a hash mismatch; see the report).
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const loader = fileURLToPath(new URL("../scripts/adventureworks.mjs", import.meta.url));
const REAL_CACHE = join(homedir(), ".cache", "paneloom", "adventureworks");
const ZIP_PIN = "58962e94ea386ef7cd3d8a08211bfd42a79d9b81bdd68fd4b6b0051de6c5bd42";
const tmp = mkdtempSync(join(tmpdir(), "tester-aw-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const docker = (...a: string[]) => spawnSync("docker", a, { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
const names = () => docker("ps", "-a", "--format", "{{.Names}}").filter((n) => n.startsWith("pa-evals-aw-"));
const volumes = () => docker("volume", "ls", "-q").sort();
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
const run = (cache: string, cmd: string[], timeout = 400_000) =>
  spawnSync("node", [loader, "--", ...cmd], { encoding: "utf8", env: { ...process.env, PANELOOM_AW_CACHE: cache }, timeout });
/** a copy of the cache directory for a test that must not touch the real one */
function cacheCopy(name: string): string {
  const d = join(tmp, name);
  mkdirSync(d, { recursive: true });
  for (const f of readdirSync(REAL_CACHE)) copyFileSync(join(REAL_CACHE, f), join(d, f));
  return d;
}

describe("download pin", () => {
  it("a cached zip with its last byte changed stops with download_changed before any container, naming the zip and both hashes; no pinned name holds the changed bytes", () => {
    const d = cacheCopy("bad-zip");
    const zip = readdirSync(d).find((f) => f.includes("AdventureWorks-oltp-install-script.zip"))!;
    const p = join(d, zip);
    const b = readFileSync(p);
    b[b.length - 1] = b[b.length - 1]! ^ 0xff;
    writeFileSync(p, b);
    const changed = createHash("sha256").update(b).digest("hex");
    const before = names();
    const r = run(d, ["node", "-e", "process.exit(0)"]);
    const out = `${r.stdout}\n${r.stderr}`;
    expect(r.status, out).not.toBe(0);
    expect(out).toContain("download_changed");
    expect(out).toContain("AdventureWorks-oltp-install-script.zip");
    expect(out).toContain(ZIP_PIN);
    expect(out).toContain(changed);
    expect(names().sort(), "no container started").toEqual(before.sort());
    for (const f of readdirSync(d)) if (statSync(join(d, f)).isFile() && f.includes(ZIP_PIN)) expect(sha(join(d, f)), `${f} must not hold the changed bytes`).toBe(ZIP_PIN);
  });
  it("a cached install.sql with a changed byte also stops with download_changed", () => {
    const d = cacheCopy("bad-sql");
    const f = readdirSync(d).find((x) => x.endsWith("install.sql"))!;
    const b = readFileSync(join(d, f));
    b[0] = b[0]! ^ 0x01;
    writeFileSync(join(d, f), b);
    const before = names();
    const r = run(d, ["node", "-e", "process.exit(0)"]);
    const out = `${r.stdout}\n${r.stderr}`;
    expect(r.status, out).not.toBe(0);
    expect(out).toContain("download_changed");
    expect(out).toContain("install.sql");
    expect(names().sort()).toEqual(before.sort());
  });
});

describe("container lifecycle, exit code, output", () => {
  it("the command's exit code is the loader's; the container is removed after a normal end; no volume is created; no URL or password in the output", () => {
    const vBefore = volumes();
    const nBefore = names();
    const r = run(REAL_CACHE, ["node", "-e", "process.exit(3)"]);
    const out = `${r.stdout}\n${r.stderr}`;
    expect(r.status, out).toBe(3);
    expect(out).not.toMatch(/postgres(ql)?:\/\//i);
    expect(out).not.toMatch(/password/i);
    expect(names().sort()).toEqual(nBefore.sort());
    expect(volumes()).toEqual(vBefore);
  });
  it("the command gets PANELOOM_EVAL_DATABASE_URL on 127.0.0.1 (checked inside the child without printing it)", () => {
    const r = run(REAL_CACHE, ["node", "-e", "const u=new URL(process.env.PANELOOM_EVAL_DATABASE_URL); process.exit(u.hostname==='127.0.0.1' && u.protocol.startsWith('postgres') ? 0 : 9)"]);
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
  });
  it("a failing command (exit 1) leaves no container", () => {
    const nBefore = names();
    const r = run(REAL_CACHE, ["node", "-e", "process.exit(1)"]);
    expect(r.status).toBe(1);
    expect(names().sort()).toEqual(nBefore.sort());
  });
  for (const sig of ["SIGINT", "SIGTERM"] as const) {
    it(`${sig} while the command runs removes the container (and only it)`, async () => {
      const before = new Set(names());
      const vBefore = volumes();
      const child = spawn("node", [loader, "--", "node", "-e", "setTimeout(()=>{},120000)"], { env: { ...process.env, PANELOOM_AW_CACHE: REAL_CACHE }, stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      child.stdout.on("data", (x) => (out += x));
      child.stderr.on("data", (x) => (out += x));
      const exited = new Promise<number | null>((res) => child.on("exit", (code, s) => res(code ?? (s ? 128 : null))));
      let mine: string[] = [];
      const t0 = Date.now();
      while (Date.now() - t0 < 300_000) {
        mine = names().filter((n) => !before.has(n));
        if (mine.length) break;
        await new Promise((r) => setTimeout(r, 500));
      }
      expect(mine.length, `loader started a container\n${out}`).toBe(1);
      // wait until the loader is past setup (the child sleeps), then signal; either moment must clean up
      await new Promise((r) => setTimeout(r, sig === "SIGINT" ? 2000 : 20_000));
      child.kill(sig);
      const timer = setTimeout(() => child.kill("SIGKILL"), 60_000);
      await exited;
      clearTimeout(timer);
      expect(names().filter((n) => !before.has(n)), `container ${mine[0]} removed\n${out}`).toEqual([]);
      expect([...before].every((n) => names().includes(n)), "other containers untouched").toBe(true);
      expect(volumes()).toEqual(vBefore);
      expect(out).not.toMatch(/postgres(ql)?:\/\//i);
    }, 420_000);
  }
});
