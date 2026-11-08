import { useEffect, useState } from "react";
import type { Widget } from "@paneloom/catalog";
import { formatCell, formatValue, type NumberFormat } from "../charts/format.js";
import { KpiCard as DsKpiCard } from "@paneloom/design-system";
import { Button, Checkbox, SelectInput, Table, TextInput } from "../ui/index.js";
import type { RunResult } from "../types.js";

type Of<C extends Widget["component"]> = Extract<Widget, { component: C }>;

const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * The design-system KPI card. The comparison label is not set because the widget props do not carry one; `polarity` is the widget's, neutral when unset.
 * Rows are read in time order, oldest first, when the query has a dimension with a time bucket, whatever order the query returned them in:
 * `current` is the last row's value and `previous` the row before it; the sparkline series needs at least two rows.
 */
export function KpiCard({ widget, result }: { widget: Of<"KpiCard">; result: RunResult }) {
  const col = result.columns.find((c) => c.kind === "measure") ?? result.columns[0];
  const timeAlias = widget.query.dimensions.find((d) => d.bucket)?.alias;
  const rows = timeAlias ? [...result.rows].sort((a, b) => String(a[timeAlias] ?? "").localeCompare(String(b[timeAlias] ?? ""))) : result.rows;
  const p = widget.props;
  const values = col ? rows.map((r) => num(r[col.alias])) : [];
  const current = values[values.length - 1] ?? undefined;
  const previous = values.length >= 2 ? values[values.length - 2] : undefined;
  const last = rows[rows.length - 1];
  const value = col && last ? formatValue(last[col.alias], (p.format as NumberFormat | undefined) ?? "number", { decimals: p.decimals, unit: p.unit }) : "–";
  return (
    <DsKpiCard
      value={value}
      variant={p.variant === "compact" ? "compact" : "default"}
      {...(p.polarity !== undefined && { polarity: p.polarity })}
      {...(current !== undefined && { current })}
      {...(previous !== undefined && { previous })}
      {...(values.length >= 2 && { series: values })}
    />
  );
}

export function DataTable({ widget, result }: { widget: Of<"DataTable">; result: RunResult }) {
  const size = 10;
  const columns = widget.props.columns;
  const aliases = columns.map((c) => c.field);
  const [page, setPage] = useState(0);
  const n = result.rows.length;
  const pages = Math.max(1, Math.ceil(n / size));
  const at = Math.min(page, pages - 1);
  useEffect(() => {
    if (page !== at) setPage(at);
  }, [page, at]);
  const from = at * size;
  const to = Math.min(n, from + size);
  const bucket = (a: string) => widget.query.dimensions.find((d) => d.alias === a)?.bucket;
  return (
    <div className="data-table">
      <Table head={columns.map((c) => c.label)} rows={result.rows.slice(from, to).map((r) => aliases.map((a) => formatCell(r[a], bucket(a))))} />
      <div className="pager">
        <Button onClick={() => setPage(at - 1)} disabled={at === 0}>
          Previous page
        </Button>
        <span>{`Rows ${n ? from + 1 : 0} to ${to} of ${n}`}</span>
        <Button onClick={() => setPage(at + 1)} disabled={at >= pages - 1}>
          Next page
        </Button>
      </div>
    </div>
  );
}

export type FilterValue = string | string[] | { from: string; to: string };

/** The control of a Filter widget; `values` are the distinct values of its dimension. */
export function FilterControl({
  widget,
  values,
  value,
  onChange,
  applies,
  total,
  partial,
}: {
  widget: Of<"Filter">;
  values: string[];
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
              {v}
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
                label={v}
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
