import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { tokensToCss } from "../catalog/src/tokens.js";

const TOKENS = "virtual:paneloom-tokens.css";

// The catalog tokens become CSS variables at build time (--layout-columns, ...), so `pnpm check` needs no built catalog.
const tokens: Plugin = {
  name: "paneloom-tokens",
  resolveId: (id) => (id === TOKENS ? TOKENS : undefined),
  load(id) {
    if (id !== TOKENS) return undefined;
    const file = new URL("../catalog/tokens/tokens.json", import.meta.url);
    return tokensToCss(JSON.parse(readFileSync(file, "utf8")));
  },
};

export default defineConfig({ plugins: [react(), tokens] });
