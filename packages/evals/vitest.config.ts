import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@paneloom\/catalog$/, replacement: src("../catalog/src/index.ts") },
      { find: /^@paneloom\/data$/, replacement: src("../data/src/index.ts") },
      { find: /^@paneloom\/model$/, replacement: src("../model/src/index.ts") },
      { find: /^@paneloom\/model\/testing$/, replacement: src("../model/src/testing/index.ts") },
    ],
  },
  test: { testTimeout: 30_000, hookTimeout: 60_000, include: ["test/**/*.test.ts"], exclude: ["test/**/*.integration.test.ts", "test/**/*.aw.test.ts"], passWithNoTests: true },
});
