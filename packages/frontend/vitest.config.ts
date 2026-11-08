import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@paneloom\/catalog$/, replacement: src("../catalog/src/index.ts") },
      { find: /^@paneloom\/design-system$/, replacement: src("../design-system/src/index.ts") },
    ],
  },
  test: { testTimeout: 30_000, hookTimeout: 60_000, include: ["test/**/*.test.{ts,tsx}"], environment: "jsdom", setupFiles: ["test/setup.ts"] },
});
