import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(import.meta.dirname, p), "utf8");
const typography = JSON.parse(read("../../catalog/tokens/export/typography.json")).typography as Record<string, unknown>;
const dimension = JSON.parse(read("../../catalog/tokens/export/dimension.json")).dimension as Record<string, unknown>;

describe("app-shell styles", () => {
  it("has a text class for every exported text style that the shell uses", () => {
    const css = read("../src/styles/typography.css");
    for (const name of ["page-title", "heading"]) {
      expect(typography).toHaveProperty(name);
      expect(css).toContain(`.pl-t-${name} {`);
      expect(css).toContain(`var(--typography-${name}-letter-spacing)`);
    }
  });

  it("names its own measures once and leaves the 1200 page to the token", () => {
    const css = read("../src/styles/app-shell.css");
    expect(dimension).toHaveProperty("layout-max-page");
    expect(css).not.toContain("1200px");
    for (const v of ["--pl-card-min: 320px", "--pl-source-card-min: 200px", "--pl-thumb-ratio: 16 / 10"]) expect(css).toContain(v);
    expect(read("../src/styles.css")).toContain("./styles/app-shell.css");
  });
});
