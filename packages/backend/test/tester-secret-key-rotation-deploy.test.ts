import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
// No import from the support file: it loads the database harness, and this unit file must run without TEST_DATABASE_URL.
const hexKey = (): string => randomBytes(32).toString("hex");

/*
 * Black-box tests of the change secret-key-rotation, delta spec deploy-examples ("The previous key is optional in every example")
 * and the documentation named by the secrets and runtime-configuration specs, task 2.6.
 * it.fails until secret-key-rotation is merged: the optional reference and the text. Plain it: `config -q` passes today, and no
 * example may hold a key value or list the previous key by default (ECS).
 * kubeconform is not run here (it is not installed in every environment); the shape is read from the text.
 */

const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const hasDocker = spawnSync("docker", ["compose", "version"]).status === 0;
const REQUIRED: Record<string, string> = {
  PANELOOM_AUTH_TOKEN: "a".repeat(8) + "1".repeat(56), PANELOOM_SECRET_KEY: hexKey(),
  PANELOOM_DB_PASSWORD: "dbpass0123456789abcdef", PANELOOM_SANDBOX_WRITER_PASSWORD: "wpass0123456789abcdef", PANELOOM_SANDBOX_READER_PASSWORD: "rpass0123456789abcdef",
};
const compose = (args: string[], extra: Record<string, string> = {}) =>
  spawnSync("docker", ["compose", "-f", "deploy/compose.yaml", "config", ...args], { cwd: root, env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...REQUIRED, ...extra }, encoding: "utf8" });

describe("Compose", () => {
  it("config -q exits 0 without PANELOOM_SECRET_KEY_PREVIOUS", (ctx) => {
    if (!hasDocker) return ctx.skip();
    const r = compose(["-q"]);
    expect(r.status, r.stderr).toBe(0);
  });
  it("config -q exits 0 with PANELOOM_SECRET_KEY_PREVIOUS set", (ctx) => {
    if (!hasDocker) return ctx.skip();
    const r = compose(["-q"], { PANELOOM_SECRET_KEY_PREVIOUS: hexKey() });
    expect(r.status, r.stderr).toBe(0);
  });
  it("passes SECRET_KEY_PREVIOUS: ${PANELOOM_SECRET_KEY_PREVIOUS:-} (empty means unset, no default value)", () => {
    expect(read("deploy/compose.yaml")).toContain("SECRET_KEY_PREVIOUS: ${PANELOOM_SECRET_KEY_PREVIOUS:-}");
  });
  it("the resolved environment carries SECRET_KEY_PREVIOUS empty when unset and the given value when set", (ctx) => {
    if (!hasDocker) return ctx.skip();
    const prev = hexKey();
    const env = (r: ReturnType<typeof compose>): Record<string, Record<string, string>> => {
      expect(r.status, r.stderr).toBe(0);
      const services = (JSON.parse(r.stdout) as { services: Record<string, { environment?: Record<string, string> }> }).services;
      return Object.fromEntries(Object.entries(services).filter(([, s]) => s.environment && "SECRET_KEY" in s.environment).map(([n, s]) => [n, s.environment!]));
    };
    const unset = env(compose(["--format", "json"]));
    expect(Object.keys(unset).length).toBeGreaterThan(0);
    for (const e of Object.values(unset)) expect(e.SECRET_KEY_PREVIOUS ?? "").toBe("");
    const set = env(compose(["--format", "json"], { PANELOOM_SECRET_KEY_PREVIOUS: prev }));
    for (const e of Object.values(set)) expect(e.SECRET_KEY_PREVIOUS).toBe(prev);
  });
});

describe("Kubernetes and ECS", () => {
  it("the Deployment has SECRET_KEY_PREVIOUS as a secretKeyRef on secret-key-previous with optional: true", () => {
    const text = read("deploy/k8s/deployment.yaml");
    const at = text.indexOf("- name: SECRET_KEY_PREVIOUS");
    expect(at).toBeGreaterThan(-1);
    const block = text.slice(at).split(/\n\s*- name: /)[0]!;
    expect(block).toMatch(/secretKeyRef:/);
    expect(block).toMatch(/key: secret-key-previous\b/);
    expect(block).toMatch(/optional: true/);
  });
  it("the ECS task definitions do not list the previous key by default", () => {
    for (const f of ["task-definition.json", "migrate-task-definition.json"]) expect(read(`deploy/ecs/${f}`), f).not.toContain("SECRET_KEY_PREVIOUS");
  });
  it("no example holds a value for the previous key", () => {
    for (const f of ["deploy/compose.yaml", "deploy/k8s/deployment.yaml", "deploy/k8s/secret.example.yaml", "deploy/k8s/kustomization.yaml", "deploy/ecs/task-definition.json", "deploy/ecs/service.json"]) {
      if (!existsSync(join(root, f))) continue;
      expect(read(f), f).not.toMatch(/(SECRET_KEY_PREVIOUS|secret-key-previous)\W+[0-9a-fA-F]{32,}/);
    }
  });
});

describe("the documentation", () => {
  it("docs/configuration.md lists SECRET_KEY_PREVIOUS and its _FILE form", () => {
    const t = read("docs/configuration.md");
    expect(t).toContain("SECRET_KEY_PREVIOUS");
    expect(t).toContain("SECRET_KEY_PREVIOUS_FILE");
  });
  it("docs/operations.md gives the rotation order, the dry run, the three platforms and the sign-in-again sentence", () => {
    const t = read("docs/operations.md");
    expect(t).toContain("SECRET_KEY_PREVIOUS");
    expect(t).toContain("rekey --dry-run");
    for (const platform of [/docker compose[^\n]*rekey/i, /kubectl[^\n]*rekey/i, /(ecs execute-command|run-task|aws ecs)[^\n]*|rekey[^\n]*ecs/i]) expect(t).toMatch(platform);
    expect(t).toMatch(/sign in again/i);
    expect(t).not.toMatch(/no re-?encryption tool/i);
  });
  it("docs/deploy-guide.md says to add a secrets[] entry for the previous key during a rotation", () => {
    const t = read("docs/deploy-guide.md");
    expect(t).toContain("SECRET_KEY_PREVIOUS");
    expect(t).toContain("secrets[]");
  });
});
