// Writes seeds/erp.sql and seeds/enterprise.sql from the generator. Node runs the TypeScript file directly: it imports no other module at run time.
import { writeFileSync } from "node:fs";
import { URL } from "node:url";
import { generateSeed, generatedSeedNames } from "../src/generated-seeds.ts";

for (const name of generatedSeedNames) writeFileSync(new URL(`../seeds/${name}.sql`, import.meta.url), generateSeed(name).sql);
