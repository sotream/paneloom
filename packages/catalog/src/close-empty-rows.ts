/**
 * Drops every row index that no widget covers (`row` to `row + h - 1`) and moves each widget up by the number of dropped rows above its `row`.
 * Order, `col`, `w` and `h` stay. Pure; a layout with no empty row comes back equal.
 */
export function closeEmptyRows<T extends { layout: { row: number; h: number } }>(widgets: readonly T[]): T[] {
  const covered = new Set<number>();
  for (const { layout } of widgets) for (let r = layout.row; r < layout.row + layout.h; r++) covered.add(r);
  const last = Math.max(-1, ...covered);
  const above: number[] = []; // above[r] = empty rows before index r
  let empty = 0;
  for (let r = 0; r <= last; r++) {
    above[r] = empty;
    if (!covered.has(r)) empty++;
  }
  return widgets.map((w) => (above[w.layout.row] ? { ...w, layout: { ...w.layout, row: w.layout.row - above[w.layout.row]! } } : w));
}
