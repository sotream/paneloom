import { describe, expect, it } from "vitest";
import { beginSwitch, motionActive, motionTokens, progressAt, whenMotionDone } from "../src/screens/start-motion.js";

// openspec start-screen-motion: without Web Animations (jsdom) or a readable token nothing moves and nothing is held back
describe("start-screen motion, no browser support", () => {
  it("reads no tokens and plans no switch, so the page switches at once and the gate is open", async () => {
    expect(motionTokens()).toBeUndefined();
    expect(beginSwitch("Revenue per month", false)).toBeUndefined();
    expect(motionActive()).toBe(false);
    await expect(whenMotionDone()).resolves.toBeUndefined();
  });

  it("the tokens are read from the stylesheet (ms or s), and a missing one means no motion", () => {
    const root = document.documentElement;
    const values: Record<string, string> = {
      "--motion-duration-transition": "800ms",
      "--motion-duration-base": "0.2s",
      "--motion-duration-fast": "120ms",
      "--motion-duration-reveal": "620ms",
      "--motion-stagger": "60ms",
      "--motion-ease-emphasized": "cubic-bezier(0.22, 1, 0.36, 1)",
      "--motion-ease-exit": "ease-in",
      "--motion-ease-enter": "ease-out",
      "--motion-ease-reveal": "cubic-bezier(0.4, 0, 0.2, 1)",
    };
    const animate = root.animate;
    root.animate = (() => undefined) as unknown as typeof root.animate;
    try {
      for (const [k, v] of Object.entries(values)) root.style.setProperty(k, v);
      expect(motionTokens()).toMatchObject({ transition: 800, base: 200, fast: 120, reveal: 620, stagger: 60, emphasized: values["--motion-ease-emphasized"], revealEase: values["--motion-ease-reveal"] });
      root.style.removeProperty("--motion-stagger");
      expect(motionTokens()).toBeUndefined();
    } finally {
      for (const k of Object.keys(values)) root.style.removeProperty(k);
      root.animate = animate;
    }
  });

  it("a curve is followed by its own numbers: linear stays linear, the emphasized curve is ahead of the clock", () => {
    expect(progressAt("cubic-bezier(0, 0, 1, 1)", 0.3)).toBeCloseTo(0.3, 3);
    expect(progressAt("cubic-bezier(0.22, 1, 0.36, 1)", 0)).toBeCloseTo(0, 3);
    expect(progressAt("cubic-bezier(0.22, 1, 0.36, 1)", 1)).toBeCloseTo(1, 3);
    expect(progressAt("cubic-bezier(0.22, 1, 0.36, 1)", 0.22)).toBeGreaterThan(0.5);
    expect(progressAt("ease-in", 0.4)).toBe(0.4);
  });
});
