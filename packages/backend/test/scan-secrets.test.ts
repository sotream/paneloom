import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const script = join(root, "scripts/scan-secrets.sh");
// Built from parts so that this file is not itself a finding.
const url = (pw: string) => "postgres:" + "//app:" + pw + "@db/x\n";
const KEY = `-----BEGIN ${"RSA PRIVATE"} KEY-----\nMIIEplantedbodyZZZ\n-----END ${"RSA PRIVATE"} KEY-----\n`;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function repo(): string {
  const d = mkdtempSync(join(tmpdir(), "scan-"));
  dirs.push(d);
  git(d, "init", "-q");
  return d;
}
function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", ...args], { cwd, encoding: "utf8" }).trim();
}
function commit(d: string, files: Record<string, string>): string {
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(join(d, f, ".."), { recursive: true });
    writeFileSync(join(d, f), text);
  }
  git(d, "add", "-A");
  git(d, "commit", "-q", "-m", "x");
  return git(d, "rev-parse", "HEAD");
}
function scan(cwd: string, allow = "") {
  const f = join(cwd, ".git", "allow");
  writeFileSync(f, allow);
  const r = spawnSync("bash", [script], { cwd, encoding: "utf8", env: { ...process.env, SCAN_ALLOW: f } });
  return { code: r.status, out: r.stdout + r.stderr };
}

describe("scripts/scan-secrets.sh", () => {
  it("finds nothing in this repository", () => {
    const r = spawnSync("bash", [script], { cwd: root, encoding: "utf8" });
    expect(r.stdout + r.stderr).toContain("no findings");
    expect(r.status).toBe(0);
  }, 300_000); // one pass over the history (about 15 s at 540 commits); the limit is for a machine under heavy load

  it("finds a key committed once and removed later, names shape, file and commit, never the key", () => {
    const d = repo();
    const sha = commit(d, { "deploy/key.pem": KEY });
    commit(d, { "deploy/key.pem": "removed\n" });
    const { code, out } = scan(d);
    expect(code).toBe(1);
    expect(out).toContain("private key");
    expect(out).toContain("deploy/key.pem");
    expect(out).toContain(sha);
    expect(out).not.toContain("planted");
    expect(out).not.toContain("PRIVATE");
  });

  it("finds an untracked file in the working tree", () => {
    const d = repo();
    commit(d, { "a.txt": "a\n" });
    writeFileSync(join(d, "new.txt"), `token ghp_${"a1b2c3d4e5f6g7h8i9j0k1"}\n`);
    const { code, out } = scan(d);
    expect(code).toBe(1);
    expect(out).toContain("GitHub token in new.txt at worktree");
  });

  it("finds a URL with a password, but not an allow-listed one or a variable reference", () => {
    const d = repo();
    commit(d, { "a.env": "X=" + url("hunter2hunter2"), "b.env": "X=" + url("dev-only-pw"), "c.env": "X=" + url("${PW}") });
    const { code, out } = scan(d, "# comment\ndev-only-pw  documented dev value\n");
    expect(code).toBe(1);
    expect(out).toContain("a.env");
    expect(out).not.toContain("b.env");
    expect(out).not.toContain("c.env");
    expect(out).not.toContain("hunter2");
  });

  it("passes when everything is allow-listed", () => {
    const d = repo();
    commit(d, { "b.env": "X=" + url("dev-only-pw") });
    expect(scan(d, "dev-only-pw  documented dev value\n")).toMatchObject({ code: 0 });
  });
  it("finds a key that only the root commit of a one-commit repository holds, also with log.showRoot off", () => {
    for (const showRoot of [null, "false"]) {
      const d = repo();
      if (showRoot) git(d, "config", "log.showRoot", showRoot);
      const sha = commit(d, { "root.pem": KEY });
      const { code, out } = scan(d);
      expect(code).toBe(1);
      expect(out).toContain(`private key in root.pem at ${sha}`);
    }
  });

  it("finds a key added and removed again on the second parent of a merge", () => {
    const d = repo();
    commit(d, { "a.txt": "a\n" });
    const main = git(d, "rev-parse", "--abbrev-ref", "HEAD");
    git(d, "checkout", "-q", "-b", "side");
    commit(d, { "side/key.pem": KEY });
    commit(d, { "side/key.pem": "removed\n" });
    git(d, "checkout", "-q", main);
    commit(d, { "b.txt": "b\n" });
    git(d, "merge", "-q", "--no-ff", "-m", "merge", "side");
    const { code, out } = scan(d);
    expect(code).toBe(1);
    expect(out).toContain("side/key.pem");
  });

  it("fails, and does not say no findings, when git log fails", () => {
    const d = repo();
    commit(d, { "a.txt": "a\n" });
    writeFileSync(join(d, ".git", "refs", "heads", "broken"), "0".repeat(40) + "\n");
    const { code, out } = scan(d);
    expect(code).not.toBe(0);
    expect(out).not.toContain("no findings");
  });
});
