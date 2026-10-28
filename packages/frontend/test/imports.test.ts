import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const src = resolve(import.meta.dirname, "../src");
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));

describe("catalog imports", () => {
  it("are types or layoutRules only", () => {
    for (const f of walk(src).filter((f) => /\.tsx?$/.test(f))) {
      for (const m of readFileSync(f, "utf8").matchAll(/import\s+(type\s+)?([^;]*?)\s+from\s+"@paneloom\/catalog"/g)) {
        if (m[1]) continue;
        expect(m[2]?.replace(/[{}\s]/g, ""), f).toBe("layoutRules");
      }
    }
  });
});
