import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TokenError, tokensToCss } from "./tokens.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const input = process.argv[2] ?? resolve(root, "tokens/tokens.json");
const output = process.argv[3] ?? resolve(root, "dist/tokens.css");

// A failed run must leave no output behind, not even one from an earlier run.
rmSync(output, { force: true });
try {
  const css = tokensToCss(JSON.parse(readFileSync(input, "utf8")));
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, css);
} catch (err) {
  console.error(`tokens: ${err instanceof TokenError ? err.message : String(err)}`);
  process.exit(1);
}
