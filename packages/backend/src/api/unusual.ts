/** Unusual rows (`unusual-rows`): found by code with small aggregate queries, stated as facts, never changed. */
import type { Widget } from "@paneloom/catalog";
import { isHiddenColumn, type Schema } from "@paneloom/data";

export type Unusual =
  | { kind: "after_today"; column: string; count: number; from: string; to: string; /** The rows are excluded by a row rule. */ leftOut?: true }
  | { kind: "nines"; column: string; value: number; count: number; agg: "avg" | "sum"; leftOut?: true };

/** 4 to 9 nines, held by at least this many rows, at least this many times the largest other value. */
const NINES = [9999, 99999, 999999, 9999999, 99999999, 999999999];
const MIN_ROWS = 2;
const MIN_TIMES = 10;
const MAX_DATE_COLUMNS = 1;
const MAX_NUMBER_COLUMNS = 2;

type Row = Record<string, unknown>;
/** Runs one aggregate within what is left of the run; throws when it fails or no time is left. */
export type Ask = (spec: object) => Promise<Row[]>;

const columnsOf = (schema: Schema, table: string, hidden: readonly string[]) => {
  const t = schema.tables.find((x) => x.name === table);
  return (name: string) => (isHiddenColumn(table, name, hidden) ? undefined : t?.columns.find((c) => c.name === name && c.redacted !== true));
};
const isDate = (c: { type: string } | undefined): boolean => c?.type === "date" || c?.type === "timestamp";

/** The date and timestamp columns of its own table that a widget reads, in order, never a hidden one; for a `KpiCard` that reads none, those the other `widgets` on the table read. */
export function dateColumnsOf(schema: Schema, widget: Widget, hidden: readonly string[], widgets: readonly Widget[] = []): string[] {
  const q = widget.query;
  const column = columnsOf(schema, q.table, hidden);
  const read = ({ query }: Widget) => [...query.dimensions, ...query.filters].filter((r) => (r.table === undefined || r.table === query.table) && isDate(column(r.field))).map((r) => r.field);
  const own = read(widget);
  // a KPI that reads no date still says it when another widget reads one of its table: an exclusion would change its number (`unusual-rows`)
  return [...new Set(own.length > 0 || widget.component !== "KpiCard" ? own : widgets.filter((w) => w.component !== "Filter" && w.query.source === q.source && w.query.table === q.table).flatMap(read))];
}

/** The date or timestamp column of a table when it has exactly one that is not hidden. */
export function onlyDateColumn(schema: Schema, table: string, hidden: readonly string[]): string | undefined {
  const column = columnsOf(schema, table, hidden);
  const dates = (schema.tables.find((t) => t.name === table)?.columns ?? []).filter((c) => isDate(column(c.name)));
  return dates.length === 1 ? dates[0]!.name : undefined;
}

/** `today` is YYYY-MM-DD (UTC). A check that fails leaves its entry out; a `Filter` is not checked. `whole`: counted over the whole table, not under the widget's filters. `widgets`: the dashboard's, for a `KpiCard` that reads no date. */
export async function unusualRows(ask: Ask, schema: Schema, widget: Widget, hidden: readonly string[], today: string, options: { whole?: boolean; widgets?: readonly Widget[] } = {}): Promise<Unusual[]> {
  if (widget.component === "Filter") return [];
  const q = widget.query;
  const own = (r: { table?: string | undefined }) => r.table === undefined || r.table === q.table;
  const column = columnsOf(schema, q.table, hidden);
  const whole = { source: q.source, table: q.table, dimensions: [], filters: [], orderBy: [], limit: 1 };
  /** Over the rows the widget reads: its joins and filters. */
  const read = (filter: object) => (options.whole ? { ...whole, filters: [filter] } : { ...whole, ...(q.joins?.length && { joins: q.joins }), filters: [...q.filters, filter] });
  const found: Unusual[] = [];

  const dates = dateColumnsOf(schema, widget, hidden, options.widgets);
  for (const field of dates.slice(0, MAX_DATE_COLUMNS)) {
    try {
      // `gt` of a day: the compiler reads it as "from the next day on" for a timestamp, so a time later today is not after today
      const [row] = await ask({ ...read({ field, op: "gt", value: today }), measures: [{ agg: "count", alias: "n" }, { agg: "min", field, alias: "lo" }, { agg: "max", field, alias: "hi" }] });
      const count = Number(row?.["n"]);
      if (count > 0) found.push({ kind: "after_today", column: field, count, from: String(row!["lo"]).slice(0, 10), to: String(row!["hi"]).slice(0, 10) });
    } catch {
      // left out
    }
  }

  const numbers = new Map<string, "avg" | "sum">();
  for (const m of q.measures) if ((m.agg === "avg" || m.agg === "sum") && m.field !== undefined && own(m) && column(m.field)?.type === "number" && !numbers.has(m.field)) numbers.set(m.field, m.agg);
  for (const [field, agg] of [...numbers].slice(0, MAX_NUMBER_COLUMNS)) {
    try {
      const counts = (values: number[]) => ask({ ...whole, measures: [{ agg: "count", alias: "n" }], dimensions: [{ field, alias: "v" }], filters: [{ field, op: "in", value: values }], limit: NINES.length });
      // a 16-bit column refuses the longer values: ask for the only one it can hold
      const held = (await counts(NINES).catch(() => counts([9999]))).filter((r) => Number(r["n"]) >= MIN_ROWS);
      if (held.length === 0) continue;
      const [top] = await ask({ ...whole, measures: [{ agg: "max", field, alias: "hi" }], filters: [{ field, op: "not_in", value: NINES }] })
        .catch(() => ask({ ...whole, measures: [{ agg: "max", field, alias: "hi" }], filters: [{ field, op: "not_in", value: [9999] }] }));
      const max = top?.["hi"] === null || top?.["hi"] === undefined ? Number.NaN : Number(top["hi"]);
      if (!(max > 0)) continue;
      for (const r of held) {
        const value = Number(r["v"]);
        if (value < MIN_TIMES * max) continue;
        const [row] = await ask({ ...read({ field, op: "eq", value }), measures: [{ agg: "count", alias: "n" }] });
        const count = Number(row?.["n"]);
        if (count > 0) found.push({ kind: "nines", column: field, value, count, agg });
      }
    } catch {
      // left out
    }
  }
  return found;
}
