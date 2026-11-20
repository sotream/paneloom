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

describe("the form components (form-components)", () => {
  /** A token's value as `#rrggbb`, following `{color.x}` aliases; an 8-digit value is composited over `over`. */
  const colour = (theme: "light" | "dark", name: string, over?: string): string => {
    let v = hex(theme, name);
    for (let i = 0; i < 5 && v.startsWith("{color."); i++) v = hex(theme, v.slice(7, -1));
    if (v.length === 9) {
      if (over === undefined) throw new Error(`${name} has an alpha: say what it is over`);
      const a = Number.parseInt(v.slice(7, 9), 16) / 255;
      const mix = [1, 3, 5].map((i) => Math.round(a * Number.parseInt(v.slice(i, i + 2), 16) + (1 - a) * Number.parseInt(over.slice(i, i + 2), 16)).toString(16).padStart(2, "0"));
      return `#${mix.join("")}`;
    }
    return v;
  };

  // [what it is for, foreground, background, limit]: text 4.5, a border, an icon or a thumb 3. A failure names the pair.
  const pairs: [string, string, string, number][] = [
    ["error text and its icon on the field surface", "status-error", "surface-default", 4.5],
    ["hint and placeholder", "text-subtle", "surface-default", 4.5],
    ["label", "text-muted", "surface-default", 4.5],
    ["field border, drop outline, switch track against the page", "border-control", "surface-default", 3],
    ["off thumb on the off track (the thinnest margin: 3.04 in the light theme)", "border-control", "surface-sunken", 3],
    ["error border", "status-error", "surface-default", 3],
    ["on track against the page", "accent-fill", "surface-default", 3],
    ["on thumb on the on track", "text-on-accent", "accent-fill", 3],
  ];
  for (const theme of ["light", "dark"] as const) {
    for (const [what, fg, bg, limit] of pairs) {
      it(`${what}: ${fg} on ${bg} is at least ${limit}:1 in the ${theme} theme`, () => {
        expect(ratio(colour(theme, fg), colour(theme, bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(limit);
      });
    }
    it(`the dragover border: icon-default on accent-wash over surface-default is at least 3:1 in the ${theme} theme`, () => {
      const surface = colour(theme, "surface-default");
      expect(ratio(colour(theme, "icon-default"), colour(theme, "accent-wash", surface))).toBeGreaterThanOrEqual(3);
    });
  }

  it("the alias and alpha resolution works (the check is not vacuous)", () => {
    expect(colour("light", "icon-default")).toBe(colour("light", "text-default"));
    expect(colour("light", "accent-wash", "#ffffff")).toMatch(/^#f[a-f0-9]{5}$/);
    expect(colour("light", "accent-wash", "#ffffff")).not.toBe("#ffffff");
    expect(() => colour("light", "accent-wash")).toThrow();
  });
});

describe("the layout thumbnail (app-shell)", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`the empty label (text-subtle on surface-default) is at least 4.5:1 in the ${theme} theme`, () => {
      // layout-thumbnail.css: .pl-thumb__label is label / text-subtle on surface-default, the one text of the thumbnail
      expect(ratio(hex(theme, "text-subtle"), hex(theme, "surface-default"))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("the Notice and the dialog's Close icon (dialog-notice)", () => {
  const read = (file: string) => JSON.parse(readFileSync(resolve(dir, file), "utf8")) as Record<string, Record<string, { $value: string }>>;
  /** A colour token as `#rrggbb`, following `{color.x}` aliases. `status-success` and `status-warning` come from the export when it has them, else from the data colours they equal (notice.css does the same). */
  const colour = (theme: "light" | "dark", name: string): string => {
    const data = { "status-success": "semantic-favourable", "status-warning": "semantic-threshold" } as Record<string, string>;
    let v = hex(theme, name) || read(`data.${theme}.json`)["data"]?.[data[name] ?? ""]?.$value || "";
    for (let i = 0; i < 5 && v.startsWith("{color."); i++) v = hex(theme, v.slice(7, -1));
    return v;
  };
  // [what it is for, foreground, background, limit]: text 4.5 (WCAG 1.4.3), a tone edge or an icon 3 (1.4.11). A failure names the pair.
  const pairs: [string, string, string, number][] = [
    ["the title", "text-default", "surface-sunken", 4.5],
    ["the message", "text-muted", "surface-sunken", 4.5],
    ["the info edge and icon", "icon-muted", "surface-sunken", 3],
    ["the success edge and icon", "status-success", "surface-sunken", 3],
    ["the warning edge and icon", "status-warning", "surface-sunken", 3],
    ["the error edge and icon", "status-error", "surface-sunken", 3],
    ["the Close icon on the dialog box", "icon-muted", "surface-popover", 3],
  ];
  for (const theme of ["light", "dark"] as const) {
    for (const [what, fg, bg, limit] of pairs) {
      it(`${what}: ${fg} on ${bg} is at least ${limit}:1 in the ${theme} theme`, () => {
        const [a, b] = [colour(theme, fg), colour(theme, bg)];
        expect(a, fg).toMatch(/^#[0-9a-f]{6}$/i);
        expect(b, bg).toMatch(/^#[0-9a-f]{6}$/i);
        expect(ratio(a, b), `${fg} on ${bg}`).toBeGreaterThanOrEqual(limit);
      });
    }
  }
  it("the pairs are measured, not assumed: the ratios are the ones the spec lists", () => {
    expect(ratio(colour("light", "status-warning"), colour("light", "surface-sunken"))).toBeCloseTo(4.3, 1);
    expect(ratio(colour("dark", "status-success"), colour("dark", "surface-sunken"))).toBeCloseTo(7.1, 1);
    expect(ratio(colour("light", "text-muted"), colour("light", "surface-sunken"))).toBeCloseTo(7.4, 1);
  });
});

describe("the count badge (nav-count-badge)", () => {
  // surface-inverse is an alias of text-default in the export: follow it
  const resolved = (theme: "light" | "dark", name: string) => {
    let v = hex(theme, name);
    for (let i = 0; i < 5 && v.startsWith("{color."); i++) v = hex(theme, v.slice(7, -1));
    return v;
  };
  for (const theme of ["light", "dark"] as const) {
    it(`the count digits (text-inverse) on the badge fill (surface-inverse) are at least 4.5:1 in the ${theme} theme`, () => {
      expect(ratio(resolved(theme, "text-inverse"), resolved(theme, "surface-inverse"))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
