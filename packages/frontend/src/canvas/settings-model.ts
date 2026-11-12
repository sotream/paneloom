/**
 * What the Edit tab's Settings section shows for a widget and how a change is written. Pure: no React, no DOM.
 * A field is one thing a person sets by hand; its `paths` are the entries it adds to `widget.pinned`.
 */
import type { Widget } from "@paneloom/catalog";
import { currentSortText } from "@paneloom/catalog/reading";
import { CATEGORY_ORDER_NATURAL, DIRECTION_OPTIONS, FIELD_POLARITY, FIELD_SORT, FIELD_TITLE } from "../messages.js";

type Obj = Record<string, unknown>;
export type Direction = (typeof DIRECTION_OPTIONS)[number]["value"];

export const MAX_PINS = 8;

export type Field = {
  /** The `field` of the change record: `title`, `polarity`, `polarity:<alias>` or `sort`. */
  id: string;
  kind: "title" | "polarity" | "sort";
  label: string;
  /** A second line after the label, for a table's direction row. */
  detail?: string;
  /** The column `field` for a table's direction row. */
  column?: string;
  paths: string[];
};

const props = (w: Widget): Obj => w.props as unknown as Obj;
type Column = { field: string; label: string; type: string; polarity?: Direction };
const columnsOf = (w: Widget): Column[] => (w.component === "DataTable" ? ((props(w)["columns"] as Column[] | undefined) ?? []) : []);
export const titlePath = (w: Widget) => (w.component === "Filter" ? "/props/label" : "/props/title");

/** The fields of a widget's type, in the order they are shown. */
export function fieldsOf(w: Widget): Field[] {
  const out: Field[] = [{ id: "title", kind: "title", label: FIELD_TITLE, paths: [titlePath(w)] }];
  if (w.component === "KpiCard") out.push({ id: "polarity", kind: "polarity", label: FIELD_POLARITY, paths: ["/props/polarity"] });
  if (w.component === "DataTable")
    for (const c of columnsOf(w).filter((x) => x.type === "delta"))
      out.push({ id: `polarity:${c.field}`, kind: "polarity", label: FIELD_POLARITY, detail: c.label, column: c.field, paths: [`/props/columns/${c.field}/polarity`] });
  if (w.component === "BarChart") out.push({ id: "sort", kind: "sort", label: FIELD_SORT, paths: ["/query/orderBy", "/props/categoryOrder"] });
  if (w.component === "DataTable") out.push({ id: "sort", kind: "sort", label: FIELD_SORT, paths: ["/query/orderBy", "/props/sort"] });
  return out;
}

/** The name of a field in a history entry or a button: the label, and for a table's direction row the column. */
export const fieldName = (f: Field): string => (f.detail ? `${f.label}, ${f.detail}` : f.label);

export const isPinned = (w: Widget, f: Field): boolean => f.paths.every((p) => (w.pinned ?? []).includes(p));

/** The pins after pinning (`on`) or unpinning a field; undefined when the limit would be passed. */
export function withPins(w: Widget, f: Field, on: boolean): string[] | undefined {
  const now = w.pinned ?? [];
  if (!on) return now.filter((p) => !f.paths.includes(p));
  const next = [...new Set([...now, ...f.paths])];
  return next.length > MAX_PINS ? undefined : next;
}

const clone = <T>(v: T): T => structuredClone(v);
const set = (w: Widget, pinned: string[]): Widget => ({ ...w, pinned }) as Widget;

// ---- the values

export const titleOf = (w: Widget): string => String(props(w)[w.component === "Filter" ? "label" : "title"] ?? "");
export const titleRequired = (w: Widget) => w.component === "KpiCard" || w.component === "Filter";

/** The new widget with its title; an empty text removes an optional title. Pins are not touched here. */
export function withTitle(w: Widget, text: string): Widget {
  const next = clone(w);
  const p = props(next);
  const key = w.component === "Filter" ? "label" : "title";
  if (text === "" && !titleRequired(w)) delete p[key];
  else p[key] = text;
  return next;
}

export function directionOf(w: Widget, f: Field): Direction {
  const v = f.column ? columnsOf(w).find((c) => c.field === f.column)?.polarity : (props(w)["polarity"] as Direction | undefined);
  return v ?? "neutral";
}
export const directionText = (d: Direction): string => DIRECTION_OPTIONS.find((o) => o.value === d)?.label ?? "Neutral";

export function withDirection(w: Widget, f: Field, value: Direction): Widget {
  const next = clone(w);
  const p = props(next);
  if (f.column) (p["columns"] as Column[]).forEach((c) => { if (c.field === f.column) c.polarity = value; });
  else p["polarity"] = value;
  return next;
}

// ---- sort

export type SortOption = { value: string; label: string };

/** The aliases of a query, measures first, with the name a person sees for each. */
function aliasesOf(w: Widget): { alias: string; name: string; measure: boolean }[] {
  const cols = columnsOf(w);
  const name = (alias: string) => cols.find((c) => c.field === alias)?.label ?? alias.replace(/_/g, " ");
  return [
    ...w.query.measures.map((m) => ({ alias: m.alias, name: name(m.alias), measure: true })),
    ...w.query.dimensions.map((d) => ({ alias: d.alias, name: name(d.alias), measure: false })),
  ];
}

const NATURAL = "natural";
type Dir = "asc" | "desc";
const isMeasure = (w: Widget, alias: string) => w.query.measures.some((m) => m.alias === alias);

/** What a widget can be sorted by: its measure and its category, then "Natural order" for a bar chart. A table has no "Natural order". */
export function sortOptions(w: Widget): SortOption[] {
  const out: SortOption[] = aliasesOf(w).map((a) => ({ value: a.alias, label: a.name }));
  if (w.component === "BarChart") out.push({ value: NATURAL, label: CATEGORY_ORDER_NATURAL });
  return out;
}

/**
 * What the control shows. A bar chart's `value_desc` is its measure (what it draws, whatever `orderBy` says); `natural`
 * is `orderBy[0]`, or "Natural order" when there is none. A table is `orderBy[0]`; with none the value is "" (no choice).
 */
export function sortValue(w: Widget): string {
  const first = w.query.orderBy[0];
  const known = (alias: string | undefined) => (alias !== undefined && aliasesOf(w).some((a) => a.alias === alias) ? alias : undefined);
  if (w.component === "BarChart") {
    if (((props(w)["categoryOrder"] as string | undefined) ?? "value_desc") === "value_desc") return w.query.measures[0]?.alias ?? NATURAL;
    return known(first?.by) ?? NATURAL;
  }
  return known(first?.by) ?? "";
}

/** The direction toggle's state: null when there is none to show ("Natural order", or a table with no sort). */
export function sortDirection(w: Widget): Dir | null {
  const first = w.query.orderBy[0];
  if (w.component === "BarChart") {
    if (((props(w)["categoryOrder"] as string | undefined) ?? "value_desc") === "value_desc") return "desc";
    return first ? first.dir : null;
  }
  return first ? first.dir : null;
}

/** "Highest first" / "Lowest first" for a measure, "Descending" / "Ascending" for a category: the tooltip of the toggle. */
export function directionWord(w: Widget, alias: string, dir: Dir): string {
  return isMeasure(w, alias) ? (dir === "desc" ? "Highest first" : "Lowest first") : dir === "desc" ? "Descending" : "Ascending";
}

/**
 * Writes the sort. A bar chart: the measure descending is `value_desc` (the chart's own order, with top N and "Other"); a
 * measure ascending, a category, or "Natural order" is `natural`. `query.orderBy` carries the choice (one entry or none).
 * A table: the first `orderBy` entry, later entries that name another alias kept, `props.sort` in step.
 */
export function withSortBy(w: Widget, value: string, direction?: Dir): Widget {
  const next = clone(w);
  if (w.component === "BarChart") {
    if (value === NATURAL) {
      next.query.orderBy = [];
      props(next)["categoryOrder"] = "natural";
      return next;
    }
    const dir = direction ?? (isMeasure(w, value) ? "desc" : "asc");
    next.query.orderBy = [{ by: value, dir }];
    props(next)["categoryOrder"] = isMeasure(w, value) && dir === "desc" ? "value_desc" : "natural";
    return next;
  }
  const dir = direction ?? sortDirection(w) ?? (isMeasure(w, value) ? "desc" : "asc");
  next.query.orderBy = [{ by: value, dir }, ...w.query.orderBy.slice(1).filter((o) => o.by !== value)];
  if (columnsOf(w).some((c) => c.field === value)) props(next)["sort"] = { field: value, direction: dir };
  else delete props(next)["sort"];
  return next;
}

/** The same sort with the direction flipped (the toggle). */
export const withSortDirection = (w: Widget, dir: Dir): Widget => withSortBy(w, sortValue(w), dir);

/** The text of the sort after a change, for the history: "Lead count, highest first" or "Natural order". */
export const sortText = (w: Widget): string => currentSortText(w);

/** The pinned widget after a change: the new value and the field's paths added to `pinned` (undefined: the pin limit). */
export function pinnedWith(next: Widget, f: Field): Widget | undefined {
  const pins = withPins(next, f, true);
  return pins ? set(next, pins) : undefined;
}
export const withPinned = set;
