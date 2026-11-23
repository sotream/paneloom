import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const packages = ["model", "evals"].map((p) => join(new URL("../../", import.meta.url).pathname, p, "test"));
const driver = ["p", "g"].join(""); // so that this file does not match its own rule

describe("test file naming", () => {
  it("every model or evals test file that uses pg, Docker or a PostgreSQL URL ends in .integration.test.ts (or .aw.test.ts: the AdventureWorks suite of test:aw)", () => {
    const uses = new RegExp(`from\\s+["']${driver}["']|require\\(\\s*["']${driver}["']\\s*\\)|\\bdocker\\s+run\\b|postgres(ql)?:\\/\\/`);
    const files = packages.flatMap((d) => readdirSync(d).filter((f) => /\.test\.[cm]?[tj]s$/.test(f)).map((f) => join(d, f)));
    expect(files.some((f) => f.endsWith("/evals/test/execute.integration.test.ts") || f.endsWith(".integration.test.ts"))).toBe(true);
    const bad = files.filter((f) => {
      const text = readFileSync(f, "utf8");
      return !f.endsWith(".integration.test.ts") && !f.endsWith(".aw.test.ts") && !/stub `?docker`?/i.test(text) && uses.test(text);
    });
    expect(bad).toEqual([]);
  });
});
