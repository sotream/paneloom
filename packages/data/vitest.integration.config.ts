import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@paneloom/catalog": fileURLToPath(new URL("../catalog/src/index.ts", import.meta.url)) } },
  test: {
    include: ["test/**/*.integration.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
