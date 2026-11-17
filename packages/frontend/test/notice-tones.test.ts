import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(import.meta.dirname, "../src");
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.(tsx?|css)$/.test(e.name) ? [join(d, e.name)] : []));
const all = files(src).map((f) => [f.slice(src.length + 1), readFileSync(f, "utf8")] as const);

describe("one Dialog and one Notice, the design system's", () => {
  it("no Notice tone is `warn` or `danger`, and the note types have no such member", () => {
    for (const [f, text] of all) {
      expect(text, f).not.toMatch(/<Notice[^>]*tone="(warn|danger)"/);
      expect(text, f).not.toMatch(/tone:\s*"(warn|danger)"/);
      expect(text, f).not.toMatch(/"warn"\s*\|\s*"danger"|"danger"\s*\|\s*"warn"/);
    }
  });
  it("no markup or stylesheet of an own dialog or notice is left", () => {
    for (const [f, text] of all) {
      expect(text, f).not.toMatch(/className="(backdrop|dialog)"/);
      expect(text, f).not.toMatch(/notice-(info|warn|danger|success|heading)/);
      if (f.endsWith(".css")) expect(text, f).not.toMatch(/^\.(notice|backdrop|dialog)(?![\w-])/m);
    }
  });
  it("`Dialog` and `Notice` come from the design system (through ui)", () => {
    const ui = readFileSync(join(src, "ui/index.tsx"), "utf8");
    expect(ui).toMatch(/export \{[^}]*\bDialog\b[^}]*\bNotice\b[^}]*\} from "@paneloom\/design-system"/);
    expect(ui).not.toMatch(/function (Dialog|Notice)\b/);
  });
});
