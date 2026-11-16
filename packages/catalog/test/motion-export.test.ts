import { describe, expect, it } from "vitest";
import { TokenError, tokensToCss } from "../src/tokens.js";

const syntax = (css: string) => ({ "com.figma.codeSyntax": { WEB: `var(${css})` } });
const duration = (web = "--motion-duration-fast") => ({
  motion: { "motion-duration-fast": { $type: "duration", $value: "120ms", $extensions: syntax(web) } },
});
const curve = (value: unknown) => ({
  motion: { "motion-ease-standard": { $type: "cubicBezier", $value: value, $extensions: syntax("--motion-ease-standard") } },
});
const fails = (value: unknown, message: string) =>
  expect(() => tokensToCss(curve(value))).toThrow(new TokenError(`motion.motion-ease-standard: ${message}`));

describe("motion export", () => {
  it("passes a duration through and leaves the root motion out of the name", () => {
    const css = tokensToCss(duration());
    expect(css).toContain("--motion-duration-fast: 120ms;");
    expect(css).not.toContain("--motion-motion");
  });

  it("rejects the doubled name in code syntax", () => {
    expect(() => tokensToCss(duration("--motion-motion-duration-fast"))).toThrow(
      new TokenError("motion.motion-duration-fast: code syntax says var(--motion-motion-duration-fast) but the CSS name is --motion-duration-fast"),
    );
  });

  it("writes a cubic bezier", () => {
    expect(tokensToCss(curve([0.2, 0, 0, 1]))).toContain("--motion-ease-standard: cubic-bezier(0.2, 0, 0, 1);");
  });

  it("accepts y values outside 0 to 1 (an overshoot)", () => {
    expect(tokensToCss(curve([0.3, -0.5, 0.7, 1.6]))).toContain("cubic-bezier(0.3, -0.5, 0.7, 1.6)");
  });

  it("accepts x values on the edges", () => {
    expect(tokensToCss(curve([0, 0, 1, 1]))).toContain("cubic-bezier(0, 0, 1, 1)");
  });

  it("rejects a value that is not a list", () => {
    fails("0.2, 0, 0, 1", "a cubicBezier token needs a list of four numbers");
    fails({ x1: 0.2 }, "a cubicBezier token needs a list of four numbers");
  });

  it("rejects a list that is not four long", () => {
    fails([0.2, 0, 1], "a cubicBezier token needs a list of four numbers");
    fails([0.2, 0, 0, 1, 1], "a cubicBezier token needs a list of four numbers");
  });

  it("rejects an item that is not a finite number", () => {
    fails([0.2, "0", 0, 1], "cubicBezier item 2 must be a finite number");
    fails([0.2, 0, null, 1], "cubicBezier item 3 must be a finite number");
    fails([0.2, 0, 0, Infinity], "cubicBezier item 4 must be a finite number");
    fails([Number.NaN, 0, 0, 1], "cubicBezier item 1 must be a finite number");
  });

  it("rejects an x value outside 0 to 1", () => {
    fails([-0.1, 0, 0, 1], "the x values of a cubicBezier (items 1 and 3) must be between 0 and 1");
    fails([0.2, 0, 1.1, 1], "the x values of a cubicBezier (items 1 and 3) must be between 0 and 1");
  });

  it("still rejects another composite type", () => {
    expect(() => tokensToCss({ motion: { x: { $type: "transition", $value: { a: 1 } } } })).toThrow("unsupported composite value of type transition");
  });
});
