import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/react-vite";
import type { Plugin } from "vite";
import { groupTokenFiles } from "../../catalog/src/token-files.js";
import { tokensToCss } from "../../catalog/src/tokens.js";

const TOKENS = "virtual:paneloom-tokens.css";
const EXPORT_DIR = new URL("../../catalog/tokens/export/", import.meta.url);
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Same approach as packages/frontend/vite.config.ts (copied: that config is not importable as a module).
const tokens: Plugin = {
  name: "paneloom-tokens",
  resolveId: (id) => (id === TOKENS ? TOKENS : undefined),
  load(id) {
    if (id !== TOKENS) return undefined;
    const files = readdirSync(EXPORT_DIR)
      .filter((name) => name.endsWith(".json"))
      .map((name) => ({ name, tree: JSON.parse(readFileSync(new URL(name, EXPORT_DIR), "utf8")) as unknown }));
    const { base, dark } = groupTokenFiles(files);
    // The token CSS scopes its variables to `:root`. Widening only the selectors lets a container with its own
    // data-theme (the side-by-side view) take the light or dark values; no value changes.
    const css = tokensToCss(base, dark);
    // Aliases (`--x: var(--y)`) are only in the base block, so under a dark container they would keep the value resolved
    // on `:root`. Declared again first in the dark block, they re-resolve there (later dark values still win).
    const aliases = (/^:root \{\n([\s\S]*?)\n\}/m.exec(css)?.[1] ?? "").split("\n").filter((l) => /^\s*--[\w-]+: var\([^;]+\);$/.test(l)).join("\n");
    // The interim token file of the design system (surface-hover and two dark overrides) gets the same widening, so a dark container takes them too.
    const widen = (text: string) => text.replace(/^:root \{/m, ':root, [data-theme="light"] {').replace(':root[data-theme="dark"] {', ':root[data-theme="dark"], [data-theme="dark"] {');
    const pending = widen(readFileSync(path("../../design-system/src/styles/pending-tokens.css"), "utf8"));
    return css
      .replace(/^:root \{/m, ':root, [data-theme="light"] {')
      .replace(':root[data-theme="dark"] {', `:root[data-theme="dark"], [data-theme="dark"] {\n${aliases}`) + pending;
  },
};

const config: StorybookConfig = {
  stories: ["../stories/*.stories.tsx"],
  framework: "@storybook/react-vite",
  addons: [],
  core: { disableTelemetry: true, enableCrashReports: false, disableWhatsNewNotifications: true },
  viteFinal(config) {
    config.plugins = [...(config.plugins ?? []), tokens];
    const alias = [
      { find: "@paneloom/design-system/styles.css", replacement: path("../../design-system/src/styles.css") },
      { find: /^@paneloom\/catalog\/date-format$/, replacement: path("../../catalog/src/date-format.ts") },
      { find: /^@paneloom\/design-system$/, replacement: path("../../design-system/src/index.ts") },
    ];
    config.resolve = { ...config.resolve, alias: [...(Array.isArray(config.resolve?.alias) ? config.resolve.alias : []), ...alias] };
    return config;
  },
};

export default config;
