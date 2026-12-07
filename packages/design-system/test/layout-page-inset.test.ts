import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseRules, readStyle } from "./helpers.js";

const shell = readStyle("app-shell.css");
const rules = parseRules(shell).filter((r) => r.body.includes("--layout-page-inset"));
const inRoot = (needle: string) => rules.some((r) => r.selector === ":root" && r.body.includes(`--layout-page-inset: ${needle};`));

describe("layout-page-inset is three media queries in app-shell.css", () => {
  it("defines the token for the narrowest case in :root and for 640px and 1024px in two min-width queries", () => {
    expect(inRoot("var(--space-4)")).toBe(true);
    expect(inRoot("var(--space-6)")).toBe(true);
    expect(inRoot("40px")).toBe(true);
    expect(shell).toMatch(/@media \(min-width: 640px\) \{ :root \{ --layout-page-inset: var\(--space-6\)/);
    expect(shell).toMatch(/@media \(min-width: 1024px\) \{ :root \{ --layout-page-inset: 40px/);
  });

  it("is declared in exactly one place, and not in the export", () => {
    const own = resolve(import.meta.dirname, "../src/styles/app-shell.css");
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        ["node_modules", "dist", "storybook-static", "test"].includes(e.name) ? [] : e.isDirectory() ? walk(resolve(dir, e.name)) : /\.(css|tsx?|json)$/.test(e.name) ? [resolve(dir, e.name)] : [],
      );
    const hits = walk(resolve(import.meta.dirname, "../..")).filter((f) => f !== own && /--layout-page-inset\s*:/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
    expect(readFileSync(resolve(import.meta.dirname, "../../catalog/tokens/export/dimension.json"), "utf8")).not.toContain("layout-page-inset");
  });
});
