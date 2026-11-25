import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { declarations, readStyle } from "./helpers.js";

const exportDir = resolve(import.meta.dirname, "../../catalog/tokens/export");
const token = (file: string, group: string, name: string): string | undefined =>
  (JSON.parse(readFileSync(resolve(exportDir, file), "utf8")) as Record<string, Record<string, { $value: string }>>)[group]?.[name]?.$value;
const FILES = ["dialog.css", "notice.css", "version-row.css", "radio.css", "combobox.css", "grant-row.css"] as const;
const raw = (f: string) => readFileSync(resolve(import.meta.dirname, "../src/styles", f), "utf8");

/** The fallback of a status colour is stale when the export has the token and the stylesheet still reads the data colour: the real token wins at once, so the fallback must go. */
export function staleFallbacks(css: string, inExport: (name: string) => boolean): string[] {
  return ["status-success", "status-warning"].filter((n) => inExport(n) && css.includes(`var(--color-${n},`));
}

describe("Dialog and Notice stylesheets: no literals", () => {
  /** Declarations of the named custom properties that hold a size with no token (the two widths, the 2 px edge, the 372 px list body, the 84 px right area of a row) are the only size literals. */
  const NAMED = /--pl-(?:dialog-width|dialog-width-form|dialog-list-body|version-row-end|notice-edge|radio-size|radio-dot|radio-option-min|listbox-max|level-select-width|level-select-list|select-menu-min|select-menu-list)\s*:\s*\d+px\s*;/g;
  const problems = (file: string, css: string): string[] => {
    const out: string[] = [];
    const lines = css.replace(NAMED, "").split("\n");
    lines.forEach((line, i) => {
      const at = `${file}:${i + 1}: ${line.trim()}`;
      if (/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab|lch|color-mix)\(/.test(line)) out.push(`colour literal ${at}`);
      if (/:\s*(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple)\b/.test(line)) out.push(`named colour ${at}`);
      if (/\bopacity\s*:/.test(line)) out.push(`opacity ${at}`);
      if (/\d(?:ms|s)\b/.test(line.replace(/\b0s\b/g, "")) || /cubic-bezier\(/.test(line)) out.push(`duration or curve literal ${at}`);
      // a hairline border (1 px, `border: 1px solid <token>`) is not a design size; every other size is a token or a named property
      if (/\b\d*\.?\d+(?:px|rem|em|vh|vw)\b/.test(line.replace(/\bborder(?:-left|-top)?:\s*1px solid\b/, ""))) out.push(`size literal ${at}`);
    });
    return out;
  };

  for (const f of FILES) {
    it(`${f} has no colour, opacity, duration, curve or size literal outside the named properties`, () => {
      expect(problems(f, readStyle(f))).toEqual([]);
    });
  }

  it("names the file and the line of a literal (the scan is not vacuous)", () => {
    expect(problems("x.css", ".a {\n  color: #fff;\n}")).toEqual(["colour literal x.css:2: color: #fff;"]);
    expect(problems("x.css", ".a { width: 440px; }")).toHaveLength(1);
    expect(problems("x.css", ".a { --pl-dialog-width: 440px; width: var(--pl-dialog-width); }")).toEqual([]);
    expect(problems("x.css", ".a { animation: k 150ms; opacity: 0.5; }")).toHaveLength(2);
    expect(problems("x.css", ".a { color: rgba(0, 0, 0, 0.4); }")).toHaveLength(1);
    expect(problems("x.css", ".a { background: white; }")).toHaveLength(1);
  });

  it("the sizes are the export's tokens: size-dialog (440), size-dialog-form (480) and border-width-emphasis (2 px)", () => {
    expect(readStyle("dialog.css")).toMatch(/--pl-dialog-width:\s*var\(--size-dialog\);\s*--pl-dialog-width-form:\s*var\(--size-dialog-form\);/);
    expect(readStyle("notice.css")).toMatch(/--pl-notice-edge:\s*var\(--border-width-emphasis\);/);
  });
});

describe("the two status colours of the Notice", () => {
  const css = readStyle("notice.css");
  it("reads them directly from the export tokens, with no fallback and no marker", () => {
    expect(css).toMatch(/--pl-notice-success:\s*var\(--color-status-success\);/);
    expect(css).toMatch(/--pl-notice-warning:\s*var\(--color-status-warning\);/);
    expect(raw("notice.css")).not.toContain("TODO(token-export)");
  });

  it("no fallback stands in for a token the export has (fails here, naming it, if one comes back)", () => {
    const has = (n: string) => ["color.light.json", "color.dark.json"].some((f) => token(f, "color", n) !== undefined);
    expect(staleFallbacks(css, has), "the export has the token: read it directly in notice.css and delete the fallback and the TODO").toEqual([]);
  });

  it("detects a stale fallback (the check is not vacuous)", () => {
    const withFallbacks =
      ".a { --pl-notice-success: var(--color-status-success, var(--data-semantic-favourable)); --pl-notice-warning: var(--color-status-warning, var(--data-semantic-threshold)); }";
    expect(staleFallbacks(withFallbacks, (n) => n === "status-success")).toEqual(["status-success"]);
    expect(staleFallbacks(withFallbacks, () => true)).toEqual(["status-success", "status-warning"]);
    expect(staleFallbacks(withFallbacks, () => false)).toEqual([]);
    expect(staleFallbacks(css, () => true)).toEqual([]);
    expect(staleFallbacks(".a { color: var(--color-status-success); }", () => true)).toEqual([]);
  });

  it("the export tokens carry the designer's values in both themes (the same as the data colours)", () => {
    for (const theme of ["light", "dark"] as const) {
      const color = (n: string) => token(`color.${theme}.json`, "color", n);
      const data = (n: string) => token(`data.${theme}.json`, "data", n);
      expect(color("status-success")).toBe(theme === "light" ? "#1c7347" : "#4cb883");
      expect(color("status-warning")).toBe(theme === "light" ? "#a55700" : "#f0a040");
      expect(color("status-success")).toBe(data("semantic-favourable"));
      expect(color("status-warning")).toBe(data("semantic-threshold"));
    }
  });
});

describe("Dialog stylesheet", () => {
  it("the scrim is surface-scrim over the viewport, at the app's modal layer", () => {
    const scrim = declarations("dialog.css", ".pl-dialog__scrim");
    expect(scrim).toMatch(/position: fixed; inset: 0/);
    expect(scrim).toMatch(/background: var\(--color-surface-scrim\)/);
    expect(scrim).toMatch(/z-index: var\(--z-modal, 40\)/);
    expect(scrim).toMatch(/padding: var\(--space-4\)/);
    expect(scrim).toMatch(/overflow: hidden/);
  });

  it("the --z-modal fallback is the frontend's value", () => {
    const ui = readFileSync(resolve(import.meta.dirname, "../../frontend/src/ui/ui.css"), "utf8");
    const app = /--z-modal:\s*(\d+)/.exec(ui)?.[1];
    const fallback = /var\(--z-modal,\s*(\d+)\)/.exec(readStyle("dialog.css"))?.[1];
    expect(app).toBeDefined();
    expect(fallback).toBe(app);
  });

  it("the box is surface-popover with a border-strong hairline, radius-widget, shadow-popover, space-5 padding and a space-4 column that never scrolls as a whole", () => {
    const box = declarations("dialog.css", ".pl-dialog");
    for (const re of [
      /background: var\(--color-surface-popover\)/, /color: var\(--color-text-default\)/, /border: 1px solid var\(--color-border-strong\)/, /border-radius: var\(--radius-widget\)/,
      /box-shadow: var\(--effect-shadow-popover\)/, /padding: var\(--space-5\)/, /gap: var\(--space-4\)/, /flex-direction: column/, /max-height: 100%/, /overflow: hidden/,
      /--ring-offset: var\(--color-surface-popover\)/, /max-width: 100%/, /width: var\(--pl-dialog-width\)/,
    ]) expect(box).toMatch(re);
    expect(declarations("dialog.css", ".pl-dialog--wide")).toMatch(/width: var\(--pl-dialog-width-form\)/);
  });

  it("the header, the title, the footer and the form follow the designer's layout", () => {
    expect(declarations("dialog.css", ".pl-dialog__header")).toMatch(/gap: var\(--space-2\)/);
    expect(declarations("dialog.css", ".pl-dialog__title")).toMatch(/flex: 1 1 0/);
    const footer = declarations("dialog.css", ".pl-dialog__footer");
    expect(footer).toMatch(/justify-content: flex-end/);
    expect(footer).toMatch(/gap: var\(--space-2\)/);
    expect(footer).toMatch(/padding-top: var\(--space-1\)/);
    expect(declarations("dialog.css", ".pl-dialog__start")).toMatch(/margin-right: auto/);
    expect(declarations("dialog.css", ".pl-dialog > form")).toMatch(/gap: var\(--space-4\)/);
  });

  it("the body is body text in text-muted and a name in it is body-strong in text-default", () => {
    const css = readStyle("dialog.css");
    expect(css).toMatch(/:where\(\.pl-dialog > p[^)]*\)\s*\{[^}]*color: var\(--color-text-muted\)[^}]*--typography-body-font-size/);
    expect(declarations("dialog.css", ".pl-dialog strong")).toMatch(/color: var\(--color-text-default\)[^}]*--typography-body-strong-font-size/);
  });

  it("the token row is on surface-sunken with the code style, one line with an ellipsis, and the meta line is text-subtle", () => {
    const row = declarations("dialog.css", ".pl-token__row");
    expect(row).toMatch(/background: var\(--color-surface-sunken\)/);
    expect(row).toMatch(/border-radius: var\(--radius-control\)/);
    expect(row).toMatch(/padding: var\(--space-2\) var\(--space-2\) var\(--space-2\) var\(--space-3\)/);
    expect(declarations("dialog.css", ".pl-token__value")).toMatch(/text-overflow: ellipsis; white-space: nowrap/);
    expect(declarations("dialog.css", ".pl-token__meta")).toMatch(/color: var\(--color-text-subtle\)/);
  });

  it("enters with the scrim fading and the box scaling from 0.98 over slow, leaves over fast with the exit curve; under reduced motion only a fade over fast", () => {
    expect(declarations("dialog.css", ".pl-dialog__scrim")).toMatch(/animation: pl-in-fade var\(--motion-duration-slow\) var\(--motion-ease-enter\) backwards/);
    expect(declarations("dialog.css", ".pl-dialog")).toMatch(/animation: pl-in-scale var\(--motion-duration-slow\) var\(--motion-ease-enter\) backwards/);
    expect(declarations("dialog.css", '.pl-dialog__scrim[data-state="closed"]')).toMatch(/pointer-events: none; animation: pl-out-fade var\(--motion-duration-fast\) var\(--motion-ease-exit\) forwards/);
    expect(declarations("dialog.css", '.pl-dialog__scrim[data-state="closed"] .pl-dialog')).toMatch(/animation: none/);
    expect(readStyle("motion.css")).toMatch(/@keyframes pl-in-scale \{ from \{ opacity: 0; transform: scale\(0\.98\); \}/);
    expect(declarations("dialog.css", ".pl-dialog__scrim", true)).toMatch(/animation: pl-in-fade var\(--motion-duration-fast\)/);
    expect(declarations("dialog.css", ".pl-dialog", true)).toMatch(/animation: pl-in-fade var\(--motion-duration-fast\)/);
    expect(declarations("dialog.css", ".pl-dialog", true)).not.toMatch(/scale/);
  });
});

describe("Notice stylesheet", () => {
  it("is a top-aligned row on surface-sunken with radius-control, a 2 px left edge in the tone colour as its only border, no shadow and no margin", () => {
    const n = declarations("notice.css", ".pl-notice");
    for (const re of [
      /display: flex; align-items: flex-start/, /gap: var\(--space-2\)/, /padding: var\(--space-2\) var\(--space-3\)/, /background: var\(--color-surface-sunken\)/,
      /border-radius: var\(--radius-control\)/, /border-left: var\(--pl-notice-edge\) solid var\(--pl-notice-tone\)/, /margin: 0/,
    ]) expect(n).toMatch(re);
    expect(n).not.toMatch(/box-shadow|\bborder:/);
  });

  it("the tone colours are icon-muted, the two status colours and status-error; the text keeps its colours in every tone", () => {
    expect(declarations("notice.css", ".pl-notice")).toMatch(/--pl-notice-tone: var\(--color-icon-muted\)/);
    expect(declarations("notice.css", ".pl-notice--success")).toMatch(/--pl-notice-tone: var\(--pl-notice-success\)/);
    expect(declarations("notice.css", ".pl-notice--warning")).toMatch(/--pl-notice-tone: var\(--pl-notice-warning\)/);
    expect(declarations("notice.css", ".pl-notice--error")).toMatch(/--pl-notice-tone: var\(--color-status-error\)/);
    expect(declarations("notice.css", ".pl-notice__icon")).toMatch(/color: var\(--pl-notice-tone\)/);
    expect(declarations("notice.css", ".pl-notice__title")).toMatch(/color: var\(--color-text-default\)/);
    expect(declarations("notice.css", ".pl-notice__message")).toMatch(/color: var\(--color-text-muted\)/);
    expect(declarations("notice.css", ".pl-notice__text")).toMatch(/overflow-wrap: anywhere/);
  });
});
