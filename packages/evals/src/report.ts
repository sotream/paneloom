import type { Category, Dataset, Tier } from "./cases.js";
import { categories, tierOf, tiers } from "./cases.js";
import type { CheckResult } from "./checks.js";

/** The key of an errored run in `errorCodes`: the code, and for `provider_http_error` with a status, the code and the status (`provider_http_error 429`). */
export const errorKey = (e: { code: string; status?: number; providerCode?: string }): string =>
  e.code === "provider_http_error" && e.status !== undefined ? `${e.code} ${e.status}${e.providerCode !== undefined ? ` ${e.providerCode}` : ""}` : e.code;

export type CaseResult = {
  id: string;
  dataset: Dataset;
  /** Absent in reports written before the 50-case set. */
  category?: Category;
  outcome: "passed" | "failed" | "error";
  result: "ok" | "partial" | "clarification" | "failed" | null;
  attempts: number;
  checks: CheckResult[];
  /** `status`: the HTTP status of a `provider_http_error`; absent otherwise and in older reports. */
  error?: { code: string; message: string; status?: number; providerCode?: string };
  durationMs?: number;
  /** How many times the case ran, how many runs passed, and a count by issue code over the runs that did not. */
  runs: number;
  passedRuns: number;
  issueCodes: Record<string, number>;
  /** Model tokens summed over the runs of the case; absent in older reports. */
  /** `cacheRead` (tokens served from the prompt cache, billed less) is present only when a provider reports it. */
  tokens?: { input: number; output: number; cacheRead?: number };
  /** Present when the runs used table selection. Counts, sizes and durations only: never a table name, prompt text or answer. */
  selection?: CaseSelection;
  /** Runs that ended in a provider failure, and a count by key over them (`errorKey`: the code, with the HTTP status for `provider_http_error`); present only when above 0. */
  erroredRuns?: number;
  errorCodes?: Record<string, number>;
  /** For each top-level any_of of the case: which alternative held, over the judged runs. Counts only. */
  anyOf?: { check: number; held: number[]; none: number }[];
  /** Judged runs with a merged name (rows that share a label, found in execute mode); present only above 0. Counts only. */
  mergedNames?: number;
};
export type CaseSelection = {
  runs: number;
  via: { model: number; filter: number; order: number; clarification: number };
  catalogChars: number;
  /** `ceil(catalogChars / 3)`. */
  catalogTokensEst: number;
  /** The largest `promptChars` of the attempts of step 2. */
  step2Chars: number;
  /** Only when the run is not deterministic. */
  medianSelectionMs?: number;
  maxSelectionMs?: number;
  /** Input plus output tokens of the selection calls, summed over the runs. */
  selectionTokens: number;
};
type TierSummary = { total: number; passed: number; maxCatalogChars?: number; maxCatalogTokensEst?: number; medianSelectionMs?: number };
export type EvalReport = {
  reportVersion: 1;
  provider: string;
  model: string;
  mode: "static" | "execute";
  deterministic: boolean;
  /** Runs per case, and the prompt ids the run used (such as generate@5). Absent in older reports. */
  repeat?: number;
  promptVersions?: string[];
  /** Whether the schema of the cases carried the category values (the app's default); absent in older reports. */
  categoryValues?: boolean;
  /** Whether the schema of the cases carried the data checks; absent in older reports, which count as `false`. */
  qualitySignals?: boolean;
  summary: {
    total: number; passed: number; failed: number; errored: number; skippedChecks: number; passRate: number;
    /** Runs over all cases (cases times repeat) and the runs that passed; `passRate` is passedRuns / runs. */
    runs: number; passedRuns: number;
    /** Present only when above 0. */
    erroredRuns?: number;
    byDataset: { crm: { total: number; passed: number }; infra: { total: number; passed: number }; helpdesk?: { total: number; passed: number }; shop?: { total: number; passed: number }; erp?: { total: number; passed: number }; enterprise?: { total: number; passed: number }; adventureworks?: { total: number; passed: number }; "saas-daily"?: { total: number; passed: number } };
    /** Absent in older reports, and `real` is absent in reports before that tier (read as 0 of 0). `medium`, `heavy` and `real` also carry the largest selection catalog of their cases. */
    byTier?: Record<Tier, TierSummary>;
    byCategory?: Partial<Record<Category, { total: number; passed: number; runs: number; passedRuns: number }>>;
  };
  cases: CaseResult[];
  /** Ids of the `offlineOnly` cases that were not run because the provider is not scripted; absent when none. They are not in `cases` or the summary. */
  skipped?: string[];
  aborted?: true;
};

export function summarize(cases: CaseResult[]): EvalReport["summary"] {
  const runsTotal = cases.reduce((a, c) => a + c.runs, 0);
  const passed = cases.filter((c) => c.outcome === "passed").length;
  const by = (ds: Dataset) => ({ total: cases.filter((c) => c.dataset === ds).length, passed: cases.filter((c) => c.dataset === ds && c.outcome === "passed").length });
  const erroredRuns = cases.reduce((a, c) => a + (c.erroredRuns ?? 0), 0);
  return {
    ...(erroredRuns > 0 ? { erroredRuns } : {}),
    total: cases.length,
    passed,
    failed: cases.filter((c) => c.outcome === "failed").length,
    errored: cases.filter((c) => c.outcome === "error").length,
    skippedChecks: cases.reduce((a, c) => a + c.checks.filter((k) => k.status === "skipped").length, 0),
    runs: cases.reduce((a, c) => a + c.runs, 0),
    passedRuns: cases.reduce((a, c) => a + c.passedRuns, 0),
    passRate: runsTotal === 0 ? 0 : Math.round((cases.reduce((a, c) => a + c.passedRuns, 0) / runsTotal) * 10000) / 10000,
    byDataset: { crm: by("crm"), infra: by("infra"), helpdesk: by("helpdesk"), shop: by("shop"), ...(by("erp").total > 0 && { erp: by("erp") }), ...(by("enterprise").total > 0 && { enterprise: by("enterprise") }), ...(by("adventureworks").total > 0 && { adventureworks: by("adventureworks") }), ...(by("saas-daily").total > 0 && { "saas-daily": by("saas-daily") }), ...(by("billing").total > 0 && { billing: by("billing") }) },
    byTier: Object.fromEntries(tiers.map((t) => {
      const of = cases.filter((c) => tierOf(c.dataset) === t);
      const sels = of.flatMap((c) => (c.selection ? [c.selection] : []));
      const ms = sels.flatMap((x) => (x.medianSelectionMs === undefined ? [] : [x.medianSelectionMs])).sort((a, b) => a - b);
      const row: TierSummary = { total: of.length, passed: of.filter((c) => c.outcome === "passed").length };
      if (t !== "simple" && sels.length > 0) {
        row.maxCatalogChars = Math.max(...sels.map((x) => x.catalogChars));
        row.maxCatalogTokensEst = Math.max(...sels.map((x) => x.catalogTokensEst));
        if (ms.length > 0) row.medianSelectionMs = ms[Math.floor((ms.length - 1) / 2)]!;
      }
      return [t, row];
    })) as Record<Tier, TierSummary>,
    byCategory: Object.fromEntries(
      categories.flatMap((k) => {
        const of = cases.filter((c) => c.category === k);
        return of.length === 0 ? [] : [[k, { total: of.length, passed: of.filter((c) => c.outcome === "passed").length, runs: of.reduce((a, c) => a + c.runs, 0), passedRuns: of.reduce((a, c) => a + c.passedRuns, 0) }]];
      }),
    ),
  };
}

export const percent = (rate: number) => (rate * 100).toFixed(1);

/** The `Pass rate:` line, shared by the report and stdout. */
export function passRateLine(s: EvalReport["summary"]): string {
  const errored = s.erroredRuns ? `, ${s.erroredRuns} errored` : "";
  return `Pass rate: ${percent(s.passRate)}% (${s.runs === s.total ? `${s.passed}/${s.total}` : `${s.passedRuns}/${s.runs} runs`}${errored})`;
}

export function toMarkdown(report: EvalReport): string {
  const s = report.summary;
  const lines = [
    "# Paneloom eval report",
    "",
    `Provider: ${report.provider} (${report.model})`,
    `Mode: ${report.mode}`,
    passRateLine(s),
    ...tiers.flatMap((t) => {
      const r = s.byTier?.[t];
      return r && r.total > 0 ? [`Tier ${t}: ${r.passed}/${r.total}${r.maxCatalogChars === undefined ? "" : `, catalog up to ${r.maxCatalogChars} chars (~${r.maxCatalogTokensEst} tokens of 8192, the smallest local context the selection prompt must fit)`}`] : [];
    }),
    "",
  ];
  const repeated = report.cases.some((c) => c.runs > 1);
  lines.push(repeated ? "| Case | Category | Dataset | Result | Runs passed | Attempts | Checks |" : "| Case | Category | Dataset | Result | Attempts | Checks |", repeated ? "| --- | --- | --- | --- | --- | --- | --- |" : "| --- | --- | --- | --- | --- | --- |");
  for (const c of report.cases) {
    const passed = c.checks.filter((k) => k.status === "passed").length;
    const failed = c.checks.filter((k) => k.status === "failed").length;
    const skipped = c.checks.filter((k) => k.status === "skipped").length;
    lines.push(`| ${c.id} | ${c.category ?? ""} | ${c.dataset} | ${c.outcome} | ${repeated ? `${c.passedRuns}/${c.runs} | ` : ""}${c.attempts} | ${passed}/${passed + failed}${skipped > 0 ? ` (+${skipped} skipped)` : ""} |`);
  }
  const problems: string[] = [];
  for (const c of report.cases) {
    if (c.outcome === "error") problems.push(`- \`${c.id}\`: error ${c.error ? errorKey(c.error) : "unknown"}: ${c.error?.message ?? "unknown"}`);
    for (const k of c.checks) {
      if (k.status !== "failed") continue;
      if (k.alternatives) problems.push(`- \`${c.id}\`: ${k.type} failed: ${k.alternatives.map((a, i) => `[${i + 1}] ${a.type}: ${(a.detail ?? "").slice(0, 60)}`).join("; ")}`);
      else problems.push(`- \`${c.id}\`: ${k.type} failed: ${k.detail ?? ""}`);
    }
  }
  if (report.skipped?.length) lines.push("", "## Skipped (offline only)", "", ...report.skipped.map((id) => `- \`${id}\``));
  if (problems.length > 0) lines.push("", "## Failures", "", ...problems);
  const codes = new Map<string, number>();
  for (const c of report.cases) for (const [code, n] of Object.entries(c.issueCodes)) codes.set(code, (codes.get(code) ?? 0) + n);
  if (codes.size > 0) {
    lines.push("", "## Issue codes in failed runs", "", "| Code | Count |", "| --- | --- |");
    for (const [code, n] of [...codes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) lines.push(`| ${code} | ${n} |`);
  }
  const errCodes = new Map<string, number>();
  for (const c of report.cases) for (const [code, n] of Object.entries(c.errorCodes ?? {})) errCodes.set(code, (errCodes.get(code) ?? 0) + n);
  if (errCodes.size > 0) {
    lines.push("", "## Error codes in errored runs", "", "| Code | Count |", "| --- | --- |");
    for (const [code, n] of [...errCodes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) lines.push(`| ${code} | ${n} |`);
  }
  const merged = report.cases.filter((c) => c.mergedNames !== undefined);
  if (merged.length > 0) lines.push("", "## Merged names", "", ...merged.map((c) => `- \`${c.id}\`: ${c.mergedNames} of ${c.runs} runs merge rows that share a label`));
  return lines.join("\n") + "\n";
}

export const toJson = (report: EvalReport): string => JSON.stringify(report, null, 2) + "\n";
