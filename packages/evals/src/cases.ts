import { readFileSync } from "node:fs";

export type Check = { type: string; [key: string]: unknown };
export type EvalCase = { id: string; dataset: "crm" | "infra"; title: string; prompt: string; checks: Check[] };

export const caseIds = [
  "crm-total-leads", "crm-funnel-by-stage", "crm-leads-per-month", "crm-won-amount", "crm-leads-by-source", "crm-recent-leads", "crm-ambiguous",
  "infra-avg-cpu-by-host", "infra-cpu-over-time", "infra-max-memory", "infra-readings-per-cluster", "infra-disk-table", "infra-filter-by-cluster",
] as const;

export const checkTypes = [
  "status", "has_component", "widget_count", "uses_table", "uses_column", "uses_aggregation", "uses_bucket", "filter_on", "has_filter_widget_on",
  "limit_at_most", "ordered_by", "no_error_widgets", "clarification", "result_scalar", "result_values",
] as const;

/** The 13 cases, read from packages/evals/cases. */
export const evalCases: EvalCase[] = caseIds.map((id) => JSON.parse(readFileSync(new URL(`../cases/${id}.json`, import.meta.url), "utf8")) as EvalCase);
