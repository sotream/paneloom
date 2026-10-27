import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generatedFiles } from "./generate.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const [rel, content] of generatedFiles()) {
  const file = resolve(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
