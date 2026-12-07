import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { groupTokenFiles } from "../../catalog/src/token-files.js";
import { tokensToCss } from "../../catalog/src/tokens.js";

const exportDir = resolve(import.meta.dirname, "../../catalog/tokens/export");
const files = readdirSync(exportDir)
  .filter((n) => n.endsWith(".json"))
  .map((name) => ({ name, tree: JSON.parse(readFileSync(join(exportDir, name), "utf8")) as unknown }));
const { base, dark } = groupTokenFiles(files);
// the interim tokens of pending-tokens.css (surface-hover, layout-page-inset) are defined there until the export has them
const tokenCss = tokensToCss(base, dark) + "\n" + readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/pending-tokens.css"), "utf8") + "\n" + readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/app-shell.css"), "utf8"); // app-shell.css names the shell measures (--pl-toolbar-gap) the app reads

type Tree = { [k: string]: Tree | { $value: unknown } };
/** Flat `group.name` to value for one theme tree; a dark tree overrides the base. */
function flat(tree: unknown, into: Record<string, string> = {}, path = ""): Record<string, string> {
  for (const [k, v] of Object.entries(tree as Tree)) {
    if (k.startsWith("$")) continue;
    if (v && typeof v === "object" && "$value" in v) {
      if (typeof v.$value === "string") into[`${path}${k}`] = v.$value;
    } else flat(v, into, `${path}${k}.`);
  }
  return into;
}
function theme(overrides?: unknown): Record<string, string> {
  const m = { ...flat(base), ...(overrides ? flat(overrides) : {}) };
  const resolveAlias = (x: string): string => (x.startsWith("{") ? resolveAlias(m[x.slice(1, -1)] ?? "") : x);
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, resolveAlias(v)]));
}
const themes = { light: theme(), dark: theme(dark) } as const;

function lum(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

// Text on a surface, as the frontend and the design system use them (docs/ui.md).
const PAIRS: [string, string][] = [
  ["color.text-default", "color.surface-canvas"], ["color.text-default", "color.surface-default"], ["color.text-default", "color.surface-popover"],
  ["color.text-muted", "color.surface-canvas"], ["color.text-muted", "color.surface-default"],
  ["color.text-subtle", "color.surface-canvas"], ["color.text-subtle", "color.surface-default"],
  ["color.accent-text", "color.surface-canvas"], ["color.accent-text", "color.surface-default"],
  ["color.text-on-accent", "color.accent-fill"],
  ["color.status-error", "color.surface-canvas"], ["color.status-error", "color.surface-default"],
  ["data.semantic-favourable", "color.surface-default"], ["data.semantic-threshold", "color.surface-default"],
];

describe("token contrast (the designer's export)", () => {
  for (const mode of ["light", "dark"] as const) {
    for (const [fg, bg] of PAIRS) {
      it(`${mode}: ${fg} on ${bg} is at least 4.5:1`, () => {
        const t = themes[mode];
        expect(t[fg] && t[bg], `${fg} or ${bg} missing`).toBeTruthy();
        expect(ratio(t[fg] as string, t[bg] as string), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("frontend stylesheets and the tokens", () => {
  const src = resolve(import.meta.dirname, "../src");
  const sheets = [join(src, "ui/ui.css"), join(src, "canvas/canvas.css")];
  const defined = new Set([...tokenCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1] as string));
  const sheet = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  // the stacking layers (`--z-*`) are the family of variables the frontend defines itself (the export has none)
  for (const m of sheets.map(sheet).join("\n").matchAll(/(--z-[a-z-]+)\s*:/g)) defined.add(m[1] as string);

  it("has no theme file of its own", () => {
    expect(readdirSync(src)).not.toContain("theme.css");
  });
  it("uses only variables the export defines", () => {
    const texts = sheets.map(sheet).join("\n");
    const used = [...new Set([...texts.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1] as string))];
    expect(used.filter((v) => !defined.has(v))).toEqual([]);
  });
  it("defines no colour, type or space variable and writes no colour literal", () => {
    for (const f of sheets) {
      const css = sheet(f);
      expect(css, f).not.toMatch(/--(color|data|space|font|series|typography)[a-z0-9-]*\s*:/);
      expect(css, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    }
  });
});
