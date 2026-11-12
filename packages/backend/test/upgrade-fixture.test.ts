import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DASHBOARD_VERSION } from "@paneloom/catalog";
import { describe, expect, it } from "vitest";

const dir = resolve(import.meta.dirname, "fixtures/upgrade");
const migrationsDir = resolve(import.meta.dirname, "../migrations");

/**
 * Every change of shape needs a fixture of the store before it. For the newest migration N a fixture must end at N - 1 or later;
 * for the dashboard version V a fixture must hold dashboards at V - 1 or later. Returns the problems, empty when all is well.
 */
export function missingFixture(fixtures: string[], migrations: string[], dashboardVersion: number): string[] {
  const gens = fixtures.flatMap((f) => {
    const m = /^store-(\d{4})-v(\d+)\.sql$/.exec(f);
    return m ? [{ migration: Number(m[1]), dashboard: Number(m[2]) }] : [];
  });
  const newest = Math.max(...migrations.map((f) => Number(/^(\d{4})_/.exec(f)?.[1] ?? 0)));
  const problems: string[] = [];
  if (!gens.some((g) => g.migration >= newest - 1))
    problems.push(`a fixture of the store before ${String(newest).padStart(4, "0")} is needed (newest fixture ends at ${String(Math.max(0, ...gens.map((g) => g.migration))).padStart(4, "0")})`);
  if (!gens.some((g) => g.dashboard >= dashboardVersion - 1))
    problems.push(`a fixture with dashboards at version ${dashboardVersion - 1} is needed (newest fixture holds version ${Math.max(0, ...gens.map((g) => g.dashboard))})`);
  return problems;
}

describe("upgrade fixture generations", () => {
  const sqlFiles = readdirSync(dir).filter((f) => f.endsWith(".sql"));
  const migrationFiles = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql"));

  it("has a generation for the newest migration and the dashboard version", () => {
    expect(missingFixture(sqlFiles, migrationFiles, DASHBOARD_VERSION)).toEqual([]);
  });

  it("fails and says what is needed when a migration is added without a fixture", () => {
    const problems = missingFixture(["store-0004-v1.sql"], ["0001_baseline.sql", "0004_access.sql", "0005_x.sql", "0006_y.sql"], DASHBOARD_VERSION);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("fixture of the store before 0006 is needed");
  });

  it("fails when the dashboard version moves on without a fixture", () => {
    const problems = missingFixture(["store-0004-v1.sql"], ["0001_baseline.sql", "0004_access.sql", "0005_x.sql"], DASHBOARD_VERSION + 1);
    expect(problems).toEqual([expect.stringContaining(`dashboards at version ${DASHBOARD_VERSION}`)]);
  });

  it("describes each fixture with its commit and commands in the README", () => {
    const readme = readFileSync(join(dir, "README.md"), "utf8");
    for (const f of sqlFiles) expect(readme, f).toContain(f);
    expect(readme).toMatch(/\b[0-9a-f]{40}\b/);
    expect(readme).toContain("Make it again");
    expect(existsSync(join(dir, "make-fixture.mjs"))).toBe(true);
  });

  it("holds test values only", () => {
    for (const f of sqlFiles) {
      const sql = readFileSync(join(dir, f), "utf8");
      expect(sql, f).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(AKIA|ASIA)[0-9A-Z]{16}\b/);
      expect(sql, f).not.toMatch(/postgres(ql)?:\/\/[^\s']*:[^\s']*@/);
    }
  });

  it("CONTRIBUTING states the rule", () => {
    const md = readFileSync(resolve(import.meta.dirname, "../../../CONTRIBUTING.md"), "utf8");
    expect(md).toMatch(/new fixture generation/);
    expect(md).toContain("packages/backend/test/fixtures/upgrade");
  });
});
