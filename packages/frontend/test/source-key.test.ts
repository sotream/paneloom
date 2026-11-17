import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { deriveSourceKey } from "@paneloom/catalog/source-key";

// The table the catalog test reads: the hint in the dialog is the key the server derives, from the entry that holds no zod.
const cases = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../catalog/fixtures/source-keys.json"), "utf8")) as { name: string; taken?: string[]; key: string }[];

it.each(cases)("$name -> $key", ({ name, taken, key }) => {
  expect(deriveSourceKey(name, taken ?? [])).toBe(key);
});
