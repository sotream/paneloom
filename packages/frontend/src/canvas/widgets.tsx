import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { kpiRows, kpiValue } from "./money.js";
import { BarChart as DsBarChart, DataTable as DsDataTable, KpiCard as DsKpiCard, type Sort } from "@paneloom/design-system";
import { Checkbox, SelectInput, TextInput } from "../ui/index.js";
import { allRowsModel, barChartModel, dataTableModel } from "./data-widgets.js";
import type { RunResult } from "../types.js";
import type { FilterValue } from "./dashboard-filters.js";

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
  const current = values[values.length - 1] ?? undefined;
  const previous = values.length >= 2 ? values[values.length - 2] : undefined;
  const { value, exact } = kpiValue(widget, result);
  return (
    <DsKpiCard
      value={value}
      {...(exact !== undefined && { valueTitle: exact })}
      variant={p.variant === "compact" ? "compact" : "default"}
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
    <div className={showAll ? "data-table data-table--all" : "data-table"} ref={ref}>
      <DsDataTable
        columns={m.columns}
        rows={m.rows}
        sort={sort}
        onSortChange={setSort}
        summary={m.summary}
        {...(m.actionLabel && { action: { label: m.actionLabel, onClick: () => setShowAll(!showAll) } })}
      />
    </div>
  );
}

/**
 * The design-system bar chart. "Show all" and the header's "Show as table" switch the same widget to a table of every fetched row and
 * "Show as chart" goes back. `table` is the frame's view state (lost on reload; never saved or sent); `onTable` sets it.
 */
export function BarChart({ widget, result, table, onTable }: { widget: Of<"BarChart">; result: RunResult; table: boolean; onTable: (table: boolean) => void }) {
  const { rows, note } = barChartModel(widget, result);
  if (table) return <ChartTableView widget={widget} result={result} onTable={onTable} />;
  return (
    <DsBarChart
      rows={rows}
      {...(note && { note: { summary: note.summary, ...(note.actionLabel && { action: { label: note.actionLabel, onClick: () => onTable(true) } }) } })}
    />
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

/** The control of a Filter widget; `values` are the distinct values of its dimension. */
export function FilterControl({
  widget,
  values,
  optionText = (v) => v,
  value,
  onChange,
  applies,
  total,
  partial,
}: {
  widget: Of<"Filter">;
  values: string[];
  /** The text of an option; the value that matches stays `v`. */
  optionText?: (v: string) => string;
  value: FilterValue | undefined;
  onChange: (v: FilterValue) => void;
  /** How many of the `total` targets the server applied the filter to; undefined (nothing chosen) shows no count. */
  applies?: number | undefined;
  total: number;
  partial: boolean;
}) {
  const { label, control } = widget.props;
  return (
    <div className="filter">
      {control === "select" && (
        <SelectInput label={label} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">All</option>
          {values.map((v) => (
            <option key={v} value={v}>
              {optionText(v)}
            </option>
          ))}
        </SelectInput>
      )}
      {control === "multiselect" && (
        <fieldset>
          <legend>{label}</legend>
          {values.map((v) => {
            const chosen = Array.isArray(value) ? value : [];
            return (
              <Checkbox
                key={v}
                label={optionText(v)}
                checked={chosen.includes(v)}
                onChange={(e) => onChange(e.target.checked ? [...chosen, v] : chosen.filter((x) => x !== v))}
              />
            );
          })}
        </fieldset>
      )}
      {control === "date_range" && (
        <div className="date-range">
          {(["from", "to"] as const).map((k) => {
            const cur = value && typeof value === "object" && !Array.isArray(value) ? value : { from: "", to: "" };
            return (
              <TextInput
                key={k}
                type="date"
                label={k === "from" ? "From" : "To"}
                value={cur[k]}
                onChange={(e) => onChange({ ...cur, [k]: e.target.value })}
              />
            );
          })}
        </div>
      )}
      {applies !== undefined && <p className="help">{`Applies to ${applies} of ${total} widgets`}</p>}
      {applies !== undefined && partial && <p className="help">Some targets show only part of the data.</p>}
    </div>
  );
}
