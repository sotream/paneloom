import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { groupTokenFiles } from "../../catalog/src/token-files.js";
import { tokensToCss } from "../../catalog/src/tokens.js";
import { describe, expect, it } from "vitest";
import { allStyles, cssNames, fixtureCss, missingVariables, styleFiles, readStyle } from "./helpers.js";

describe("token drift", () => {
  it("every variable the stylesheets use exists in the token CSS (neutral fixture of the designer's shape)", () => {
    expect(missingVariables(allStyles(), cssNames(fixtureCss()))).toEqual([]);
  });

  it("names the missing variable", () => {
    const sheet = ".a { color: var(--color-surface-sunkn); background: var(--color-text-default); }";
    expect(missingVariables(sheet, cssNames(fixtureCss()))).toEqual(["--color-surface-sunkn"]);
  });

  it("ignores a variable the sheet defines itself", () => {
    expect(missingVariables(".a { --focus-ring: 0 0 0 1px red; } .b { box-shadow: var(--focus-ring); }", new Set())).toEqual([]);
  });

  // The designer's real export stays out of the repository (docs/spec.md D4); when it is in the local ignored folder, check against it too.
  const exportsDir = resolve(import.meta.dirname, "../../../design-exports");
  const dirs = existsSync(exportsDir)
    ? readdirSync(exportsDir).filter((d) => existsSync(join(exportsDir, d, "color.light.json"))).sort()
    : [];
  it.skipIf(dirs.length === 0)("every variable exists in the newest local export", () => {
    const dir = join(exportsDir, dirs[dirs.length - 1] as string);
    const files = readdirSync(dir)
      .filter((n) => n.endsWith(".json"))
      .map((name) => ({ name, tree: JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown }));
    const { base, dark } = groupTokenFiles(files);
    expect(missingVariables(allStyles(), cssNames(tokensToCss(base, dark)))).toEqual([]);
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

  it.skipIf(dirs.length === 0)("the ring geometry equals the focus-ring effect tokens (newest local export)", () => {
    const dir = join(exportsDir, dirs[dirs.length - 1] as string);
    const files = readdirSync(dir)
      .filter((n) => n.endsWith(".json"))
      .map((name) => ({ name, tree: JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown }));
    const { base, dark } = groupTokenFiles(files);
    const css = tokensToCss(base, dark);
    for (const n of ["--effect-focus-ring-canvas", "--effect-focus-ring-surface"]) expect(spreads(tokenValue(css, n))).toEqual(ringSpreads());
  });

  it("uses no literal colour, and no opacity, in any stylesheet", () => {
    for (const f of styleFiles) {
      const css = readStyle(f);
      expect(css, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, f).not.toMatch(/\brgba?\(/);
      expect(css, f).not.toMatch(/\bopacity\s*:/);
    }
  });
});
