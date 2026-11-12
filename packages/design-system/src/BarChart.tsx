import type { CSSProperties } from "react";
import { barRatios, type BarKind } from "./bars.js";
import { DataNote, type DataNoteProps } from "./DataNote.js";
import { Tooltip } from "./Tooltip.js";

export type BarRowProps = {
  category: string;
  /** The value as text, already formatted by the caller. */
  value: string;
  /** 0 to 1: the length of the bar against the longest. */
  ratio: number;
  kind?: BarKind;
  /** The category has no value: its label is drawn in the subtle text colour; the bar is as any other. */
  empty?: boolean;
};

/** One category: label, axis, bar, value. 24 px high; the bar is decorative. */
export function BarRow({ category, value, ratio, kind = "default", empty = false }: BarRowProps) {
  const style = { "--pl-bar-ratio": String(Math.min(1, Math.max(0, ratio))) } as CSSProperties;
  return (
    <li className={`pl-bar-row pl-bar-row--${kind}${empty ? " pl-bar-row--empty" : ""}`} style={style} data-kind={kind} aria-label={`${category}, ${value}`}>
      <span className="pl-bar-row__label pl-t-label">
        <Tooltip text={category}>
          <span className="pl-bar-row__text">{category}</span>
        </Tooltip>
      </span>
      <span className="pl-bar-row__track" aria-hidden="true">
        <span className="pl-bar-row__bar" />
        <span className="pl-bar-row__value pl-t-data">{value}</span>
      </span>
    </li>
  );
}

export type BarChartRow = { category: string; value: string; amount: number; kind?: BarKind; empty?: boolean };

export type BarChartProps = {
  /** Already sorted largest first with the `other` row last (see `foldOther`). */
  rows: readonly BarChartRow[];
  /** What the chart did with the data; shown under the rows only when given. */
  note?: DataNoteProps;
};

/** The body of a WidgetShell: one series, horizontal bars, the length computed from `amount`. */
export function BarChart({ rows, note }: BarChartProps) {
  const ratios = barRatios(rows.map((r) => r.amount));
  return (
    <div className="pl-bar-chart">
      <ul className="pl-bar-chart__rows">
        {rows.map((r, i) => (
          <BarRow key={`${i}-${r.category}`} category={r.category} value={r.value} ratio={ratios[i] ?? 0} {...(r.kind !== undefined && { kind: r.kind })} {...(r.empty && { empty: true })} />
        ))}
      </ul>
      {note && (
        <div className="pl-bar-chart__note">
          <DataNote {...note} />
        </div>
      )}
    </div>
  );
}
