import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChoiceSource } from "../src/index.js";
import { readStyle } from "./helpers.js";

describe("ChoiceSource", () => {
  it("ai shows the text AI and no icon", () => {
    const { container } = render(<ChoiceSource who="ai" />);
    expect(screen.getByText("AI")).toBeTruthy();
    expect(container.querySelector("svg")).toBeNull();
    expect(container.firstElementChild?.className).toContain("pl-choice-source--ai");
  });
  it("you shows the text You and a filled pin that is decorative", () => {
    const { container } = render(<ChoiceSource who="you" />);
    expect(screen.getByText("You")).toBeTruthy();
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("fill")).toBe("currentColor");
    expect(container.firstElementChild?.className).toContain("pl-choice-source--you");
  });
  it("a custom label replaces the text and keeps the icon, with the text in the title", () => {
    const { container } = render(<ChoiceSource who="you" label="Set by Ana" />);
    expect(screen.getByText("Set by Ana")).toBeTruthy();
    expect(screen.queryByText("You")).toBeNull();
    expect(container.querySelector("svg")).toBeTruthy();
    expect(container.firstElementChild?.getAttribute("title")).toBe("Set by Ana");
  });
  it("the default texts have no title, and the badge has no role and no aria-label of its own", () => {
    const { container } = render(<ChoiceSource who="ai" />);
    const badge = container.firstElementChild!;
    expect(badge.getAttribute("title")).toBeNull();
    expect(badge.getAttribute("role")).toBeNull();
    expect(badge.getAttribute("aria-label")).toBeNull();
  });
});

describe("the ChoiceSource stylesheet", () => {
  const css = readStyle("choice-source.css");
  it("uses only token variables and cuts a long label with an ellipsis", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl/);
    expect(css).toContain("var(--color-surface-sunken)");
    expect(css).toContain("var(--color-accent-wash)");
    expect(css).toMatch(/\.pl-choice-source__text \{[^}]*text-overflow: ellipsis/);
    expect(css).toMatch(/\.pl-choice-source__text \{[^}]*overflow: hidden/);
  });
});

// Text against its fill, in both themes. The accent wash has an alpha, so it is laid over the surface it sits on first.
const dir = resolve(import.meta.dirname, "../../catalog/tokens/export");
const color = (theme: "light" | "dark", name: string): string => (JSON.parse(readFileSync(resolve(dir, `color.${theme}.json`), "utf8")) as { color: Record<string, { $value: string }> }).color[name]!.$value;
const rgb = (hex: string): [number, number, number, number] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).concat(hex.length > 7 ? Number.parseInt(hex.slice(7, 9), 16) / 255 : 1) as [number, number, number, number];
const over = (fg: string, bg: string): [number, number, number] => {
  const [r, g, b, a] = rgb(fg);
  const [br, bgc, bb] = rgb(bg);
  return [r * a + br * (1 - a), g * a + bgc * (1 - a), b * a + bb * (1 - a)];
};
const channel = (c: number) => ((c / 255) <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]: [number, number, number]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const ratio = (a: [number, number, number], b: [number, number, number]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("ChoiceSource contrast", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`AI: muted text on the sunken surface is at least 4.5:1 in the ${theme} theme`, () => {
      expect(ratio(rgb(color(theme, "text-muted")).slice(0, 3) as [number, number, number], rgb(color(theme, "surface-sunken")).slice(0, 3) as [number, number, number])).toBeGreaterThanOrEqual(4.5);
    });
    it(`You: default text on the accent wash (over the surfaces it can sit on) is at least 4.5:1 in the ${theme} theme`, () => {
      const text = rgb(color(theme, "text-default")).slice(0, 3) as [number, number, number];
      for (const surface of ["surface-default", "surface-sunken"]) expect(ratio(text, over(color(theme, "accent-wash"), color(theme, surface))), surface).toBeGreaterThanOrEqual(4.5);
    });
  }
});
