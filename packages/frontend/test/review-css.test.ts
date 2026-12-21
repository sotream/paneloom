import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

// jsdom does not run a stylesheet: these are the rules of the designer's review that live only in CSS.
const css = (f: string) => readFileSync(resolve(import.meta.dirname, "../src", f), "utf8");
const ui = css("ui/ui.css");
const canvas = css("canvas/canvas.css");

it("a table's scroll box is the containing block of the absolutely placed .sr-only header, so it never widens the page (page-table-widths, app-navigation)", () => {
  expect(ui).toMatch(/\.sr-only \{ position: absolute;/);
  expect(ui).toMatch(/\.table-wrap \{[^}]*overflow-x: auto;[^}]*position: relative;/);
});

it("autofill keeps the field tokens", () => {
  expect(ui).toMatch(/\.pl-textfield:-webkit-autofill[^{]*\{[^}]*box-shadow: inset 0 0 0 100vmax var\(--color-surface-default\)[^}]*-webkit-text-fill-color: var\(--color-text-default\)/);
});

it("a source card is framed for :focus-visible only", () => {
  expect(ui).toMatch(/\.source-item:focus \{ outline: none; \}/);
  expect(ui).toMatch(/\.source-item:focus-visible \.pl-scard \{ box-shadow: var\(--effect-focus-ring-canvas\); \}/);
});

it("the new-source wash is accent-wash, in SourceCard (the design system), and has a reduced-motion variant; the app's stylesheet has none of its own", () => {
  const cards = readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/cards.css"), "utf8");
  expect(cards).toMatch(/@keyframes pl-scard-new \{ from \{ background-color: var\(--color-accent-wash\)/);
  expect(cards).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.pl-scard--new::before \{ animation-name: pl-scard-new-still/);
  expect(ui).not.toContain("list-item--new");
});

it("the SQL block is framed by border-default, soft-wraps at spaces, never breaks mid-word, scrolls sideways only for a single token and has thin scrollbars without gradients (#1023)", () => {
  const rule = canvas.match(/\.query-tab__sql \{[^}]*\}/)![0];
  expect(rule).toMatch(/border: 1px solid var\(--color-border-default\)/);
  expect(rule).toMatch(/white-space: pre-wrap;/);
  expect(rule).toMatch(/overflow-x: auto/);
  expect(rule).toMatch(/overflow-wrap: normal/);
  expect(rule).not.toMatch(/anywhere|break-all|break-word/);
  expect(rule).toMatch(/scrollbar-width: thin;/);
  expect(rule).toMatch(/scrollbar-color: var\(--color-border-strong\) transparent;/);
  expect(rule).not.toMatch(/gradient/);
});

it("the list pages start at layout-page-inset, are not centred and have the page plus 2 * the inset as max-width; the canvas keeps space-6", () => {
  expect(ui).toMatch(/\.screen--page \{ max-width: calc\(var\(--layout-max-page\) \+ 2 \* var\(--layout-page-inset\)\); margin-inline: 0; padding: var\(--space-7\) var\(--layout-page-inset\) var\(--space-6\); \}/);
  expect(ui).toMatch(/\.screen--canvas \{ padding: var\(--space-6\); \}/);
  expect(ui).toMatch(/@media \(max-width: 639px\) \{ \.screen--canvas \{ padding-inline: var\(--space-4\); \} \}/);
});

it("the start screen's heading and line are centred under the centred illustration (#942, dashboard-start-screen)", () => {
  expect(ui).toMatch(/\.start__heading \{[^}]*text-align: center;/);
  expect(ui).toMatch(/\.start__line \{[^}]*text-align: center;/);
});

it("the source name input is not squeezed in the card's column (flex: none) and keeps the row at the link's height (measured 28 px, card height unchanged)", () => {
  const cards = readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/cards.css"), "utf8");
  expect(cards).toMatch(/\.pl-scard__text > input \{ flex: none; margin-block: calc\(/);
  expect(ui).toMatch(/\.title-input--card \{[^}]*height: var\(--size-control-s\)/);
});

it("notes stacked under a widget are one block (each next overlaps 8 px: texts 4 px apart, #1106), and a settings row has no radius of its own (#1106)", () => {
  expect(canvas).not.toMatch(/\.data-notes \{[^}]*gap:/);
  expect(canvas).toMatch(/\.data-notes > \.pl-note \+ \.pl-note \{ margin-top: -8px/);
  const rows = readFileSync(resolve(import.meta.dirname, "../../design-system/src/styles/settings-rows.css"), "utf8");
  expect(rows.match(/^\.pl-settings-row \{[^}]*\}/m)?.[0]).not.toMatch(/border-radius/);
  expect(rows).toMatch(/\.pl-settings-list \{[^}]*border-radius: var\(--radius-widget\)/);
});

it("the Source line under reduced motion has its final box and only fades in; normal motion keeps the growing line (#1067, chat-source-reduced-motion)", () => {
  expect(ui).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.chat-source \{ animation: pl-in-fade var\(--motion-duration-fast\)/);
  expect(ui).toMatch(/\.chat-source__inner \{ animation: none/);
  const reduced = ui.slice(ui.indexOf("@media (prefers-reduced-motion: reduce) {", ui.indexOf(".chat-source {")));
  expect(reduced.slice(0, reduced.indexOf("\n}\n") + 1)).not.toMatch(/chat-source-in|--motion-duration-reveal/);
  expect(ui).toMatch(/\.chat-source \{ display: grid; grid-template-rows: 1fr; animation: chat-source-in var\(--motion-duration-reveal\) linear; \}/);
});

it("the Source line's reserve in the working row is hidden, and only under reduced motion it has the line's height (#1067)", () => {
  expect(ui).toMatch(/\n\.chat-source-reserve \{ display: none; \}/);
  expect(ui).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.chat-source-reserve \{ display: block; height: 42px; margin-top: -6px; \}/);
});
