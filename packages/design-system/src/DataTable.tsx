import { useLayoutEffect, useRef, useState } from "react";
import { ScrollArea, type ScrollAreaState } from "./ScrollArea.js";
import { SortedAscIcon, SortedDescIcon, TriangleAlertIcon } from "./icons.js";
import { DataNote, type DataNoteProps } from "./DataNote.js";
import { Delta } from "./Delta.js";
import { Tooltip } from "./Tooltip.js";
import { MergedMarker, type MergedMarkerProps } from "./MergedMarker.js";
import { columnAlign, columnWidths, nextSort, type Sort, type SortDirection, type TableColumn } from "./table.js";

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
  /** Rows already sorted, cut to the rows that fit (see `visibleRowCount`) and formatted. */
  rows: readonly Readonly<Record<string, CellValue>>[];
  /** The sort the data is in; the table shows it and never sorts itself. */
  sort?: Sort | null;
  onSortChange?: (sort: Sort) => void;
  /** The width in px the table has; columns that do not fit are dropped by priority. Default: the width of the container, measured. */
  width?: number;
  /** What the table did with the data, for example "5 of 3,412". The hidden columns are added to it. */
  summary: string;
  /** For example "Show all". */
  action?: DataNoteProps["action"];
  /**
   * For a table that holds more rows than its height shows (the table view of a chart): the rows scroll inside the table, the header stays,
   * and the scroll area is a focusable region named by this text, so a keyboard can reach every row. Without it the rows are cut, as before.
   */
  scrollLabel?: string;
  /** With `scrollLabel`: the note while more rows follow below (the number is the rows in view), in place of `summary`, which is shown from the end of the scroll on. */
  moreSummary?: (inView: number) => string;
};

const isDelta = (v: CellValue): v is DeltaValue => typeof v === "object" && v !== null && !("text" in v);

/** The width of the element in `ref`, measured with ResizeObserver; null while unknown or where it is missing. */
function useMeasuredWidth(ref: React.RefObject<HTMLElement | null>, enabled: boolean): number | null {
  const [measured, setMeasured] = useState<number | null>(null);
  // a layout effect: the first paint already has the settled columns, not a provisional set
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const w = el.getBoundingClientRect().width;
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

/** The body of a WidgetShell: a header row, body rows and a note that is always there. */
export function DataTable({ columns, rows, sort, onSortChange, width, summary, action, scrollLabel, moreSummary }: DataTableProps) {
  const [more, setMore] = useState<number | null>(null);
  // the rows in view are counted from the top (the sticky header is in the height): the number does not change while the person scrolls
  const onState = ({ more: m, el }: ScrollAreaState) => {
    const top = el.getBoundingClientRect().top - el.scrollTop;
    const inView = m ? Math.max(1, Array.from(el.querySelectorAll<HTMLElement>("tbody tr")).filter((r) => r.getBoundingClientRect().bottom - top <= el.clientHeight + 1).length) : null;
    setMore((prev) => (prev === inView ? prev : inView));
  };
  const ref = useRef<HTMLDivElement>(null);
  const measured = useMeasuredWidth(ref, width === undefined);
  const { columns: shown, widths, hidden } = columnWidths(columns, rows, width ?? measured ?? Number.NaN);
  const text = more !== null && moreSummary ? moreSummary(more) : summary;
  const note = hidden > 0 ? `${text} · ${hidden} ${hidden === 1 ? "column" : "columns"} hidden` : text;
  const tableWidth = widths.reduce((s, w) => s + w, 0);
  const grid = (
    <table className="pl-table__table" style={{ width: tableWidth }}>
      <colgroup>
        {shown.map((c, i) => (
          <col key={c.field} style={{ width: widths[i] }} />
        ))}
      </colgroup>
      <thead>
        <tr>
          {shown.map((c) => (
            <TableHeaderCell
              key={c.field}
              label={c.label}
              align={columnAlign(c.type)}
              {...(sort?.field === c.field && { sorted: sort.direction })}
              onSort={() => onSortChange?.(nextSort(sort, c.field))}
            />
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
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
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="pl-table" ref={ref}>
      {scrollLabel === undefined ? (
        <div className="pl-table__scroll">{grid}</div>
      ) : (
        <ScrollArea className="pl-table__scroll pl-table__scroll--auto" role="region" tabIndex={0} aria-label={scrollLabel} onState={onState}>
          {grid}
        </ScrollArea>
      )}
      <div className="pl-table__note">
        <DataNote summary={note} {...(action !== undefined && { action })} />
      </div>
    </div>
  );
}
