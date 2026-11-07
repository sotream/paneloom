import { describe, expect, it } from "vitest";
import { TokenError, tokensToCss } from "../src/tokens.js";

const syntax = (css: string) => ({ "com.figma.codeSyntax": { WEB: `var(${css})` } });
const dims = (webName = "--space-1") => ({
  dimension: {
    "space-1": { $type: "dimension", $value: "4px", $extensions: syntax(webName) },
    "layout-columns": { $type: "number", $value: 12, $extensions: syntax("--layout-columns") },
    "space-alias": { $type: "dimension", $value: "{dimension.space-1}" },
  },
});

describe("dimension collection naming", () => {
  it("omits the root dimension from the name, for values and aliases", () => {
    const css = tokensToCss(dims());
    expect(css).toContain("--space-1: 4px;");
    expect(css).toContain("--space-alias: var(--space-1);");
    expect(css).not.toContain("--dimension-");
  });

  it("writes a number without a unit", () => {
    expect(tokensToCss(dims())).toContain("--layout-columns: 12;");
  });

  it("keeps the other roots in the name", () => {
    const css = tokensToCss({ color: { "surface-canvas": { $type: "color", $value: "#f0f0f0", $extensions: syntax("--color-surface-canvas") } } });
    expect(css).toContain("--color-surface-canvas: #f0f0f0;");
  });

  it("rejects the old name in code syntax", () => {
    expect(() => tokensToCss(dims("--dimension-space-1"))).toThrow(
      new TokenError("dimension.space-1: code syntax says var(--dimension-space-1) but the CSS name is --space-1"),
    );
  });

  it("lets a colour alias into another root still resolve", () => {
    const css = tokensToCss({
      ...dims(),
      effect: { ring: { $type: "shadow", $value: [{ color: "{color.a}", offsetX: "0px", offsetY: "0px", blur: "0px", spread: "{dimension.space-1}" }] } },
      color: { a: { $type: "color", $value: "#000000" } },
    });
    expect(css).toContain("0px 0px 0px var(--space-1) var(--color-a)");
  });
});
