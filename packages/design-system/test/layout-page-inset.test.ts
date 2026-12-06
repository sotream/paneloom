import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseRules, readStyle } from "./helpers.js";

const pending = readStyle("pending-tokens.css");
const rules = parseRules(pending).filter((r) => r.body.includes("--layout-page-inset"));
const inRoot = (needle: string) => rules.some((r) => r.selector === ":root" && r.body.includes(`--layout-page-inset: ${needle};`));

describe("layout-page-inset is interim in pending-tokens.css", () => {
  it("defines the token for the narrowest case in :root and for 640px and 1024px in two min-width queries, with the interim comment", () => {
    expect(inRoot("var(--space-4)")).toBe(true);
    expect(inRoot("var(--space-6)")).toBe(true);
    expect(inRoot("40px")).toBe(true);
    expect(pending).toMatch(/@media \(min-width: 640px\) \{ :root \{ --layout-page-inset: var\(--space-6\)/);
    expect(pending).toMatch(/@media \(min-width: 1024px\) \{ :root \{ --layout-page-inset: 40px/);
    expect(readFileSync(resolve(import.meta.dirname, "../src/styles/pending-tokens.css"), "utf8")).toMatch(/Interim: layout-page-inset/);
  });

  it("The export arrives: fails naming pending-tokens.css when the export defines layout-page-inset", () => {
    const dim = readFileSync(resolve(import.meta.dirname, "../../catalog/tokens/export/dimension.json"), "utf8");
    expect(dim.includes("layout-page-inset"), "the export defines layout-page-inset: delete its declarations from packages/design-system/src/styles/pending-tokens.css").toBe(false);
  });

  it("is declared in no other file of the packages", () => {
    const own = resolve(import.meta.dirname, "../src/styles/pending-tokens.css");
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        ["node_modules", "dist", "storybook-static", "test"].includes(e.name) ? [] : e.isDirectory() ? walk(resolve(dir, e.name)) : /\.(css|tsx?|json)$/.test(e.name) ? [resolve(dir, e.name)] : [],
      );
    const hits = walk(resolve(import.meta.dirname, "../..")).filter((f) => f !== own && /--layout-page-inset\s*:/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
