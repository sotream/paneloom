import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LayoutThumbnail } from "../src/index.js";
import { readStyle } from "./helpers.js";

describe("LayoutThumbnail", () => {
  it("draws a cell per widget at its grid place with its glyph, hidden from assistive technology, with no text", () => {
    const { container } = render(<LayoutThumbnail widgets={[{ x: 0, y: 0, w: 3, h: 2, type: "KpiCard" }, { x: 0, y: 2, w: 12, h: 4, type: "LineChart" }]} />);
    const frame = container.firstElementChild!;
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    const cells = [...container.querySelectorAll("rect.pl-thumb__cell")];
    expect(cells).toHaveLength(2);
    // a small cell above a wide one, in the proportions of the grid (3 and 12 columns)
    const wd = cells.map((c) => Number(c.getAttribute("width")) + 1);
    expect(wd[1]! / wd[0]!).toBeCloseTo((12 * 26.333 + 11 * 4) / (3 * 26.333 + 2 * 4), 2);
    expect(container.querySelectorAll("rect.pl-thumb__bar")).toHaveLength(2); // the KPI's label and value
    expect(container.querySelectorAll("polyline.pl-thumb__line")).toHaveLength(1);
    expect(frame.textContent).toBe("");
  });

  it("a Filter has no cell; an unknown type is an empty cell", () => {
    const { container } = render(<LayoutThumbnail widgets={[{ x: 0, y: 0, w: 12, h: 1, type: "Filter" }, { x: 0, y: 1, w: 6, h: 3, type: "Mystery" }]} />);
    expect(container.querySelectorAll("rect.pl-thumb__cell")).toHaveLength(1);
    expect(container.querySelectorAll(".pl-thumb__bar, .pl-thumb__line")).toHaveLength(0);
  });

  it("the empty variant (no widgets, or `empty`) is five dashed outlines and the label, and nothing else", () => {
    const { container, rerender } = render(<LayoutThumbnail widgets={[]} />);
    expect(container.querySelectorAll("rect.pl-thumb__ghost")).toHaveLength(5);
    expect(container.querySelectorAll("rect.pl-thumb__cell")).toHaveLength(0);
    expect(container.textContent).toBe("No widgets yet");
    expect(container.firstElementChild!.getAttribute("aria-hidden")).toBe("true");
    rerender(<LayoutThumbnail widgets={[{ x: 0, y: 0, w: 6, h: 3, type: "KpiCard" }]} empty />);
    expect(container.textContent).toBe("No widgets yet");
  });

  it("the frame is 16:10 on surface-sunken with a 1 px border-default and radius-widget; cells, bars and line come from tokens only", () => {
    const css = readStyle("layout-thumbnail.css");
    expect(css).toMatch(/\.pl-thumb \{[^}]*aspect-ratio: var\(--pl-thumb-ratio\)[^}]*background: var\(--color-surface-sunken\); border: 1px solid var\(--color-border-default\); border-radius: var\(--radius-widget\)/);
    expect(css).toMatch(/\.pl-thumb__cell \{ fill: var\(--color-surface-default\); stroke: var\(--color-border-default\)/);
    expect(css).toMatch(/\.pl-thumb__bar \{ fill: var\(--color-border-strong\)/);
    expect(css).toMatch(/\.pl-thumb__line \{[^}]*stroke: var\(--color-border-strong\)/);
    expect(css).toMatch(/\.pl-thumb__ghost \{[^}]*stroke: color-mix\(in srgb, var\(--color-border-strong\) 70%, transparent\)/);
    expect(css).not.toMatch(/#[0-9a-f]{3,6}|\brgba?\(/i);
  });
});
