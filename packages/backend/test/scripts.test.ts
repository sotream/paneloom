import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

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
