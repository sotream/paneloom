import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : n.endsWith(".ts") ? [join(d, n)] : []));

describe("the scheduler's dashboard loader", () => {
  it("is named only under src/jobs/ (grants.ts defines its brand)", () => {
    const root = join(__dirname, "..", "src");
    const named = files(root).filter((f) => /\b(jobLoaded|loadJobDashboard|findDashboardUnchecked)\b/.test(readFileSync(f, "utf8"))).map((f) => f.slice(root.length + 1));
    expect(named.filter((f) => !f.startsWith("jobs/") && f !== "api/grants.ts")).toEqual([]);
  });
});
