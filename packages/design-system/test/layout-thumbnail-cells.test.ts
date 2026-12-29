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
    near(box(kpi.label!), [10, 10, 53.4, 4]);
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

  it("up to 12 rows are scaled to fit, every cell whole", () => {
    for (const n of [11, 12]) {
      const [a, b] = thumbnailCells([w(0, 0, 12, 6, "LineChart"), w(0, 6, 12, n - 6, "DataTable")]);
      expect(a!.y).toBe(11);
      expect(b!.y + b!.h).toBeCloseTo(227, 5);
    }
  });

  it("more than 12 rows keep the 12-row height; the frame cuts, and nothing starts below it", () => {
    const row = (216 - 11 * 4) / 12;
    const cells = thumbnailCells([w(0, 0, 12, 11, "LineChart"), w(0, 11, 12, 4, "DataTable"), w(0, 15, 12, 2, "BarChart")]);
    expect(cells.map((c) => c.type)).toEqual(["LineChart", "DataTable"]);
    expect(cells[1]!.h).toBeCloseTo(4 * row + 3 * 4, 5);
    expect(cells[1]!.y).toBeLessThan(238);
    expect(cells[1]!.y + cells[1]!.h).toBeGreaterThan(238);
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

describe("thumbnailCells: closing rows (#847)", () => {
  const top = (c: { y: number }) => c.y;
  it("a Filter alone in a row leaves no band", () => {
    const cells = thumbnailCells([w(0, 0, 12, 1, "Filter"), w(0, 1, 6, 2, "KpiCard"), w(6, 1, 6, 2, "KpiCard"), w(0, 3, 12, 3, "LineChart")]);
    expect(top(cells[0]!)).toBe(11);
    expect(cells[2]!.y).toBeCloseTo(cells[0]!.y + cells[0]!.h + 4, 5);
  });
  it("a Filter beside a KPI keeps the row", () => {
    const [d, e] = thumbnailCells([w(0, 0, 6, 1, "Filter"), w(6, 0, 6, 1, "KpiCard"), w(0, 1, 12, 2, "BarChart")]);
    expect(d!.y).toBe(11);
    expect(e!.y).toBeCloseTo(d!.y + d!.h + 4, 5);
  });
  it("any empty row closes, an older gap included", () => {
    const [a, b] = thumbnailCells([w(0, 0, 12, 1, "KpiCard"), w(0, 3, 12, 1, "KpiCard")]);
    expect(b!.y).toBeCloseTo(a!.y + a!.h + 4, 5);
  });
  it("no gap leaves the cells unchanged", () => {
    const [a, b] = thumbnailCells([w(0, 0, 12, 1, "KpiCard"), w(0, 1, 12, 2, "LineChart")]);
    near(box(a!), [11, 11, 360, 69.333]);
    near(box(b!), [11, 84.333, 360, 142.667]);
  });
});

describe("thumbnailCells: every glyph fits its cell (#847)", () => {
  // a one-row KPI in a layout of n rows is (216 - 4 (n - 1)) / n high
  const kpiIn = (n: number) => thumbnailCells([w(0, 0, 12, 1, "KpiCard"), w(0, 1, 12, n - 1, "Mystery")])[0]!;
  it("full at 40 and above: paddings 10, the value ends 10 from the bottom", () => {
    const c = kpiIn(5); // 40.8
    expect(c.h).toBeGreaterThanOrEqual(40);
    if (c.glyph.kind !== "kpi" || !c.glyph.label) throw new Error("kpi");
    expect(c.glyph.label.y).toBe(10);
    expect(c.h - (c.glyph.value.y + c.glyph.value.h)).toBeGreaterThanOrEqual(10 - 1e-9);
  });
  it("tight from 28 to 40: label and value, value ends p >= 4 from the bottom", () => {
    for (const n of [6]) {
      const c = kpiIn(n); // 32
      expect(c.h).toBeGreaterThanOrEqual(28);
      expect(c.h).toBeLessThan(40);
      if (c.glyph.kind !== "kpi" || !c.glyph.label) throw new Error("kpi");
      const p = (c.h - 20) / 2;
      expect(c.glyph.label.y).toBeCloseTo(p, 5);
      expect(c.h - (c.glyph.value.y + c.glyph.value.h)).toBeCloseTo(p, 5);
      expect(p).toBeGreaterThanOrEqual(4);
    }
  });
  it("value-only below 28: the value bar centred, at least 4 from top and bottom", () => {
    for (const n of [7, 12]) {
      const c = kpiIn(n);
      expect(c.h).toBeLessThan(28);
      if (c.glyph.kind !== "kpi") throw new Error("kpi");
      expect(c.glyph.label).toBeUndefined();
      const v = c.glyph.value;
      expect(v.y).toBeGreaterThanOrEqual(4 - 1e-9);
      expect(c.h - (v.y + v.h)).toBeGreaterThanOrEqual(4 - 1e-9);
      expect(v.y).toBeCloseTo(c.h - (v.y + v.h), 5);
    }
  });

  it("a Filter row and many rows: every glyph inside its cell, 4 px from the bottom, no empty band", () => {
    const layout = [
      w(0, 0, 12, 1, "Filter"),
      w(0, 1, 6, 1, "KpiCard"), w(6, 1, 6, 1, "KpiCard"),
      w(0, 2, 12, 3, "LineChart"), w(0, 5, 6, 3, "BarChart"), w(6, 5, 6, 3, "DataTable"),
      w(0, 8, 4, 1, "KpiCard"), w(4, 8, 4, 1, "KpiCard"), w(8, 8, 4, 1, "KpiCard"),
      w(0, 9, 12, 6, "DataTable"), w(0, 15, 12, 2, "LineChart"), w(0, 17, 12, 1, "KpiCard"), w(0, 18, 12, 6, "BarChart"),
    ];
    const cells = thumbnailCells(layout);
    expect(cells[0]!.y).toBe(11);
    const inside = (c: { h: number; w: number }, r: { x: number; y: number; w: number; h: number }) => {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(c.w + 1e-9);
      expect(c.h - (r.y + r.h)).toBeGreaterThanOrEqual(4 - 1e-9);
    };
    for (const c of cells) {
      const g = c.glyph;
      if (g.kind === "kpi") [g.label, g.value].forEach((r) => r && inside(c, r));
      if (g.kind === "bars") g.bars.forEach((r) => inside(c, r));
      if (g.kind === "table") [g.head, ...g.rows].forEach((r) => inside(c, r));
      if (g.kind === "line") g.points.forEach(([x, y]) => inside(c, { x, y, w: 0, h: 0 }));
    }
    for (const c of cells) expect(c.y).toBeLessThan(238);
  });
});
