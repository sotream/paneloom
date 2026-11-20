import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { Widget } from "@paneloom/catalog";
import { kpiCompare, kpiRows, kpiShort, kpiValue } from "./money.js";
import { BarChart as DsBarChart, DataTable as DsDataTable, KpiCard as DsKpiCard, type Sort } from "@paneloom/design-system";
import { allRowsModel, barChartModel, dataTableModel } from "./data-widgets.js";
import type { RunResult } from "../types.js";
import type { FilterValue } from "./dashboard-filters.js";
import { useDrawOnce } from "./motion.js";

export type { FilterValue };

type Of<C extends Widget["component"]> = Extract<Widget, { component: C }>;

const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * The design-system KPI card. The comparison label is not set because the widget props do not carry one; `polarity` is the widget's, neutral when unset.
 * Rows are read in time order, oldest first, when the query has a dimension with a time bucket, whatever order the query returned them in:
 * `current` is the last row's value and `previous` the row before it; the sparkline series needs at least two rows.
 */
export function KpiCard({ widget, result, note }: { widget: Of<"KpiCard">; result: RunResult; /** One line under the value, for example how many rows have no value. */ note?: string | undefined }) {
  const col = result.columns.find((c) => c.kind === "measure") ?? result.columns[0];
  const rows = kpiRows(widget, result);
  const p = widget.props;
  const values = col ? rows.map((r) => num(r[col.alias])) : [];
  const { current, previous } = kpiCompare(widget, result, values);
  const { value, exact } = kpiValue(widget, result);
  const short = kpiShort(widget, result);
  return (
    <DsKpiCard
      value={value}
      {...(exact !== undefined && { valueTitle: exact })}
      {...(short !== undefined && { shortValue: short })}
      variant={p.variant === "compact" || widget.layout.h <= 2 ? "compact" : "default"}
      {...(p.polarity !== undefined && { polarity: p.polarity })}
      {...(current !== undefined && { current })}
      {...(previous !== undefined && { previous })}
      {...(values.length >= 2 && { series: values })}
      {...(note !== undefined && { note })}
    />
  );
}

/**
 * The design-system table. The sort and "Show all" are view state (`useState`): not saved, not sent, not stored.
 * The body is measured for the rows that fit; while its height is unknown (first render, no ResizeObserver) all rows show.
 * The table is out of the flow inside a box that takes the widget's height (`.table-fill`): what it holds never makes the box, the grid row or the widgets
 * beside it taller, and the measured height is the box's, not the table's (a table that sets its own height would measure itself).
 */
export function DataTable({ widget, result }: { widget: Of<"DataTable">; result: RunResult }) {
  const [sort, setSort] = useState<Sort | null>(widget.props.sort ?? null);
  const [showAll, setShowAll] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setHeight(entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const m = dataTableModel(widget, result, { sort, height, showAll });
  return (
    <div className="table-fill" ref={ref}>
      <div className={showAll ? "data-table data-table--all" : "data-table"}>
        <DsDataTable
          columns={m.columns}
          rows={m.rows}
          sort={sort}
          onSortChange={setSort}
          summary={m.summary}
          {...(m.actionLabel && { action: { label: m.actionLabel, onClick: () => setShowAll(!showAll) } })}
        />
      </div>
    </div>
  );
}

/**
 * The design-system bar chart. "Show all" and the header's "Show as table" switch the same widget to a table of every fetched row and
 * "Show as chart" goes back. `table` is the frame's view state (lost on reload; never saved or sent); `onTable` sets it.
 * `drawn` is the frame's flag that the first draw has played: the bars grow only the first time the widget has a chart.
 */
export function BarChart({ widget, result, table, onTable, drawn }: { widget: Of<"BarChart">; result: RunResult; table: boolean; onTable: (table: boolean) => void; drawn?: MutableRefObject<boolean> }) {
  const own = useRef(false);
  const draw = useDrawOnce(drawn ?? own, !table);
  // the body is measured as the table's is: a box that takes the widget's height, out of the flow ("Bars that fit")
  const [height, setHeight] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setHeight(entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [table]);
  const { rows, note } = barChartModel(widget, result, { height });
  if (table) return <ChartTableView widget={widget} result={result} onTable={onTable} />;
  return (
    <div className="table-fill" ref={ref}>
      <div className="bar-fill">
        <DsBarChart
          rows={rows}
          draw={draw}
          {...(note && { note: { summary: note.summary, ...(note.actionLabel && { action: { label: note.actionLabel, onClick: () => onTable(true) } }) } })}
        />
      </div>
    </div>
  );
}

/**
 * The table view of a chart, the same for every chart: the design-system table of every fetched row, at the width of the widget and inside its
 * height (it scrolls), with the note "All <n> rows" and the action "Show as chart", which calls `onTable(false)`.
 */
export function ChartTableView({ widget, result, onTable }: { widget: Of<"BarChart"> | Of<"LineChart">; result: RunResult; onTable: (table: boolean) => void }) {
  const m = allRowsModel(widget, result);
  return (
    <div className="chart-table">
      <div className="data-table data-table--all">
        <DsDataTable columns={m.columns} rows={m.rows} summary={m.summary} scrollLabel={`${widget.props.title ?? (widget.component === "LineChart" ? "Line chart" : "Bar chart")} table`} {...(m.actionLabel && { action: { label: m.actionLabel, onClick: () => onTable(false) } })} />
      </div>
    </div>
  );
}
