import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LayoutThumbnail } from "../src/index.js";
import { readStyle } from "./helpers.js";

describe("LayoutThumbnail", () => {
  it("draws a rectangle per widget at its grid place, hidden from assistive technology", () => {
    const { container } = render(<LayoutThumbnail widgets={[{ x: 0, y: 0, w: 3, h: 2, type: "KpiCard" }, { x: 0, y: 2, w: 12, h: 4, type: "LineChart" }]} />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    const rects = [...svg.querySelectorAll("rect")].map((r) => [r.getAttribute("x"), r.getAttribute("y"), r.getAttribute("width"), r.getAttribute("height")].map(Number));
    expect(rects).toHaveLength(2);
    // a small rectangle above a wide one, in the proportions of the grid (3 and 12 columns)
    expect(rects[1]![2]! / rects[0]![2]!).toBeCloseTo((12 * 10 - 1.5) / (3 * 10 - 1.5), 5);
    expect(rects[1]![1]!).toBeGreaterThan(rects[0]![1]!);
    expect(svg.textContent).toBe("");
  });

  it("an unknown type has a rectangle and no icon; no widgets draw nothing", () => {
    const { container, rerender } = render(<LayoutThumbnail widgets={[{ x: 0, y: 0, w: 6, h: 3, type: "Mystery" }]} />);
    expect(container.querySelectorAll("rect")).toHaveLength(1);
    expect(container.querySelectorAll("svg svg")).toHaveLength(0);
    rerender(<LayoutThumbnail widgets={[]} />);
    expect(container.querySelectorAll("rect")).toHaveLength(0);
  });

  it("the whole drawing is surface-sunken with a 1 px border-default outline; the widgets are filled border-strong with no stroke; all from tokens", () => {
    const css = readStyle("layout-thumbnail.css");
    expect(css).toMatch(/\.pl-thumb \{[^}]*background: var\(--color-surface-sunken\); border: 1px solid var\(--color-border-default\)/);
    expect(css).toMatch(/\.pl-thumb__rect \{ fill: var\(--color-border-strong\); \}/);
    expect(css).toMatch(/\.pl-thumb__icon \{ color: var\(--color-icon-muted\); \}/);
    expect(css).not.toMatch(/stroke|#[0-9a-f]{3,6}|rgb/i);
  });
});
