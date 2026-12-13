// Black-box check of the eval-gate record step (split-eval-reports): the step's script is cut out of ci.yaml and run in a fixture git repository.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const wf = readFileSync(new URL("../../../.github/workflows/ci.yaml", import.meta.url), "utf8");
const gate = wf.slice(wf.search(/^ {2}eval-gate:/m)).split(/^ {2}[a-z0-9-]+:/m)[1]!;
const stepScript = (name: string) => {
  const lines = gate.split("\n");
  const i = lines.findIndex((l) => l.includes(`- name: ${name}`));
  expect(i).toBeGreaterThan(-1);
  const j = lines.findIndex((l, k) => k > i && /^ {6}- /.test(l));
  const body = lines.slice(i + 1, j < 0 ? undefined : j);
  const start = body.findIndex((l) => /^ {8}run: \|/.test(l));
  return body
    .slice(start + 1)
    .map((l) => l.replace(/^ {10}/, ""))
    .join("\n");
};

const git = (cwd: string, ...a: string[]) =>
  execFileSync(
    "git",
    ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...a],
    { cwd, encoding: "utf8" },
  ).trim();
const write = (root: string, rel: string, body: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), body);
};
/** a repo whose base commit holds docs/eval-runs/old/h; `pr` writes the pull request's files; returns the step result */
const gateStep = (pr: (w: (rel: string, body?: string) => void) => void) => {
  const root = mkdtempSync(join(tmpdir(), "tester-gate-"));
  git(root, "init", "-q");
  write(root, "docs/eval-runs/old/h/report.json", "{}");
  write(root, "docs/eval-runs/old/s/report.json", "{}");
  git(root, "add", "-A");
  git(root, "commit", "-qm", "base");
  const base = git(root, "rev-parse", "HEAD");
  pr((rel, body = "{}") => write(root, rel, body));
  git(root, "add", "-A");
  git(root, "commit", "-qm", "pr");
  const slugFile = join(root, "slug.out");
  const script = stepScript("The pull request adds a run record").replaceAll("/tmp/slug", slugFile);
  const r = spawnSync("bash", ["-e", "-c", script], {
    cwd: root,
    env: { ...process.env, BASE_SHA: base },
    encoding: "utf8",
    timeout: 30000,
  });
  return {
    code: r.status,
    all: r.stdout + r.stderr,
    slug: existsSync(slugFile) ? readFileSync(slugFile, "utf8").trim() : null,
  };
};
const rj = (o: unknown) => JSON.stringify(o);
const OLD = ["docs/eval-runs/old/h", "docs/eval-runs/old/s"];

describe("eval-gate: the record step", () => {
  it("a split record whose before is merged and whose after is the pull request's own passes", () => {
    const r = gateStep((w) => {
      w("docs/eval-runs/new/full-h-s/report.json");
      w("docs/eval-runs/new/full-s-s/report.json");
      w("docs/eval-runs/new/again/report.json");
      w(
        "docs/eval-runs/new/record.json",
        rj({
          before: OLD,
          after: ["docs/eval-runs/new/full-h-s", "docs/eval-runs/new/full-s-s"],
          rerun: ["docs/eval-runs/new/again"],
        }),
      );
    });
    expect(r.code, r.all).toBe(0);
    expect(r.slug).toBe("new");
  });
  it("a before made in the pull request fails", () => {
    const r = gateStep((w) => {
      w("docs/eval-runs/new/before-h/report.json");
      w("docs/eval-runs/new/after-h/report.json");
      w(
        "docs/eval-runs/new/record.json",
        rj({ before: ["docs/eval-runs/new/before-h"], after: ["docs/eval-runs/new/after-h"] }),
      );
    });
    expect(r.code, r.all).not.toBe(0);
  });
  it("a before that does not exist anywhere fails", () => {
    const r = gateStep((w) => {
      w("docs/eval-runs/new/h/report.json");
      w(
        "docs/eval-runs/new/record.json",
        rj({ before: ["docs/eval-runs/old/none"], after: ["docs/eval-runs/new/h"] }),
      );
    });
    expect(r.code, r.all).not.toBe(0);
  });
  it("an after outside the record's own directory fails, even when the pull request adds it", () => {
    const r = gateStep((w) => {
      w("docs/eval-runs/other/h/report.json");
      w("docs/eval-runs/new/record.json", rj({ before: OLD, after: ["docs/eval-runs/other/h"] }));
    });
    expect(r.code, r.all).not.toBe(0);
  });
  it("an after that already exists on the base (not added by the pull request) fails", () => {
    const r = gateStep((w) => {
      w("docs/eval-runs/new/record.json", rj({ before: OLD, after: ["docs/eval-runs/old/h"] }));
    });
    expect(r.code, r.all).not.toBe(0);
  });
  it("a rerun outside the record's directory fails", () => {
    const r = gateStep((w) => {
      w("docs/eval-runs/new/h/report.json");
      w("docs/eval-runs/other/again/report.json");
      w(
        "docs/eval-runs/new/record.json",
        rj({ before: OLD, after: ["docs/eval-runs/new/h"], rerun: ["docs/eval-runs/other/again"] }),
      );
    });
    expect(r.code, r.all).not.toBe(0);
  });
  it("a path with .. fails (before, after)", () => {
    for (const rec of [
      { before: ["docs/eval-runs/new/../old/h"], after: ["docs/eval-runs/new/h"] },
      { before: OLD, after: ["docs/eval-runs/new/../new/h"] },
      { before: OLD, after: ["docs/eval-runs/new/h/.."] },
    ]) {
      const r = gateStep((w) => {
        w("docs/eval-runs/new/h/report.json");
        w("docs/eval-runs/new/record.json", rj(rec));
      });
      expect(r.code, rj(rec) + r.all).not.toBe(0);
    }
  });
  it("paths outside docs/eval-runs/ or with shell characters fail", () => {
    for (const bad of [
      "packages/x/h",
      "/etc",
      "docs/eval-runs/new/h; touch pwned",
      "docs/eval-runs/new/$(id)",
      "docs/eval-runs",
    ]) {
      const r = gateStep((w) => {
        w("docs/eval-runs/new/h/report.json");
        w("docs/eval-runs/new/record.json", rj({ before: OLD, after: [bad] }));
      });
      expect(r.code, bad + r.all).not.toBe(0);
    }
  });
  it("a pull request that adds nothing under docs/eval-runs/ fails", () => {
    expect(gateStep((w) => w("README.md", "x")).code).not.toBe(0);
  });
  it("the older layout (before/report.json and after/report.json) still passes; one half alone fails", () => {
    const ok = gateStep((w) => {
      w("docs/eval-runs/leg/before/report.json");
      w("docs/eval-runs/leg/after/report.json");
    });
    expect(ok.code, ok.all).toBe(0);
    expect(ok.slug).toBe("leg");
    expect(gateStep((w) => w("docs/eval-runs/leg/after/report.json")).code).not.toBe(0);
    expect(gateStep((w) => w("docs/eval-runs/leg/before/report.json")).code).not.toBe(0);
  });
  it("the compare step uses --record for a record.json and the older form otherwise", () => {
    const s = stepScript("No blocking drop");
    expect(s).toMatch(
      /compare --record "docs\/eval-runs\/\$slug" --min-repeat 5 --require-gain --current/,
    );
    expect(s).toMatch(
      /compare "docs\/eval-runs\/\$slug\/before" "docs\/eval-runs\/\$slug\/after" --min-repeat 5 --require-gain --current/,
    );
    expect(s).toContain("--rerun");
  });
});
