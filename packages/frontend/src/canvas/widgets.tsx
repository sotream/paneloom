import { useMemo, useRef, useState, type MutableRefObject } from "react";
import { Noted } from "./noted.js";
import { useBox } from "../hooks.js";
import type { Widget } from "@paneloom/catalog";
import { kpiCompare, kpiComparisonLabel, kpiComplete, kpiPartialTail, kpiRows, kpiShort, kpiValue } from "./money.js";
import { MIN_TABLE_SCROLL, BarChart as DsBarChart, DataTable as DsDataTable, KpiCard as DsKpiCard, type Sort } from "@paneloom/design-system";
import { allRowsSource, barChartModel, dataTableSource } from "./data-widgets.js";
import type { RunResult } from "../types.js";
import type { FilterValue } from "./dashboard-filters.js";
import { useDrawOnce } from "./motion.js";
import { LOW_CONFIDENCE_HINT } from "./hint.js";
import { mergedLookup, useValueRules } from "../value-rules.js";
import { unusualNotes } from "./unusual-notes.js";

export type { FilterValue };

type Of<C extends Widget["component"]> = Extract<Widget, { component: C }>;

const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * The design-system KPI card. The comparison label is not set because the widget props do not carry one; `polarity` is the widget's, neutral when unset.
 * Rows are read in time order, oldest first, when the query has a dimension with a time bucket, whatever order the query returned them in:
 * `current` is the last complete row's value and `previous` the complete row before it (trailing partial buckets are left out, see `kpiComplete`); the sparkline series needs at least two rows.
 */
export function KpiCard({
  widget,
  result,
  note,
  notes,
  lowConfidence = false,
  drawnRows = widget.layout.h,
}: {
  widget: Of<"KpiCard">;
  result: RunResult;
  /** One note: the same as `notes` with this one text. */
  note?: string | undefined;
  /** Every note of the widget, in order: one line with the low-confidence badge, beside the change. */
  notes?: readonly string[];
  /** The widget is in the low-confidence state. */
  lowConfidence?: boolean;
  /** The drawn height in rows: 2 is `inline`, more is `default` (kpi-card "KpiCard grid sizes"); `props.variant` `compact` wins. */
  drawnRows?: number;
}) {
  const col = result.columns.find((c) => c.kind === "measure") ?? result.columns[0];
  const rows = kpiRows(widget, result);
  const p = widget.props;
  const values = col ? rows.map((r) => num(r[col.alias])) : [];
  // the value and the change read the complete buckets; the sparkline keeps every row
  const { current, previous } = kpiCompare(widget, result, col ? kpiComplete(widget, result).map((r) => num(r[col.alias])) : []);
  const comparison = kpiComparisonLabel(widget, result);
  const { value, exact } = kpiValue(widget, result);
  const short = kpiShort(widget, result);
  // what was excluded is said whole, on its own line; the other notes share the line beside the change
  const excluded = unusualNotes(widget, { ...result, unusual: (result.unusual ?? []).filter((u) => u.leftOut) });
  const beside = (notes ?? (note !== undefined ? [note] : [])).filter((n) => !excluded.includes(n));
  return (
    <DsKpiCard
      value={value}
      {...(exact !== undefined && { valueTitle: exact })}
      {...(short !== undefined && { shortValue: short })}
      variant={p.variant === "compact" ? "compact" : drawnRows <= 2 ? "inline" : "default"}
      {...(p.polarity !== undefined && { polarity: p.polarity })}
      {...(current !== undefined && { current })}
      {...(previous !== undefined && { previous })}
      {...(comparison !== undefined && { comparison })}
      {...(values.length >= 2 && { series: values })}
      {...(values.length >= 2 && { seriesPartialEnd: kpiPartialTail(widget, result) })}
      {...(beside.length > 0 && { notes: beside })}
      {...(excluded.length > 0 && { footnote: excluded.join(" · ") })}
      {...(lowConfidence && { lowConfidence, lowConfidenceHint: LOW_CONFIDENCE_HINT })}
    />
  );
}

/**
 * The design-system table. The sort is view state (`useState`): not saved, not sent, not stored. Every row is in the scroll area (no "Show all").
 * The table is out of the flow inside a box that takes the height the notes leave (`.table-fill`): what it holds never makes the box, the grid row or the widgets
 * beside it taller, and its rows scroll inside it.
 */
export function DataTable({ widget, result, notes }: { widget: Of<"DataTable">; result: RunResult; /** The widget's data notes, under the table's own "40 rows" note: one stack. */ notes: readonly string[] }) {
  const [sort, setSort] = useState<Sort | null>(widget.props.sort ?? null);
  const { rules, sourceId, me } = useValueRules();
  // every row is in the scroll area (the header stays); the table's own note is the first of the stacked notes under it
  // up to 10,000 rows: the model is built again only when the data, the sort or the value rules change
  // the widths come from every row, once per result and rules (a sort changes the order, not the widths); only the rows in view are formatted
  const source = useMemo(() => dataTableSource(widget, result, mergedLookup(widget.query, rules, { me, sourceId })), [widget, result, rules, me, sourceId]);
  const measure = useMemo(() => source.measure(), [source]);
  const m = useMemo(() => source.view(sort), [source, sort]);
  const [own, setOwn] = useState(m.summary);
  return (
    <Noted notes={[own, ...notes]} min={MIN_TABLE_SCROLL}>
      <div className="table-fill">
        <div className="data-table">
          <DsDataTable columns={m.columns} rows={m.rows} measure={measure} sort={sort} onSortChange={setSort} summary={m.summary} scrollLabel={`${widget.props.title ?? "Table"} table`} hideNote onNote={setOwn} />
        </div>
      </div>
    </Noted>
  );
}

/**
 * The design-system bar chart. "Show all" and the header's "Show as table" switch the same widget to a table of every fetched row and
 * the header's toggle ("Show as chart") goes back. `table` is the frame's view state (lost on reload; never saved or sent); `onTable` sets it.
 * `drawn` is the frame's flag that the first draw has played: the bars grow only the first time the widget has a chart.
 */
export function BarChart({ widget, result, table, onTable, drawn }: { widget: Of<"BarChart">; result: RunResult; table: boolean; onTable: (table: boolean) => void; drawn?: MutableRefObject<boolean> }) {
  const own = useRef(false);
  const draw = useDrawOnce(drawn ?? own, !table);
  // the body is measured as the table's is: a box that takes the widget's height, out of the flow ("Bars that fit")
  const ref = useRef<HTMLDivElement>(null);
  const height = useBox(ref, table)?.height ?? null;
  const { rules, sourceId, me } = useValueRules();
  const { rows, note } = barChartModel(widget, result, { height, merged: mergedLookup(widget.query, rules, { me, sourceId }) });
  if (table) return <ChartTableView widget={widget} result={result} />;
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
 * height (it scrolls), with the note "All <n> rows" and no action: the way back is the header's toggle ("Show as chart").
 */
export function ChartTableView({ widget, result }: { widget: Of<"BarChart"> | Of<"LineChart">; result: RunResult }) {
  const { rules, sourceId, me } = useValueRules();
  const m = useMemo(() => allRowsSource(widget, result, mergedLookup(widget.query, rules, { me, sourceId })), [widget, result, rules, me, sourceId]);
  return (
    <div className="chart-table">
      <div className="data-table data-table--all">
        <DsDataTable columns={m.columns} rows={m.rows} summary={m.summary} scrollLabel={`${widget.props.title ?? (widget.component === "LineChart" ? "Line chart" : "Bar chart")} table`} />
      </div>
    </div>
  );
}
