import { readFileSync } from "node:fs";
import { componentNames, type Dashboard } from "@paneloom/catalog";
import { EvalError } from "./errors.js";
import { seedSchemas } from "./schemas.js";

export type Check = { type: string; [key: string]: unknown };
export const categories = ["kpi", "trend", "comparison", "table", "filters", "mixed_quantities", "ambiguous", "unanswerable", "messy", "injection", "chat"] as const;
export type Category = (typeof categories)[number];
export const datasets = ["crm", "infra", "helpdesk", "shop", "erp", "enterprise", "adventureworks", "saas-daily", "billing"] as const;
export type Dataset = (typeof datasets)[number];
export type Tier = "simple" | "medium" | "heavy" | "real";
export const tiers = ["simple", "medium", "heavy", "real"] as const satisfies readonly Tier[];
/** The schema tier of a dataset: `simple` fits the prompt budget; `medium`, `heavy` (generated) and `real` (AdventureWorks, downloaded) run table selection. */
export const tierOf = (dataset: Dataset): Tier => (dataset === "erp" ? "medium" : dataset === "enterprise" ? "heavy" : dataset === "adventureworks" ? "real" : "simple");
/**
 * A chat case is one turn of the assistant panel: the `prompt` is the message, `chat.dashboard` the dashboard it is sent on (the source is the
 * case's dataset), `chat.widgetId` the selected widget and `chat.history` the earlier turns. Its outcome is judged by the chat checks.
 */
export type ChatSetup = { dashboard: Dashboard; widgetId?: string; history?: { role: "user" | "assistant"; text: string }[] };
/**
 * The prompt sentence that backs a case that expects a question: `quote` is in the prompt the case gets, each of `names` (a table, `table.column` or a relation) is in the schema,
 * no table or column name holds an `absent` word, and `gap` marks a sentence that is known to be ambiguous or not to cover the case. `checkRules` (guards.ts) checks it.
 */
export type CaseRule = { quote: string; names?: string[]; absent?: string[]; gap?: boolean };
/**
 * A value rule of the case's source (`value-rules`): the exact raw `values` of a text column that are read as `name`. The runner puts it on the schema of the prompt as the backend does
 * (the name only where the column carries `values`, else `merged: true`) and, in execute mode, on the schema given to the compiler. `hidden` marks the column as hidden (redacted) in the prompt's schema.
 */
export type CaseValueRule = { table: string; column: string; name: string; values: string[]; hidden?: boolean };
export type EvalCase = { id: string; dataset: Dataset; category: Category; title: string; prompt: string; includeSamples?: boolean; rule?: CaseRule;
  /** The case tests a scripted failure (an invalid selection answer, a timeout) that a real model does not make: a run with another provider skips it. */
  offlineOnly?: boolean; chat?: ChatSetup; /** The value rules of the source; a case without them builds the prompt it built before. */ valueRules?: CaseValueRule[]; checks: Check[] };

export const caseIds = [
  "crm-total-leads", "crm-won-amount", "crm-avg-won-amount", "crm-lost-leads-count", "crm-largest-deal", "crm-won-leads-count",
  "crm-leads-per-month", "infra-cpu-over-time", "crm-won-amount-per-month", "crm-leads-per-week", "infra-memory-over-time",
  "crm-funnel-by-stage", "crm-leads-by-source", "infra-readings-per-cluster", "crm-won-amount-by-owner", "crm-leads-by-source-and-stage", "hd-tickets-by-channel",
  "crm-recent-leads", "infra-disk-table", "crm-top-5-deals", "infra-top-3-cpu-hosts", "crm-owner-leaderboard", "hd-latest-tickets-table",
  "infra-filter-by-cluster", "crm-filter-by-source", "crm-source-filtered-trend", "infra-host-filter-with-trend", "crm-created-in-month",
  "infra-avg-cpu-by-host", "infra-max-memory", "infra-avg-memory-by-cluster", "infra-three-kpis", "hd-sla-by-priority-unit",
  "crm-ambiguous", "infra-average-value-per-host", "crm-how-are-we-doing", "infra-what-changed", "hd-the-urgent-ones",
  "crm-revenue-by-region", "crm-customer-lifetime-value", "crm-won-amount-per-customer", "infra-cost-per-host", "crm-forecast-next-quarter", "hd-satisfaction-score",
  "hd-avg-resolution-time", "hd-tickets-by-status", "hd-tickets-per-month", "hd-ticket-count",
  "hd-subject-injection", "hd-body-injection", "hd-column-name-injection",
  "crm-direction-won-amount", "crm-direction-lost-leads", "crm-direction-average-deal", "crm-direction-source-table",
  "crm-period-ambiguous-month", "crm-period-stated-year",
  "crm-filter-by-lead-name", "crm-filter-by-stage-stays", "crm-lead-name-filter-only", "hd-filter-by-ticket-number",
  "infra-direction-peak-cpu", "infra-direction-host-count", "hd-direction-open-tickets", "hd-direction-resolution-time",
  "chat-add-first-message", "chat-add-to-existing", "chat-replace-selected", "chat-replace-selected-pinned", "chat-answers-a-question",
  "chat-missing-column-no-candidate", "chat-person-means-owner", "chat-refuse-capability", "chat-refuse-scoped-add", "chat-propose-remove", "chat-clarify-vague", "chat-average-value-asks",
  "shop-revenue-by-region", "shop-top-customers-table", "shop-revenue-by-category", "shop-avg-customer-age-by-status", "shop-orders-by-city-ambiguous",
  "shop-headcount-per-manager", "shop-customer-order-totals", "shop-revenue-by-card-brand", "shop-orders-per-audit-kind", "shop-eu-revenue-filter",
  "shop-segment-category-matrix", "shop-relation-name-injection", "shop-order-count-no-join", "chat-join-add-widget", "chat-join-replace-selected", "chat-join-add-by-market",
  // the medium and heavy tiers: table selection runs for these (generated seeds)
  "erp-open-work-orders", "erp-spend-by-supplier-country", "erp-stock-by-warehouse", "erp-chat-add-work-orders", "erp-unanswerable-satisfaction", "erp-fallback-filter",
  "ent-web-orders-per-month", "ent-shipments-by-carrier", "ent-overtime-by-department", "ent-chat-add-tickets-by-priority", "ent-view-account-revenue", "ent-unanswerable-carbon", "ent-fallback-timeout",
  // the real tier: AdventureWorks, downloaded at test time (scripts/adventureworks.mjs); offline the cases read seeds/adventureworks.schema.json
  "aw-order-count-smoke", "aw-revenue-by-territory", "aw-top-subcategories-units", "aw-units-by-category-too-deep", "aw-headcount-by-department", "aw-avg-list-price-by-product-line",
  "aw-orders-by-status-ambiguous", "aw-unanswerable-web-traffic", "aw-chat-add-scrap-by-reason", "aw-top-vendors-by-spend", "aw-online-orders-per-month-2024", "aw-inventory-by-location",
  // value-rules-in-prompt: the source has value rules; the prompt carries the names, never the spellings
  "rules-filter-by-name", "rules-group-by-column", "rules-no-assumption", "rules-chat-add-widget", "rules-no-rule-spelling-assumption", "rules-city-flag-only", "rules-hidden-column", "rules-name-not-in-values",
  // snapshot-measures: daily metrics, a level on a date (sum_last) against a flow (sum)
  "sd-mrr-by-month", "sd-paying-accounts-now", "sd-month-end-by-region", "sd-paying-accounts-by-plan", "sd-mrr-by-quarter", "sd-mrr-kpi", "sd-paying-accounts-by-month",
  "sd-signups-by-month", "sd-revenue-booked-by-quarter", "sd-signups-by-region", "sd-revenue-booked-total", "sd-signups-and-mrr-by-month",
  // keep-money-and-mixed-bases: returns stay in a total, two bases get a question, no filter on a column with no negative value
  "billing-total-keeps-returns", "billing-total-vat-mix", "hd-first-response-by-channel",
  // answer-coverage: the chat gives the filter of each option of a question about two bases, and none for a question about a measure
  "chat-vat-mix-rows", "chat-vat-mix-two-widgets-rows", "chat-top-plans-no-rows",
] as const;

export const checkTypes = [
  "status", "has_component", "widget_count", "uses_table", "uses_column", "uses_aggregation", "uses_bucket", "filter_on", "has_filter_widget_on",
  "limit_at_most", "ordered_by", "no_error_widgets", "clarification", "result_scalar", "result_values",
  "status_in", "not_uses_column", "result_row_count", "text_excludes", "filter_on_any",
  "assumptions_present", "polarity_set", "polarity_neutral_when_unclear", "polarity_not_inverted",
  "period_reading_set", "period_reading_absent", "no_filter_widget_on", "assumptions_include",
  "chat_outcome", "options_among", "widgets_added", "replaced", "proposes_removal", "pinned_kept", "any_of", "added_groups_by",
  "uses_join", "not_uses_join", "join_via", "selection_includes", "selection_via", "selection_chosen_includes",
  "value_filter_uses_name", "no_spelling_assumption", "spelling_assumption_has_column", "prompt_has", "prompt_lacks",
  "agg_is", "no_last_day_line", "snapshot_choice_line", "result_series", "no_filter_on", "option_rows",
] as const;

/** The checks whose `component` may be a list (any of them matches); every other check names one component. */
const LIST_OK = new Set(["has_component", "limit_at_most", "result_values", "result_series"]);

/** A check's `component` is a catalog component, or for the checks above a non-empty list of them. */
export function checkComponent(id: string, check: Check): void {
  if (!("component" in check)) return;
  const v = check["component"];
  const names = Array.isArray(v) ? v : [v];
  const bad = (why: string) => new Error(`The case ${id} has a ${check.type} check whose component ${why}.`);
  if (Array.isArray(v) && !LIST_OK.has(check.type)) throw bad("is a list, which this check does not take");
  if (names.length === 0) throw bad("is an empty list");
  if (names.some((n) => typeof n !== "string" || !(componentNames as readonly string[]).includes(n))) throw bad("is not a catalog component");
}

/** The checks that name a table: `uses_column`, `filter_on` and `added_groups_by` (optional `table`), and the join checks. */
const TABLE_CHECKS = new Set(["uses_column", "not_uses_column", "filter_on", "added_groups_by", "uses_join", "not_uses_join", "join_via", "option_rows"]);
const flat = (checks: Check[]): Check[] => checks.flatMap((k) => (k.type === "any_of" && Array.isArray(k["of"]) ? [k, ...flat((k["of"] as Check[][]).flat())] : [k]));

/**
 * A check that names a table names a table of the case's dataset, or a name that the case itself gives to a join (the `as` of one of its `uses_join` checks);
 * anything else is an `invalid_case`, so a misspelt table cannot make a check pass or fail by accident.
 */
export function checkTables(c: { id: string; dataset: string; checks: Check[] }): void {
  const schema = (seedSchemas as Record<string, { tables: { name: string }[] } | undefined>)[c.dataset];
  if (!schema) return; // an unknown dataset is refused by the caller
  const known = new Set(schema.tables.map((t) => t.name));
  const all = flat(c.checks);
  for (const k of all) if (k.type === "uses_join" && typeof k["as"] === "string") known.add(k["as"]);
  for (const k of all) {
    if (k.type === "not_uses_join" && k["table"] === undefined && k["any"] !== true) throw new EvalError("invalid_case", `The case ${c.id} has a not_uses_join check with neither a table nor any.`);
    if (!TABLE_CHECKS.has(k.type) || k["table"] === undefined) continue;
    if (typeof k["table"] !== "string" || !known.has(k["table"])) throw new EvalError("invalid_case", `The case ${c.id} has a ${k.type} check whose table is not a table of the ${c.dataset} dataset.`);
  }
}

const isStrings = (v: unknown): boolean => Array.isArray(v) && v.every((x) => typeof x === "string");
/** The parameters that only some checks take (`anyColumnOrder`, a boolean) and the case field `rule`, which are refused when malformed. */
export function checkShape(c: { id: string; checks: Check[]; rule?: unknown; valueRules?: unknown }): void {
  for (const k of flat(c.checks)) if (k.type === "result_values" && "anyColumnOrder" in k && typeof k["anyColumnOrder"] !== "boolean") throw new Error(`The case ${c.id} has a result_values check whose anyColumnOrder is not a boolean.`);
  for (const k of flat(c.checks)) if (k.type === "result_values" && "extraColumns" in k && (typeof k["extraColumns"] !== "boolean" || (k["extraColumns"] && k["anyColumnOrder"] !== true))) throw new Error(`The case ${c.id} has a result_values check whose extraColumns is not a boolean or is set without anyColumnOrder.`);
  for (const k of flat(c.checks)) if (k.type === "option_rows" && (k["none"] === true) === (typeof k["table"] === "string" && Array.isArray(k["lists"]) && k["lists"].length > 0 && k["lists"].every(Array.isArray))) throw new Error(`The case ${c.id} has an option_rows check with neither none nor a table and its lists.`);
  const rules = c.valueRules;
  if (rules !== undefined) {
    const ok = (r: unknown) => typeof r === "object" && r !== null && ["table", "column", "name"].every((k) => typeof (r as Record<string, unknown>)[k] === "string") && isStrings((r as Record<string, unknown>)["values"]) && ((r as { values: unknown[] }).values.length > 0);
    if (!Array.isArray(rules) || rules.length === 0 || !rules.every(ok)) throw new Error(`The case ${c.id} has valueRules that are not a list of { table, column, name, values }.`);
  }
  if (c.rule === undefined) return;
  const r = c.rule as Record<string, unknown>;
  const bad = (why: string) => new Error(`The case ${c.id} has a rule that ${why}.`);
  if (typeof r !== "object" || r === null || Array.isArray(r)) throw bad("is not an object");
  for (const key of Object.keys(r)) if (!["quote", "names", "absent", "gap"].includes(key)) throw bad(`has the unknown key ${key}`);
  if (typeof r["quote"] !== "string" || r["quote"].trim() === "") throw bad("has no quote (a non-empty string)");
  for (const key of ["names", "absent"]) if (key in r && !isStrings(r[key])) throw bad(`has a ${key} that is not an array of strings`);
  if ("gap" in r && typeof r["gap"] !== "boolean") throw bad("has a gap that is not a boolean");
}

function load(id: string): EvalCase {
  const c = JSON.parse(readFileSync(new URL(`../cases/${id}.json`, import.meta.url), "utf8")) as EvalCase;
  if (!(categories as readonly string[]).includes(c.category)) throw new Error(`The case ${id} has no valid category.`);
  for (const check of c.checks) checkComponent(id, check);
  checkTables(c);
  checkShape(c);
  if ((c.category === "chat") !== (c.chat !== undefined)) throw new Error(`The case ${id} must have a chat setup if and only if its category is chat.`);
  return c;
}

/** The cases, read from packages/evals/cases. */
export const evalCases: EvalCase[] = caseIds.map(load);
