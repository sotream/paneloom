import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@paneloom/catalog": fileURLToPath(new URL("../catalog/src/index.ts", import.meta.url)) } },
  test: { include: ["test/**/*.test.ts"], exclude: ["test/**/*.integration.test.ts"], execArgv: ["--expose-gc"] },
});
