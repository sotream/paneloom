import { formatRange } from "./date-format.js";
import { humanColumn, humanField, periodOf, queryDetails, readableNaming, type QueryDetails } from "./describe-query.js";
import type { Widget } from "./schema.js";

/** A widget with a `confidence` strictly below this is low confidence. */
export const LOW_CONFIDENCE = 0.6;

const DIRECTION_TEXT = {
  higher_is_better: "Higher is better",
  lower_is_better: "Lower is better",
  neutral: "Direction unclear: a rise is not marked as good or bad",
} as const;

type Direction = keyof typeof DIRECTION_TEXT;

/** The sentence the earlier prompts told the model to write for a neutral direction; it is hidden now that the line is generated. */
const LEGACY = DIRECTION_TEXT.neutral.toLowerCase();

const text = (p: Direction | undefined): string => DIRECTION_TEXT[p ?? "neutral"];

/** The direction lines of a widget, from its current props: one for a KpiCard, one per delta column of a DataTable, none otherwise. */
export function directionLines(widget: Pick<Widget, "component" | "props">): string[] {
  if (widget.component === "KpiCard") return [text((widget.props as { polarity?: Direction }).polarity)];
  if (widget.component === "DataTable") {
    const columns = (widget.props as { columns?: { type?: string; label?: string; polarity?: Direction }[] }).columns ?? [];
    return columns.filter((c) => c.type === "delta").map((c) => `${c.label ?? ""}: ${text(c.polarity)}`);
  }
  return [];
}

/**
 * Whether an assumption only says that no period was named and all dates are covered (`widget-assumptions`).
 * ponytail: matched by its start, in the model's usual words; one that goes on to say something else, or defines the measure, is kept.
 */
const saysAllDates = (a: string): boolean =>
  /^\s*(?:no period|no date|all dates)/i.test(a) && /\ball\b/i.test(a) && !/[.;:]\s+\S|,\s*(?:and|but|while|with|except|excluding)\b|\b(?:sum|average|count|number|total) of\b/i.test(a);

/** The stored assumptions to show: the legacy direction sentence is left out for a KpiCard or DataTable, and the "all dates" sentence when the query filters rows. */
export function storedAssumptions(widget: Pick<Widget, "component" | "query"> & { assumptions?: readonly string[] | undefined }): string[] {
  const hide = widget.component === "KpiCard" || widget.component === "DataTable";
  const filtered = widget.query.filters.length > 0;
  return (widget.assumptions ?? []).filter((a) => !(hide && a.trim().replace(/\.$/, "").toLowerCase() === LEGACY) && !(filtered && saysAllDates(a)));
}

/** Every line of the Assumptions list: the stored ones, then the generated direction lines. */
export function shownAssumptions(widget: Pick<Widget, "component" | "props" | "query"> & { assumptions?: readonly string[] | undefined }): string[] {
  return [...storedAssumptions(widget), ...directionLines(widget)];
}

/** The filters that clean the data: `gte 0` or `gt 0` on a column that a sum, avg or sum_last measure of the query reads. */
export function cleaningFilters(q: Widget["query"]): Widget["query"]["filters"] {
  const table = (r: { table?: string | undefined }) => r.table ?? q.table;
  return q.filters.filter(
    (f) => (f.op === "gte" || f.op === "gt") && f.value === 0 && q.measures.some((m) => (m.agg === "sum" || m.agg === "avg" || m.agg === "sum_last") && m.field === f.field && table(m) === table(f)),
  );
}

// ---- choices: everything the widget rests on, with its source

export const CATEGORY_ORDER_LABEL = { value_desc: "Largest first", natural: "Natural order" } as const;
export const NOT_SORTED = "Not sorted";

type Obj = Record<string, unknown>;
type Choosable = Pick<Widget, "component" | "props" | "query"> & { pinned?: readonly string[] | undefined; assumptions?: readonly string[] | undefined };
type Column = { field: string; label: string; type: string };

const propsOf = (w: Pick<Widget, "props">): Obj => w.props as unknown as Obj;
const columnsOf = (w: Pick<Widget, "component" | "props">): Column[] => (w.component === "DataTable" ? ((propsOf(w)["columns"] as Column[] | undefined) ?? []) : []);

/** The name of a query alias as a person sees it: the label of the table column with that field, else the alias as a name ("lead_count" is "Lead count"). */
export function aliasName(w: Pick<Widget, "component" | "props">, alias: string): string {
  const label = columnsOf(w).find((c) => c.field === alias)?.label;
  return label ?? humanColumn(alias);
}

/** The label a widget stores for a measure, as written: the `label` of the DataTable column that shows its alias; undefined when none is stored (a KpiCard, a LineChart or a BarChart stores none; a KpiCard `title` is free text, not a column name). */
export function measureLabel(w: Pick<Widget, "component" | "props">, m: { alias: string }): string | undefined {
  const label = w.component === "KpiCard" ? undefined : columnsOf(w).find((c) => c.field === m.alias)?.label;
  return typeof label === "string" && label !== "" ? label : undefined;
}

/** The stored label of the first measure of the query that reads `field`; undefined when there is none. */
export function labelOfField(w: Pick<Widget, "component" | "props" | "query">, field: string): string | undefined {
  const m = w.query.measures.find((x) => x.field === field);
  return m ? measureLabel(w, m) : undefined;
}

/** "Total, highest first" for a measure, "Stage, descending" for a dimension: the wording of `describeQuery`. */
export function sortLabel(w: Pick<Widget, "component" | "props" | "query">, by: string, dir: "asc" | "desc"): string {
  const measure = w.query.measures.some((m) => m.alias === by);
  const word = measure ? (dir === "desc" ? "highest first" : "lowest first") : dir === "desc" ? "descending" : "ascending";
  return `${aliasName(w, by)}, ${word}`;
}

/** The query details in words a person reads: no alias, no key; the same parts as `queryDetails`, which keeps the keys. */
export function readableQueryDetails(w: Pick<Widget, "component" | "props" | "query">): QueryDetails & { dateColumn: string | null } {
  const sort = (o: { by: string; dir: "asc" | "desc" }) => sortLabel(w, o.by, o.dir);
  const naming = readableNaming(w.query, sort, (m) => measureLabel(w, m));
  const period = periodOf(w.query);
  // the period is the range alone; the column it limits is its own row
  return { ...queryDetails(w.query, naming), dateColumn: period ? naming.field(period) : null };
}

/**
 * The text of a widget's present sort. A bar chart's `value_desc` is its measure, highest first (what it draws, whatever
 * `orderBy` says); `natural` is `orderBy[0]` or "Natural order" when there is none. A table's is its first `orderBy` entry.
 */
export function currentSortText(w: Choosable): string {
  if (w.component === "BarChart") {
    const order = (propsOf(w)["categoryOrder"] as keyof typeof CATEGORY_ORDER_LABEL | undefined) ?? "value_desc";
    const first = w.query.orderBy[0];
    if (order === "value_desc") return w.query.measures[0] ? sortLabel(w, w.query.measures[0].alias, "desc") : CATEGORY_ORDER_LABEL.value_desc;
    return first ? sortLabel(w, first.by, first.dir) : CATEGORY_ORDER_LABEL.natural;
  }
  const first = w.query.orderBy[0];
  return first ? sortLabel(w, first.by, first.dir) : NOT_SORTED;
}

export const TITLE_PATH = (w: Pick<Widget, "component">): string => (w.component === "Filter" ? "/props/label" : "/props/title");
/** The paths a Sort pin covers, by component. */
export const sortPaths = (w: Pick<Widget, "component">): string[] =>
  w.component === "BarChart" ? ["/query/orderBy", "/props/categoryOrder"] : w.component === "DataTable" ? ["/query/orderBy", "/props/sort"] : [];

export type ChoiceRow = {
  kind: "assumption" | "direction" | "pinned" | "period";
  /** An assumption row: its index in the widget's stored `assumptions` (what a `spellings` entry points at). */
  index?: number;
  /** The Settings field a "Change" opens: `polarity`, `polarity:<alias>`, `title` or `sort`; none for an assumption. */
  field?: string;
  text: string;
  /** `you` when the choice is pinned (a person kept or set it), `ai` otherwise. */
  who: "ai" | "you";
};

/**
 * Everything the widget rests on, in order: the stored assumptions, the direction lines, and one row per pinned Title or
 * Sort. The source comes from `pinned` only. A pinned direction is its direction line, not a second row.
 */
export function choiceRows(w: Choosable, options: { period?: boolean } = {}): ChoiceRow[] {
  const pinned = new Set(w.pinned ?? []);
  const rows: ChoiceRow[] = (w.assumptions ?? []).flatMap((text, index) => (storedAssumptions({ component: w.component, query: w.query, assumptions: [text] }).length > 0 ? [{ kind: "assumption" as const, text, who: "ai" as const, index }] : []));
  const lines = directionLines(w);
  if (w.component === "KpiCard") rows.push({ kind: "direction", field: "polarity", text: lines[0]!, who: pinned.has("/props/polarity") ? "you" : "ai" });
  else if (w.component === "DataTable") {
    columnsOf(w).filter((c) => c.type === "delta").forEach((c, i) =>
      rows.push({ kind: "direction", field: `polarity:${c.field}`, text: lines[i]!, who: pinned.has(`/props/columns/${c.field}/polarity`) ? "you" : "ai" }),
    );
  }
  // the period of the query is a fact, not a choice anyone made: a derived row the Query tab shows, and "Change period" leads to
  const period = options.period ? periodOf(w.query) : null;
  if (period) rows.push({ kind: "period", field: "period", text: `Period: ${formatRange(period.from, period.to)}, by ${humanField(period.field)}`, who: "ai" });
  if (pinned.has(TITLE_PATH(w))) {
    const title = propsOf(w)[w.component === "Filter" ? "label" : "title"];
    if (typeof title === "string" && title !== "") rows.push({ kind: "pinned", field: "title", text: `Title: ${title}`, who: "you" });
  }
  const sort = sortPaths(w);
  if (sort.length > 0 && sort.every((p) => pinned.has(p))) rows.push({ kind: "pinned", field: "sort", text: `Sort: ${currentSortText(w)}`, who: "you" });
  return rows;
}

/**
 * The choice rows grouped by who made them, for the text copied to another AI tool: what the user set (a pinned path)
 * and what the AI decided, each in the order of `choiceRows`. The period row is never asked for here.
 */
export function choiceGroups(w: Choosable): { user: ChoiceRow[]; ai: ChoiceRow[] } {
  const rows = choiceRows(w);
  return { user: rows.filter((r) => r.who === "you"), ai: rows.filter((r) => r.who === "ai") };
}
