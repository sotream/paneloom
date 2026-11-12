import { useEffect, useRef, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { formatValue, type NumberFormat } from "../charts/format.js";
import { BarChart as DsBarChart, DataTable as DsDataTable, KpiCard as DsKpiCard, type Sort } from "@paneloom/design-system";
import { Checkbox, SelectInput, TextInput } from "../ui/index.js";
import { allRowsModel, barChartModel, dataTableModel } from "./data-widgets.js";
import type { RunResult } from "../types.js";

type Of<C extends Widget["component"]> = Extract<Widget, { component: C }>;

const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * The design-system KPI card. The comparison label is not set because the widget props do not carry one; `polarity` is the widget's, neutral when unset.
 * Rows are read in time order, oldest first, when the query has a dimension with a time bucket, whatever order the query returned them in:
 * `current` is the last row's value and `previous` the row before it; the sparkline series needs at least two rows.
 */
export function KpiCard({ widget, result, note }: { widget: Of<"KpiCard">; result: RunResult; /** One line under the value, for example how many rows have no value. */ note?: string | undefined }) {
  const col = result.columns.find((c) => c.kind === "measure") ?? result.columns[0];
  const timeAlias = widget.query.dimensions.find((d) => d.bucket)?.alias;
  const rows = timeAlias ? [...result.rows].sort((a, b) => String(a[timeAlias] ?? "").localeCompare(String(b[timeAlias] ?? ""))) : result.rows;
  const p = widget.props;
  const values = col ? rows.map((r) => num(r[col.alias])) : [];
  const current = values[values.length - 1] ?? undefined;
  const previous = values.length >= 2 ? values[values.length - 2] : undefined;
  const last = rows[rows.length - 1];
  const value = col && last ? formatValue(last[col.alias], (p.format as NumberFormat | undefined) ?? "number", { decimals: p.decimals, unit: p.unit, currency: result.currency }) : "–";
  return (
    <DsKpiCard
      value={value}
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
 * The design-system bar chart. "Show all" switches the same widget to a table of every fetched row and "Show as chart" goes back.
 * Which of the two shows is view state: lost on reload and when the widget's props change; it is never saved or sent.
 */
export function BarChart({ widget, result }: { widget: Of<"BarChart">; result: RunResult }) {
  const [table, setTable] = useState(false);
  const { rows, note } = barChartModel(widget, result);
  if (table) {
    const m = allRowsModel(widget, result);
    return (
      <div className="data-table data-table--all">
        <DsDataTable columns={m.columns} rows={m.rows} summary={m.summary} {...(m.actionLabel && { action: { label: m.actionLabel, onClick: () => setTable(false) } })} />
      </div>
    );
  }
  return (
    <DsBarChart
      rows={rows}
      {...(note && { note: { summary: note.summary, ...(note.actionLabel && { action: { label: note.actionLabel, onClick: () => setTable(true) } }) } })}
    />
  );
}

export type FilterValue = string | string[] | { from: string; to: string };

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
  applies: number;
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
      <p className="help">{`Applies to ${applies} of ${total} widgets`}</p>
      {partial && <p className="help">Some targets show only part of the data.</p>}
    </div>
  );
}

/** Rows that pass a filter value, compared as text; dates compare as `YYYY-MM-DD`. Empty choices pass everything. */
export function narrow(rows: Record<string, unknown>[], alias: string, control: string, value: FilterValue | undefined): Record<string, unknown>[] {
  if (value === undefined) return rows;
  if (control === "select") return value === "" || typeof value !== "string" ? rows : rows.filter((r) => String(r[alias]) === value);
  if (control === "multiselect") return Array.isArray(value) && value.length ? rows.filter((r) => value.includes(String(r[alias]))) : rows;
  if (typeof value !== "object" || Array.isArray(value)) return rows;
  return rows.filter((r) => {
    const d = String(r[alias]).slice(0, 10);
    return (!value.from || d >= value.from) && (!value.to || d <= value.to);
  });
}
