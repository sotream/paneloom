import { describe, expect, it } from "vitest";
import { placeholderCells, thumbnailCells, type ThumbnailWidget } from "../src/layout-thumbnail.js";

const w = (x: number, y: number, ww: number, h: number, type: string): ThumbnailWidget => ({ x, y, w: ww, h, type });
const box = (c: { x: number; y: number; w: number; h: number }) => [c.x, c.y, c.w, c.h];
const near = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 1));

// The expected rectangles are the designer's five examples (Figma, LayoutThumbnail content = mixed, product, single, table, empty), in px of the frame's padding box.
describe("thumbnailCells: the designer's examples", () => {
  it("mixed: two KPIs above a line chart and a bar chart", () => {
    const cells = thumbnailCells([w(0, 0, 6, 2, "KpiCard"), w(6, 0, 6, 2, "KpiCard"), w(0, 2, 7, 4, "LineChart"), w(7, 2, 5, 4, "BarChart")]);
    expect(cells.map(box)).toHaveLength(4);
    near(box(cells[0]!), [11, 11, 178, 69.333]);
    near(box(cells[1]!), [193, 11, 178, 69.333]);
    near(box(cells[2]!), [11, 84.333, 208.333, 142.667]);
    near(box(cells[3]!), [223.333, 84.333, 147.667, 142.667]);
    const kpi = cells[0]!.glyph;
    if (kpi.kind !== "kpi") throw new Error("kpi");
    near(box(kpi.label), [10, 10, 53.4, 4]);
    near(box(kpi.value), [10, 32.67, 80.1, 12]);
    const bars = cells[3]!.glyph;
    if (bars.kind !== "bars") throw new Error("bars");
    expect(bars.bars.map((b) => b.y)).toEqual([10, 26, 42, 58, 74, 90]);
    near(bars.bars.map((b) => b.w), [114.9, 95.75, 70.217, 57.45, 38.3, 19.15]);
    const line = cells[2]!.glyph;
    if (line.kind !== "line") throw new Error("line");
    expect(line.points).toHaveLength(9);
    near(line.points[0]!, [10, 91.133]);
    near(line.points[8]!, [198.333, 37.733]);
    near(line.points[1]!, [33.54, 108.933]);
  });

  it("product: three KPIs above a full-width line chart", () => {
    const cells = thumbnailCells([w(0, 0, 4, 2, "KpiCard"), w(4, 0, 4, 2, "KpiCard"), w(8, 0, 4, 2, "KpiCard"), w(0, 2, 12, 4, "LineChart")]);
    near(box(cells[0]!), [11, 11, 117.333, 69.333]);
    near(box(cells[1]!), [132.333, 11, 117.333, 69.333]);
    near(box(cells[2]!), [253.667, 11, 117.333, 69.333]);
    near(box(cells[3]!), [11, 84.333, 360, 142.667]);
    const line = cells[3]!.glyph;
    if (line.kind !== "line") throw new Error("line");
    near(line.points[1]!, [52.5, 108.933]);
    near(line.points[8]!, [350, 37.733]);
  });

  it("single: one bar chart fills the frame", () => {
    const [c] = thumbnailCells([w(0, 0, 12, 4, "BarChart")]);
    near(box(c!), [11, 11, 360, 216]);
    if (c!.glyph.kind !== "bars") throw new Error("bars");
    near(c!.glyph.bars.map((b) => b.w), [306, 255, 187, 153, 102, 51]);
  });

  it("table: a KPI and a line above a table with a head bar and four row bars", () => {
    const cells = thumbnailCells([w(0, 0, 4, 2, "KpiCard"), w(4, 0, 8, 2, "LineChart"), w(0, 2, 12, 4, "DataTable")]);
    near(box(cells[0]!), [11, 11, 117.333, 69.333]);
    near(box(cells[1]!), [132.333, 11, 238.667, 69.333]);
    near(box(cells[2]!), [11, 84.333, 360, 142.667]);
    const t = cells[2]!.glyph;
    if (t.kind !== "table") throw new Error("table");
    near(box(t.head), [10, 10, 340, 6]);
    near(t.rows.map((r) => r.y), [24, 51.167, 78.333, 105.5]);
    near(t.rows.map((r) => r.w), [323, 272, 323, 272]);
  });

  it("empty: no cells, and the five dashed outlines of a typical layout", () => {
    expect(thumbnailCells([])).toEqual([]);
    const ghosts = placeholderCells();
    expect(ghosts).toHaveLength(5);
    near(box(ghosts[0]!), [11, 11, 117.333, 69.333]);
    near(box(ghosts[2]!), [253.667, 11, 117.333, 69.333]);
    near(box(ghosts[3]!), [11, 84.333, 208.333, 142.667]);
    near(box(ghosts[4]!), [223.333, 84.333, 147.667, 142.667]);
  });
});

describe("thumbnailCells: the rules read from them", () => {
  it("a one-row layout is drawn from the top at the height of a row of a three-row layout, not stretched", () => {
    const cells = thumbnailCells([w(0, 0, 4, 1, "KpiCard"), w(4, 0, 4, 1, "KpiCard"), w(8, 0, 4, 1, "KpiCard")]);
    cells.forEach((c) => near([c.y, c.h], [11, 69.333]));
    expect(thumbnailCells([w(0, 0, 12, 3, "BarChart")])[0]!.h).toBeCloseTo(216, 5);
  });

  it("a tall layout is scaled down to fit the frame", () => {
    const cells = thumbnailCells([w(0, 0, 12, 12, "LineChart"), w(0, 12, 12, 12, "DataTable")]);
    const last = cells[1]!;
    expect(last.y + last.h).toBeCloseTo(227, 5);
    expect(cells[0]!.h).toBeLessThan(110);
  });

  it("a Filter is not drawn, and does not take a row", () => {
    const cells = thumbnailCells([w(0, 0, 12, 1, "Filter"), w(0, 1, 12, 3, "BarChart")]);
    expect(cells).toHaveLength(1);
    expect(cells[0]!.type).toBe("BarChart");
  });

  it("an unknown type is a plain cell; a broken or too wide widget is left out or cut", () => {
    expect(thumbnailCells([w(0, 0, 6, 3, "Mystery")])[0]!.glyph).toEqual({ kind: "plain" });
    expect(thumbnailCells([w(NaN, 0, 6, 3, "KpiCard"), w(0, 0, 0, 3, "KpiCard"), w(12, 0, 3, 3, "KpiCard")])).toEqual([]);
    const [c] = thumbnailCells([w(9, 0, 6, 3, "BarChart")]);
    expect(c!.x + c!.w).toBeCloseTo(371, 5);
  });

  it("a cell too small for the glyph draws what fits", () => {
    const [c] = thumbnailCells([w(0, 0, 1, 1, "BarChart"), w(0, 3, 1, 1, "KpiCard")]);
    if (c!.glyph.kind !== "bars") throw new Error("bars");
    expect(c!.glyph.bars.length).toBeLessThan(6);
  });
});
