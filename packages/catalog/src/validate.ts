import { z } from "zod";
import { catalog } from "./catalog.js";
import { issue, jsonType, mapZodIssue, type ValidationIssue } from "./issues.js";
import { resolveJoins } from "./joins.js";
import { layoutRules } from "./layout-rules.js";
import { rowRules } from "./rows.js";
import { LOW_CONFIDENCE } from "./reading.js";
import { FILTER_MAX_VALUES, widgetSchema, type ColumnType, type Dashboard, type SourceSchema, type Widget } from "./schema.js";
import { NUMERIC_COLUMN_TYPES, text } from "./props.js";
import { DASHBOARD_VERSION } from "./migrate.js";

export type ValidationResult =
  | { ok: true; value: Dashboard }
  | { ok: false; errors: ValidationIssue[]; truncated: boolean };
export type WidgetValidationResult =
  | { ok: true; value: Widget }
  | { ok: false; errors: ValidationIssue[]; truncated: boolean };

const MAX_ISSUES = 50;
/** Most categories a BarChart shows: a query limit above it is refused (use a DataTable). */
export const BAR_CHART_MAX_CATEGORIES = 50;
/** Most rows a component's query may ask for, where the component is not made for more. */
const MAX_LIMIT: Partial<Record<Widget["component"], number>> = { BarChart: BAR_CHART_MAX_CATEGORIES };
/** The Filter target rule, as the Contract shows it (the validator refuses a target that is a Filter). */
export const FILTER_TARGET_RULE = "A Filter's targets name other widgets that are not Filters.";
const TYPES: ColumnType[] = ["number", "text", "boolean", "date", "timestamp"];
const ORDERED: ColumnType[] = ["number", "date", "timestamp"];
const MEASURE_TYPES: Record<string, ColumnType[]> = {
  sum: ["number"],
  sum_last: ["number"],
  avg: ["number"],
  min: ORDERED,
  max: ORDERED,
};
const OP_TYPES: Record<string, ColumnType[]> = {
  eq: TYPES, neq: TYPES, in: TYPES, not_in: TYPES,
  gt: ORDERED, gte: ORDERED, lt: ORDERED, lte: ORDERED, between: ORDERED,
  contains: ["text"], starts_with: ["text"],
};

// ---------------------------------------------------------------- helpers

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function finish(found: ValidationIssue[]): { errors: ValidationIssue[]; truncated: boolean } {
  const seen = new Set<string>();
  const unique = found.filter((i) => {
    const key = JSON.stringify([i.code, i.path, i.widgetIndex, i.expected, i.received]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  unique.sort(
    (a, b) =>
      (a.widgetIndex ?? -1) - (b.widgetIndex ?? -1) ||
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) ||
      (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
  );
  return { errors: unique.slice(0, MAX_ISSUES), truncated: unique.length > MAX_ISSUES };
}

function widgetTag(raw: unknown): { widgetId?: string } {
  const id = isRecord(raw) ? raw["id"] : undefined;
  return typeof id === "string" && id.length <= 40 ? { widgetId: id } : {};
}

function isIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-](\d{2}):(\d{2}))?)?$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  if (days === undefined || d < 1 || d > days) return false;
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59)) return false;
  if (m[6] !== undefined && Number(m[6]) > 59) return false;
  if (m[8] !== undefined && (Number(m[8]) > 23 || Number(m[9]) > 59)) return false;
  return true;
}

function intersects(a: Widget["layout"], b: Widget["layout"]): boolean {
  return a.col < b.col + b.w && b.col < a.col + a.w && a.row < b.row + b.h && b.row < a.row + a.h;
}

// ---------------------------------------------------------------- semantic rules

type Env = {
  schema?: SourceSchema | undefined;
  prefix: string; // "/widgets/3" or ""
  tag: { widgetIndex?: number; widgetId?: string };
  earlier: readonly Widget[]; // widgets checked for duplicate id and overlap
  others?: readonly Widget[] | undefined; // every other widget, when known (targets, pairing)
  requireReason?: boolean | undefined; // model output: a low-confidence widget must say why
  maxJoins?: number | undefined; // the most joins a query may have; 0 refuses every join (`join_disabled`)
  positions?: Positions | undefined; // "order": a model answer, whose positions give only the order and the rows
};

/** `grid` (the default) checks every layout rule; `order` leaves out `layout_overlap` and `layout_out_of_bounds` (a model answer). */
export type Positions = "grid" | "order";

/** The size bounds: a Filter's from the catalog, a row widget's from `rowRules` (a stored table up to 12 high). */
function sizeOf(w: Widget): { min: { w: number; h: number }; max: { w: number; h: number } } {
  if (w.component === "Filter") return catalog.Filter.size;
  return {
    min: { w: rowRules.minW[w.component], h: rowRules.minH[w.component] },
    max: { w: layoutRules.columns, h: w.component === "DataTable" ? catalog.DataTable.size.max.h : rowRules.maxH },
  };
}

function semantic(w: Widget, env: Env): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const add = (code: ValidationIssue["code"], rel: string, message: string, extra = {}) =>
    out.push({ ...issue(code, env.prefix + rel, message, extra), ...env.tag });
  const q = w.query;
  const entry = catalog[w.component];
  const d = entry.data;

  if (env.requireReason && w.component !== "Filter" && w.confidence < LOW_CONFIDENCE && (w.assumptions ?? []).length === 0)
    add(
      "missing_assumptions",
      "/assumptions",
      `This widget has confidence below ${LOW_CONFIDENCE} and no assumptions. Add 1 to 6 short assumptions that say what you were unsure about, or raise the confidence if you are not unsure.`,
      { expected: "1 to 6 assumptions", received: 0 },
    );

  const used = new Set<number>();
  w.spellings?.forEach((e, k) => {
    if (e.assumption >= (w.assumptions ?? []).length) add("invalid_value", `/spellings/${k}/assumption`, `"assumption" is the index of one of the assumptions, below ${(w.assumptions ?? []).length}.`, { received: e.assumption });
    else if (used.has(e.assumption)) add("duplicate_value", `/spellings/${k}/assumption`, `Assumption ${e.assumption} already has an entry.`, { received: e.assumption });
    used.add(e.assumption);
  });

  const filters = w.query.filters.length;
  const outside = w.unasked?.find((i) => i >= filters);
  if (outside !== undefined) add("invalid_value", "/unasked", `"unasked" holds indexes of the query's filters, below ${filters}.`, { received: outside });
  else if (new Set(w.unasked).size !== (w.unasked ?? []).length) add("duplicate_value", "/unasked", "A filter is listed twice.");
  if (w.component === "Filter" && w.periodReading !== undefined) add("invalid_value", "/periodReading", "A Filter has no period to read.", { received: "periodReading" });

  // a Filter lists the values of one column of its own table; a count of rows has no column to name a table for
  if (w.component === "Filter") {
    if (q.joins !== undefined && q.joins.length > 0) add("invalid_value", "/query/joins", "A Filter does not join.", { received: "joins" });
    const refs = [["measures", q.measures], ["dimensions", q.dimensions], ["filters", q.filters]] as const;
    for (const [key, list] of refs)
      list.forEach((r, k) => {
        if (r.table !== undefined) add("invalid_value", `/query/${key}/${k}/table`, "A Filter reads one table: leave table out.", { received: "table" });
      });
  }
  q.measures.forEach((m, k) => {
    if (m.field === undefined && m.table !== undefined)
      add("invalid_value", `/query/measures/${k}/table`, "A count of rows has no column: leave table out, or name a field.", { received: "table" });
  });

  // sum_last: every measure the same kind over the same day column, and no hour bucket (a day has several)
  const snap = q.measures.find((m) => m.agg === "sum_last");
  if (snap?.agg === "sum_last") {
    q.measures.forEach((m, k) => {
      if (m.agg !== "sum_last" || m.dateField !== snap.dateField || (m.table ?? q.table) !== (snap.table ?? q.table))
        add("invalid_query", `/query/measures/${k}/agg`, "A query with sum_last has only sum_last measures over the same dateField and table; use two widgets for a flow beside a snapshot.", { received: m.agg });
    });
    q.dimensions.forEach((dim, k) => {
      if (dim.bucket === "hour") add("invalid_query", `/query/dimensions/${k}/bucket`, "sum_last reads one value per day: an hour bucket is not allowed.", { received: "hour" });
    });
  }

  if (env.earlier.some((e) => e.id === w.id)) add("duplicate_id", "/id", `Another widget already uses the id "${w.id}".`, { received: w.id });

  // data requirements
  const nm = q.measures.length;
  const nd = q.dimensions.length;
  const mOk = nm >= d.measures.min && nm <= d.measures.max;
  const dOk = nd >= d.dimensions.min && nd <= d.dimensions.max;
  if (!mOk)
    add("data_requirement", "/query/measures", `${w.component} needs ${d.measures.min} to ${d.measures.max} measures.`, {
      expected: { min: d.measures.min, max: d.measures.max }, received: nm,
    });
  if (!dOk)
    add("data_requirement", "/query/dimensions", `${w.component} needs ${d.dimensions.min} to ${d.dimensions.max} dimensions.`, {
      expected: { min: d.dimensions.min, max: d.dimensions.max }, received: nd,
    });
  if (mOk && dOk) {
    if (nm + nd < 1) add("data_requirement", "/query", "The query needs at least one measure or dimension.", { expected: { min: 1 }, received: 0 });
    if (nm + nd > d.maxTotal)
      add("data_requirement", "/query", `${w.component} allows at most ${d.maxTotal} columns.`, { expected: { max: d.maxTotal }, received: nm + nd });
  }
  q.dimensions.forEach((dim, k) => {
    if (d.dimensions.kind === "time" && dim.bucket === undefined)
      add("data_requirement", `/query/dimensions/${k}`, `${w.component} needs a time dimension with a bucket.`, { expected: "bucket" });
    if (d.dimensions.kind === "plain" && dim.bucket !== undefined)
      add(
        "data_requirement",
        `/query/dimensions/${k}/bucket`,
        w.component === "BarChart"
          ? "A BarChart compares categories and cannot group by time; use a LineChart."
          : `${w.component} needs a plain dimension without a bucket.`,
        { expected: "no bucket" },
      );
  });
  const maxLimit = MAX_LIMIT[w.component];
  if (maxLimit !== undefined && q.limit > maxLimit)
    add("data_requirement", "/query/limit", `${w.component} shows at most ${maxLimit} categories; use a DataTable for more.`, { expected: { max: maxLimit }, received: q.limit });

  // aliases
  const aliases: string[] = [];
  const seen = new Set<string>();
  const note = (alias: string, rel: string) => {
    if (seen.has(alias)) add("duplicate_alias", rel, `The alias "${alias}" is already used in this query.`, { received: alias });
    else {
      seen.add(alias);
      aliases.push(alias);
    }
  };
  q.measures.forEach((m, k) => note(m.alias, `/query/measures/${k}/alias`));
  q.dimensions.forEach((dim, k) => note(dim.alias, `/query/dimensions/${k}/alias`));
  q.orderBy.forEach((o, k) => {
    if (!seen.has(o.by)) add("unknown_alias", `/query/orderBy/${k}/by`, `"${o.by}" is not an alias of this query.`, { allowed: aliases, received: o.by });
  });

  if (w.component === "DataTable") {
    const p = w.props;
    const measureAliases = new Set(q.measures.map((m) => m.alias));
    const fields = new Set<string>();
    p.columns.forEach((c, k) => {
      const rel = `/props/columns/${k}`;
      if (!seen.has(c.field)) add("unknown_alias", `${rel}/field`, `"${c.field}" is not an alias of this query.`, { allowed: aliases, received: c.field });
      if (fields.has(c.field)) add("duplicate_value", `${rel}/field`, `"${c.field}" is listed twice; each column shows a different alias, so remove one of them.`, { received: c.field });
      fields.add(c.field);
      if (c.type === "delta") {
        if (c.previous === undefined) add("required", `${rel}/previous`, "A delta column needs previous, the alias of the measure it is compared with.", { allowed: [...measureAliases] });
        else if (c.previous === c.field || !measureAliases.has(c.previous))
          add("unknown_alias", `${rel}/previous`, `"${c.previous}" is not another measure of this query.`, { allowed: [...measureAliases].filter((a) => a !== c.field), received: c.previous });
      } else {
        if (c.previous !== undefined) add("invalid_value", `${rel}/previous`, "Only a delta column has previous.", { received: c.previous });
        if (c.polarity !== undefined) add("invalid_value", `${rel}/polarity`, "Only a delta column has polarity.", { received: c.polarity });
      }
    });
    const byField = new Map(p.columns.map((c) => [c.field, c]));
    if (p.sort && !byField.has(p.sort.field))
      add("unknown_alias", "/props/sort/field", `"${p.sort.field}" is not the field of a column.`, { allowed: [...byField.keys()], received: p.sort.field });
    if (p.threshold) {
      const col = byField.get(p.threshold.field);
      if (!col) add("unknown_alias", "/props/threshold/field", `"${p.threshold.field}" is not the field of a column.`, { allowed: [...byField.keys()], received: p.threshold.field });
      else if (!NUMERIC_COLUMN_TYPES.includes(col.type))
        add("invalid_value", "/props/threshold/field", "A threshold needs a number, currency or percent column.", { allowed: p.columns.filter((c) => NUMERIC_COLUMN_TYPES.includes(c.type)).map((c) => c.field), received: col.type });
    }
  }

  if (w.component === "Filter") {
    const others = env.others;
    const allowed = others?.filter((o) => o.component !== "Filter" && o.id !== w.id).map((o) => o.id) ?? [];
    const explicit = w.props.targets;
    const listed = new Set<string>();
    explicit?.forEach((t, k) => {
      const rel = `/props/targets/${k}`;
      if (listed.has(t)) add("duplicate_value", rel, `"${t}" is listed twice.`, { received: t });
      listed.add(t);
      if (t === w.id) add("invalid_target", rel, "A filter cannot target itself.", { allowed, received: t });
      else if (others) {
        const target = others.find((o) => o.id === t);
        if (!target) add("invalid_target", rel, `No widget has the id "${t}".`, { allowed, received: t });
        else if (target.component === "Filter") add("invalid_target", rel, "A filter cannot target another filter.", { allowed, received: t });
      }
    });
    if (others) {
      const targets = explicit
        ? others.filter((o) => o.component !== "Filter" && explicit.includes(o.id))
        : others.filter((o) => o.component !== "Filter");
      if (targets.length > 0) {
        const minRow = Math.min(...targets.map((t) => t.layout.row));
        if (w.layout.row > minRow)
          add("pairing", "/layout/row", "A filter must sit on a row that is not below the widgets it targets.", { expected: minRow, received: w.layout.row });
      }
    }
  }

  // pinned paths: the closed set is the schema's; a prop must be one the component accepts
  const propKeys = Object.keys(entry.props.shape);
  const pinned = new Set<string>();
  w.pinned?.forEach((path, k) => {
    const rel = `/pinned/${k}`;
    if (pinned.has(path)) add("duplicate_value", rel, `"${path}" is pinned twice.`, { received: path });
    pinned.add(path);
    const column = /^\/props\/columns\/([^/]+)\/polarity$/.exec(path);
    if (column) {
      const field = column[1]!;
      const delta = w.component === "DataTable" && w.props.columns.some((c) => c.field === field && c.type === "delta");
      if (!delta) add("invalid_value", rel, `${w.component} has no delta column "${field}" to pin.`, { received: path });
    } else if (path.startsWith("/props/") && !propKeys.includes(path.slice(7)))
      add("invalid_value", rel, `${w.component} has no prop "${path.slice(7)}" to pin.`, { allowed: propKeys.map((key) => `/props/${key}`), received: path });
  });

  // layout
  const l = w.layout;
  const grid = env.positions !== "order";
  if (grid && l.col + l.w > layoutRules.columns)
    add("layout_out_of_bounds", "/layout", `The widget ends at column ${l.col + l.w}, past the ${layoutRules.columns} columns.`, { expected: layoutRules.columns, received: l.col + l.w });
  if (grid && l.row + l.h > layoutRules.maxRows)
    add("layout_out_of_bounds", "/layout", `The widget ends at row ${l.row + l.h}, past the ${layoutRules.maxRows} rows.`, { expected: layoutRules.maxRows, received: l.row + l.h });
  const { min, max } = sizeOf(w);
  if (l.w < min.w || l.h < min.h)
    add("layout_too_small", "/layout", `${w.component} needs at least ${min.w} x ${min.h} cells.`, { expected: { minW: min.w, minH: min.h }, received: { w: l.w, h: l.h } });
  // a widget of at most three rows is drawn at the small size, which shows one series
  if (w.component === "LineChart" && q.measures.length > 1 && l.h < SEVERAL_SERIES_MIN_H)
    add("layout_too_small", "/layout", `A LineChart with several measures needs at least ${SEVERAL_SERIES_MIN_H} rows.`, { expected: { minW: min.w, minH: SEVERAL_SERIES_MIN_H }, received: { w: l.w, h: l.h } });
  if (l.w > max.w || l.h > max.h)
    add("layout_too_large", "/layout", `${w.component} allows at most ${max.w} x ${max.h} cells.`, { expected: { maxW: max.w, maxH: max.h }, received: { w: l.w, h: l.h } });
  if (grid)
    for (const e of env.earlier)
      if (intersects(l, e.layout)) add("layout_overlap", "/layout", `The widget overlaps "${e.id}".`, { received: { overlapsWith: e.id } });

  if (env.schema) out.push(...schemaAware(w, env));
  return out;
}

/**
 * A relation key (alias-shadow-relation-key, design 1): a column "<stem>_id" that a relation from the real table
 * points from, to a table whose name starts with the stem's last word (a final "y" dropped). `to` is that table
 * when it has an `id` column; otherwise the second fix is left out.
 */
function relationKey(column: string, real: string, source: SourceSchema["sources"][string]): { stem: string; to?: string } | undefined {
  const lower = column.toLowerCase();
  if (!lower.endsWith("_id") || lower.length <= 3) return undefined;
  const stem = lower.slice(0, -3);
  const word = stem.split("_").pop()!.replace(/y$/, "");
  const found = (source.relations ?? [])
    .filter((r) => r.from === real && word.length > 0 && r.to.toLowerCase().startsWith(word))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))[0];
  if (found === undefined) return undefined;
  const target = source.tables.find((t) => t.name === found.to);
  const hasId = target?.columns.some((c) => c.name.toLowerCase() === "id") ?? false;
  return { stem: stem.replace(/_/g, " "), ...(hasId ? { to: found.to } : {}) };
}

function schemaAware(w: Widget, env: Env): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const add = (code: ValidationIssue["code"], rel: string, message: string, extra = {}) =>
    out.push({ ...issue(code, env.prefix + rel, message, extra), ...env.tag });
  const sources = env.schema!.sources;
  const q = w.query;

  if (!Object.hasOwn(sources, q.source)) {
    add("unknown_source", "/query/source", `Unknown source "${q.source}".`, { allowed: Object.keys(sources), received: q.source });
    return out;
  }
  const tables = sources[q.source]!.tables;
  const table = tables.find((t) => t.name === q.table);
  if (!table) {
    add("unknown_table", "/query/table", `Unknown table "${q.table}".`, { allowed: tables.map((t) => t.name), received: q.table });
    return out;
  }
  // the table a reference names: the base table, or the real table a join name stands for
  const lookup = (t: { name: string; columns: { name: string; type: ColumnType; distinct?: number }[] }) => ({
    cols: new Map(t.columns.map((c) => [c.name, c.type])),
    distinct: new Map(t.columns.flatMap((c) => (c.distinct === undefined ? [] : [[c.name, c.distinct] as const]))),
    names: t.columns.map((c) => c.name),
  });
  const byName = new Map([[table.name, lookup(table)]]);
  const realName = new Map([[table.name, table.name]]); // a reference's real table, for the message
  const joins = w.component === "Filter" ? [] : (q.joins ?? []);
  const hasRef = w.component !== "Filter" && [...q.measures, ...q.dimensions, ...q.filters].some((r) => r.table !== undefined);
  if (joins.length > 0 || hasRef) {
    for (const [k, j] of joins.entries())
      if (!tables.some((t) => t.name === j.table)) {
        add("unknown_table", `/query/joins/${k}/table`, `Unknown table "${j.table}".`, { allowed: tables.map((t) => t.name), received: j.table });
        return out;
      }
    const r = resolveJoins(q, sources[q.source]!.relations ?? [], env.maxJoins === undefined ? {} : { maxJoins: env.maxJoins });
    if (!r.ok) {
      add(r.issue.code, `/query${r.issue.path}`, r.issue.message, r.issue.allowed === undefined ? {} : { allowed: r.issue.allowed });
      return out;
    }
    for (const j of r.joins) {
      byName.set(j.name, lookup(tables.find((t) => t.name === j.table)!));
      realName.set(j.name, j.table);
    }
  }
  // a Filter's table is already refused above; its column is then read in the base table
  const of = (ref: string | undefined) => (ref === undefined ? undefined : byName.get(ref)) ?? byName.get(table.name)!;
  // a spelling entry names a column of one of the widget's tables
  w.spellings?.forEach((e, k) => {
    if (![...byName.values()].some((t) => t.cols.has(e.column)))
      add("unknown_column", `/spellings/${k}/column`, `Unknown column "${e.column}".`, { allowed: [...new Set([...byName.values()].flatMap((t) => t.names))], received: e.column });
  });
  const column = (field: string, rel: string, ref: string | undefined): ColumnType | undefined => {
    const { cols, names } = of(ref);
    const t = cols.get(field);
    if (t === undefined) add("unknown_column", rel, `Unknown column "${field}".`, { allowed: names, received: field });
    return t;
  };
  const mismatch = (rel: string, allowed: readonly string[], got: string) =>
    add("type_mismatch", rel, `A ${got} column does not fit here; expected ${allowed.join(", ")}.`, { allowed, received: got });

  q.measures.forEach((m, k) => {
    if (m.field === undefined) return;
    const rel = `/query/measures/${k}/field`;
    const t = column(m.field, rel, m.table);
    const need = MEASURE_TYPES[m.agg];
    if (t !== undefined && need && !need.includes(t)) mismatch(rel, need, t);
    if (m.agg === "sum_last") {
      const dt = column(m.dateField, `/query/measures/${k}/dateField`, m.table);
      if (dt !== undefined && dt !== "date" && dt !== "timestamp") mismatch(`/query/measures/${k}/dateField`, ["date", "timestamp"], dt);
    }
  });
  q.dimensions.forEach((dim, k) => {
    const rel = `/query/dimensions/${k}/field`;
    const t = column(dim.field, rel, dim.table);
    if (t === undefined) return;
    const timed = dim.bucket !== undefined || (w.component === "Filter" && w.props.control === "date_range");
    if (timed && t !== "date" && t !== "timestamp") mismatch(rel, ["date", "timestamp"], t);
    // a list of values is for a column that has few: a select or multiselect on one with more than FILTER_MAX_VALUES is not a control
    const count = of(dim.table).distinct.get(dim.field);
    if (w.component === "Filter" && (w.props.control === "select" || w.props.control === "multiselect") && count !== undefined && count > FILTER_MAX_VALUES)
      add("filter_too_many_values", rel, `A filter lists the values of a column; "${dim.field}" has about ${count}, more than ${FILTER_MAX_VALUES}. Leave this filter out.`, { expected: FILTER_MAX_VALUES, received: count });
  });
  q.filters.forEach((f, k) => {
    const t = column(f.field, `/query/filters/${k}/field`, f.table);
    if (t === undefined || f.op === "is_null" || f.op === "is_not_null") return;
    const fits = OP_TYPES[f.op] ?? [];
    if (!fits.includes(t)) return mismatch(`/query/filters/${k}/op`, fits, t);
    const check = (v: unknown, rel: string) => {
      const ok =
        t === "number" ? typeof v === "number"
        : t === "text" ? typeof v === "string"
        : t === "boolean" ? typeof v === "boolean"
        : typeof v === "string" && isIsoDate(v);
      const format = t === "date" ? " Write it as ISO 8601: 2025-02-01." : t === "timestamp" ? " Write it as ISO 8601: 2025-02-01 or 2025-02-01T00:00:00Z." : "";
      if (!ok) add("type_mismatch", rel, `The value does not fit a ${t} column.${format}`, { expected: t, received: jsonType(v) });
    };
    const base = `/query/filters/${k}/value`;
    if (!("value" in f)) return;
    if (Array.isArray(f.value)) f.value.forEach((v, i) => check(v, `${base}/${i}`));
    else check(f.value, base);
  });
  // model output only: an alias that names another column of the table it reads (case-insensitive) is a mislabel
  if (env.requireReason) {
    const shadows = (ref: { field: string; table?: string | undefined; alias: string }, rel: string, verb: string) => {
      const alias = ref.alias.toLowerCase();
      // the id of a join under its own name plus _id (manager.id as manager_id) is the value the base's key holds
      if (ref.table !== undefined && ref.table !== table.name && realName.has(ref.table) && ref.field.toLowerCase() === "id" && alias === `${ref.table.toLowerCase()}_id`) return;
      if (ref.field.toLowerCase() === alias || !of(ref.table).names.some((n) => n.toLowerCase() === alias)) return;
      const real = realName.get(ref.table ?? table.name) ?? table.name;
      const column = of(ref.table).names.find((n) => n.toLowerCase() === alias)!;
      const key = relationKey(column, real, sources[q.source]!);
      const message = key
        ? `${verb} ${real}.${ref.field}. For the ${key.stem} use "field": "${column}"${key.to === undefined ? "" : `, or "table": "${key.to}", "field": "id"`}.`
        : `The alias "${ref.alias}" is the name of another column of ${real}, but this reads ${real}.${ref.field}. If you meant ${ref.alias}, use it as the field (with "table" for a joined table); else pick an alias that is no column of ${real}, and use it in orderBy and the columns too.`;
      add("alias_shadows_column", rel, message, { received: ref.alias });
    };
    q.measures.forEach((m, k) => {
      if (m.field !== undefined) shadows({ ...m, field: m.field }, `/query/measures/${k}/alias`, "This reads");
    });
    q.dimensions.forEach((dim, k) => shadows(dim, `/query/dimensions/${k}/alias`, "This groups by"));
  }
  return out;
}

// ---------------------------------------------------------------- public API

const shell = z.strictObject({
  version: z.unknown(),
  title: text(1, 120),
  widgets: z.array(z.unknown()).max(layoutRules.maxWidgets),
});

const crash = (): { ok: false; errors: ValidationIssue[]; truncated: boolean } => ({
  ok: false,
  truncated: false,
  errors: [issue("invalid_type", "", "The input could not be examined.", { expected: "object" })],
});

/** A LineChart with several measures needs this many rows: a shorter widget is drawn at the small size, which shows one series. */
const SEVERAL_SERIES_MIN_H = 4;

export function validateDashboard(input: unknown, options: { schema?: SourceSchema; requireReason?: boolean; maxJoins?: number; positions?: Positions } = {}): ValidationResult {
  try {
    const found: ValidationIssue[] = [];
    const top = shell.safeParse(input);
    if (!top.success) for (const i of top.error.issues) found.push(...mapZodIssue(i, input, []));
    if (!isRecord(input)) return { ok: false, ...finish(found) };

    let versionOk = false;
    const v = input["version"];
    if (!Object.hasOwn(input, "version")) found.push(issue("required", "/version", "This value is required."));
    else if (!Number.isInteger(v))
      found.push(issue("invalid_type", "/version", `Expected integer, got ${jsonType(v)}.`, { expected: "integer", received: jsonType(v) }));
    else if (v !== DASHBOARD_VERSION)
      found.push(issue("unsupported_version", "/version", `Version ${String(v)} is not supported; expected ${DASHBOARD_VERSION}.`, { expected: DASHBOARD_VERSION, received: v }));
    else versionOk = true;

    const raw = input["widgets"];
    const valid: { index: number; widget: Widget }[] = [];
    if (versionOk && Array.isArray(raw) && raw.length <= layoutRules.maxWidgets) {
      raw.forEach((item, index) => {
        const parsed = widgetSchema.safeParse(item);
        if (parsed.success) valid.push({ index, widget: parsed.data });
        else
          for (const i of parsed.error.issues)
            for (const m of mapZodIssue(i, item, ["widgets", index])) found.push({ ...m, widgetIndex: index, ...widgetTag(item) });
      });
      for (const { index, widget } of valid) {
        found.push(
          ...semantic(widget, {
            schema: options.schema,
            requireReason: options.requireReason,
            maxJoins: options.maxJoins,
            positions: options.positions,
            prefix: `/widgets/${index}`,
            tag: { widgetIndex: index, widgetId: widget.id },
            earlier: valid.filter((o) => o.index < index).map((o) => o.widget),
            others: valid.filter((o) => o.index !== index).map((o) => o.widget),
          }),
        );
      }
    }
    const { errors, truncated } = finish(found);
    if (errors.length > 0) return { ok: false, errors, truncated };
    return { ok: true, value: { version: DASHBOARD_VERSION, title: top.success ? top.data.title : "", widgets: valid.map((x) => x.widget) } };
  } catch {
    return crash();
  }
}

export function validateWidget(
  input: unknown,
  options: { schema?: SourceSchema; others?: readonly Widget[]; requireReason?: boolean; maxJoins?: number; positions?: Positions } = {},
): WidgetValidationResult {
  try {
    const parsed = widgetSchema.safeParse(input);
    if (!parsed.success) {
      const found = parsed.error.issues.flatMap((i) => mapZodIssue(i, input, []).map((m) => ({ ...m, ...widgetTag(input) })));
      return { ok: false, ...finish(found) };
    }
    const widget = parsed.data;
    const found = semantic(widget, {
      schema: options.schema,
      requireReason: options.requireReason,
      maxJoins: options.maxJoins,
      positions: options.positions,
      prefix: "",
      tag: { widgetId: widget.id },
      earlier: options.others ?? [],
      others: options.others,
    });
    const { errors, truncated } = finish(found);
    return errors.length > 0 ? { ok: false, errors, truncated } : { ok: true, value: widget };
  } catch {
    return crash();
  }
}
