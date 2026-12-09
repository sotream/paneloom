import { rowRules } from "@paneloom/catalog/rows";

/** Rows side by side from 600 px of canvas width (not of the window: the panel takes 400 px of a wide window), one column below (canvas "Grid placement"). */
export const gridColumns = (canvasWidth: number): 12 | 1 => (canvasWidth >= rowRules.rowsFromPx ? 12 : 1);
