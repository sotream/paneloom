import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

/*
 * Black-box check of dashboard-card-tilt "Page frame and grid", page side margins (app-shell delta): both list pages
 * (.screen--page, the class the existing frontend tests read from the page's main) have space-8 at their sides, space-4
 * below 640 px; max-width is the page plus 2 x space-8. jsdom runs no stylesheet, so the rule text is read as in
 * review-css.test.ts. Assumed: the media query is a max-width of 639px, 639.98px or 640px (strict below 640).
 */
const ui = readFileSync(resolve(import.meta.dirname, "../src/ui/ui.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const base = () => [...ui.matchAll(/(?:^|\})\s*([^{}@]*\.screen--page[^{}]*)\{([^}]*)\}/g)].map((m) => m[2]!).join(";");

it("the page has space-8 at its sides (padding) and no space-6 side padding left", () => {
  const body = base();
  expect(body).toMatch(/padding(?:-inline)?[^;]*var\(--space-8\)/);
  expect(body).not.toMatch(/padding-inline: var\(--space-6\)|padding: [^;]*0 var\(--space-6\)/);
});

it("max-width is the 1200 px page plus 2 x space-8", () => {
  expect(base()).toMatch(/max-width: calc\([^;]*(?:2 \* var\(--space-8\)|var\(--space-8\) \* 2)[^;]*\)/);
});

it("below 640 px the side padding is space-4", () => {
  const m = ui.match(/@media[^{]*max-width:\s*(?:639(?:\.98)?|640)px[^{]*\{([\s\S]*?\.screen--page[^{}]*\{[^}]*\})/);
  expect(m, "a max-width media block with .screen--page").toBeTruthy();
  expect(m![1]).toMatch(/var\(--space-4\)/);
});
