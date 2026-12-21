import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve(import.meta.dirname, p), "utf8");
const css = read("../src/styles/inspector.css");
const motion = read("../src/styles/motion.css");

/** The declarations of every rule whose selector list is exactly `selector`, joined. */
function rule(selector: string): string {
  const out: string[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const m of css.matchAll(re)) {
    const sel = m[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (sel === selector) out.push(m[2]!);
  }
  return out.join(";");
}

/** The whole `.pl-tabs*` block of the stylesheet. */
const block = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim().startsWith(".pl-tabs"))
  .map((m) => m[0])
  .join("\n");

describe("Tabs row and indicator (tabs-row-indicator)", () => {
  it("draws the row: no gap and one 1 px border-default line under the list", () => {
    const list = rule(".pl-tabs__list");
    expect(list).not.toMatch(/\bgap\s*:/);
    expect(list).toContain("border-bottom: 1px solid var(--color-border-default)");
  });

  it("gives the tab space-3 padding, 40 px height (48 px with 16 px vertical padding on a page bar) and no negative margin, so the line is not under the hover fill", () => {
    const tab = rule(".pl-tabs__tab");
    expect(tab).toContain("padding: var(--space-3)");
    expect(tab).toContain("height: 40px");
    expect(rule(".pl-tabs--page .pl-tabs__tab")).toContain("height: 48px");
    expect(rule(".pl-tabs--page .pl-tabs__tab")).toContain("padding: var(--space-4) var(--space-3)");
    expect(tab).toContain("position: relative");
    expect(tab).not.toMatch(/margin[^;]*-\d/);
    expect(tab).not.toMatch(/border-bottom\s*:/);
  });

  it("draws one 2 px accent-fill indicator on the row's line, bottom edge on the line's bottom edge; the hover line is an ::after", () => {
    const bar = rule(".pl-tabs__indicator");
    expect(bar).toContain("height: 2px");
    expect(bar).toContain("bottom: -1px");
    expect(bar).toContain("background-color: var(--color-accent-fill)");
    expect(rule(".pl-tabs__tab:hover::after")).toContain("background-color: var(--color-border-strong)");
    // the selected indicator is the bar, not an ::after: no ::after of a selected tab carries the accent colour
    expect(rule(".pl-tabs__indicator")).not.toContain("::after");
    expect(css).not.toMatch(/aria-selected="true"\][^{]*::after\s*\{[^}]*accent/);
  });

  it("moves the indicator with transform and width over motion-duration-base and motion-ease-standard, only while it moves (a selection change)", () => {
    const slide = motion.match(/([^{}]*\.pl-tabs__indicator\[data-moving="true"\][^{}]*)\{([^{}]*)\}/);
    expect(slide).not.toBeNull();
    expect(slide![2]).toContain("transform var(--motion-duration-base) var(--motion-ease-standard)");
    expect(slide![2]).toContain("width var(--motion-duration-base) var(--motion-ease-standard)");
    // at rest the indicator has no transition, so a resize, a font or a count applies at once
    const rest = [...motion.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.pl-tabs__indicator/.test(m[1]!) && !/data-moving="true"/.test(m[1]!));
    expect(rest.filter((m) => /transition/.test(m[2]!))).toHaveLength(0);
    expect(rule(".pl-tabs__indicator")).not.toMatch(/transition/);
  });

  it("under reduced motion the moving indicator does not slide: background-color over motion-duration-fast only, no literal colour or opacity", () => {
    const reduced = motion.slice(motion.indexOf("@media (prefers-reduced-motion: reduce)"));
    const moving = reduced.match(/\.pl-tabs__indicator\[data-moving="true"\]\s*\{([^{}]*)\}/);
    expect(moving).not.toBeNull();
    expect(moving![1]).toContain("background-color var(--motion-duration-fast)");
    expect(moving![1]).not.toMatch(/transform|width/);
    expect(moving![1]).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|\bopacity\s*:/);
  });

  it("keeps the z-index of the indicator above the focused tab (1), so a hovered selected tab keeps it", () => {
    expect(rule(".pl-tabs__indicator")).toMatch(/z-index:\s*2\b/);
  });

  it("uses text-muted for the label and text-default when selected or hovered; hover fills surface-hover", () => {
    expect(rule(".pl-tabs__tab")).toContain("color: var(--color-text-muted)");
    expect(rule('.pl-tabs__tab[aria-selected="true"]')).toContain("color: var(--color-text-default)");
    const hover = rule(".pl-tabs__tab:hover");
    expect(hover).toContain("color: var(--color-text-default)");
    expect(hover).toContain("background-color: var(--color-surface-hover)");
  });

  it("keeps the tab square; only :focus-visible rounds it to radius-control with the ring on top", () => {
    expect(rule(".pl-tabs__tab")).toContain("border-radius: 0");
    const focus = rule(".pl-tabs__tab:focus-visible");
    expect(focus).toContain("border-radius: var(--radius-control)");
    expect(focus).toContain("box-shadow: var(--pl-ring)");
    expect(focus).toContain("z-index: 1");
  });

  it("insets the panel 4 px on each side so a full-width field's focus ring is not clipped, and the negative margin keeps the content width", () => {
    const panel = rule(".pl-tabs__panel");
    expect(panel).toContain("padding-inline: 4px");
    expect(panel).toContain("margin-inline: -4px");
    expect(panel).toContain("overflow: auto");
  });

  it("has no literal colour and no opacity in the block", () => {
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(block).not.toMatch(/\bopacity\s*:/);
  });
});
