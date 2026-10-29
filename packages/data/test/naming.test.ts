import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = new URL(".", import.meta.url).pathname;
const driver = ["p", "g"].join(""); // so that this file does not match its own rule

describe("test file naming", () => {
  it("every test file that uses pg or starts Docker ends in .integration.test.ts", () => {
    const files = readdirSync(dir).filter((f) => /\.test\.[cm]?[tj]s$/.test(f));
    expect(files.some((f) => f.endsWith(".integration.test.ts"))).toBe(true);
    const uses = new RegExp(`from\\s+["']${driver}["']|require\\(\\s*["']${driver}["']\\s*\\)|\\bdocker\\s+run\\b`);
    const bad = files.filter((f) => {
      const text = readFileSync(join(dir, f), "utf8");
      return !f.endsWith(".integration.test.ts") && !/stub `?docker`?/.test(text) && uses.test(text);
    });
    expect(bad).toEqual([]);
  });
});
