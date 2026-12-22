import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: [{ find: /^@paneloom\/catalog$/, replacement: fileURLToPath(new URL("../catalog/src/index.ts", import.meta.url)) }] },
  // The size sweeps of the selection prompt are CPU-bound and pass 5 s on a loaded CI runner.
  test: { testTimeout: 30_000, hookTimeout: 60_000, include: ["test/**/*.test.ts"], exclude: ["test/**/*.integration.test.ts"] },
});
