import { describe, expect, it } from "vitest";
import { readStyle } from "./helpers.js";

/** The declarations of every rule whose selector list is exactly `selector`, joined. */
function rule(css: string, selector: string): string {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim() === selector) out.push(m[2]!);
  }
  return out.join(";");
}

describe("hover line on nav items and page tabs (nav-hover-line)", () => {
  const nav = readStyle("app-nav.css");
  const tabs = readStyle("inspector.css");

  it("a hovered link: surface-hover fill, no radius, a 2 px border-strong line on the bottom edge", () => {
    expect(rule(nav, ".pl-nav-item:hover")).toContain("background-color: var(--color-surface-hover)");
    expect(rule(nav, ".pl-nav-item")).not.toMatch(/border-radius/);
    const line = rule(nav, ".pl-nav-item::after");
    expect(line).toContain("height: var(--border-width-emphasis)");
    expect(line).toContain("bottom: 0");
    expect(rule(nav, ".pl-nav-item:hover::after")).toContain("background-color: var(--color-border-strong)");
  });

  it("a hovered tab: the 2 px border-strong line 1 px below its box, over the row's line", () => {
    expect(rule(tabs, ".pl-tabs__tab:hover")).toContain("background-color: var(--color-surface-hover)");
    const line = rule(tabs, ".pl-tabs__tab::after");
    expect(line).toContain("height: 2px");
    expect(line).toContain("bottom: -1px");
    expect(rule(tabs, ".pl-tabs__tab:hover::after")).toContain("background-color: var(--color-border-strong)");
  });

  it("the accent lines sit above the hover line", () => {
    expect(rule(nav, ".pl-nav-item__line")).toMatch(/z-index:\s*1\b/);
    expect(rule(nav, ".pl-appnav__line")).toMatch(/z-index:\s*1\b/);
    expect(rule(tabs, ".pl-tabs__indicator")).toMatch(/z-index:\s*2\b/);
  });

  it("the lines use tokens only and move nothing: no transform, width, height change or animation", () => {
    const lines = [rule(nav, ".pl-nav-item::after"), rule(nav, ".pl-nav-item:hover::after"), rule(tabs, ".pl-tabs__tab::after"), rule(tabs, ".pl-tabs__tab:hover::after")];
    for (const body of lines) {
      expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|transform|animation|\bwidth\s*:/);
      expect(body).not.toMatch(/margin[^;]*-\d/);
    }
    expect(rule(nav, ".pl-nav-item::after")).toContain("transition: background-color var(--motion-duration-hover) var(--motion-ease-standard)");
    expect(rule(tabs, ".pl-tabs__tab::after")).toContain("transition: background-color var(--motion-duration-hover) var(--motion-ease-standard)");
  });

  it("the first page tab's hover sticks out by space-3 through its ::before and ::after, with no margin; below 640 px it does not", () => {
    const first = rule(tabs, ".pl-tabs--page .pl-tabs__tab:first-of-type::before");
    expect(first).toContain("left: calc(-1 * var(--space-3))");
    expect(first).toContain("background-color: transparent");
    expect(rule(tabs, ".pl-tabs--page .pl-tabs__tab:first-of-type:hover::before")).toContain("background-color: var(--color-surface-hover)");
    expect(rule(tabs, ".pl-tabs--page .pl-tabs__tab:first-of-type::after")).toContain("left: calc(-1 * var(--space-3))");
    expect(rule(tabs, ".pl-tabs--page .pl-tabs__tab:first-of-type")).toContain("isolation: isolate");
    expect(rule(tabs, ".pl-tabs--page .pl-tabs__tab:first-of-type:hover")).toContain("background-color: transparent");
    const mobile = tabs.slice(tabs.indexOf("@media (max-width: 639px) {\n  .pl-tabs--page"));
    expect(mobile).toMatch(/\.pl-tabs--page \.pl-tabs__tab:first-of-type::before, \.pl-tabs--page \.pl-tabs__tab:first-of-type::after \{ left: 0; \}/);
    expect(rule(tabs, ".pl-tabs--page .pl-tabs__tab:first-of-type::before")).not.toMatch(/margin|transform/);
  });

  it("a selected tab shows no hover line", () => {
    expect(rule(tabs, '.pl-tabs__tab[aria-selected="true"]:hover::after')).toContain("background-color: transparent");
  });
});
