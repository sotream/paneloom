import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Black-box tests of security-before-public, deploy-examples "The Compose database passwords are required" and compose-quickstart
 * "The quick start generates the passwords once". Tests that fail on main are marked it.fails.
 */
const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const VARS = ["PANELOOM_DB_PASSWORD", "PANELOOM_SANDBOX_WRITER_PASSWORD", "PANELOOM_SANDBOX_READER_PASSWORD"];
const ALL: Record<string, string> = {
  PANELOOM_AUTH_TOKEN: "a".repeat(8) + "1".repeat(56), PANELOOM_SECRET_KEY: "b".repeat(8) + "2".repeat(56),
  PANELOOM_DB_PASSWORD: "dbpass0123456789abcdef", PANELOOM_SANDBOX_WRITER_PASSWORD: "wpass0123456789abcdef", PANELOOM_SANDBOX_READER_PASSWORD: "rpass0123456789abcdef",
};
const hasDocker = spawnSync("docker", ["compose", "version"]).status === 0;
const config = (omit?: string) => {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...ALL };
  if (omit) delete env[omit];
  return spawnSync("docker", ["compose", "-f", "deploy/compose.yaml", "config", "-q"], { cwd: root, env, encoding: "utf8" });
};

describe("deploy/compose.yaml", () => {
  it.fails("contains no dev-only default", () => {
    expect(read("deploy/compose.yaml")).not.toContain("dev-only");
  });

  it.fails("reads each password with ${VAR:?message} naming openssl rand -hex 16, in every place it is used", () => {
    const text = read("deploy/compose.yaml");
    for (const v of VARS) {
      expect(text, v).toMatch(new RegExp(`\\$\\{${v}:\\?[^}]*openssl rand -hex 16[^}]*\\}`));
      expect(text, `${v} without :?`).not.toMatch(new RegExp(`\\$\\{${v}(:-|-|\\})`));
    }
  });

  it.runIf(hasDocker)("passes `config -q` with all five variables set", () => {
    const r = config();
    expect(r.status, r.stderr).toBe(0);
  });

  for (const v of VARS)
    it.runIf(hasDocker).fails(`fails without ${v}, naming it`, () => {
      const r = config(v);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain(v);
    });
});

describe("the quick start line", () => {
  for (const f of ["README.md", "docs/install.md", "docs/deploy-guide.md", "deploy/README.md"])
    it.fails(`${f}: writes the token, the key and the three passwords once, only when deploy/.env does not exist`, () => {
      const line = read(f).split("\n").find((l) => l.includes("deploy/.env") && l.includes("printf"));
      expect(line, "quick start line").toBeDefined();
      expect(line).toMatch(/\[ -f deploy\/\.env \] \|\|/);
      for (const v of ["PANELOOM_AUTH_TOKEN", "PANELOOM_SECRET_KEY", ...VARS]) expect(line, v).toContain(v);
      expect(line).toContain("openssl rand -hex 16");
      expect(line).not.toMatch(/> ?> deploy\/\.env|>>/);
    });

  it.fails("deploy/README.md names the three variables and both ways for an older install (old values in deploy/.env, ALTER ROLE)", () => {
    const t = read("deploy/README.md");
    for (const v of VARS) expect(t, v).toContain(v);
    expect(t).toContain("ALTER ROLE");
    expect(t).toMatch(/older|existing|previous|old install|earlier/i);
  });
});
