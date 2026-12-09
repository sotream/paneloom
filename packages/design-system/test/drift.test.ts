import { describe, expect, it } from "vitest";
import { NAMED_FALLBACKS, allStyles, cssNames, exportCss, fixtureCss, missingVariables, styleFiles, readStyle } from "./helpers.js";

describe("token drift", () => {
  it("every variable the stylesheets use exists in the token CSS (neutral fixture of the designer's shape)", () => {
    expect(missingVariables(allStyles(), new Set([...cssNames(fixtureCss()), ...NAMED_FALLBACKS]))).toEqual([]);
  });

  it("names the missing variable", () => {
    const sheet = ".a { color: var(--color-surface-sunkn); background: var(--color-text-default); }";
    expect(missingVariables(sheet, cssNames(fixtureCss()))).toEqual(["--color-surface-sunkn"]);
  });

  it("ignores a variable the sheet defines itself", () => {
    expect(missingVariables(".a { --focus-ring: 0 0 0 1px red; } .b { box-shadow: var(--focus-ring); }", new Set())).toEqual([]);
  });

  it("every variable exists in the committed export (both themes)", () => {
    expect(missingVariables(allStyles(), new Set([...cssNames(exportCss()), ...NAMED_FALLBACKS]))).toEqual([]);
  });

  // The ring is one shape in CSS (2 px gap, 4 px accent) because the effect tokens bake the gap colour in.
  // The geometry must stay equal to those tokens.
  const spreads = (v: string) => [...v.matchAll(/\b0(?:px)? 0(?:px)? 0(?:px)? (\d+px)/g)].map((m) => m[1]);
  const ringSpreads = () => spreads(allStyles().match(/--pl-ring:([^;]+);/)?.[1] ?? "");
  const tokenValue = (css: string, name: string) => css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1] ?? "";

  it("the ring geometry equals the focus-ring effect tokens (fixture)", () => {
    expect(ringSpreads()).toEqual(["2px", "4px"]);
    for (const n of ["--effect-focus-ring-canvas", "--effect-focus-ring-surface"]) expect(spreads(tokenValue(fixtureCss(), n))).toEqual(ringSpreads());
  });

  it("the ring geometry equals the focus-ring effect tokens (committed export)", () => {
    const css = exportCss();
    for (const n of ["--effect-focus-ring-canvas", "--effect-focus-ring-surface"]) expect(spreads(tokenValue(css, n))).toEqual(ringSpreads());
  });

  it("uses no literal colour, and no opacity, in any stylesheet", () => {
    for (const f of styleFiles) {
      const css = readStyle(f);
      expect(css, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, f).not.toMatch(/\brgba?\(/);
      // an opacity inside a keyframe is the designer's fade or pulse (motion), not a state colour; the move grip's 0 and 1 hide and show it while it stays
      // in the tab order (widget-shell "The move grip": visibility would take it out of the tab order)
      const grip = /\.pl-shell__grip[^{]*\{[^{}]*\}/g;
      expect(css.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(grip, (r) => r.replace(/\bopacity: [01];/g, "")), f).not.toMatch(/\bopacity\s*:/);
    }
  });
});
