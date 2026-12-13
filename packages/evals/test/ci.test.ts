import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const wf = readFileSync(new URL("../../../.github/workflows/ci.yaml", import.meta.url), "utf8");
const section = (name: string) => {
  const start = wf.search(new RegExp(`^ {2}${name}:`, "m"));
  const rest = wf.slice(start + 1);
  const next = rest.search(/^ {2}[a-z-]+:/m);
  return next < 0 ? rest : rest.slice(0, next);
};

describe("the workflow", () => {
  it("has the evals job and the scripted evaluation", () => {
    const jobs = [...wf.matchAll(/^ {2}([a-z]+):/gm)].map((m) => m[1]).filter((n) => !["push", "env"].includes(n!));
    for (const j of ["check", "integration", "audit", "image", "manifests", "data", "evals"]) expect(jobs).toContain(j);
    expect(section("evals")).toContain("pnpm --filter @paneloom/evals test:integration");
    expect(section("check")).toContain("node packages/evals/dist/cli.js run --provider scripted");
  });
  it("keeps the rules", () => {
    expect(section("evals")).not.toMatch(/continue-on-error|\|\| true|docker login|login-action|--push|push: true/);
    expect(wf).not.toMatch(/id-token|continue-on-error|\|\| true/);
    expect(wf).not.toMatch(/(?<![-\w])secrets\.(?!GITHUB_TOKEN)/);
  });
  it("has the eval gate, which calls compare, uses no secret and no model", () => {
    const gate = section("eval-gate");
    expect(gate).toContain("node packages/evals/dist/cli.js compare");
    expect(gate).toContain("--min-repeat 5 --require-gain --current");
    expect(gate).toMatch(/docs\/eval-runs\//);
    // split records: the gate reads record.json, checks the before paths on the base commit and the own paths of the pull request
    expect(gate).toContain("--record");
    expect(gate).toContain("record.json");
    expect(gate).toMatch(/git", \["cat-file", "-e", `\$\{base\}:/);
    expect(gate).toContain('"$BASE_SHA"');
    expect(gate).toContain("needs.scope.outputs.evalgate == 'true'");
    expect(gate).toContain("github.event_name == 'pull_request'");
    expect(gate).not.toMatch(/continue-on-error|\|\| true/);
    expect(gate).not.toMatch(/(?<![-\w])secrets\.(?!GITHUB_TOKEN)/);
    // no model call: no provider flag of a real model, no key variable, no remote opt-in
    expect(gate).not.toMatch(/--provider|OPENAI_COMPAT|OLLAMA|MODEL_ALLOW_REMOTE|API_KEY/);
    // the description is data: it is read from the environment, never interpolated into a script
    expect(gate).toContain("PR_BODY: ${{ github.event.pull_request.body }}");
    expect(gate.replace("PR_BODY: ${{ github.event.pull_request.body }}", "")).not.toContain("pull_request.body");
    expect(wf).toContain("evalgate: ${{ steps.scope.outputs.evalgate }}");
    expect(wf).toMatch(/packages\/model\/src\/\(prompt\|catalog-description\)/);
  });
  it("the pull request template carries the eval line", () => {
    const t = readFileSync(new URL("../../../.github/pull_request_template.md", import.meta.url), "utf8");
    expect(t).toMatch(/^- \[ \] Eval: /m);
    expect(t).toContain("docs/eval-runs/");
    expect(t).toContain("`pnpm check` passes");
  });
  it("the Dockerfile copies the new manifest", () => {
    expect(readFileSync(new URL("../../../Dockerfile", import.meta.url), "utf8")).toContain("COPY packages/model/package.json packages/model/package.json");
  });
});
