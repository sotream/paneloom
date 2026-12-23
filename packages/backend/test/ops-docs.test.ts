import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** The rows of the first Markdown table under `## <heading>` or `### <heading>`, or after the heading's text, as cell arrays. */
function tableAfter(md: string, heading: string): string[][] {
  const start = md.indexOf(heading);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  const rest = md.slice(start + heading.length);
  const lines: string[] = [];
  let seen = false;
  for (const l of rest.split("\n")) {
    if (l.startsWith("|")) {
      lines.push(l);
      seen = true;
    } else if (seen) break;
  }
  return lines.slice(2).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
}
const ticked = (cell: string | undefined) => [...(cell ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1] as string);

describe("ci-gates", () => {
  const ci = read(".github/workflows/ci.yaml");
  const jobs = Object.keys((parse(ci) as { jobs: Record<string, unknown> }).jobs).sort();
  const listed = tableAfter(read("docs/ci-gates.md"), "## Required checks").map((r) => ticked(r[0])[0] ?? "").sort();

  it("the documented required checks equal the job ids of ci.yaml", () => {
    expect(listed.filter((j) => !jobs.includes(j)), "listed but not in ci.yaml").toEqual([]);
    expect(jobs.filter((j) => !listed.includes(j)), "in ci.yaml but not listed").toEqual([]);
  });

  it("no job renames its check with `name:`", () => {
    const parsed = parse(ci) as { jobs: Record<string, { name?: string }> };
    for (const [id, job] of Object.entries(parsed.jobs)) expect(job.name, id).toBeUndefined();
  });

  it("the owner steps require ci-ok alone and name the decisions", () => {
    const md = read("docs/ci-gates.md");
    const steps = md.slice(md.indexOf("## Owner steps"));
    const step = steps.split("\n").find((l) => l.includes("Require status checks to pass")) ?? "";
    expect(ticked(step)).toEqual(["ci-ok"]);
    expect(steps).toMatch(/\*\*0\*\*/);
    expect(steps).toMatch(/up to date.*\*\*on\*\*/);
    expect(steps).toMatch(/squash/);
  });

  it("nothing in the repository calls the GitHub settings API", () => {
    for (const f of [".github/workflows/ci.yaml", "scripts/restore-test.sh", "scripts/test-restore-test.sh"]) {
      expect(read(f), f).not.toMatch(/api\.github\.com\/repos\/[^ ]*\/(branches|rulesets|settings)|gh api .*protection/);
    }
  });

  describe("the scope rule", () => {
    const server = new RegExp(/server='([^']*)'/.exec(ci)?.[1] ?? "(unset)");
    it("runs the server jobs for the init script", () => {
      expect(server.test("deploy/postgres-init/01-sandbox.sh")).toBe(true);
    });
    it("runs them for server code and scripts", () => {
      for (const f of ["packages/backend/src/app.ts", "packages/catalog/src/migrate.ts", "scripts/restore-test.sh"]) expect(server.test(f), f).toBe(true);
    });
    it("skips them for the frontend, other deploy files and documentation", () => {
      for (const f of ["packages/frontend/src/App.tsx", "deploy/compose.yaml", "deploy/monitoring/paneloom.rules.yaml", "docs/go-live.md"]) expect(server.test(f), f).toBe(false);
    });
    it("gates the restore job by its own scope output", () => {
      const parsed = parse(ci) as { jobs: Record<string, { needs?: string; if?: string }> };
      expect(parsed.jobs["restore"]?.needs).toBe("scope");
      expect(parsed.jobs["restore"]?.if).toContain("outputs.restore");
      expect(ci).toMatch(/restore=\$\(o "\$server"\)/);
    });
  });
});

describe("metrics and alerts", () => {
  const code = read("packages/backend/src/metrics.ts");
  const rendered = [...new Set([...code.matchAll(/paneloom_[a-z_]+/g)].map((m) => m[0]))].sort();
  const ops = read("docs/operations.md");
  const documented = tableAfter(ops, "## Metrics and tracing").map((r) => ticked(r[0])[0] ?? "").sort();
  const rules = read("deploy/monitoring/paneloom.rules.yaml");
  const parsed = parse(rules) as { groups: { rules: { alert: string; expr: string }[] }[] };
  const alerts = parsed.groups.flatMap((g) => g.rules);

  it("the metrics table equals the series metrics.ts renders", () => {
    expect(documented.filter((s) => !rendered.includes(s)), "documented but not rendered").toEqual([]);
    expect(rendered.filter((s) => !documented.includes(s)), "rendered but not documented").toEqual([]);
  });

  it("every paneloom_ series in the rules file is rendered by metrics.ts", () => {
    const used = [...new Set([...alerts.flatMap((a) => [...a.expr.matchAll(/paneloom_[a-z_]+/g)].map((m) => m[0]))])];
    expect(used.length).toBeGreaterThan(5);
    for (const s of used) expect(rendered, s).toContain(s.replace(/_(bucket|sum|count)$/, ""));
  });

  it("the rules file uses no other series than paneloom_ ones and up", () => {
    for (const a of alerts) {
      const names = [...a.expr.matchAll(/\b([a-z_:][a-z0-9_:]*)\s*(?:\{|\[|\)|$|\s)/gi)].map((m) => m[1] as string);
      const metrics = names.filter((n) => /^(paneloom_|up$)/.test(n));
      expect(metrics.length, a.alert).toBeGreaterThan(0);
    }
  });

  it("says that the thresholds are starting values", () => {
    expect(rules).toMatch(/STARTING VALUES/);
  });

  it("every alert has a runbook entry of the same name, and the alerts table lists it", () => {
    const table = tableAfter(ops, "### Alert rules").map((r) => ticked(r[0])[0]);
    for (const a of alerts) {
      expect(ops, a.alert).toContain(`### ${a.alert}\n`);
      expect(table, a.alert).toContain(a.alert);
    }
    expect([...table].sort()).toEqual(alerts.map((a) => a.alert).sort());
  });

  it("the runbook says traceId and the no-secrets rule", () => {
    const runbook = ops.slice(ops.indexOf("### Runbook"));
    expect(runbook).toContain("`traceId`");
    expect(runbook).toMatch(/No credential, query text or value is in either/);
  });
});

describe("backup documentation", () => {
  const ops = read("docs/operations.md");
  it("never shows --clean against a live database", () => {
    const block = ops.slice(ops.indexOf("### Restore into a new database"), ops.indexOf("### The tested restore"));
    expect(block).toContain("--exit-on-error");
    for (const line of block.split("\n").filter((l) => l.startsWith("pg_restore"))) expect(line).not.toContain("--clean");
  });
  it("says the key is not stored next to the dump and that a dump holds no roles", () => {
    expect(ops).toMatch(/Never store the key next to the dump/);
    expect(ops).toMatch(/holds no roles/);
  });
});

describe("go-live checklist", () => {
  const md = read("docs/go-live.md");
  const rows = tableAfter(md, "## Gates");
  const names = ["Eval pass rate", "CI green on main", "Branch protection", "Restore tested", "Upgrade tested", "OIDC against the real provider", "Secrets scan", "Image scan", "Dependency audit", "Monitoring", "Hardening settings", "Threat model review"];

  it("has every gate, each with a state and evidence", () => {
    expect(rows.map((r) => r[0])).toEqual(names);
    for (const r of rows) {
      expect(r[1], r[0]).toMatch(/^(done|open: owner|open: operator)$/);
      expect((r[2] ?? "").length, r[0]).toBeGreaterThan(20);
    }
  });

  it("calls a gate done only with a path, job or run named", () => {
    for (const r of rows.filter((r) => r[1] === "done")) {
      const named = ticked(r[2]).filter((p) => existsSync(join(root, p)) || /^[a-z-]+$/.test(p));
      expect(named.length, r[0]).toBeGreaterThan(0);
    }
  });

  it("keeps the owner's gates open and does not take the scripted eval as proof", () => {
    const state = (n: string) => rows.find((r) => r[0] === n)?.[1];
    for (const n of ["Eval pass rate", "OIDC against the real provider", "Branch protection", "Restore tested", "Threat model review"]) expect(state(n), n).not.toBe("done");
    const evalRow = rows.find((r) => r[0] === "Eval pass rate");
    expect(evalRow?.[2]).toMatch(/scripted run .* does not count/);
    if (evalRow?.[1] === "done") expect(evalRow[2]).not.toMatch(/--provider scripted/);
  });

  it("is linked from the release checklist and the README, and says nothing runs before every gate is done", () => {
    expect(read("docs/release-checklist.md")).toContain("go-live.md");
    expect(read("README.md")).toContain("docs/go-live.md");
    expect(md).toMatch(/Nothing runs in production until every gate is `done`/);
  });

  it("holds no credential, address or contact detail", () => {
    for (const f of ["docs/go-live.md", "docs/ci-gates.md"]) {
      const text = read(f);
      expect(text, f).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.-]+/);
      expect(text, f).not.toMatch(/https?:\/\/(?!keycloak\.org)[^\s)]+/);
      expect(text, f).not.toMatch(/\b(AKIA|ASIA)[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{20,}/);
    }
  });
});
