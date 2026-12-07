import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

/*
 * Black-box check of page-layout-inset "Page inset" (supersedes dashboard-card-tilt's space-8 side margins): the list
 * pages (.screen--page) have layout-page-inset at their sides (the token is 40/24/16 px by width, so no media query
 * is needed on the page rule), are at most layout-max-page plus 2 x the inset wide, and are left-aligned (not
 * centred). jsdom runs no stylesheet, so the rule text is read; the measured values are in
 * tester-page-layout-inset.integration.test.ts (real browser).
 */
const ui = readFileSync(resolve(import.meta.dirname, "../src/ui/ui.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const base = () => [...ui.matchAll(/(?:^|\})\s*([^{}@]*\.screen--page[^{}]*)\{([^}]*)\}/g)].map((m) => m[2]!).join(";");

it("the page has layout-page-inset at its sides and no space-8 / space-6 side padding left", () => {
  const body = base();
  expect(body).toMatch(/padding(?:-inline)?[^;]*var\(--layout-page-inset\)/);
  expect(body).not.toMatch(/var\(--space-8\)/);
  expect(body).not.toMatch(/padding-inline: var\(--space-6\)|padding: [^;]*0 var\(--space-6\)/);
});

it("max-width is the 1200 px page plus 2 x the inset", () => {
  expect(base()).toMatch(/max-width: calc\([^;]*layout-max-page[^;]*(?:2 \* var\(--layout-page-inset\)|var\(--layout-page-inset\) \* 2)[^;]*\)/);
});

it("the page is left-aligned, not centred", () => {
  expect(base()).not.toMatch(/margin(?:-inline)?:\s*(?:[^;]*\s)?auto/);
});

it("no 639 px media override of the page's side padding is needed (the token carries the narrow value)", () => {
  const m = ui.match(/@media[^{]*max-width:\s*(?:639(?:\.98)?|640)px[^{]*\{([\s\S]*?\.screen--page[^{}]*\{[^}]*\})/);
  if (m) expect(m[1]).not.toMatch(/var\(--space-4\)/);
});
