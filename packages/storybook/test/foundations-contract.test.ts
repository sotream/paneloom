import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Foundations pages read the token export; the Contract stories read the catalog. Neither holds a value of its own.
const stories = resolve(import.meta.dirname, "../stories");
const read = (f: string) => readFileSync(join(stories, f), "utf8");
const HEX_OR_RGB = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;

describe("Foundations pages", () => {
  it("Colors, Typography and Spacing & sizes hold no hex colour, rgb() or token value of their own", () => {
    for (const f of ["Colors.stories.tsx", "Typography.stories.tsx", "SpacingAndSizes.stories.tsx", "tokens.tsx"]) {
      expect(read(f), f).not.toMatch(HEX_OR_RGB);
    }
  });

  it("the three pages read the export through the one shared reader", () => {
    for (const f of ["Colors.stories.tsx", "Typography.stories.tsx", "SpacingAndSizes.stories.tsx", "Motion.stories.tsx"]) {
      expect(read(f), f).toContain('from "./tokens.js"');
    }
    expect(read("tokens.tsx")).toContain("catalog/tokens/export");
    expect(read("tokens.tsx")).toContain("groupTokenFiles");
  });

  it("the motion tokens come first on the Motion page", () => {
    const first = [...read("Motion.stories.tsx").matchAll(/^export const (\w+)/gm)].map((m) => m[1]);
    expect(first[0]).toBe("Tokens");
  });
});

describe("Contract stories", () => {
  const five = ["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"];

  it("each of the five has a Contract story first, reading the catalog", () => {
    for (const name of five) {
      const first = [...read(`${name}.stories.tsx`).matchAll(/^export const (\w+)/gm)].map((m) => m[1])[0];
      expect(first, name).toBe("Contract");
      expect(read(`${name}.stories.tsx`), name).toContain(`<ContractPage name="${name}">`);
    }
  });

  it("the contract reads catalog entries and limits, and holds no copy of the usage text", () => {
    const text = read("contract.tsx");
    expect(text).toContain('from "@paneloom/catalog"');
    for (const field of ["catalog[name]", "BAR_CHART_MAX_CATEGORIES", "FILTER_MAX_VALUES", "MAX_TABLE_COLUMNS", "layoutRules"]) {
      if (field === "catalog[name]") expect(text).toContain("catalog[name]");
      else expect(text).toContain(field);
    }
    expect(text).not.toMatch(/Records or many fields|One headline number/);
  });

  it("the limits outside the schema are exported from the catalog", () => {
    const index = readFileSync(resolve(import.meta.dirname, "../../catalog/src/index.ts"), "utf8");
    expect(index).toContain("BAR_CHART_MAX_CATEGORIES");
    expect(index).toContain("MAX_TABLE_COLUMNS");
  });
});
