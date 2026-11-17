import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

// jsdom does not run a stylesheet: these are the rules of the designer's review that live only in CSS.
const css = (f: string) => readFileSync(resolve(import.meta.dirname, "../src", f), "utf8");
const ui = css("ui/ui.css");
const canvas = css("canvas/canvas.css");

it("autofill keeps the field tokens", () => {
  expect(ui).toMatch(/\.pl-textfield:-webkit-autofill[^{]*\{[^}]*box-shadow: inset 0 0 0 100vmax var\(--color-surface-default\)[^}]*-webkit-text-fill-color: var\(--color-text-default\)/);
});

it("a source row is framed for :focus-visible only", () => {
  expect(ui).toMatch(/\.list-item:focus \{ outline: none; \}/);
  expect(ui).toMatch(/\.list-item:focus-visible \{ outline: 3px/);
});

it("the new-source wash is accent-wash and has a reduced-motion variant", () => {
  expect(ui).toMatch(/@keyframes list-item-new \{ from \{ background-color: var\(--color-accent-wash\)/);
  expect(ui).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.list-item--new \{ animation-name: list-item-new-still/);
});

it("a long SQL line wraps, and the selected card has no corner square", () => {
  expect(canvas).toMatch(/\.query-tab__sql \{[^}]*white-space: pre-wrap/);
  expect(canvas).toMatch(/\.widget \.pl-shell__handle \{ display: none; \}/);
});
