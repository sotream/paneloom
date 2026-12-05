import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { exportCss, parseRules, readStyle } from "./helpers.js";

const dir = resolve(import.meta.dirname, "../../catalog/tokens/export");
type Tree = Record<string, Record<string, { $value: string }>>;
const exported = (theme: "light" | "dark", group: "color" | "data", name: string) =>
  (JSON.parse(readFileSync(resolve(dir, `${group}.${theme}.json`), "utf8")) as Tree)[group]?.[name]?.$value;

const pending = readStyle("pending-tokens.css");
const rootBlock = parseRules(pending).find((r) => r.selector === ":root")?.body ?? "";
const darkBlocks = parseRules(pending).filter((r) => r.selector.includes("data-theme"));
const declared = (body: string, name: string) => body.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim();

const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** The effective value of a theme: the export, with the dark values of pending-tokens.css in place of the exported ones. */
const dark = (name: string) => declared(darkBlocks[0]?.body ?? "", name);
const color = (theme: "light" | "dark", name: string): string => {
  if (name === "surface-hover" && theme === "light") return color("light", "surface-sunken");
  return (theme === "dark" ? dark(`--color-${name}`) : undefined) ?? exported(theme, "color", name) ?? "";
};
const seriesOther = (theme: "light" | "dark") => (theme === "dark" ? dark("--data-series-other") : undefined) ?? exported(theme, "data", "series-other") ?? "";

describe("surface-hover is interim in pending-tokens.css", () => {
  it("defines the token in :root as an alias of surface-sunken", () => {
    expect(declared(rootBlock, "--color-surface-hover")).toBe("var(--color-surface-sunken)");
    expect(declared(rootBlock, "--color-text-subtle")).toBeUndefined();
    expect(declared(rootBlock, "--color-border-control")).toBeUndefined();
  });

  it("defines the token and the three overrides in both dark blocks, with the selectors of the generated token CSS", () => {
    const generated = exportCss();
    expect(darkBlocks.map((r) => r.selector)).toEqual([':root[data-theme="dark"]', ':root:not([data-theme="light"])']);
    for (const b of darkBlocks) {
      expect(generated).toContain(b.selector);
      expect(declared(b.body, "--color-surface-hover")).toBe("#2D2E32");
      expect(declared(b.body, "--color-text-subtle")).toBe("#99968F");
      expect(declared(b.body, "--data-series-other")).toBe("#7B7975");
      expect(declared(b.body, "--color-border-control")).toBe("#77787E");
    }
  });

  it("is imported last by styles.css and the token CSS loads before it in the frontend and Storybook, so the override wins", () => {
    const imports = [...readFileSync(resolve(import.meta.dirname, "../src/styles.css"), "utf8").matchAll(/@import "([^"]+)"/g)].map((m) => m[1]);
    expect(imports.at(-1)).toBe("./styles/pending-tokens.css");
    for (const app of ["storybook/.storybook/preview.ts", "frontend/src/main.tsx"]) {
      const src = readFileSync(resolve(import.meta.dirname, "../..", app), "utf8");
      expect(src.indexOf("virtual:paneloom-tokens.css"), app).toBeGreaterThanOrEqual(0);
      expect(src.indexOf("virtual:paneloom-tokens.css"), app).toBeLessThan(src.indexOf("@paneloom/design-system/styles.css"));
    }
  });

  it("The export arrives: fails naming pending-tokens.css when the export has surface-hover or other dark values", () => {
    const todo = (why: string) => `${why}: delete the matching declarations from packages/design-system/src/styles/pending-tokens.css`;
    expect(exported("light", "color", "surface-hover"), todo("the export defines surface-hover (light)")).toBeUndefined();
    expect(exported("dark", "color", "surface-hover"), todo("the export defines surface-hover (dark)")).toBeUndefined();
    expect(exported("dark", "color", "text-subtle"), todo("the export's dark text-subtle is no longer #94918A")).toBe("#94918A");
    expect(exported("dark", "data", "series-other"), todo("the export's dark data-series-other is no longer #767470")).toBe("#767470");
    expect(exported("dark", "color", "border-control"), todo("the export's dark border-control is no longer #707177")).toBe("#707177");
  });
});

describe("Contrast on the hover fill", () => {
  for (const theme of ["light", "dark"] as const) {
    const hover = () => color(theme, "surface-hover");
    it(`the effective surface-hover in the ${theme} theme`, () => {
      if (theme === "light") expect(hover()).toBe(color("light", "surface-sunken"));
      else {
        expect(hover()).toBe("#2D2E32");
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
