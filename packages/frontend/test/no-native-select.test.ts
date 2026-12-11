import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.tsx?$/.test(f) ? [join(dir, f)] : []));

it("no native <select> element is left in the frontend or the design system: every select opens the custom menu (#1029)", () => {
  const found = [...files(join(__dirname, "../src")), ...files(join(__dirname, "../../design-system/src"))].filter((f) => /<select[\s>]/.test(readFileSync(f, "utf8")));
  expect(found).toEqual([]);
});
