import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { groupTokenFiles } from "../../catalog/src/token-files.js";
import { tokensToCss } from "../../catalog/src/tokens.js";

export const stylesDir = resolve(import.meta.dirname, "../src/styles");
export const styleFiles = readdirSync(stylesDir).filter((f) => f.endsWith(".css"));
export const readStyle = (file: string) => readFileSync(join(stylesDir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
export const allStyles = () => styleFiles.map(readStyle).join("\n");

/**
 * The names a stylesheet reads with a fallback and the export does not define: `notice.css` reads the two status colours until the designer's export has them
 * (`TODO(token-export)`; a test in dialog-notice.test.ts fails when it has), and `dialog.css` reads the app's layer `--z-modal` (the frontend's, a test keeps the fallback equal).
 */
export const NAMED_FALLBACKS = ["--color-status-success", "--color-status-warning", "--z-modal"] as const;

/** Variable names a stylesheet uses but neither defines itself nor finds in `available`. */
export function missingVariables(css: string, available: ReadonlySet<string>): string[] {
  const defined = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1] as string));
  const used = [...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1] as string);
  return [...new Set(used)].filter((n) => !defined.has(n) && !available.has(n)).sort();
}

export const cssNames = (css: string) => new Set([...css.matchAll(/^\s+(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1] as string));

const NS = "com.example.styles"; // a neutral extension namespace; the code never depends on a name
const color = (v: string) => ({ $type: "color", $value: v });
const dim = (v: string) => ({ $type: "dimension", $value: v });
const text = (extra = {}, ext?: unknown) => ({
  $type: "typography",
  $value: { fontFamily: "Example Sans", fontSize: "12px", fontWeight: 400, lineHeight: 1.3, letterSpacing: "0em", ...extra },
  ...(ext === undefined ? {} : { $extensions: ext }),
});
const layer = (c: string, spread: string) => ({ color: c, offsetX: "0px", offsetY: "0px", blur: "0px", spread });

/** Neutral values, the same names and shapes as the designer's export. Written by hand: not her file. */
export function fixtureCss(): string {
  const c = (names: string[]) => Object.fromEntries(names.map((n) => [n, color("#808080")]));
  return tokensToCss({
    color: c([
      "text-default", "text-muted", "text-subtle", "surface-hover", "surface-action-soft", "surface-action-soft-hover", "text-inverse", "surface-default", "surface-canvas", "surface-sunken",
      "surface-inverse", "surface-inverse-hover", "surface-inverse-disabled", "surface-skeleton", "surface-skeleton-strong", "surface-popover",
      "border-default", "border-strong", "border-control", "text-on-accent", "surface-scrim", "icon-inverse", "accent-fill", "accent-wash", "status-error", "status-error-hover", "icon-default", "icon-muted", "icon-subtle",
    ]),
    motion: {
      ...Object.fromEntries(["fast", "hover", "base", "slow", "chart", "gesture", "transition", "reveal"].map((n) => [`motion-duration-${n}`, { $type: "duration", $value: "100ms" }])),
      "motion-stagger": { $type: "duration", $value: "50ms" },
      ...Object.fromEntries(["standard", "enter", "exit", "emphasized", "reveal"].map((n) => [`motion-ease-${n}`, { $type: "cubicBezier", $value: [0.2, 0, 0, 1] }])),
    },
    dimension: Object.fromEntries(
      ["space-1", "space-2", "space-3", "space-4", "space-5", "space-6", "space-7", "space-8", "size-control-m", "size-control-l", "size-control-s", "size-icon", "radius-control", "radius-widget", "radius-mark", "layout-widget-padding", "size-dialog", "size-dialog-form", "border-width-emphasis"].map(
        (n) => [n, dim("4px")],
      ),
    ),
    data: {
      "semantic-favourable": color("#808080"),
      "semantic-unfavourable": color("#808080"),
      "semantic-neutral": { $type: "color", $value: "{color.text-subtle}" },
      "semantic-threshold": color("#808080"),
      "series-1": color("#808080"),
      "series-2": color("#808080"),
      "series-3": color("#808080"),
      "series-4": color("#808080"),
      "series-5": color("#808080"),
      "series-context": color("#808080"),
      "series-other": color("#808080"),
      "threshold-wash": color("#808080"),
      "threshold-hatch": color("#808080"),
      "chart-grid": color("#808080"),
    },
    typography: {
      caption: text(),
      "kpi-xl": text({ fontSize: "44px", fontWeight: 500 }, { [NS]: { fontVariantNumeric: "proportional-nums" } }),
      "kpi-m": text({ fontSize: "28px", fontWeight: 500 }, { [NS]: { fontVariantNumeric: "proportional-nums" } }),
      title: text(), heading: text(), "page-title": text(), display: text({ fontSize: "44px", fontWeight: 500 }), body: text(), "body-strong": text(), label: text(), control: text(), code: text({ fontFamily: "Example Mono" }),
      data: text({}, { [NS]: { fontVariantNumeric: "tabular-nums" } }),
      axis: text({}, { [NS]: { fontVariantNumeric: "tabular-nums" } }),
    },
    effect: {
      "focus-ring-canvas": { $type: "shadow", $value: [layer("{color.surface-canvas}", "2px"), layer("{color.text-default}", "4px")] },
      "focus-ring-surface": { $type: "shadow", $value: [layer("{color.surface-default}", "2px"), layer("{color.text-default}", "4px")] },
      "shadow-popover": { $type: "shadow", $value: [layer("{color.border-strong}", "0px")] },
      "open-ring": { $type: "shadow", $value: [layer("{color.accent-wash}", "2px")] },
    },
  });
}

/** The designer's committed export, converted the way the build converts it. */
export function exportCss(): string {
  const dir = resolve(import.meta.dirname, "../../catalog/tokens/export");
  const files = readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .map((name) => ({ name, tree: JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown }));
  const { base, dark } = groupTokenFiles(files);
  return tokensToCss(base, dark);
}

export type Rule = { selector: string; body: string; reduced: boolean };

/** The rules of a (comment-free) stylesheet, flat, with `reduced` true for the ones inside `@media (prefers-reduced-motion: reduce)`. */
export function parseRules(css: string): Rule[] {
  const out: Rule[] = [];
  const walk = (text: string, reduced: boolean) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}") depth--;
        j++;
      }
      const head = text.slice(i, open).trim();
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith("@media")) walk(body, reduced || head.includes("prefers-reduced-motion: reduce"));
      else if (!head.startsWith("@")) out.push({ selector: head, body: body.trim(), reduced });
      i = j;
    }
  };
  walk(css, false);
  return out;
}

/** The body of the one rule of `file` whose selector list holds `selector` as one of its items (outside the reduced block unless `reduced`). */
export function declarations(file: string, selector: string, reduced = false): string {
  const hits = parseRules(readStyle(file)).filter((r) => r.reduced === reduced && r.selector.split(",").map((s) => s.trim()).includes(selector));
  if (hits.length === 0) throw new Error(`${file}: no rule for ${selector}`);
  return hits.map((r) => r.body).join(" ");
}
