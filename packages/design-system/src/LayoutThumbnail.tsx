import { ChartBar, ChartLine, Hash, ListFilter, Table2, type LucideIcon } from "lucide-react";

export type ThumbnailWidget = { x: number; y: number; w: number; h: number; type: string };
export type LayoutThumbnailProps = {
  /** Each widget's position and size on the 12-column grid (`x` the column, `y` the row, `w` columns, `h` rows) and its component name. Nothing else: no title, query or data. */
  widgets: readonly ThumbnailWidget[];
};

const ICONS: Record<string, LucideIcon> = { KpiCard: Hash, LineChart: ChartLine, BarChart: ChartBar, DataTable: Table2, Filter: ListFilter };

// One grid column is 10 units wide and one row 9 units high (about the proportions of the canvas: a column step of 101 px, a row step of 88 px).
const COL = 10;
const ROW = 9;
const GAP = 1.5;
/** The drawing is at least this high and at most this high, so a one-row dashboard and a very long one still make a card of a similar shape. */
const MIN_H = 36;
const MAX_H = 81;

/**
 * The layout of a dashboard as a drawing: a rounded rectangle per widget at its place on the 12-column grid, with a small icon of its
 * component, filled `border-strong`, on a drawing that is `surface-sunken` as a whole with a 1 px `border-default` outline. It shows no data and carries no text, so it is hidden from assistive technology;
 * the card around it names the dashboard.
 */
export function LayoutThumbnail({ widgets }: LayoutThumbnailProps) {
  const rows = Math.max(0, ...widgets.map((w) => w.y + w.h));
  const height = Math.min(MAX_H, Math.max(MIN_H, rows * ROW));
  return (
    <svg className="pl-thumb" viewBox={`0 0 ${12 * COL} ${height}`} preserveAspectRatio="xMidYMin meet" aria-hidden="true" focusable="false">
      {widgets.map((w, i) => {
        const x = w.x * COL + GAP / 2;
        const y = w.y * ROW + GAP / 2;
        const width = w.w * COL - GAP;
        const h = w.h * ROW - GAP;
        const Icon = ICONS[w.type];
        const size = Math.min(6, width - 2, h - 2);
        return (
          <g key={i}>
            <rect className="pl-thumb__rect" x={x} y={y} width={width} height={h} rx={1.5} />
            {Icon && size >= 3 && <Icon className="pl-thumb__icon" x={x + 1.5} y={y + 1.5} size={size} strokeWidth={2} />}
          </g>
        );
      })}
    </svg>
  );
}
