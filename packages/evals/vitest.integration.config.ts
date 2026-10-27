import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@paneloom\/catalog$/, replacement: src("../catalog/src/index.ts") },
      { find: /^@paneloom\/data$/, replacement: src("../data/src/index.ts") },
      { find: /^@paneloom\/model$/, replacement: src("../model/src/index.ts") },
    ],
  },
  test: {
    include: ["test/**/*.integration.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
