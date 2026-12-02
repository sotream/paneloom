import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dir = resolve(import.meta.dirname, "../tokens/export");
const root = resolve(import.meta.dirname, "../../..");
const value = (name: string, group: string, token: string) =>
  (JSON.parse(readFileSync(join(dir, name), "utf8")) as Record<string, Record<string, { $value: string }>>)[group]![token]!.$value;
const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const surfaces = ["surface-canvas", "surface-default", "surface-sunken"].map((s) => value("color.light.json", "color", s));

describe("warm neutrals in the light theme", () => {
  it("text-subtle is at least 4.5:1 on the three light surfaces", () => {
    const fg = value("color.light.json", "color", "text-subtle");
    for (const s of surfaces) expect(ratio(fg, s), `${fg} on ${s}`).toBeGreaterThanOrEqual(4.5);
  });

  it("border-control and series-other are at least 3:1 on the three light surfaces", () => {
    for (const fg of [value("color.light.json", "color", "border-control"), value("data.light.json", "data", "series-other")]) {
      for (const s of surfaces) expect(ratio(fg, s), `${fg} on ${s}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("accent-illustration exists and is used by nothing outside tokens, tests, docs, the illustrations and their import script", () => {
    expect(value("color.light.json", "color", "accent-illustration")).toMatch(/^#[0-9a-fA-F]{6}$/);
    const hits = spawnSync("git", ["grep", "-l", "accent-illustration", "--", "packages", ":!packages/*/tokens/**", ":!packages/*/test/**", ":!packages/*/dist/**", ":!packages/design-system/src/illustrations/**", ":!packages/design-system/src/illustrations.generated.tsx", ":!packages/design-system/scripts/illustrations.mjs"], { cwd: root, encoding: "utf8" }).stdout.trim(); // exit 1 = no match
    expect(hits).toBe("");
  });

  it("accent-illustration has the dark placeholder #FF6A3D", () => {
    expect(value("color.dark.json", "color", "accent-illustration")).toBe("#FF6A3D");
  });
});
