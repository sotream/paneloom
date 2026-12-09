import { layoutRows, toLayout, type RowWidget } from "@paneloom/catalog/rows";
import type { DashboardSummary } from "./types.js";

type Cell = DashboardSummary["layout"][number];

/** The rows the canvas draws on a wide canvas, for the `LayoutThumbnail` (app-navigation "The thumbnail draws rows"): no Filter, one line per row. */
export function thumbnailRows(layout: readonly Cell[]): Cell[] {
  const ws = layout
    .filter((c) => c.type !== "Filter")
    .map((c, i) => ({ id: String(i), component: c.type as RowWidget["component"], layout: { col: c.x, row: c.y, w: c.w, h: c.h }, query: { measures: [], dimensions: [], filters: [] }, cell: c }));
  return toLayout(layoutRows(ws)).map((w) => ({ ...w.cell, x: w.layout.col, y: w.layout.row, w: w.layout.w, h: w.layout.h }));
}
