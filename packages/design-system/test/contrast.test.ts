import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dir = resolve(import.meta.dirname, "../../catalog/tokens/export");
const hex = (theme: "light" | "dark", name: string) => {
  const tree = JSON.parse(readFileSync(resolve(dir, `color.${theme}.json`), "utf8")) as { color: Record<string, { $value: string }> };
  return tree.color[name]?.$value ?? "";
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

describe("text-subtle on the widget surface (the Other label, the note, the table header and missing cells)", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`is at least 4.5:1 in the ${theme} theme`, () => {
      const fg = hex(theme, "text-subtle");
      const bg = hex(theme, "surface-default");
      expect(fg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(bg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("the new colour export (round 5)", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`border-control is at least 3:1 on every surface in the ${theme} theme`, () => {
      for (const s of ["surface-canvas", "surface-default", "surface-sunken", "surface-popover"]) {
        expect(ratio(hex(theme, "border-control"), hex(theme, s)), s).toBeGreaterThanOrEqual(3);
      }
    });
    it(`text-subtle is at least 4.5:1 on the popover surface in the ${theme} theme`, () => {
      expect(ratio(hex(theme, "text-subtle"), hex(theme, "surface-popover"))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("the danger button (round 7)", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`text-on-accent is at least 4.5:1 on status-error and on status-error-hover in the ${theme} theme`, () => {
      for (const fill of ["status-error", "status-error-hover"]) {
        expect(ratio(hex(theme, "text-on-accent"), hex(theme, fill)), fill).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`the danger menu item (status-error) is at least 4.5:1 on the popover surface in the ${theme} theme`, () => {
      expect(ratio(hex(theme, "status-error"), hex(theme, "surface-popover"))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
