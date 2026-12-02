import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

/*
 * Black-box tests of openspec/changes/postgres-19 (store-major-upgrade), written by the tester from the spec and the
 * operator-facing files only. Static checks need no Docker; the upgrade script is run with a stub `docker` on PATH.
 * One optional test runs check-store.sh in a container of an image that is already local (never pulls).
 */

const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const IMG = /postgres:19-alpine@sha256:[0-9a-f]{64}/;

describe("postgres 19 pins", () => {
  const compose = read("deploy/compose.yaml");
  const pinned = ["deploy/compose.yaml", ".github/workflows/ci.yaml", "scripts/smoke-image.sh", "scripts/restore-test.sh", "packages/backend/test/compose-init.integration.test.ts"];

  it.each(pinned)("%s pins postgres:19-alpine by digest and names no other postgres image major", (f) => {
    const text = read(f);
    expect(text).toMatch(IMG);
    for (const m of text.matchAll(/postgres:(\d+)-[\w.-]*(@sha256:[0-9a-f]+)?/g)) {
      expect(m[1], `${f}: ${m[0]}`).toBe("19");
      expect(m[2], `${f}: ${m[0]} must be digest-pinned`).toBeTruthy();
    }
  });

  it("all store pins use the same digest", () => {
    const digests = new Set(pinned.map((f) => read(f).match(IMG)![0]));
    expect(digests.size).toBe(1);
  });

  it("support doc and README badge name PostgreSQL 19", () => {
    expect(read("docs/support.md")).toMatch(/PostgreSQL 19 for the internal store/);
    expect(read("README.md")).toMatch(/badge\/postgresql-19-/);
  });

  it("the minimum external store stays 16 in the docs", () => {
    for (const f of ["docs/install.md", "docs/deploy-guide.md"]) expect(read(f)).toMatch(/16/);
  });

  it("dependabot ignores postgres majors in /deploy only", () => {
    const y = read(".github/dependabot.yml");
    const block = y.split(/\n {2}- package-ecosystem:/).find((b) => /directory: \/deploy\n/.test(b))!;
    expect(block).toMatch(/dependency-name: postgres\n\s+update-types: \["version-update:semver-major"\]/);
    expect(y.match(/dependency-name: postgres/g)).toHaveLength(1);
  });

  it("compose runs check-store.sh as entrypoint, mounted read-only, keeping the hardening", () => {
    expect(compose).toMatch(/entrypoint: \["\/paneloom\/check-store\.sh"\]/);
    expect(compose).toMatch(/command: \["postgres"\]/);
    expect(compose).toMatch(/\.\/postgres-start:\/paneloom:ro/);
    const svc = compose.split(/\n {2}postgres:\n/)[1]!.split(/\n {2}\w[\w-]*:\n/)[0]!;
    expect(svc).toMatch(/no-new-privileges:true/);
    expect(svc).toMatch(/cap_drop: \[ALL\]/);
    expect(svc).toMatch(/cap_add: \[CHOWN, DAC_OVERRIDE, FOWNER, SETGID, SETUID\]/);
  });

  it("the major accepted by check-store.sh equals the compose tag", () => {
    const want = read("deploy/postgres-start/check-store.sh").match(/^want=(\d+)/m)![1];
    expect(compose.match(/image: postgres:(\d+)-/)![1]).toBe(want);
  });

  it("CHANGELOG has the breaking entry naming script, section and unaffected deployments", () => {
    const e = read("CHANGELOG.md").split("\n").find((l) => l.includes("**Breaking (Compose quick start only)"))!;
    expect(e).toBeTruthy();
    for (const s of ["18 to 19", "scripts/upgrade-store.sh", "Upgrading the store from PostgreSQL 18 to 19", "Kubernetes", "ECS", "external"]) expect(e).toContain(s);
  });
});

describe("postgres 19 docs", () => {
  const readme = read("deploy/README.md");
  const section = readme.split("### Upgrading the store from PostgreSQL 18 to 19")[1]!.split(/\n### /)[0]!;

  it("the README section covers backup, rollback, Docker 26, cleanup, in order, without down -v or prune", () => {
    const idx = ["Space", "Variables", "Run", "Start and check", "Rollback before cleanup", "Rollback after cleanup", "Cleanup"].map((k) => section.indexOf(`**${k}`));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(section).toMatch(/backup/i);
    expect(section).toContain("Docker Engine 26");
    expect(section).toContain("rm -rf /var/lib/postgresql/18");
    expect(section).toContain("--cap-add DAC_OVERRIDE");
    expect(section).toMatch(/No script (does this|removes)/);
    expect(section).toContain("pg_dumpall");
    expect(section).not.toMatch(/down -v/);
    expect(section).not.toMatch(/volume prune/);
    expect(readme).toContain("### Upgrading from PostgreSQL 17 to 18");
  });

  it("docs/upgrade.md links the section and names the unaffected deployments", () => {
    const u = read("docs/upgrade.md");
    expect(u).toContain("Upgrading the store from PostgreSQL 18 to 19");
    expect(u).toMatch(/Kubernetes, ECS and any external store are not affected/);
    expect(u).toMatch(/user\s+data sources/);
  });
});

describe("upgrade-store.sh", () => {
  const script = read("scripts/upgrade-store.sh");
  const tmp = mkdtempSync(join(tmpdir(), "tester-pg19-"));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it("never removes the 18 directory, a volume, or runs compose down", () => {
    for (const l of script.split("\n").filter((x) => /\brm\b/.test(x) && !/^\s*#/.test(x))) expect(l).not.toMatch(/postgresql\/18/);
    expect(script).not.toMatch(/volume (rm|prune)/);
    // executed compose calls only (the end-of-run text mentions "docker compose down (no -v)" for the operator)
    for (const l of script.split("\n").filter((x) => /docker compose -p/.test(x))) expect(l).not.toMatch(/\b(down|-v)\b/);
  });

  // a stub docker: records every call, answers just enough to reach the check under test
  function run(opts: { version?: string; passwords?: string; image?: boolean; args?: string[] }) {
    const dir = mkdtempSync(join(tmp, "case-"));
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const log = join(dir, "calls.log");
    const pw = opts.passwords ?? "real-secret-pw";
    const cfg = JSON.stringify({
      services: { postgres: { image: "postgres:19-alpine@sha256:" + "a".repeat(64), environment: { POSTGRES_USER: "paneloom", POSTGRES_DB: "paneloom", POSTGRES_PASSWORD: pw, SANDBOX_WRITER_PASSWORD: pw, SANDBOX_READER_PASSWORD: pw } } },
    });
    writeFileSync(
      join(bin, "docker"),
      `#!/bin/sh
echo "$*" >> "${log}"
case "$1" in
  info) exit 0 ;;
  version) echo "${opts.version ?? "27.0.0"}" ;;
  volume) exit 0 ;;
  ps) exit 0 ;;
  compose) case "$*" in *config*) cat <<'JSON'
${cfg}
JSON
  ;; *) exit 0 ;; esac ;;
  run) echo has18 ;;
  image) ${opts.image === false ? "exit 1" : "exit 0"} ;;
  pull) exit 1 ;;
  *) exit 0 ;;
esac
`,
    );
    chmodSync(join(bin, "docker"), 0o755);
    const r = spawnSync("bash", [join(root, "scripts/upgrade-store.sh"), ...(opts.args ?? [])], {
      cwd: dir,
      env: { PATH: `${bin}:${process.env.PATH}`, HOME: dir },
      encoding: "utf8",
    });
    const calls = readFileSync(log, "utf8");
    return { ...r, out: `${r.stdout}${r.stderr}`, calls };
  }
  const noChange = (calls: string) => {
    expect(calls).not.toMatch(/compose .*\b(stop|down|up)\b/);
    expect(calls).not.toMatch(/--entrypoint (mkdir|rm|mv)\b/);
    expect(calls).not.toMatch(/run -d/);
  };

  it("refuses Docker older than 26 before any change", () => {
    const r = run({ version: "25.0.5" });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/26/);
    expect(r.out).toContain("deploy/README.md");
    noChange(r.calls);
  });

  it("refuses dev-only passwords without --allow-dev-passwords, and names the README", () => {
    const r = run({ passwords: "paneloom-dev-only" });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/dev-only/);
    expect(r.out).toContain("deploy/README.md");
    noChange(r.calls);
  });

  it("accepts dev-only passwords with --allow-dev-passwords (reaches the next check)", () => {
    const r = run({ passwords: "paneloom-dev-only", image: false, args: ["--allow-dev-passwords"] });
    expect(r.out).not.toMatch(/a database password is still a dev-only/);
    expect(r.out).toMatch(/cannot be pulled/);
  });

  it("refuses when the 18 image is missing and cannot be pulled, before stopping anything", () => {
    const r = run({ image: false });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/not local and cannot be pulled/);
    expect(r.out).toContain("deploy/README.md");
    noChange(r.calls);
  });

  it("refuses an existing output directory before any change", () => {
    const dir = mkdtempSync(join(tmp, "out-"));
    const r = run({ args: ["--out", dir] });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/exists already/);
    noChange(r.calls);
  });

  it("prints no password", () => {
    const r = run({ version: "25.0.5", passwords: "hunter2-very-secret" });
    expect(r.out).not.toContain("hunter2-very-secret");
    const r2 = run({ image: false, passwords: "hunter2-very-secret" });
    expect(r2.out).not.toContain("hunter2-very-secret");
  });
});

describe("check-store.sh in a container (local images only)", () => {
  const image = read("deploy/compose.yaml").match(IMG)![0];
  const have = spawnSync("docker", ["image", "inspect", image], { stdio: "ignore" }).status === 0;
  const vol = `tester-pg19-${process.pid}`;
  const docker = (...a: string[]) => spawnSync("docker", a, { encoding: "utf8" });
  afterAll(() => {
    if (have) docker("volume", "rm", "-f", vol);
  });

  it.skipIf(!have)("refuses an 18 data dir: exit 1, names 18 and the README section, writes nothing", () => {
    const mount = ["-v", `${vol}:/var/lib/postgresql`];
    const sh = (cmd: string) => docker("run", "--rm", "--pull", "never", "--network", "none", ...mount, "--entrypoint", "sh", image, "-c", cmd);
    expect(sh("mkdir -p /var/lib/postgresql/18/docker && echo 18 > /var/lib/postgresql/18/docker/PG_VERSION").status).toBe(0);
    const r = docker("run", "--rm", "--pull", "never", "--network", "none", ...mount, "-v", `${join(root, "deploy/postgres-start")}:/paneloom:ro`, "--entrypoint", "/paneloom/check-store.sh", image, "postgres");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("18");
    expect(r.stderr).toContain("Nothing was changed");
    expect(r.stderr).toContain("deploy/README.md");
    expect(r.stderr).toContain("Upgrading the store from PostgreSQL 18 to 19");
    expect(r.stderr).toContain("scripts/upgrade-store.sh");
    expect(sh("ls /var/lib/postgresql").stdout.trim()).toBe("18");
    expect(sh("ls -A /var/lib/postgresql/18/docker").stdout.trim()).toBe("PG_VERSION");
  }, 60_000);
});
