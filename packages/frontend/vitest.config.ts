import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // the light entry of the catalog: no zod, so the bundle stays small (see `imports.test.ts`)
      { find: /^@paneloom\/catalog\/date-format$/, replacement: src("../catalog/src/date-format.ts") },
      { find: /^@paneloom\/catalog\/describe-query$/, replacement: src("../catalog/src/describe-query.ts") },
      { find: /^@paneloom\/catalog\/close-empty-rows$/, replacement: src("../catalog/src/close-empty-rows.ts") },
      { find: /^@paneloom\/catalog\/source-key$/, replacement: src("../catalog/src/source-key.ts") },
      { find: /^@paneloom\/catalog\/display-order$/, replacement: src("../catalog/src/display-order.ts") },
      { find: /^@paneloom\/catalog\/reading$/, replacement: src("../catalog/src/reading.ts") },
      { find: /^@paneloom\/catalog$/, replacement: src("../catalog/src/index.ts") },
      { find: /^@paneloom\/design-system$/, replacement: src("../design-system/src/index.ts") },
    ],
  },
  test: { testTimeout: 30_000, hookTimeout: 60_000, include: ["test/**/*.test.{ts,tsx}"], environment: "jsdom", setupFiles: ["test/setup.ts"] },
});
