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

  it("gives the tab space-3 padding, 40 px height and no negative margin, so the line is not under the hover fill", () => {
    const tab = rule(".pl-tabs__tab");
    expect(tab).toContain("padding: var(--space-3)");
    expect(tab).toContain("height: 40px");
    expect(tab).toContain("position: relative");
    expect(tab).not.toMatch(/margin[^;]*-\d/);
    expect(tab).not.toMatch(/border-bottom\s*:/);
  });

  it("draws the selected indicator as a 2 px accent-fill ::after over the full width", () => {
    const after = rule(".pl-tabs__tab::after");
    expect(after).toContain("height: 2px");
    expect(after).toContain("left: 0");
    expect(after).toContain("right: 0");
    expect(after).toContain("bottom: -1px");
    expect(rule('.pl-tabs__tab[aria-selected="true"]::after')).toContain("var(--color-accent-fill)");
  });

  it("uses text-muted for the label and text-default when selected or hovered; hover fills surface-sunken", () => {
    expect(rule(".pl-tabs__tab")).toContain("color: var(--color-text-muted)");
    expect(rule('.pl-tabs__tab[aria-selected="true"]')).toContain("color: var(--color-text-default)");
    const hover = rule(".pl-tabs__tab:hover");
    expect(hover).toContain("color: var(--color-text-default)");
    expect(hover).toContain("background-color: var(--color-surface-sunken)");
  });

  it("keeps the tab square; only :focus-visible rounds it to radius-control with the ring on top", () => {
    expect(rule(".pl-tabs__tab")).toContain("border-radius: 0");
    const focus = rule(".pl-tabs__tab:focus-visible");
    expect(focus).toContain("border-radius: var(--radius-control)");
    expect(focus).toContain("box-shadow: var(--pl-ring)");
    expect(focus).toContain("z-index: 1");
  });

  it("puts the ::after in the fast transition group, which moves nothing", () => {
    const group = motion.match(/([^{}]*\.pl-tabs__tab::after[^{}]*)\{([^{}]*)\}/);
    expect(group).not.toBeNull();
    expect(group![2]).not.toMatch(/transform|width|height|padding|left|right|top|bottom|clip-path/);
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
