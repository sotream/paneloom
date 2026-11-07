import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { groupTokenFiles } from "./token-files.js";
import { TokenError, tokensToCss } from "./tokens.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const input = process.argv[2] ?? resolve(root, "tokens/export");
const output = process.argv[3] ?? resolve(root, "dist/tokens.css");

// A failed run must leave no output behind, not even one from an earlier run.
rmSync(output, { force: true });
try {
  let css: string;
  if (existsSync(input) && statSync(input).isDirectory()) {
    // Directory mode: several files per theme, merged by name (see groupTokenFiles).
    const files = readdirSync(input)
      .filter((name) => name.endsWith(".json"))
      .map((name) => {
        try {
          return { name, tree: JSON.parse(readFileSync(join(input, name), "utf8")) as unknown };
        } catch {
          throw new TokenError(`${name}: not valid JSON`);
        }
      });
    const { base, dark } = groupTokenFiles(files);
    css = tokensToCss(base, dark);
  } else {
    // File mode: one base file, and the dark theme from a fourth argument or tokens.dark.json beside it.
    const darkInput = process.argv[4] ?? resolve(dirname(input), "tokens.dark.json");
    const hasDark = process.argv[4] !== undefined || existsSync(darkInput);
    css = tokensToCss(
      JSON.parse(readFileSync(input, "utf8")),
      hasDark ? JSON.parse(readFileSync(darkInput, "utf8")) : undefined,
    );
  }
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, css);
} catch (err) {
  console.error(`tokens: ${err instanceof TokenError ? err.message : String(err)}`);
  process.exit(1);
}
