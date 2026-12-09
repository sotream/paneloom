// Moving and resizing widgets by hand (canvas "Moving a widget by hand" to "Moving and resizing by keyboard"): the pure parts.
import { minHOf, minWOf, rowRules, type MoveTarget, type Row, type RowWidget } from "@paneloom/catalog/rows";

export const GUTTER = 16;
const ROW_STEP = 72 + GUTTER;

/** Where a step of the arrow keys on the move grip takes a widget; undefined when it goes nowhere (an end of a row, the first or last row). */
export function keyTarget(rows: readonly Row[], id: string, key: string): MoveTarget | undefined {
  const r = rows.findIndex((x) => x.ids.includes(id));
  if (r < 0) return undefined;
  const ids = rows[r]!.ids;
  const i = ids.indexOf(id);
  const alone = ids.length === 1;
  const full = (k: number) => rows[k]!.ids.length >= rowRules.maxPerRow;
  switch (key) {
    case "ArrowLeft":
      return i > 0 ? { row: r, before: ids[i - 1]! } : undefined;
    case "ArrowRight":
      return i < ids.length - 1 ? (i + 2 < ids.length ? { row: r, before: ids[i + 2]! } : { row: r }) : undefined;
    case "ArrowUp":
      if (!alone) return { newRow: r };
      if (r === 0) return undefined;
      return full(r - 1) ? { newRow: r - 1 } : { row: r - 1 };
    case "ArrowDown":
      if (!alone) return { newRow: r + 1 };
      if (r === rows.length - 1) return undefined;
      return full(r + 1) ? { newRow: r + 2 } : { row: r + 1, before: rows[r + 1]!.ids[0]! };
    default:
      return undefined;
  }
}

/** "<title>: row <r>, place <p> of <n>." for the live region. */
export function placeText(rows: readonly Row[], id: string, title: string): string {
  const r = rows.findIndex((x) => x.ids.includes(id));
  return `${title}: row ${r + 1}, place ${rows[r]!.ids.indexOf(id) + 1} of ${rows[r]!.ids.length}.`;
}

export type Box = { left: number; top: number; right: number; bottom: number };
/** A place the dragged widget can land and its 4 px line, relative to the container. */
export type Drop = { key: string; target: MoveTarget; line: { x: number; y: number; w: number; h: number } };

/**
 * The places a drag can land (canvas "Moving a widget by hand"): upright lines inside a row (before each widget, after the last of each line), none inside
 * another row of four; flat lines between rows, above the first and below the last. `lines` are the drawn lines in order, `box` the rect of each widget.
 */
export function dropPlaces(rows: readonly Row[], lines: readonly { row: number; ids: string[] }[], box: (id: string) => Box | undefined, container: Box, dragged: string): Drop[] {
  const out: Drop[] = [];
  const own = rows.findIndex((r) => r.ids.includes(dragged));
  lines.forEach((l, li) => {
    const row = rows[l.row]!;
    if (l.row !== own && row.ids.length >= rowRules.maxPerRow) return;
    const boxes = l.ids.map(box);
    if (boxes.some((b) => !b)) return;
    const top = boxes[0]!.top - container.top;
    const h = boxes[0]!.bottom - boxes[0]!.top;
    const next = lines[li + 1]?.row === l.row ? lines[li + 1]!.ids[0] : undefined;
    for (let k = 0; k <= l.ids.length; k++) {
      const x = (k < l.ids.length ? boxes[k]!.left - GUTTER / 2 : boxes[k - 1]!.right + GUTTER / 2) - container.left;
      const before = k < l.ids.length ? l.ids[k] : next;
      out.push({ key: `in:${l.row}:${before ?? ""}:${li}:${k}`, target: before === undefined ? { row: l.row } : { row: l.row, before }, line: { x: x - 2, y: top, w: 4, h } });
    }
  });
  const rowBox = (r: number) => {
    const bs = rows[r]!.ids.map(box).filter((b): b is Box => !!b);
    return { top: Math.min(...bs.map((b) => b.top)), bottom: Math.max(...bs.map((b) => b.bottom)) };
  };
  // a widget alone in its row gets no flat line right above or below it: a new row there is the row it has (and the move would reset its size)
  const lone = own >= 0 && rows[own]!.ids.length === 1;
  for (let i = 0; i <= rows.length; i++) {
    if (lone && (i === own || i === own + 1)) continue;
    const y =
      i === 0 ? rowBox(0).top - GUTTER / 2 : i === rows.length ? rowBox(i - 1).bottom + GUTTER / 2 : (rowBox(i - 1).bottom + rowBox(i).top) / 2;
    out.push({ key: `new:${i}`, target: { newRow: i }, line: { x: 0, y: y - container.top - 2, w: container.right - container.left, h: 4 } });
  }
  return out;
}

/** The place nearest to a point (relative to the container): the distance to each line's segment. */
export function nearest(drops: readonly Drop[], x: number, y: number): Drop | undefined {
  let best: Drop | undefined;
  let d = Infinity;
  for (const p of drops) {
    const { line: l } = p;
    const dx = Math.max(l.x - x, 0, x - (l.x + l.w));
    const dy = Math.max(l.y - y, 0, y - (l.y + l.h));
    const e = dx * dx + dy * dy;
    if (e < d) [best, d] = [p, e];
  }
  return best;
}

/** Whole steps of a pointer drag: columns of the canvas width (1/12 with its gutter) and row units. */
export const steps = (dx: number, dy: number, width: number) => ({ dw: Math.round(dx / ((width + GUTTER) / 12)), dh: Math.round(dy / ROW_STEP) });

/** The ARIA values of a width separator between widget `i` and `i + 1` of a row, and of the height separator of a row. */
export function widthBounds(row: Row, i: number) {
  const pair = row.w[i]! + row.w[i + 1]!;
  return { now: row.w[i]!, min: minWOf(row.widgets[i] as RowWidget), max: pair - minWOf(row.widgets[i + 1] as RowWidget) };
}
export function heightBounds(row: Row) {
  return { now: row.h, min: Math.max(...row.widgets.map(minHOf)), max: Math.max(rowRules.maxH, row.h) };
}
