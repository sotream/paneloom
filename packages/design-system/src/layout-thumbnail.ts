/**
 * The geometry of `LayoutThumbnail`, pure: a dashboard's layout (widgets on the 12-column grid) to the cells and glyph shapes of the schematic.
 * Units are px of the frame's padding box: 382 x 238 inside the 1 px border of the 384 x 240 frame the designer drew (16:10); the SVG scales it.
 * Read from the designer's five examples (Figma, `LayoutThumbnail` content = mixed, product, single, table, empty). What is inferred from them, and
 * not drawn, is marked `inferred`: the floor of three rows, the glyphs in a cell of another size, and the line's profile in a cell of another height.
 */
export type ThumbnailWidget = { x: number; y: number; w: number; h: number; type: string };
export type Rect = { x: number; y: number; w: number; h: number };

/** The padding box of the frame. */
export const FRAME = { w: 382, h: 238 } as const;
/** The space around the drawing and between the cells. */
export const INSET = 11;
export const GAP = 4;
const COLUMNS = 12;
const INNER_W = FRAME.w - 2 * INSET; // 360
const INNER_H = FRAME.h - 2 * INSET; // 216
/** inferred: a layout of fewer rows is drawn as if it had three, so one row of KPIs does not become a giant cell. */
export const MIN_ROWS = 3;
/** A layout of more rows keeps the row height of this many and is cut by the frame's bottom edge (#1267). */
const MAX_ROWS = 12;
/** The space between a cell's edge and its glyph (the bars start 10 px inside the cell's outer edge). */
const PAD = 10;

export type Glyph =
  | { kind: "kpi"; label?: Rect; value: Rect }
  | { kind: "line"; points: [number, number][] }
  | { kind: "bars"; bars: Rect[] }
  | { kind: "table"; head: Rect; rows: Rect[] }
  | { kind: "plain" };

/** A cell and its glyph; the glyph's rectangles are relative to the cell's top left corner. */
export type ThumbnailCell = Rect & { type: string; glyph: Glyph };

/** The line's shape as fractions of (cell height - 20): the nine points of the designer's polyline in a 142.667 high cell. */
const LINE_PROFILE = [0.6614, 0.8065, 0.4193, 0.5644, 0.7095, 0.5163, 0.3231, 0.4682, 0.2261];
const BAR_WIDTHS = [0.9, 0.75, 0.55, 0.45, 0.3, 0.15];
const TABLE_ROW_WIDTHS = [0.95, 0.8, 0.95, 0.8];

/** The space above and below a glyph in a cell of height h: PAD, shrinking in a low cell, never below 4 (a cell lower than 16 draws no line, bars or table). */
const padOf = (h: number) => Math.min(PAD, h / 4);
const MIN_PAD = 4;

const kpi = (w: number, h: number): Glyph => {
  // full (h >= 40): as drawn; tight (28..40): paddings shrink to (h - 20) / 2, the content centred; value-only (h < 28): the value bar centred, none below 10
  if (h < 28) {
    if (h < 10) return { kind: "plain" };
    const vh = Math.min(12, h - 2 * MIN_PAD);
    return { kind: "kpi", value: { x: PAD, y: (h - vh) / 2, w: 0.45 * w, h: vh } };
  }
  const p = Math.min(PAD, (h - 20) / 2);
  // inferred: the value bar sits at 32.67 as drawn in a 69.33 high cell, and moves up (never above 18) in a lower one
  const top = h >= 40 ? Math.max(18, Math.min(32.67, h - 12 - PAD)) : p + 8;
  return { kind: "kpi", label: { x: PAD, y: p, w: 0.3 * w, h: 4 }, value: { x: PAD, y: top, w: 0.45 * w, h: 12 } };
};

const line = (w: number, h: number): Glyph => {
  const v = padOf(h);
  if (v < MIN_PAD) return { kind: "plain" };
  return { kind: "line", points: LINE_PROFILE.map((f, i) => [PAD + (i * (w - 2 * PAD)) / (LINE_PROFILE.length - 1), v + f * (h - 2 * v)] as [number, number]) };
};

const bars = (w: number, h: number): Glyph => {
  const list: Rect[] = [];
  const v = padOf(h);
  // six bars at most, 9 high, every 16 px, 90 / 75 / 55 / 45 / 30 / 15 % of the room; only those that fit
  for (let i = 0; i < BAR_WIDTHS.length && v >= MIN_PAD && v + 16 * i + 9 <= h - v; i++) list.push({ x: PAD, y: v + 16 * i, w: BAR_WIDTHS[i]! * (w - 2 * PAD), h: 9 });
  return { kind: "bars", bars: list };
};

const table = (w: number, h: number): Glyph => {
  const v = padOf(h);
  if (v < MIN_PAD) return { kind: "plain" };
  const room = w - 2 * PAD;
  const pitch = (h - 34) / TABLE_ROW_WIDTHS.length;
  const rows: Rect[] = [];
  // rows only where they do not run into each other or the head
  for (let i = 0; pitch >= 4 && i < TABLE_ROW_WIDTHS.length; i++) {
    const y = 24 + i * pitch;
    if (y + 4 <= h - v) rows.push({ x: PAD, y, w: TABLE_ROW_WIDTHS[i]! * room, h: 4 });
  }
  return { kind: "table", head: { x: PAD, y: v, w: room, h: 6 }, rows };
};

const GLYPHS: Record<string, (w: number, h: number) => Glyph> = { KpiCard: kpi, LineChart: line, BarChart: bars, DataTable: table };

/**
 * The cells of a layout. A column is (360 - 11 gaps) / 12 wide; the rows are scaled so that the layout's own rows, or three rows when it has fewer,
 * with the 4 px gaps between them, fill the 216 high drawing: a short layout is drawn from the top at the height of one row of a three-row layout, a
 * tall one is scaled down to fit, up to twelve rows. A taller one keeps the twelve-row height: cells are cut by the frame, and those wholly below it are dropped. Rows no drawn widget covers close up. A `Filter` is not drawn (the filter bar is above the canvas, not a card; she drew no glyph for it). A widget with a
 * broken place (not finite, no size) is left out; one that runs past column 12 is cut at it.
 */
export function thumbnailCells(widgets: readonly ThumbnailWidget[]): ThumbnailCell[] {
  const drawn = widgets
    .filter((w) => w.type !== "Filter" && [w.x, w.y, w.w, w.h].every(Number.isFinite) && w.w >= 1 && w.h >= 1 && w.x >= 0 && w.y >= 0 && w.x < COLUMNS)
    .map((w) => ({ ...w, w: Math.min(w.w, COLUMNS - w.x) }));
  // rows no drawn widget covers close up: each widget moves up by the number of covered rows above it, and the scale counts the rows left
  const covered = new Set<number>();
  for (const w of drawn) for (let r = Math.floor(w.y); r < w.y + w.h; r++) covered.add(r);
  const up = (y: number) => [...covered].filter((r) => r < Math.floor(y)).length + (y - Math.floor(y));
  const rows = Math.min(MAX_ROWS, Math.max(MIN_ROWS, covered.size));
  const col = (INNER_W - (COLUMNS - 1) * GAP) / COLUMNS;
  const row = (INNER_H - (rows - 1) * GAP) / rows;
  return drawn.flatMap((o) => {
    const w = { ...o, y: up(o.y) };
    const cell = { x: INSET + w.x * (col + GAP), y: INSET + w.y * (row + GAP), w: w.w * col + (w.w - 1) * GAP, h: w.h * row + (w.h - 1) * GAP };
    if (cell.y >= FRAME.h) return [];
    return { ...cell, type: w.type, glyph: GLYPHS[w.type]?.(cell.w, cell.h) ?? { kind: "plain" } };
  });
}

/** The five dashed outlines of the empty variant: three small cells above a wide and a narrow one, in the places of a six-row layout (her drawing). */
export function placeholderCells(): Rect[] {
  const at = (x: number, y: number, w: number, h: number): ThumbnailWidget => ({ x, y, w, h, type: "Placeholder" });
  return thumbnailCells([at(0, 0, 4, 2), at(4, 0, 4, 2), at(8, 0, 4, 2), at(0, 2, 7, 4), at(7, 2, 5, 4)]).map(({ x, y, w, h }) => ({ x, y, w, h }));
}
