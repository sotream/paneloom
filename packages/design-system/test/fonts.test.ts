import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readStyle, styleFiles, stylesDir } from "./helpers.js";

const fontsDir = resolve(import.meta.dirname, "../fonts");
const fontsCss = readStyle("fonts.css");
const files = [...fontsCss.matchAll(/url\("([^"]+)"\)/g)].map((m) => basename(m[1] as string));
const families = [...fontsCss.matchAll(/font-family:\s*"([^"]+)"/g)].map((m) => m[1]);

describe("self-hosted fonts", () => {
  it("declares exactly Geist and Geist Mono", () => {
    expect([...families].sort()).toEqual(["Geist", "Geist Mono"]);
  });

  // The designer's export is not in the repository (docs/spec.md D4); check the family names against the newest local one.
  const exportsDir = resolve(import.meta.dirname, "../../../design-exports");
  const dirs = existsSync(exportsDir) ? readdirSync(exportsDir).filter((d) => existsSync(join(exportsDir, d, "typography.json"))).sort() : [];
  it.skipIf(dirs.length === 0)("the families equal the family names in the newest local export", () => {
    const tokens = readFileSync(join(exportsDir, dirs[dirs.length - 1] as string, "typography.json"), "utf8");
    const named = new Set([...tokens.matchAll(/"fontFamily":\s*"([^"]+)"/g)].map((m) => m[1]));
    expect([...named].sort()).toEqual([...families].sort());
  });

  it("every file exists and equals the checksum in SOURCES.md", () => {
    const sources = readFileSync(join(fontsDir, "SOURCES.md"), "utf8");
    expect(files.length).toBe(2);
    for (const f of files) {
      expect(existsSync(join(fontsDir, f)), f).toBe(true);
      const sum = createHash("sha256").update(readFileSync(join(fontsDir, f))).digest("hex");
      expect(sources, f).toContain(`\`${f}\``);
      expect(sources, f).toContain(sum);
    }
  });

  it("ships the licence and the source note next to the files, with the OFL text", () => {
    expect(readFileSync(join(fontsDir, "OFL.txt"), "utf8")).toContain("SIL Open Font License, Version 1.1");
    expect(existsSync(join(fontsDir, "SOURCES.md"))).toBe(true);
  });

  it("uses relative urls only and no network reference in any stylesheet", () => {
    for (const f of styleFiles) expect(readFileSync(join(stylesDir, f), "utf8"), f).not.toMatch(/https?:\/\//);
    for (const m of fontsCss.matchAll(/url\("([^"]+)"\)/g)) expect(m[1]).toMatch(/^\.\.?\//);
  });

  it("styles.css imports fonts.css and sets font-display swap", () => {
    expect(readFileSync(resolve(import.meta.dirname, "../src/styles.css"), "utf8")).toContain("./styles/fonts.css");
    expect(fontsCss.match(/font-display:\s*swap/g)?.length).toBe(2);
  });
});
