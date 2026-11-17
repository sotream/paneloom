import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deriveSourceKey } from "../src/index.js";

// The same table is read by the frontend test (the hint in the dialog is what the server derives).
const cases = JSON.parse(readFileSync(new URL("../fixtures/source-keys.json", import.meta.url), "utf8")) as { name: string; taken?: string[]; key: string }[];

describe("deriveSourceKey", () => {
  it.each(cases)("$name -> $key", ({ name, taken, key }) => {
    const got = deriveSourceKey(name, taken ?? []);
    expect(got).toBe(key);
    expect(got).toMatch(/^[a-z][a-z0-9_]{0,31}$/);
    expect(taken ?? []).not.toContain(got);
  });
  it("walks _2 to _12 and accepts a set", () => {
    const taken = new Set<string>(["crm"]);
    for (let n = 2; n <= 12; n++) {
      const k = deriveSourceKey("CRM", taken);
      expect(k).toBe(`crm_${n}`);
      taken.add(k);
    }
  });
  it("always matches the key pattern, whatever the text", () => {
    for (const name of ["", " ", "_", "_a", "9", "-", "ß", "😀", "á", "ЇЇЇ", "x".repeat(500), "1".repeat(40), "a ".repeat(40)])
      expect(deriveSourceKey(name, [])).toMatch(/^[a-z][a-z0-9_]{0,31}$/);
  });
});
