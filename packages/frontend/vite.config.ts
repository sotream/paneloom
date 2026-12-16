import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { groupTokenFiles } from "../catalog/src/token-files.js";
import { tokensToCss } from "../catalog/src/tokens.js";

const TOKENS = "virtual:paneloom-tokens.css";
const EXPORT_DIR = new URL("../catalog/tokens/export/", import.meta.url);

// The designer's token export becomes CSS variables at build time, light and dark, so `pnpm check` needs no built catalog.
const tokens: Plugin = {
  name: "paneloom-tokens",
  resolveId: (id) => (id === TOKENS ? TOKENS : undefined),
  load(id) {
    if (id !== TOKENS) return undefined;
    const files = readdirSync(EXPORT_DIR)
      .filter((name) => name.endsWith(".json"))
      .map((name) => ({ name, tree: JSON.parse(readFileSync(new URL(name, EXPORT_DIR), "utf8")) as unknown }));
    const { base, dark } = groupTokenFiles(files);
    const css = tokensToCss(base, dark);
    // the sign-in canvas is dark in either theme: the dark values again under a class (the colour and data collections).
    // An alias (`--a: var(--b)`) resolves where it is declared, so the light aliases are declared again there too, or they keep the light value.
    const darkBlock = /:root\[data-theme="dark"\] \{\n([\s\S]*?)\n\}/.exec(css);
    if (!darkBlock) return css;
    const name = (line: string) => line.trim().split(":")[0] ?? "";
    const inDark = new Set((darkBlock[1] ?? "").split("\n").map(name));
    const aliases = (/^:root \{\n([\s\S]*?)\n\}/m.exec(css)?.[1] ?? "").split("\n").filter((line) => line.includes("var(--") && !inDark.has(name(line)));
    return `${css}.force-dark {\n${[darkBlock[1] ?? "", ...aliases].join("\n")}\n}\n`;
  },
};

// The Geist preload of index.html names the design-system file. A build rewrites it to the hashed asset that the @font-face URL also points to (checked: same file name);
// the dev server cannot resolve a path outside the app, so it gets the /@fs/ URL of the same file.
const geistPreload: Plugin = {
  name: "paneloom-geist-preload",
  transformIndexHtml: {
    order: "pre",
    handler(html, ctx) {
      if (!ctx.server) return html;
      const file = fileURLToPath(new URL("../design-system/src/fonts/Geist-Variable.woff2", import.meta.url));
      return html.replace('href="../design-system/src/fonts/Geist-Variable.woff2"', `href="/@fs${file}"`);
    },
  },
};

// The design-system stylesheet and its fonts and the components come from the source, so a build does not need a built design-system.
export default defineConfig({
  plugins: [react(), tokens, geistPreload],
  resolve: {
    alias: [
      { find: /^@paneloom\/catalog\/date-format$/, replacement: fileURLToPath(new URL("../catalog/src/date-format.ts", import.meta.url)) },
      { find: /^@paneloom\/catalog\/describe-query$/, replacement: fileURLToPath(new URL("../catalog/src/describe-query.ts", import.meta.url)) },
      { find: /^@paneloom\/catalog\/rows$/, replacement: fileURLToPath(new URL("../catalog/src/rows.ts", import.meta.url)) },
      { find: /^@paneloom\/catalog\/source-key$/, replacement: fileURLToPath(new URL("../catalog/src/source-key.ts", import.meta.url)) },
      { find: /^@paneloom\/catalog\/display-order$/, replacement: fileURLToPath(new URL("../catalog/src/display-order.ts", import.meta.url)) },
      { find: /^@paneloom\/catalog\/reading$/, replacement: fileURLToPath(new URL("../catalog/src/reading.ts", import.meta.url)) },
      { find: "@paneloom/design-system/styles.css", replacement: fileURLToPath(new URL("../design-system/src/styles.css", import.meta.url)) },
      { find: /^@paneloom\/design-system$/, replacement: fileURLToPath(new URL("../design-system/src/index.ts", import.meta.url)) },
    ],
  },
});
