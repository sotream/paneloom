import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { beginSwitch, motionActive, motionTokens, whenMotionDone } from "../src/screens/start-motion.js";

// openspec start-screen-motion: without Web Animations (jsdom) or a readable token nothing moves and nothing is held back
describe("start-screen motion, no browser support", () => {
  it("reads no tokens and plans no switch, so the page switches at once and the gate is open", async () => {
    expect(motionTokens()).toBeUndefined();
    expect(beginSwitch("Revenue per month", false)).toBeUndefined();
    expect(motionActive()).toBe(false);
    await expect(whenMotionDone()).resolves.toBeUndefined();
  });

  it("the module reads the tokens and holds no curve of its own", () => {
    const src = readFileSync(join(import.meta.dirname, "../src/screens/start-motion.ts"), "utf8");
    // the curves come from the stylesheet; the only `cubic-bezier(` in the module is the pattern that parses one
    expect(src.match(/cubic-bezier\(/g)).toHaveLength(1);
    for (const name of ["duration-transition", "duration-base", "duration-fast", "duration-reveal", "stagger", "ease-emphasized", "ease-exit", "ease-reveal"]) expect(src).toContain(`--motion-${name}`);
  });
});
