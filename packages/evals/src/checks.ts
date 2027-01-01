import type { Dashboard } from "@paneloom/catalog";
import type { ClarificationRows } from "@paneloom/model";
import type { Check } from "./cases.js";

export type CheckResult = {
  type: string; status: "passed" | "failed" | "skipped"; detail?: string;
  /** any_of, passed or skipped: the 1-based alternative that held. */
  alternative?: number;
  /** any_of, failed: the first failed check of each alternative, in order. */
  alternatives?: { type: string; detail?: string }[];
};
export type EvalOutcome = {
  status: "ok" | "partial" | "clarification" | "failed";
  dashboard?: Dashboard;
  widgets?: { status: "ok" | "error" }[];
  clarification?: { options: string[]; rows?: ClarificationRows };
  /** A chat case: what the turn did. `before` is the dashboard it started from; `dashboard` above is the one after it. */
  /** How the tables of the model's step 2 were chosen; present only when table selection ran. */
  selection?: { via: string; tables: string[]; total: number; chosen?: string[] };
  /** The messages of every model call of the run, one text per call, in order (the first is the first prompt): what `prompt_has` and `prompt_lacks` read. */
  prompts?: string[];
  chat?: { outcome: "changes" | "clarify" | "message" | "propose_remove"; changes: { id: string; action: "added" | "replaced" }[]; widgetIds: string[]; before: Dashboard };
};
export type Executed = { columns: { alias: string }[]; rows: Record<string, unknown>[] };
export type ChecksContext = { execute?: (widget: Dashboard["widgets"][number]) => Promise<Executed> };

const pass = (type: string): CheckResult => ({ type, status: "passed" });
const fail = (type: string, detail: string): CheckResult => ({ type, status: "failed", detail: detail.replace(/\s+/g, " ").slice(0, 200) });
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function near(a: unknown, b: unknown, tolerance: number): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= tolerance;
  return a === b;
}

type W = Dashboard["widgets"][number];
/**
 * A BarChart's `top` is how many bars it shows (owner, 2026-11-22), so it shows min(query.limit, top) rows; any other widget shows query.limit.
 * Like the chart, a BarChart in natural order ignores `top` (it shows every row the height allows).
 */
const barTop = (w: W): number | undefined =>
  w.component === "BarChart" && (w.props as { categoryOrder?: string }).categoryOrder !== "natural" ? (w.props as { top?: number }).top : undefined;
const shownRows = (w: W): number => Math.min(w.query.limit, barTop(w) ?? Infinity);
const joinsOf = (w: W) => w.query.joins ?? [];
/** The columns a query reads as (table, field): `table` is the name a reference carries (a join's name), or the base table when it carries none. */
const queryFields = (w: W): { table: string; field: string }[] => [
  ...w.query.measures.flatMap((m) => (m.field ? [{ table: m.table ?? w.query.table, field: m.field }] : [])),
  ...w.query.dimensions.map((d) => ({ table: d.table ?? w.query.table, field: d.field })),
  ...w.query.filters.map((f) => ({ table: f.table ?? w.query.table, field: f.field })),
];
/** Does a reference (a join's name or the base table) stand for `table`? A name given to a join with `as` stands for the table it joins. */
const stands = (w: W, reference: string, table: unknown): boolean => reference === table || joinsOf(w).some((j) => (j.as ?? j.table) === reference && j.table === table);
/** Does the query read `column`, of `table` when the check names one (any table when it does not)? */
const reads = (w: W, check: Check): boolean => queryFields(w).some((f) => f.field === String(check["column"]) && (check["table"] === undefined || stands(w, f.table, check["table"])));

const stringsIn = (v: unknown): string[] =>
  typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(stringsIn) : typeof v === "object" && v !== null ? Object.values(v).flatMap(stringsIn) : [];

/** The places that carry a direction: every KpiCard (`props.polarity`) and every `delta` column of a DataTable (`polarity`). */
function polarities(widgets: W[]): (string | undefined)[] {
  return widgets.flatMap((w) => {
    const props = w.props as { polarity?: string; columns?: { type?: string; polarity?: string }[] };
    if (w.component === "KpiCard") return [props.polarity];
    if (w.component === "DataTable") return (props.columns ?? []).filter((c) => c.type === "delta").map((c) => c.polarity);
    return [];
  });
}
// a number of three or more digits is a value, not a definition ("12 months" is fine); the notes are never allowed to carry data
/** The components a check names: `component` is one name or a list of them (any of them matches). */
export const componentsOf = (check: Record<string, unknown>): string[] => (Array.isArray(check["component"]) ? (check["component"] as string[]) : [String(check["component"])]);
const componentsText = (check: Record<string, unknown>): string => componentsOf(check).join(" or ");

/** snapshot-measures: the words of the assumption of a snapshot choice: "... is the value on the last day of each month, summed over regions, plans and channels." */
const LAST_DAY = /\b(last|latest|most recent|final)\b[^.]*\bday\b/i;
/** A line that denies a last-day value ("summed per month rather than taken from the last day"): correct for a flow. */
const NOT_LAST_DAY = /\b(rather than|instead of|not|never)\b[^.]*\b(last|latest|most recent|final)\b[^.]*\bday\b/i;
const SUMMED_OVER = /(summed|added|totall?ed|added up)\b.*\b(over|across)\b|\b(over|across)\b.*\b(summed|added|totall?ed)\b/i;

const DATA_NUMBER = /\d[\d,. ]*\d{2}|\d{3,}/;
/** The bounds of a percentage scale ("from 0 to 100", "0-100", "100 %") are a definition, not data: removed before DATA_NUMBER is tested, unless they end a grouped number. */
const SCALE_BOUNDS = /(?<!\d[.,\s]?)\b0\s*(?:to|and|-|–)\s*100\b|(?<!\d[.,\s]?)\b100\s*%/gi; // not the tail of a grouped number ("12,100%", "1 100%")
const holdsDataNumber = (x: string): boolean => DATA_NUMBER.test(x.replace(SCALE_BOUNDS, " "));

/** The words of an assumption about how the spellings of a column are counted (value-rules-in-prompt): counted apart, merged, cleaned or taken as stored. */
const SPELLING_WORDS = /spelling|variant|capitali[sz]|casing|(upper|lower)[- ]?case|case[- ]sensitiv|different case|whitespace|trailing|counted (apart|separately)|\bmerg|\bclean|deduplicat|\bas stored\b/i;
/** The assumptions of a widget that are about spellings, with their index and whether a `spellings` entry names a column for them. */
const spellingAssumptions = (w: W): { text: string; index: number; columns: string[] }[] =>
  (w.assumptions ?? []).flatMap((text, index) => (SPELLING_WORDS.test(text) ? [{ text, index, columns: (w.spellings ?? []).filter((e) => e.assumption === index).map((e) => e.column) }] : []));
/** The values a filter compares with: one for a comparison, the list for `in` and `not_in`. */
const filterValues = (f: W["query"]["filters"][number]): unknown[] => {
  const v = (f as { value?: unknown }).value;
  return Array.isArray(v) ? v : v === undefined ? [] : [v];
};

/** One condition of an option as a comparable text: the base table's name is left out, and a yes/no column has one way to say a value (`neq true` and `in [false]` are `eq false`). */
function conditionKey(table: string, f: { field: string; op: string; value?: unknown; table?: unknown }): string {
  let { op, value } = f;
  if (op === "in" && Array.isArray(value) && value.length === 1) [op, value] = ["eq", value[0]];
  if (op === "neq" && typeof value === "boolean") [op, value] = ["eq", !value];
  return JSON.stringify([f.table === undefined || f.table === table ? null : f.table, f.field, op, value ?? null]);
}

export async function evaluateCheck(check: Check, o: EvalOutcome, ctx: ChecksContext): Promise<CheckResult> {
  const type = String(check.type);
  const widgets: W[] = o.dashboard?.widgets ?? [];
  const needDashboard = () => (o.dashboard ? undefined : fail(type, "the result has no dashboard"));
  switch (type) {
    case "status":
      return o.status === check["equals"] ? pass(type) : fail(type, `the status is ${o.status}, expected ${String(check["equals"])}`);
    case "clarification": {
      if (o.status !== "clarification" || !o.clarification) return fail(type, "the result is not a clarification");
      const n = o.clarification.options.length;
      const lo = (check["minOptions"] as number | undefined) ?? 2;
      const hi = (check["maxOptions"] as number | undefined) ?? 4;
      return n >= lo && n <= hi ? pass(type) : fail(type, `${n} options, expected ${lo} to ${hi}`);
    }
    case "status_in": {
      const values = Array.isArray(check["values"]) ? (check["values"] as unknown[]) : [];
      return values.includes(o.status) ? pass(type) : fail(type, `the status is ${o.status}, expected one of ${values.map(String).join(", ")}`);
    }
    case "text_excludes": {
      const needles = Array.isArray(check["needles"]) ? (check["needles"] as unknown[]).map(String) : [];
      const haystack = [o.dashboard?.title ?? "", ...widgets.flatMap((w) => stringsIn(w.props)), ...(o.clarification?.options ?? [])].join("\n").toLowerCase();
      const found = needles.find((n) => haystack.includes(n.toLowerCase()));
      return found === undefined ? pass(type) : fail(type, `the text contains "${found}"`);
    }
    case "selection_includes": {
      if (!o.selection) return fail(type, "the result has no selection");
      const missing = (check["tables"] as string[]).filter((t) => !o.selection!.tables.includes(t));
      return missing.length === 0 ? pass(type) : fail(type, `the selection lacks ${missing.join(", ")}`);
    }
    case "selection_chosen_includes": {
      // the names the model itself gave in its selection answer; the step-2 schema (`selection_includes`) adds neighbours and bridges
      if (!o.selection) return fail(type, "the result has no selection");
      const missing = (check["tables"] as string[]).filter((t) => !(o.selection!.chosen ?? []).includes(t));
      return missing.length === 0 ? pass(type) : fail(type, `the model did not choose ${missing.join(", ")} (selection by ${o.selection.via})`);
    }
    case "selection_via": {
      if (!o.selection) return fail(type, "the result has no selection");
      const wanted = (Array.isArray(check["equals"]) ? check["equals"] : [check["equals"]]).map(String);
      return wanted.includes(o.selection.via) ? pass(type) : fail(type, `the selection was by ${o.selection.via}, expected ${wanted.join(" or ")}`);
    }
    case "chat_outcome": {
      if (!o.chat) return fail(type, "the result is not a chat turn");
      const wanted = (Array.isArray(check["equals"]) ? check["equals"] : [check["equals"]]).map(String); // one outcome, or a list of the ones that are accepted
      return wanted.includes(o.chat.outcome) ? pass(type) : fail(type, `the outcome is ${o.chat.outcome}, expected ${wanted.join(" or ")}`);
    }
    case "options_among": {
      // a clarification offers real columns; any other result has no options to judge
      const values = Array.isArray(check["values"]) ? (check["values"] as unknown[]).map(String) : [];
      // an option is a column name or a label for one: equal after lowercasing and turning spaces, underscores and punctuation into one space, or it contains the column name as a whole word ("Lead name" for "name"; "named" is not "name")
      const norm = (x: string) => ` ${x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
      const cols = values.map(norm);
      const bad = (o.clarification?.options ?? []).find((x) => !cols.some((c) => norm(x).includes(c)));
      return bad === undefined ? pass(type) : fail(type, `the option "${bad}" is not a column of the table or a label for one`);
    }
    case "option_rows": {
      // answer-coverage: `none` passes only without `rows`; else every list of `lists` is the filter of one option, in any order, and any other option keeps every row
      const c = o.clarification;
      if (check["none"] === true) return c?.rows === undefined ? pass(type) : fail(type, "the question has rows");
      if (!c?.rows) return fail(type, c ? "the question has no rows" : "the result is not a clarification");
      if (c.rows.table !== check["table"]) return fail(type, `the rows are of ${c.rows.table}, expected ${String(check["table"])}`);
      const { table } = c.rows;
      const keyOf = (l: ClarificationRows["filters"][number]) => l.map((f) => conditionKey(table, f)).sort().join(" and ");
      const wanted = (check["lists"] as ClarificationRows["filters"]).map(keyOf);
      const got = c.rows.filters.map(keyOf);
      const missing = wanted.find((w) => got.filter((g) => g === w).length !== 1);
      if (missing !== undefined) return fail(type, `not exactly one option keeps ${missing}`);
      const other = got.find((g) => g !== "" && !wanted.includes(g));
      if (other !== undefined) return fail(type, `an option keeps ${other}`);
      // the app counts: no option of these questions has a reason for a digit
      const counted = c.options.find((x) => /\d/.test(x));
      return counted === undefined ? pass(type) : fail(type, `the option "${counted}" holds a number`);
    }
    case "any_of": {
      // `of` is a list of alternatives, each a list of checks; the check passes when every check of one alternative passes
      // (it is skipped when that alternative only holds because its result checks were skipped: no database)
      const alts = Array.isArray(check["of"]) ? (check["of"] as Check[][]) : [];
      const failed: string[] = [];
      const alternatives: { type: string; detail?: string }[] = [];
      for (const [k, alt] of alts.entries()) {
        const rs = await Promise.all(alt.map((c) => evaluateCheck(c, o, ctx)));
        const bad = rs.find((r) => r.status === "failed");
        if (!bad) return rs.some((r) => r.status === "skipped") ? { type, status: "skipped", alternative: k + 1 } : { ...pass(type), alternative: k + 1 };
        failed.push(`${bad.type}: ${bad.detail ?? ""}`);
        alternatives.push({ type: bad.type, ...(bad.detail === undefined ? {} : { detail: bad.detail }) });
      }
      return { ...fail(type, `no alternative holds (${failed.join("; ")})`), alternatives };
    }
    case "added_groups_by": {
      if (!o.chat) return fail(type, "the result is not a chat turn");
      const added = new Set(o.chat.changes.filter((c) => c.action === "added").map((c) => c.id));
      const by = (w: W) => w.query.dimensions.some((d) => d.field === check["field"] && (check["table"] === undefined || stands(w, d.table ?? w.query.table, check["table"])));
      return widgets.some((w) => added.has(w.id) && by(w)) ? pass(type) : fail(type, `no added widget groups by ${check["table"] === undefined ? "" : `${String(check["table"])}.`}${String(check["field"])}`);
    }
    case "widgets_added": {
      if (!o.chat) return fail(type, "the result is not a chat turn");
      const n = o.chat.changes.filter((c) => c.action === "added").length;
      const lo = check["min"] as number | undefined;
      const hi = check["max"] as number | undefined;
      return (lo === undefined || n >= lo) && (hi === undefined || n <= hi) ? pass(type) : fail(type, `${n} widgets added`);
    }
    case "replaced":
    case "proposes_removal": {
      if (!o.chat) return fail(type, "the result is not a chat turn");
      const wanted = (Array.isArray(check["ids"]) ? (check["ids"] as unknown[]).map(String) : []).sort();
      const got = (type === "replaced" ? o.chat.changes.filter((c) => c.action === "replaced").map((c) => c.id) : o.chat.widgetIds).sort();
      return same(got, wanted) ? pass(type) : fail(type, `${type === "replaced" ? "replaced" : "proposed for removal"}: [${got.join(", ")}], expected [${wanted.join(", ")}]`);
    }
    case "pinned_kept": {
      if (!o.chat) return fail(type, "the result is not a chat turn");
      const [, parent, key] = String(check["path"]).split("/") as [string, "props" | "query", string];
      const pick = (d: Dashboard | undefined) => (d?.widgets.find((w) => w.id === check["id"]) as unknown as Record<string, Record<string, unknown>> | undefined)?.[parent]?.[key];
      return same(pick(o.dashboard), pick(o.chat.before)) ? pass(type) : fail(type, `${String(check["path"])} of ${String(check["id"])} changed although it is pinned`);
    }
    case "not_uses_join": {
      // a result with no widget has no join
      const found = check["any"] === true ? widgets.flatMap(joinsOf)[0] : widgets.flatMap(joinsOf).find((j) => j.table === check["table"]);
      return found === undefined ? pass(type) : fail(type, check["any"] === true ? `a widget joins ${found.table}` : `a widget joins ${String(check["table"])}`);
    }
    case "prompt_has":
      return (o.prompts?.[0] ?? "").includes(String(check["contains"])) ? pass(type) : fail(type, `the first prompt does not contain ${JSON.stringify(check["contains"])}`);
    case "prompt_lacks": {
      const needles = Array.isArray(check["needles"]) ? (check["needles"] as unknown[]).map(String) : [];
      const found = needles.find((n) => (o.prompts ?? []).some((p) => p.includes(n)));
      return found === undefined ? pass(type) : fail(type, `a prompt contains ${JSON.stringify(found)}`);
    }
    case "no_error_widgets":
      if (!o.widgets) return fail(type, "the result has no widgets");
      return o.widgets.every((w) => w.status === "ok") ? pass(type) : fail(type, "a widget is in the error state");
  }
  const none = needDashboard();
  if (none) return none;
  switch (type) {
    case "assumptions_present": {
      const shown = widgets.filter((w) => w.component !== "Filter");
      if (shown.length === 0) return fail(type, "no widget to check");
      for (const w of shown) {
        const a = w.assumptions ?? [];
        if (a.length < 1 || a.length > 6) return fail(type, `a ${w.component} has ${a.length} assumptions, expected 1 to 6`);
        if (a.some((x) => x.trim() === "")) return fail(type, `a ${w.component} has an empty assumption`);
        if (a.some(holdsDataNumber)) return fail(type, `an assumption of a ${w.component} holds a number that looks like data`);
      }
      return pass(type);
    }
    case "period_reading_set": {
      const shown = widgets.filter((w) => w.component !== "Filter");
      if (shown.length === 0) return fail(type, "no widget to check");
      return shown.every((w) => w.periodReading !== undefined) ? pass(type) : fail(type, "a widget has no periodReading, but the request names a period that can be read two ways");
    }
    case "period_reading_absent":
      return widgets.some((w) => w.periodReading !== undefined) ? fail(type, "a widget has a periodReading, but the request names the period fully") : pass(type);
    case "polarity_set": {
      const p = polarities(widgets);
      if (p.length === 0) return fail(type, "no KpiCard or delta column to carry a polarity");
      return p.every((x) => x !== undefined) ? pass(type) : fail(type, "a KpiCard or delta column has no polarity");
    }
    case "polarity_neutral_when_unclear": {
      const p = polarities(widgets);
      if (p.length === 0) return fail(type, "no KpiCard or delta column to carry a polarity");
      if (p.some((x) => x !== "neutral")) return fail(type, "the direction is not clear, so the polarity must be neutral");
      return pass(type); // the "direction unclear" line is generated from the field, so no assumption is needed
    }
    case "polarity_not_inverted": {
      const want = String(check["direction"]);
      const opposite = want === "higher_is_better" ? "lower_is_better" : "higher_is_better";
      const p = polarities(widgets);
      if (p.length === 0) return fail(type, "no KpiCard or delta column to carry a polarity");
      return p.some((x) => x === opposite) ? fail(type, `the polarity is ${opposite}, the opposite of ${want}`) : pass(type);
    }
    case "has_component": {
      const min = (check["min"] as number | undefined) ?? 1;
      const n = widgets.filter((w) => componentsOf(check).includes(w.component)).length;
      return n >= min ? pass(type) : fail(type, `${n} ${componentsText(check)} widgets, expected at least ${min}`);
    }
    case "widget_count": {
      const n = widgets.length;
      const lo = check["min"] as number | undefined;
      const hi = check["max"] as number | undefined;
      return (lo === undefined || n >= lo) && (hi === undefined || n <= hi) ? pass(type) : fail(type, `${n} widgets`);
    }
    case "uses_table":
    {
      const data = widgets.filter((w) => w.component !== "Filter");
      return data.length > 0 && data.every((w) => w.query.table === check["table"]) ? pass(type) : fail(type, `not every widget uses the table ${String(check["table"])}`);
    }
    case "uses_column":
      return widgets.some((w) => reads(w, check)) ? pass(type) : fail(type, `no query uses the column ${check["table"] === undefined ? "" : `${String(check["table"])}.`}${String(check["column"])}`);
    case "uses_join":
      return widgets.some((w) => joinsOf(w).some((j) => j.table === check["table"] && (check["as"] === undefined || j.as === check["as"])))
        ? pass(type) : fail(type, `no query joins ${String(check["table"])}${check["as"] === undefined ? "" : ` as ${String(check["as"])}`}`);
    case "join_via":
      return widgets.some((w) => joinsOf(w).some((j) => j.table === check["table"] && j.via === check["via"])) ? pass(type) : fail(type, `no join of ${String(check["table"])} uses ${String(check["via"])}`);
    case "uses_aggregation":
      return widgets.some((w) => w.query.measures.some((m) => m.agg === check["agg"] && (check["field"] === undefined || m.field === check["field"])))
        ? pass(type) : fail(type, `no measure uses ${String(check["agg"])}${check["field"] ? ` on ${String(check["field"])}` : ""}`);
    case "agg_is": {
      // snapshot-measures: the measure over `field` (or with the alias `alias`) is of this kind, and for sum_last over this `dateField`
      const found = widgets.flatMap((w) => w.query.measures).filter((m) => (check["alias"] === undefined || m.alias === check["alias"]) && (check["field"] === undefined || ("field" in m && m.field === check["field"])));
      if (found.length === 0) return fail(type, `no measure over ${String(check["field"] ?? check["alias"])}`);
      const ok = found.some((m) => m.agg === check["agg"] && (check["dateField"] === undefined || ("dateField" in m && m.dateField === check["dateField"])));
      return ok ? pass(type) : fail(type, `the measure over ${String(check["field"] ?? check["alias"])} is ${found.map((m) => m.agg).join(", ")}, expected ${String(check["agg"])}${check["dateField"] ? ` over ${String(check["dateField"])}` : ""}`);
    }
    case "no_last_day_line": {
      // a flow is summed over its days: no assumption may say it is the value of a last day (saying it is not is right)
      const line = widgets.flatMap((w) => w.assumptions ?? []).find((a) => LAST_DAY.test(a) && !NOT_LAST_DAY.test(a));
      return line === undefined ? pass(type) : fail(type, `an assumption says "last day": ${line}`);
    }
    case "snapshot_choice_line": {
      // the assumptions of one widget name the last day and what the measure was summed over, in one line or two
      const ok = widgets.some((w) => { const as = w.assumptions ?? []; return as.some((a) => LAST_DAY.test(a)) && as.some((a) => SUMMED_OVER.test(a)); });
      return ok ? pass(type) : fail(type, "no assumption names the last day and what the measure was summed over");
    }
    case "uses_bucket":
      return widgets.some((w) => w.query.dimensions.some((d) => d.bucket === check["bucket"] && (check["field"] === undefined || d.field === check["field"])))
        ? pass(type) : fail(type, `no dimension uses the bucket ${String(check["bucket"])}`);
    case "filter_on":
      return widgets.some((w) => w.query.filters.some((f) => f.field === check["field"] && (check["table"] === undefined || stands(w, f.table ?? w.query.table, check["table"])) && (check["op"] === undefined || f.op === check["op"]) && (check["value"] === undefined || ("value" in f && same(f.value, check["value"])))))
        ? pass(type) : fail(type, `no filter on ${String(check["field"])} as required`);
    case "no_filter_on":
      return widgets.some((w) => w.query.filters.some((f) => f.field === check["field"])) ? fail(type, `a query filters ${String(check["field"])}`) : pass(type);
    case "not_uses_column":
      return widgets.some((w) => reads(w, check)) ? fail(type, `a query uses the column ${String(check["column"])}`) : pass(type);
    case "filter_on_any": {
      const alternatives = Array.isArray(check["anyOf"]) ? (check["anyOf"] as { op?: string; value?: unknown }[]) : [];
      return widgets.some((w) => w.query.filters.some((f) => f.field === check["field"] && alternatives.some((a) => (a.op === undefined || f.op === a.op) && (a.value === undefined || ("value" in f && same(f.value, a.value))))))
        ? pass(type) : fail(type, `no filter on ${String(check["field"])} equals an allowed alternative`);
    }
    case "no_filter_widget_on":
      return widgets.some((w) => w.component === "Filter" && w.query.dimensions[0]?.field === check["field"]) ? fail(type, `a Filter widget lists the values of ${String(check["field"])}`) : pass(type);
    case "assumptions_include": {
      const pattern = new RegExp(String(check["pattern"]), "i");
      return widgets.some((w) => (w.assumptions ?? []).some((a) => pattern.test(a))) ? pass(type) : fail(type, `no assumption matches ${String(check["pattern"])}`);
    }
    case "value_filter_uses_name": {
      // every filter on the column compares with the rule's name and no other spelling; a column with no filter at all does not use the name
      const name = String(check["name"]);
      const filters = widgets.flatMap((w) => w.query.filters.filter((f) => f.field === check["column"]));
      if (filters.length === 0) return fail(type, `no filter on ${String(check["column"])}`);
      const bad = filters.flatMap(filterValues).find((v) => v !== name);
      return bad === undefined ? pass(type) : fail(type, `a filter on ${String(check["column"])} compares with ${JSON.stringify(bad)}, not ${JSON.stringify(name)}`);
    }
    case "no_spelling_assumption": {
      const column = String(check["column"]);
      // column-aware: an entry naming another column is not about this one; without an entry the text must mention the column, its readable name or the rule's name (optional `name`)
      const words = [column, column.replace(/[_-]+/g, " "), ...(check["name"] === undefined ? [] : [String(check["name"])])].map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const about = new RegExp(`\\b(${words.join("|")})\\b`, "i");
      const bad = widgets.flatMap(spellingAssumptions).find((a) => (a.columns.length > 0 ? false : about.test(a.text)));
      return bad === undefined ? pass(type) : fail(type, `an assumption is about the spellings of ${column}: ${bad.text}`);
    }
    case "spelling_assumption_has_column": {
      const bad = widgets.flatMap(spellingAssumptions).find((a) => a.columns.length === 0);
      return bad === undefined ? pass(type) : fail(type, `an assumption about spellings names no column: ${bad.text}`);
    }
    case "has_filter_widget_on":
      return widgets.some((w) => w.component === "Filter" && w.query.dimensions[0]?.field === check["field"]) ? pass(type) : fail(type, `no Filter widget on ${String(check["field"])}`);
    case "limit_at_most": {
      const ws = widgets.filter((w) => componentsOf(check).includes(w.component));
      const n = check["n"] as number;
      return ws.length > 0 && ws.every((w) => shownRows(w) <= n) ? pass(type) : fail(type, `a ${componentsText(check)} is missing or shows more than ${n} rows`);
    }
    case "ordered_by":
      return widgets.some((w) =>
        w.query.orderBy.some((ob) => ob.dir === check["dir"] && (w.query.dimensions.some((d) => d.alias === ob.by && d.field === check["field"] && d.bucket === undefined) || w.query.measures.some((m) => m.alias === ob.by && m.field === check["field"]))),
      ) ? pass(type) : fail(type, `no query is ordered ${String(check["dir"])} by ${String(check["field"])}`);
    case "result_scalar":
    case "result_values":
    case "result_series":
    case "result_row_count": {
      if (!ctx.execute) return { type, status: "skipped" };
      // every widget of the named component(s) is judged: the check passes when any one holds; a failure reports the first widget's detail
      const candidates = widgets.filter((w) => componentsOf(check).includes(w.component));
      if (candidates.length === 0) return fail(type, `no ${componentsText(check)} widget`);
      let first: CheckResult | undefined;
      for (const widget of candidates) {
        const r = await judgeResult(type, check, widget, ctx.execute);
        if (r.status === "passed") return r;
        first ??= r;
      }
      return first!;
    }
    default:
      return fail(type, "unknown check type");
  }
}

/** Runs the query of one widget and judges a `result_scalar`, `result_values` or `result_row_count` check on it. */
async function judgeResult(type: string, check: Check, widget: W, execute: NonNullable<ChecksContext["execute"]>): Promise<CheckResult> {
  let res: Executed;
  try {
    res = await execute(widget);
  } catch {
    return fail(type, "the widget query could not be executed");
  }
  if (type === "result_row_count") {
    const lo = check["min"] as number | undefined;
    const hi = check["max"] as number | undefined;
    const n = res.rows.length;
    return (lo === undefined || n >= lo) && (hi === undefined || n <= hi) ? pass(type) : fail(type, `${n} rows, expected ${lo ?? 0} to ${hi ?? "any"}`);
  }
  const tolerance = (check["tolerance"] as number | undefined) ?? 1e-6;
  if (type === "result_series") {
    // the measure column (the last), one value per row, oldest first by the first column; the other columns are not judged
    const value = res.columns[res.columns.length - 1]?.alias ?? "";
    const order = res.columns[0]?.alias ?? "";
    const got = [...res.rows].sort((a, b) => (String(a[order]) < String(b[order]) ? -1 : String(a[order]) > String(b[order]) ? 1 : 0)).map((r) => r[value]);
    const want = check["values"] as unknown[];
    return got.length === want.length && want.every((v, k) => near(Number(got[k]), v, tolerance)) ? pass(type) : fail(type, `the series is [${got.join(", ")}], expected [${want.join(", ")}]`);
  }
  if (type === "result_scalar") {
    const cell = res.rows[0]?.[widget.query.dimensions.length === 0 ? (res.columns[0]?.alias ?? "") : (res.columns[widget.query.dimensions.length]?.alias ?? "")];
    return near(cell, check["value"], tolerance) ? pass(type) : fail(type, `the first value is ${String(cell)}, expected ${String(check["value"])}`);
  }
  // a BarChart with `top` (and not in natural order) shows only the `top` largest values; an empty value sorts last, as in the chart
  // ponytail: the folded "Other" bar of a summable chart is not modelled; add it when a case needs it
  const top = barTop(widget);
  let rows = res.rows;
  if (top !== undefined && rows.length > top) {
    const value = res.columns[res.columns.length - 1]?.alias ?? "";
    const num = (r: Record<string, unknown>) => (r[value] === null || r[value] === undefined ? null : Number(r[value]));
    rows = [...rows].sort((a, b) => {
      const [x, y] = [num(a), num(b)];
      return x === null ? (y === null ? 0 : 1) : y === null ? -1 : y - x;
    }).slice(0, top);
  }
  const actual = rows.map((r) => res.columns.map((c) => r[c.alias]));
  const expected = check["values"] as unknown[][];
  if (actual.length !== expected.length) return fail(type, `${actual.length} rows, expected ${expected.length}`);
  const left = [...expected];
  // anyColumnOrder: a row matches when both hold the same cells as a multiset (each cell used once); otherwise the cells are compared by position
  const sameCells = (row: unknown[], e: unknown[]): boolean => {
    const rest = [...row];
    return e.every((v) => {
      const at = rest.findIndex((x) => near(x, v, tolerance));
      if (at >= 0) rest.splice(at, 1);
      return at >= 0;
    });
  };
  const anyOrder = check["anyColumnOrder"] === true;
  const extra = anyOrder && check["extraColumns"] === true;
  for (const row of actual) {
    const i = left.findIndex((e) => (extra ? e.length <= row.length : e.length === row.length) && (anyOrder ? sameCells(row, e) : e.every((v, k) => near(row[k], v, tolerance))));
    if (i < 0) return fail(type, "the rows differ from the expected values");
    left.splice(i, 1);
  }
  return pass(type);
}
