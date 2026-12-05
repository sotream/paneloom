import { LayoutGridIcon } from "./icons.js";
import { FRAME, placeholderCells, thumbnailCells, type Glyph, type Rect, type ThumbnailCell, type ThumbnailWidget } from "./layout-thumbnail.js";

export type { ThumbnailWidget } from "./layout-thumbnail.js";
export type LayoutThumbnailProps = {
  /** Each widget's position and size on the 12-column grid (`x` the column, `y` the row, `w` columns, `h` rows) and its component name. Nothing else: no title, query or data. */
  widgets: readonly ThumbnailWidget[];
  /** The dashed variant with "No widgets yet": a dashboard with no widget. Default: `widgets` is empty. */
  empty?: boolean;
};

const bar = (r: Rect, k: string | number) => <rect key={k} className="pl-thumb__bar" x={r.x} y={r.y} width={r.w} height={r.h} />;

function glyph(g: Glyph) {
  switch (g.kind) {
    case "kpi":
      return [g.label && bar(g.label, "l"), bar(g.value, "v")];
    case "bars":
      return g.bars.map(bar);
    case "table":
      return [bar(g.head, "h"), ...g.rows.map(bar)];
    case "line":
      return <polyline className="pl-thumb__line" points={g.points.map((p) => p.join(",")).join(" ")} />;
    default:
      return null;
  }
}

function cell(c: ThumbnailCell, i: number) {
  return (
    <g key={i} transform={`translate(${c.x} ${c.y})`}>
      <rect className="pl-thumb__cell" x={0.5} y={0.5} width={c.w - 1} height={c.h - 1} />
      {glyph(c.glyph)}
    </g>
  );
}

/**
 * The layout of a dashboard as a schematic, 16:10 (384 x 240 in a card of a 1200 page), hidden from assistive technology: the card around it names the
 * dashboard. Each widget is a cell at its place on the 12-column grid with the glyph of its component (`KpiCard` a label bar and a value bar, `LineChart`
 * a polyline, `BarChart` bars that shorten downwards, `DataTable` a header bar and row bars), the whole on `surface-sunken` with a 1 px `border-default`.
 * No data and no text, except the label of the `empty` variant. The geometry is `thumbnailCells`; only token variables are used.
 */
export function LayoutThumbnail({ widgets, empty = widgets.length === 0 }: LayoutThumbnailProps) {
  return (
    <div className={empty ? "pl-thumb pl-thumb--empty" : "pl-thumb"} aria-hidden="true">
      <svg className="pl-thumb__svg" viewBox={`0 0 ${FRAME.w} ${FRAME.h}`} focusable="false">
        {empty
          ? placeholderCells().map((r, i) => <rect key={i} className="pl-thumb__ghost" x={r.x + 0.5} y={r.y + 0.5} width={r.w - 1} height={r.h - 1} />)
          : thumbnailCells(widgets).map(cell)}
      </svg>
      {empty && (
        <span className="pl-thumb__label pl-t-label">
          <LayoutGridIcon />
          No widgets yet
        </span>
      )}
    </div>
  );
}
