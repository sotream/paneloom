import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { groupTokenFiles } from "../src/token-files.js";
import { tokensToCss } from "../src/tokens.js";

const dir = resolve(import.meta.dirname, "../tokens/export");
const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8")) as Record<string, Record<string, { $value: string }>>;
const value = (theme: "light" | "dark", group: "data" | "color", name: string) => {
  const hex = read(`${group}.${theme}.json`)[group]?.[name]?.$value ?? "";
  expect(hex, `${name} in ${theme}`).toMatch(/^#[0-9a-fA-F]{6}$/);
  return hex;
};
const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("series-other (the Other bar, WCAG 1.4.11 at 3:1)", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`${theme}: the Other bar is at least 3:1 on surface-default and surface-sunken`, () => {
      const bar = value(theme, "data", "series-other");
      for (const surface of ["surface-default", "surface-sunken"]) {
        expect(ratio(bar, value(theme, "color", surface)), `${bar} on ${surface}`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("the generated CSS defines --data-series-other in light and dark", () => {
    const files = readdirSync(dir)
      .filter((n) => n.endsWith(".json"))
      .map((name) => ({ name, tree: JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown }));
    const { base, dark } = groupTokenFiles(files);
    const css = tokensToCss(base, dark);
    expect(css).toContain(`--data-series-other: ${value("light", "data", "series-other")};`);
    expect(css.split(':root[data-theme="dark"]')[1]).toContain(`--data-series-other: ${value("dark", "data", "series-other")};`);
  });
});
