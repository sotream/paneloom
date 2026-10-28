import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(import.meta.dirname, "../src/theme.css"), "utf8");
const dark = /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
const light = /^:root\s*\{([^}]*)\}/m.exec(css)?.[1] ?? "";

const vars = (block: string) => Object.fromEntries([...block.matchAll(/--color-([a-z]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));

function lum(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

// The pairs listed in docs/ui.md.
const PAIRS: [string, string][] = [
  ["text", "bg"], ["text", "surface"], ["muted", "bg"], ["muted", "surface"], ["accent", "bg"], ["accent", "surface"],
  ["onaccent", "accent"], ["danger", "bg"], ["danger", "surface"], ["ok", "bg"], ["warn", "bg"],
];

describe("interim theme", () => {
  it("says it is interim", () => expect(css.slice(0, 300)).toMatch(/INTERIM/));
  for (const [mode, block] of [["light", light], ["dark", dark]] as const) {
    const v = vars(block);
    for (const [fg, bg] of PAIRS) {
      it(`${mode}: ${fg} on ${bg} is at least 4.5:1`, () => {
        expect(v[fg] && v[bg]).toBeTruthy();
        expect(ratio(v[fg] as string, v[bg] as string)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
