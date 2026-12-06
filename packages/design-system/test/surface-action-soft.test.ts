import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { exportCss, parseRules, readStyle } from "./helpers.js";

const dir = resolve(import.meta.dirname, "../../catalog/tokens/export");
type Tree = Record<string, Record<string, { $value: string }>>;
const exported = (theme: "light" | "dark", name: string) => (JSON.parse(readFileSync(resolve(dir, `color.${theme}.json`), "utf8")) as Tree).color?.[name]?.$value;

const rules = parseRules(readStyle("pending-tokens.css"));
const rootBlock = rules.find((r) => r.selector === ":root")?.body ?? "";
const darkBlocks = rules.filter((r) => r.selector.includes("data-theme"));
const declared = (body: string, name: string) => body.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim();

describe("surface-action-soft is interim in pending-tokens.css", () => {
  it("defines both tokens in :root with the light values", () => {
    expect(declared(rootBlock, "--color-surface-action-soft")).toBe("#E6DACF");
    expect(declared(rootBlock, "--color-surface-action-soft-hover")).toBe("#D9CBBE");
  });

  it("defines both tokens in both dark blocks, with the selectors of the generated token CSS", () => {
    expect(darkBlocks.map((r) => r.selector)).toEqual([':root[data-theme="dark"]', ':root:not([data-theme="light"])']);
    for (const b of darkBlocks) {
      expect(exportCss()).toContain(b.selector);
      expect(declared(b.body, "--color-surface-action-soft")).toBe("#34353A");
      expect(declared(b.body, "--color-surface-action-soft-hover")).toBe("#3F4045");
    }
  });

  it("The export arrives: fails naming pending-tokens.css when the export defines either token", () => {
    const todo = (why: string) => `${why}: delete the surface-action-soft declarations from packages/design-system/src/styles/pending-tokens.css`;
    for (const theme of ["light", "dark"] as const) {
      for (const name of ["surface-action-soft", "surface-action-soft-hover"]) expect(exported(theme, name), todo(`the export defines ${name} (${theme})`)).toBeUndefined();
    }
  });
});
