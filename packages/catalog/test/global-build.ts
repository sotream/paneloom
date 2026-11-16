import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

/**
 * Builds `dist/` once, before any test file runs. The generator CLI tests run `node dist/tokens-cli.js`; they used to compile it themselves, five times from
 * three test files in parallel workers, so one worker could rewrite (truncate and write) a file of `dist/` while another was loading it.
 */
export default function setup(): void {
  execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.build.json"], { cwd: resolve(import.meta.dirname, ".."), stdio: "pipe" });
}
