import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ScrollArea } from "./ScrollArea.js";
import { SortedAscIcon, SortedDescIcon, TriangleAlertIcon } from "./icons.js";
import { DataNote, type DataNoteProps } from "./DataNote.js";
import { Delta } from "./Delta.js";
import { Tooltip } from "./Tooltip.js";
import { MergedMarker, type MergedMarkerProps } from "./MergedMarker.js";
import { columnAlign, columnWidths, measureColumns, nextSort, rowAt, ROW_HEIGHT, type RowSource, type Sort, type SortDirection, type TableColumn } from "./table.js";
import { useRowWindow } from "./row-window.js";

export type TableHeaderCellProps = {
  label: string;
  align?: "start" | "end";
  /** Set on the sorted column only. */
  sorted?: SortDirection;
  onSort?: () => void;
};

/** A column header: a button inside `<th scope="col">`; the sorted one carries `aria-sort` and an arrow. */
export function TableHeaderCell({ label, align = "start", sorted, onSort }: TableHeaderCellProps) {
  const Arrow = sorted === "asc" ? SortedAscIcon : SortedDescIcon;
  return (
    <th scope="col" className={`pl-th pl-th--${align}`} {...(sorted && { "aria-sort": sorted === "asc" ? ("ascending" as const) : ("descending" as const) })}>
      <button type="button" className="pl-th__button pl-t-label" onClick={onSort}>
        <Tooltip text={label}>
          <span className="pl-th__label">{label}</span>
        </Tooltip>
        {sorted && <Arrow size={24} className="pl-icon pl-th__sort" />}
      </button>
    </th>
  );
}

/** A delta cell value: no `previous` shows a `none` delta. */
export type DeltaValue = { current?: number | undefined; previous?: number | null | undefined };
/** A cell: text, nothing, text with a mark (`threshold`: past the limit; `muted`: a placeholder such as "(No owner)", in the subtle colour) or a delta. */
export type CellValue = string | null | undefined | { text: string; threshold?: boolean; muted?: boolean; tooltip?: string; merged?: MergedMarkerProps } | DeltaValue;

export type TableCellProps = {
  type: "text" | "number" | "threshold" | "missing" | "delta";
  /** The text of the cell (not for `missing` and `delta`). */
  children?: string;
  /** For a `delta` cell. */
  delta?: DeltaValue & { polarity?: TableColumn["polarity"] };
  /** The text is a placeholder: drawn in the subtle colour. */
  muted?: boolean;
  /** The tooltip, when it is not the text itself (the full value of a shortened or reformatted cell). */
  tooltip?: string;
  /** The text is a name a merge rule made: the (i) marker follows it (the cell keeps its tooltip). */
  merged?: MergedMarkerProps;
};

const cellText = (type: TableCellProps["type"], className: string, text: string, muted = false, tooltip?: string, merged?: MergedMarkerProps) => (
  <td className={`pl-td pl-td--${type}${muted ? " pl-td--subtle" : ""}`}>
    <div className="pl-td__inner">
      <Tooltip text={tooltip ?? text}>
        <span className={`pl-td__text ${className}`}>{text}</span>
      </Tooltip>
      {merged && <MergedMarker {...merged} />}
    </div>
  </td>
);

/** One body cell, 32 px, one line. Long text is cut and its full value is in a Tooltip. */
export function TableCell({ type, children = "", delta, muted = false, tooltip, merged }: TableCellProps) {
  switch (type) {
    case "missing":
      return (
        <td className="pl-td pl-td--missing">
          <div className="pl-td__inner">
            <span className="pl-td__text pl-t-label">—</span>
          </div>
        </td>
      );
    case "delta":
      return (
        <td className="pl-td pl-td--delta">
          <div className="pl-td__inner">
            <Delta current={delta?.current} previous={delta?.previous} {...(delta?.polarity !== undefined && { polarity: delta.polarity })} showComparison={false} />
          </div>
        </td>
      );
    case "threshold":
      return (
        <td className="pl-td pl-td--threshold">
          <div className="pl-td__inner">
            <TriangleAlertIcon size={24} className="pl-icon pl-td__icon" />
            <Tooltip text={tooltip ?? children}>
              <span className="pl-td__text pl-t-data">{children}</span>
            </Tooltip>
          </div>
        </td>
      );
    case "number":
      return cellText(type, "pl-t-data", children, muted, tooltip, merged);
    default:
      return cellText(type, "pl-t-label", children, muted, tooltip, merged);
  }
}

export type DataTableProps = {
  columns: readonly TableColumn[];
  /**
   * Rows already sorted and formatted (with `scrollLabel`: every row; without it, cut to the rows that fit, see `visibleRowCount`). With `scrollLabel` the rows may be
   * `{ length, row(i) }`, so that a caller formats only the rows that are drawn.
   */
  rows: RowSource<Readonly<Record<string, CellValue>>>;
  /** With `scrollLabel`: the longest value of each column over the whole result (`measureColumns`), kept by a caller whose rows change order. Default: measured from `rows`, once per `rows`. */
  measure?: Readonly<Record<string, number>>;
  /** The sort the data is in; the table shows it and never sorts itself. */
  sort?: Sort | null;
  onSortChange?: (sort: Sort) => void;
  /** The width in px the table has; columns that do not fit are dropped by priority. Default: the width of the container, measured. */
  width?: number;
  /** What the table did with the data, for example "5 of 3,412". The hidden columns are added to it. */
  summary: string;
  /** One action beside the note, for example "Show all" (a table of a chart). */
  action?: DataNoteProps["action"];
  /**
   * For a table that holds more rows than its height shows (the table view of a chart): the rows scroll inside the table, the header stays,
   * and the scroll area is a focusable region named by this text, so a keyboard can reach every row. It draws only the rows in view (fixed 32 px rows, spacer rows),
   * with widths of the content (72 to 280 px) taken from every row once. Without it the rows are cut, as before.
   */
  scrollLabel?: string;
  /** The note is drawn by the caller, as the first of the widget's stacked notes: the table leaves it out and reports its text (the hidden columns added) through `onNote`. */
  hideNote?: boolean;
  onNote?: (note: string) => void;
};

const isDelta = (v: CellValue): v is DeltaValue => typeof v === "object" && v !== null && !("text" in v);

/** The width of the element in `ref`, measured with ResizeObserver; null while unknown or where it is missing. */
function useMeasuredWidth(ref: React.RefObject<HTMLElement | null>, enabled: boolean, content = false): number | null {
  const [measured, setMeasured] = useState<number | null>(null);
  // a layout effect: the first paint already has the settled columns, not a provisional set
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    // `content`: the scroll view's content box, which is narrower than the table by the scrollbar track
    const w = content ? el.clientWidth : el.getBoundingClientRect().width;
    if (w > 0) setMeasured(w);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setMeasured(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, enabled]);
  return measured;
}

/** The height of the rows that are not drawn: one empty cell, hidden from assistive technology. */
const Spacer = ({ rows, columns }: { rows: number; columns: number }) => (
  <tr aria-hidden="true">
    <td className="pl-table__spacer" colSpan={columns} style={{ height: rows * ROW_HEIGHT }} />
  </tr>
);

/** The body of a WidgetShell: a header row, body rows and a note that is always there. */
export function DataTable({ columns, rows, measure, sort, onSortChange, width, summary, action, scrollLabel, hideNote = false, onNote }: DataTableProps) {
  const ref = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLElement | null>(null);
  const canvas = scrollLabel !== undefined;
  // a canvas table fits its columns to the scroll view's content box (the stable scrollbar gutter takes the rest), so none is hidden or scrolled for nothing
  const measured = useMeasuredWidth(canvas ? view : ref, width === undefined, canvas);
  const own = useMemo(() => (canvas && !measure ? measureColumns(columns, rows) : undefined), [canvas, measure, columns, rows]);
  const { columns: shown, widths, hidden } = columnWidths(columns, canvas ? [] : Array.isArray(rows) ? rows : Array.from({ length: rows.length }, (_, i) => rowAt(rows, i)), width ?? measured ?? Number.NaN, measure ?? own);
  const n = rows.length;
  const { start, end, onState } = useRowWindow(n);
  const toTop = () => view.current && (view.current.scrollTop = 0);
  // a new result (or order) starts at the first row
  useLayoutEffect(() => void toTop(), [rows, measure]);
  // ↑ ↓ one row; PgUp PgDn the rows in view less one; Home, End: the scroll moves by whole rows and no row is marked
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const el = e.currentTarget;
    if (e.target !== el || e.ctrlKey || e.altKey || e.metaKey) return;
    const page = Math.max(1, Math.floor((el.clientHeight - ROW_HEIGHT) / ROW_HEIGHT) - 1) * ROW_HEIGHT;
    const top = { ArrowUp: el.scrollTop - ROW_HEIGHT, ArrowDown: el.scrollTop + ROW_HEIGHT, PageUp: el.scrollTop - page, PageDown: el.scrollTop + page, Home: 0, End: el.scrollHeight - el.clientHeight }[e.key];
    if (top === undefined) return;
    e.preventDefault();
    el.scrollTop = top;
  };
  const note = hidden > 0 ? `${summary} · ${hidden} ${hidden === 1 ? "column" : "columns"} hidden` : summary;
  useLayoutEffect(() => onNote?.(note), [note, onNote]);
  const tableWidth = widths.reduce((s, w) => s + w, 0);
  const grid = (
    <table className="pl-table__table" style={{ width: tableWidth }} {...(canvas && { "aria-rowcount": n + 1 })}>
      <colgroup>
        {shown.map((c, i) => (
          <col key={c.field} style={{ width: widths[i] }} />
        ))}
      </colgroup>
      <thead>
        <tr {...(canvas && { "aria-rowindex": 1 })}>
          {shown.map((c) => (
            <TableHeaderCell
              key={c.field}
              label={c.label}
              align={columnAlign(c.type)}
              {...(sort?.field === c.field && { sorted: sort.direction })}
              onSort={() => (onSortChange?.(nextSort(sort, c.field)), canvas && toTop())}
            />
          ))}
        </tr>
      </thead>
      <tbody>
        {canvas && <Spacer rows={start} columns={shown.length} />}
        {Array.from({ length: (canvas ? end : n) - (canvas ? start : 0) }, (_, k) => {
          const i = (canvas ? start : 0) + k;
          const row = rowAt(rows, i);
          return (
          <tr key={i} {...(canvas && { "aria-rowindex": i + 2 })}>
            {shown.map((c) => {
              const v = row[c.field];
              if (c.type === "delta") return <TableCell key={c.field} type="delta" delta={{ ...(isDelta(v) ? v : {}), ...(c.polarity !== undefined && { polarity: c.polarity }) }} />;
              if (v === null || v === undefined || v === "") return <TableCell key={c.field} type="missing" />;
              const text = typeof v === "string" ? v : "text" in v ? v.text : "";
              if (typeof v === "object" && "text" in v && v.threshold) return <TableCell key={c.field} type="threshold" {...(v.tooltip !== undefined && { tooltip: v.tooltip })}>{text}</TableCell>;
              const type = c.type === "text" ? "text" : "number";
              return (
                <TableCell key={c.field} type={type} {...(typeof v === "object" && "text" in v && v.muted && { muted: true })} {...(typeof v === "object" && "text" in v && v.tooltip !== undefined && { tooltip: v.tooltip })} {...(typeof v === "object" && "text" in v && v.merged && { merged: v.merged })}>
                  {text}
                </TableCell>
              );
            })}
          </tr>
          );
        })}
        {canvas && <Spacer rows={n - end} columns={shown.length} />}
      </tbody>
    </table>
  );
  return (
    <div className="pl-table" ref={ref}>
      {scrollLabel === undefined ? (
        <div className="pl-table__scroll">{grid}</div>
      ) : (
        <ScrollArea className="pl-table__scroll pl-table__scroll--auto" role="region" tabIndex={0} aria-label={scrollLabel} viewRef={view} onState={onState} onKeyDown={onKeyDown}>
          {grid}
        </ScrollArea>
      )}
      {!hideNote && (
        <div className="pl-table__note">
          <DataNote summary={note} {...(action !== undefined && { action })} />
        </div>
      )}
    </div>
  );
}
