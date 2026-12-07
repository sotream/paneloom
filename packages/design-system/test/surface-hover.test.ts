import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { exportCss } from "./helpers.js";

const dir = resolve(import.meta.dirname, "../../catalog/tokens/export");
type Tree = Record<string, Record<string, { $value: string }>>;
const exported = (theme: "light" | "dark", group: "color" | "data", name: string) =>
  (JSON.parse(readFileSync(resolve(dir, `${group}.${theme}.json`), "utf8")) as Tree)[group]?.[name]?.$value;

const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** The value of a theme from the export; an alias of surface-sunken in the light theme resolves to it. */
const color = (theme: "light" | "dark", name: string): string => {
  const v = exported(theme, "color", name) ?? "";
  return v.startsWith("{color.") ? color(theme, v.slice(7, -1)) : v;
};
const seriesOther = (theme: "light" | "dark") => exported(theme, "data", "series-other") ?? "";

describe("surface-hover and the dark overrides come from the export", () => {
  it("the export defines surface-hover: surface-sunken in the light theme, #2D2E32 in the dark theme", () => {
    expect(exported("light", "color", "surface-hover")).toBe("{color.surface-sunken}");
    expect(exported("dark", "color", "surface-hover")).toBe("#2D2E32");
  });

  it("the export's dark text-subtle, data-series-other and border-control keep the contrast rules on the hover fill", () => {
    expect(exported("dark", "color", "text-subtle")).toBe("#99968F");
    expect(exported("dark", "data", "series-other")?.toUpperCase()).toBe("#7B7975");
    expect(exported("dark", "color", "border-control")).toBe("#77787E");
  });

  it("the generated token CSS carries surface-hover", () => {
    expect(exportCss()).toContain("--color-surface-hover");
  });
});

describe("Contrast on the hover fill", () => {
  for (const theme of ["light", "dark"] as const) {
    const hover = () => color(theme, "surface-hover");
    it(`the effective surface-hover in the ${theme} theme`, () => {
      if (theme === "light") expect(hover()).toBe(color("light", "surface-sunken"));
      else {
        expect(hover().toUpperCase()).toBe("#2D2E32");
        for (const s of ["surface-default", "surface-popover", "surface-sunken"]) expect(luminance(hover()), s).toBeGreaterThan(luminance(color("dark", s)));
      }
    });
    it(`text-default and text-muted on surface-hover are at least 4.5:1 in the ${theme} theme`, () => {
      for (const t of ["text-default", "text-muted"]) expect(ratio(color(theme, t), hover()), t).toBeGreaterThanOrEqual(4.5);
    });
    it(`text-subtle is at least 4.5:1 on the hover, default, popover and sunken surfaces in the ${theme} theme`, () => {
      for (const s of ["surface-hover", "surface-default", "surface-popover", "surface-sunken"]) {
        expect(ratio(color(theme, "text-subtle"), color(theme, s)), s).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`the data-series-other bar is at least 3:1 on the hover, default, popover and sunken surfaces in the ${theme} theme`, () => {
      for (const s of ["surface-hover", "surface-default", "surface-popover", "surface-sunken"]) {
        expect(ratio(seriesOther(theme), color(theme, s)), s).toBeGreaterThanOrEqual(3);
      }
    });
    it(`border-control on surface-hover is at least 3:1 in the ${theme} theme`, () => {
      expect(ratio(color(theme, "border-control"), hover())).toBeGreaterThanOrEqual(3);
    });
  }
});
