import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

// every test here spawns bash, node or git; under a parallel full run that can take longer than the 5 s default (check-image.sh timed out so), alone it is far below
vi.setConfig({ testTimeout: 20_000 });

const root = resolve(import.meta.dirname, "../../..");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Files = { td: Any; mt: Any; svc: Any };
const NAMES = { td: "task-definition.json", mt: "migrate-task-definition.json", svc: "service.json" } as const;
const scratch: string[] = [];
afterAll(() => scratch.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Runs scripts/check-ecs.sh on a scratch copy of deploy/ecs changed by `mutate`. Needs jq. */
function checkEcs(mutate: (f: Files) => void) {
  const dir = mkdtempSync(join(tmpdir(), "ecs-"));
  scratch.push(dir);
  cpSync(join(root, "deploy/ecs"), join(dir, "ecs"), { recursive: true });
  const f = Object.fromEntries(Object.entries(NAMES).map(([k, n]) => [k, JSON.parse(readFileSync(join(dir, "ecs", n), "utf8"))])) as Files;
  mutate(f);
  for (const [k, n] of Object.entries(NAMES)) writeFileSync(join(dir, "ecs", n), JSON.stringify(f[k as keyof Files], null, 2));
  return spawnSync("bash", [join(root, "scripts/check-ecs.sh"), join(dir, "ecs")], { encoding: "utf8", timeout: 60_000 });
}

describe("scripts/check-ecs.sh", () => {
  it("passes on the committed files", () => {
    const r = checkEcs(() => {});
    expect({ status: r.status, err: r.stderr }).toEqual({ status: 0, err: "" });
  });

  const c = (f: Files) => f.td.containerDefinitions[0];
  const m = (f: Files) => f.mt.containerDefinitions[0];
  const mutations: [string, (f: Files) => void][] = [
    ["readonlyRootFilesystem is false", (f) => (c(f).readonlyRootFilesystem = false)],
    ["user is root", (f) => (c(f).user = "0")],
    ["initProcessEnabled is false", (f) => (c(f).linuxParameters.initProcessEnabled = false)],
    ["capabilities.drop is empty", (f) => (c(f).linuxParameters.capabilities.drop = [])],
    ["stopTimeout is below SHUTDOWN_TIMEOUT", (f) => (c(f).stopTimeout = 1)],
    ["stopTimeout is above 120", (f) => (c(f).stopTimeout = 200)],
    ["the health check is CMD-SHELL", (f) => (c(f).healthCheck.command = ["CMD-SHELL", "curl -f localhost:8080/livez"])],
    ["the DATABASE_URL secret is missing", (f) => (c(f).secrets = [])],
    ["the DATABASE_URL secret is not a Secrets Manager ARN", (f) => (c(f).secrets = [{ name: "DATABASE_URL", valueFrom: "plain" }])],
    ["there is no port mapping for 8080", (f) => (c(f).portMappings = [])],
    ["the container is not essential", (f) => (c(f).essential = false)],
    ["the task is not Fargate", (f) => (f.td.requiresCompatibilities = ["EC2"])],
    ["the migration command is serve", (f) => (m(f).command = ["serve"])],
    ["the migration task has a port mapping", (f) => (m(f).portMappings = [{ containerPort: 8080 }])],
    ["the migration task has a health check", (f) => (m(f).healthCheck = { command: ["CMD", "true"] })],
    ["the migration image differs", (f) => (m(f).image = "ghcr.io/sotream/paneloom@sha256:" + "1".repeat(64))],
    ["the circuit breaker is disabled", (f) => (f.svc.deploymentConfiguration.deploymentCircuitBreaker.enable = false)],
    ["the circuit breaker does not roll back", (f) => (f.svc.deploymentConfiguration.deploymentCircuitBreaker.rollback = false)],
    ["minimumHealthyPercent is 50", (f) => (f.svc.deploymentConfiguration.minimumHealthyPercent = 50)],
    ["maximumPercent is 150", (f) => (f.svc.deploymentConfiguration.maximumPercent = 150)],
    ["healthCheckGracePeriodSeconds is 10", (f) => (f.svc.healthCheckGracePeriodSeconds = 10)],
  ];
  it.each(mutations)("exits non-zero when %s", (_name, mutate) => {
    const r = checkEcs(mutate);
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toMatch(/^ECS check failed: /);
  });
});

describe("pnpm test:integration", () => {
  it("fails naming TEST_DATABASE_URL when it is missing, and starts nothing", () => {
    const { TEST_DATABASE_URL: _unset, ...env } = process.env;
    void _unset;
    const r = spawnSync("node", [join(root, "scripts/integration.mjs")], { encoding: "utf8", env, timeout: 60_000 });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("TEST_DATABASE_URL");
    expect(r.stdout).toBe("");
  });
});

describe("scripts/check-sbom.sh", () => {
  const run = (content: string | null) => {
    const dir = mkdtempSync(join(tmpdir(), "sbom-"));
    scratch.push(dir);
    const file = join(dir, "sbom.json");
    if (content !== null) writeFileSync(file, content);
    return spawnSync("bash", [join(root, "scripts/check-sbom.sh"), file], { encoding: "utf8", timeout: 60_000 });
  };
  const doc = (over: Record<string, unknown> = {}) => JSON.stringify({ SPDXID: "SPDXRef-DOCUMENT", spdxVersion: "SPDX-2.3", packages: [{ name: "a" }], ...over });

  it("accepts a document with packages", () => {
    const r = run(doc());
    expect({ status: r.status, out: r.stdout.trim() }).toEqual({ status: 0, out: "ok  SPDX-2.3, 1 packages" });
  });
  const bad: [string, string | null, RegExp][] = [
    ["a missing file", null, /missing or empty/],
    ["an empty file", "", /missing or empty/],
    ["invalid JSON", "{", /not valid JSON/],
    ["no document id", doc({ SPDXID: "x" }), /SPDXID/],
    ["no version", doc({ spdxVersion: "2.3" }), /spdxVersion/],
    ["no packages", doc({ packages: [] }), /no packages/],
  ];
  for (const [name, content, msg] of bad) {
    it(`fails on ${name}`, () => {
      const r = run(content);
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(msg);
    });
  }
});

describe("scripts/check-image.sh labels", () => {
  // A stub `docker` that answers `image inspect` from a fixture and fails every other command, so the run stops after
  // the label checks (which print "ok  labels") without a daemon.
  const labels = (over: Record<string, string> = {}) => ({
    "org.opencontainers.image.version": "0.0.0-dev",
    "org.opencontainers.image.revision": "unknown",
    "org.opencontainers.image.created": "1970-01-01T00:00:00Z",
    "org.opencontainers.image.title": "Paneloom",
    "org.opencontainers.image.source": "https://github.com/sotream/paneloom",
    "org.opencontainers.image.licenses": "NOASSERTION",
    "org.opencontainers.image.description": "d",
    "org.opencontainers.image.base.name": "gcr.io/distroless/nodejs26-debian13:nonroot",
    ...over,
  });
  const run = (lab: Record<string, string>, env: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), "chkimg-"));
    scratch.push(dir);
    mkdirSync(join(dir, "bin"));
    const answers: Record<string, unknown> = {
      ".Config.User": "65532:65532",
      ".Config.WorkingDir": "/app",
      ".Config.ExposedPorts": { "8080/tcp": {} },
      ".Config.Entrypoint": ["/nodejs/bin/node", "/app/dist/cli.js"],
      ".Config.Cmd": ["serve"],
      ".Config.StopSignal": "SIGTERM",
      ".Config.Healthcheck.Test": ["CMD", "/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"],
      ".Config.Labels": lab,
    };
    writeFileSync(join(dir, "answers.json"), JSON.stringify(answers));
    writeFileSync(
      join(dir, "bin/docker"),
      `#!/usr/bin/env bash\n[ "$1 $2" = "image inspect" ] && [ "$4" = "--format" ] || exit 1\n` +
        `case "$5" in "{{.Size}}") echo 1000; exit 0;; esac\nf="\${5#\\{\\{json }"; f="\${f%\\}\\}}"\njq -c --arg k "$f" '.[$k]' "${join(dir, "answers.json")}"\n`,
    );
    chmodSync(join(dir, "bin/docker"), 0o755);
    return spawnSync("bash", [join(root, "scripts/check-image.sh"), "img:test"], {
      encoding: "utf8",
      timeout: 60_000,
      env: { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}`, EXPECT_VERSION: "", EXPECT_REVISION: "", EXPECT_CREATED: "", ...env },
    });
  };
  const release = { EXPECT_VERSION: "1.2.3", EXPECT_REVISION: "a".repeat(40), EXPECT_CREATED: "2026-01-02T03:04:05+00:00" };
  const relLabels = labels({
    "org.opencontainers.image.version": "1.2.3",
    "org.opencontainers.image.revision": "a".repeat(40),
    "org.opencontainers.image.created": "2026-01-02T03:04:05+00:00",
  });

  it("with no EXPECT_* it wants the defaults of a build without arguments", () => {
    expect(run(labels(), {}).stdout).toContain("ok  labels");
    const r = run(relLabels, {});
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("label version is not 0.0.0-dev");
  });
  // Five runs of the script, each about 30 processes (a stub docker, a bash and two jq per inspect), so 1.2 s idle and
  // 4 s on a loaded machine: the 5 s default is too tight for the count, hence the longer limit for this test only.
  it("with all three EXPECT_* it passes only for those labels", { timeout: 30_000 }, () => {
    expect(run(relLabels, release).stdout).toContain("ok  labels");
    for (const [v, name] of [["EXPECT_VERSION", "version"], ["EXPECT_REVISION", "revision"], ["EXPECT_CREATED", "created"]] as const) {
      const r = run(relLabels, { ...release, [v]: "other" });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`label ${name} is not other`);
    }
    expect(run(labels(), release).stderr).toContain("label version is not 1.2.3");
  });
  it("fails when only some of the EXPECT_* are set", () => {
    const r = run(relLabels, { EXPECT_VERSION: "1.2.3" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("all of EXPECT_VERSION, EXPECT_REVISION and EXPECT_CREATED");
  });
});

describe("scripts/release-preflight.sh", () => {
  const git = (cwd: string, ...a: string[]) => {
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...a], { cwd, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`git ${a.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const entry = (v: string, body = "- Added: a thing.") => `## [${v}] - 2026-02-03\n\n${body}\n\n`;
  const log = (unreleased: string, ...released: string[]) => `# Changelog\n\n## [Unreleased]\n\n${unreleased}${released.join("")}`;
  const WF = ".github/workflows/release.yaml";

  /** A throwaway repository: commits are made in order, each one writes the changelog; origin/main is the last commit on main. */
  function repo(steps: { changelog: string; tag?: string; branch?: string; workflow?: string }[], mainAt?: number) {
    const dir = mkdtempSync(join(tmpdir(), "preflight-"));
    scratch.push(dir);
    git(dir, "init", "-q", "-b", "main");
    const shas: string[] = [];
    steps.forEach((s, i) => {
      if (s.branch) git(dir, "checkout", "-q", "-B", s.branch);
      mkdirSync(join(dir, ".github/workflows"), { recursive: true });
      writeFileSync(join(dir, "CHANGELOG.md"), s.changelog);
      writeFileSync(join(dir, WF), s.workflow ?? `name: release\n# step ${i}\n`);
      git(dir, "add", "-A");
      git(dir, "commit", "-q", "-m", `c${i}`);
      shas.push(git(dir, "rev-parse", "HEAD"));
      if (s.tag) git(dir, "tag", s.tag);
      if (s.branch) git(dir, "checkout", "-q", "main");
    });
    git(dir, "update-ref", "refs/remotes/origin/main", shas[mainAt ?? shas.length - 1]!);
    return { dir, shas };
  }
  const run = (dir: string, tag: string, env: Record<string, string> = {}) => {
    const out = join(dir, "..", `out-${Math.random().toString(36).slice(2)}`);
    const r = spawnSync("bash", [join(root, "scripts/release-preflight.sh"), dir], {
      encoding: "utf8",
      timeout: 60_000,
      env: { ...process.env, TAG: tag, EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/main", OUTPUT_FILE: out, NOTES_FILE: join(dir, "..", `notes-${Math.random().toString(36).slice(2)}`), ...env },
    });
    let outputs: Record<string, string> = {};
    try {
      outputs = Object.fromEntries(readFileSync(out, "utf8").trim().split("\n").map((l) => l.split(/=(.*)/s).slice(0, 2) as [string, string]));
      rmSync(out);
    } catch {
      /* no outputs on a failure */
    }
    return { ...r, outputs, notes: env.NOTES_FILE };
  };
  const good = () => repo([{ changelog: log("", entry("1.2.3")), tag: "v1.2.3" }]);

  it("accepts a good tag and prints the outputs", () => {
    const { dir, shas } = good();
    const r = run(dir, "v1.2.3");
    expect(r.stderr).toBe("");
    expect(r.outputs).toMatchObject({ version: "1.2.3", minor: "1.2", prerelease: "false", latest: "true", latest_of_line: "true", sha: shas[0] });
    expect(r.outputs.created).toMatch(/^\d{4}-\d\d-\d\dT/);
  });
  it("on a push the commit of the push must be the tag's commit", () => {
    const { dir, shas } = good();
    expect(run(dir, "v1.2.3", { EVENT_NAME: "push", GITHUB_SHA: shas[0]!, GITHUB_REF: "refs/tags/v1.2.3" }).status).toBe(0);
    expect(run(dir, "v1.2.3", { EVENT_NAME: "push", GITHUB_SHA: "b".repeat(40), GITHUB_REF: "refs/tags/v1.2.3" }).status).toBe(1);
  });
  it.each(["vfoo", "v1.2", "v01.2.3", "v1.2.3;id", "v1.2.3-", "1.2.3", "v1.2.3-rc..1"])("rejects the tag %s", (t) => {
    const r = run(good().dir, t);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("SemVer");
  });
  it("rejects a dispatch from another branch and a tag that does not exist", () => {
    const { dir } = good();
    expect(run(dir, "v1.2.3", { GITHUB_REF: "refs/heads/feature" }).stderr).toContain("refs/heads/main");
    expect(run(dir, "v1.2.4").stderr).toContain("does not exist");
  });
  it("rejects a tag that is not on main", () => {
    const { dir } = repo([{ changelog: log("", entry("1.0.0")) }, { changelog: log("", entry("1.2.3")), tag: "v1.2.3", branch: "side" }], 0);
    const r = run(dir, "v1.2.3");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("not on main");
  });
  it.each<[string, string, RegExp]>([
    ["no heading for the version", log("", entry("1.2.2")), /no '## \[1\.2\.3\]/],
    ["an empty body", log("", "## [1.2.3] - 2026-02-03\n\n\n"), /empty/],
    ["entries left under Unreleased", log("- Added: left behind.\n\n", entry("1.2.3")), /no '## \[1\.2\.3\]/],
    ["a heading without a date", log("", "## [1.2.3]\n\n- x\n"), /no '## \[1\.2\.3\]/],
    ["a section too long for a GitHub release", log("", entry("1.2.3", "- x\n".repeat(30_000))), /too long/],
    ["no Unreleased section", "# Changelog\n\n" + entry("1.2.3"), /no '## \[1\.2\.3\]/],
  ])("rejects a changelog with %s", (_n, changelog, msg) => {
    const r = run(repo([{ changelog, tag: "v1.2.3" }]).dir, "v1.2.3");
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(msg);
  });
  it("writes the section as the release notes", () => {
    const { dir } = repo([{ changelog: log("", entry("1.2.3", "- Added: one.\n\n### Sub\n\n- x"), entry("1.2.2", "- old")), tag: "v1.2.3" }]);
    const notes = join(dir, "..", "my-notes.md");
    expect(run(dir, "v1.2.3", { NOTES_FILE: notes }).status).toBe(0);
    expect(readFileSync(notes, "utf8")).toBe("\n- Added: one.\n\n### Sub\n\n- x\n");
  });
  it("a long history below the section does not matter, and a wrong heading above it is still named", () => {
    const history = `## Before 1.2.3\n\n${"- an older change\n".repeat(20_000)}`;
    const notes = join(tmpdir(), `long-notes-${process.pid}.md`);
    scratch.push(notes);
    const r = run(repo([{ changelog: log("", entry("1.2.3"), history), tag: "v1.2.3" }]).dir, "v1.2.3", { NOTES_FILE: notes });
    expect([r.status, r.stderr]).toEqual([0, ""]);
    expect(readFileSync(notes, "utf8")).toBe("\n- Added: a thing.\n");
    const wrong = run(repo([{ changelog: log("", entry("1.2.2"), history), tag: "v1.2.3" }]).dir, "v1.2.3");
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toMatch(/no '## \[1\.2\.3\]/);
  });
  it("a pre-release gets no X.Y and no latest", () => {
    const { dir } = repo([{ changelog: log("", entry("1.3.0-rc.1")), tag: "v1.3.0-rc.1" }]);
    expect(run(dir, "v1.3.0-rc.1").outputs).toMatchObject({ prerelease: "true", latest: "false", latest_of_line: "false", version: "1.3.0-rc.1", minor: "1.3" });
  });
  it("an older line gets its X.Y but not latest", () => {
    const { dir } = repo([
      { changelog: log("", entry("1.1.9")), tag: "v1.1.9" },
      { changelog: log("", entry("1.2.0")), tag: "v1.2.0" },
    ]);
    expect(run(dir, "v1.1.9").outputs).toMatchObject({ latest: "false", latest_of_line: "true" });
  });
  it("the next patch of the newest line gets both, and v1.2.10 is above v1.2.9", () => {
    const { dir } = repo([
      { changelog: log("", entry("1.2.0")), tag: "v1.2.0" },
      { changelog: log("", entry("1.2.9")), tag: "v1.2.9" },
      { changelog: log("", entry("1.2.10")), tag: "v1.2.10" },
    ]);
    expect(run(dir, "v1.2.10").outputs).toMatchObject({ latest: "true", latest_of_line: "true" });
    expect(run(dir, "v1.2.9").outputs).toMatchObject({ latest: "false", latest_of_line: "false" });
  });
  it("a lower patch of the same line is not the top of its line", () => {
    const { dir } = repo([
      { changelog: log("", entry("1.2.0")), tag: "v1.2.0" },
      { changelog: log("", entry("1.2.1")), tag: "v1.2.1" },
    ]);
    expect(run(dir, "v1.2.0").outputs).toMatchObject({ latest: "false", latest_of_line: "false" });
  });
  it("fails closed on a placeholder digest or commit sha left in the workflow", () => {
    for (const wf of [`image: x@sha256:${"0".repeat(64)}\n`, `uses: a/b@${"0".repeat(40)} # v0\n`]) {
      const r = run(repo([{ changelog: log("", entry("1.2.3")), tag: "v1.2.3", workflow: wf }]).dir, "v1.2.3");
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("placeholder");
    }
    expect(run(repo([{ changelog: log("", entry("1.2.3")), tag: "v1.2.3", workflow: `image: x@sha256:${"1".repeat(64)}\n` }]).dir, "v1.2.3").status).toBe(0);
  });
});
