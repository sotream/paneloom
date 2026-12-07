import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: [
      { find: /^@paneloom\/catalog$/, replacement: src("../catalog/src/index.ts") },
      { find: /^@paneloom\/catalog\/date-format$/, replacement: src("../catalog/src/date-format.ts") },
    ] },
  test: { include: ["test/**/*.test.{ts,tsx}"], environment: "jsdom", setupFiles: ["test/setup.ts"] },
});
