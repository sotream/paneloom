import type { CheckResult } from "./checks.js";

export type CaseResult = {
  id: string;
  dataset: "crm" | "infra";
  outcome: "passed" | "failed" | "error";
  result: "ok" | "partial" | "clarification" | "failed" | null;
  attempts: number;
  checks: CheckResult[];
  error?: { code: string; message: string };
  durationMs?: number;
  /** How many times the case ran, how many runs passed, and a count by issue code over the runs that did not. */
  runs: number;
  passedRuns: number;
  issueCodes: Record<string, number>;
};
export type EvalReport = {
  reportVersion: 1;
  provider: string;
  model: string;
  mode: "static" | "execute";
  deterministic: boolean;
  summary: {
    total: number; passed: number; failed: number; errored: number; skippedChecks: number; passRate: number;
    /** Runs over all cases (cases times repeat) and the runs that passed; `passRate` is passedRuns / runs. */
    runs: number; passedRuns: number;
    byDataset: { crm: { total: number; passed: number }; infra: { total: number; passed: number } };
  };
  cases: CaseResult[];
  aborted?: true;
};

export function summarize(cases: CaseResult[]): EvalReport["summary"] {
  const runsTotal = cases.reduce((a, c) => a + c.runs, 0);
  const passed = cases.filter((c) => c.outcome === "passed").length;
  const by = (ds: "crm" | "infra") => ({ total: cases.filter((c) => c.dataset === ds).length, passed: cases.filter((c) => c.dataset === ds && c.outcome === "passed").length });
  return {
    total: cases.length,
    passed,
    failed: cases.filter((c) => c.outcome === "failed").length,
    errored: cases.filter((c) => c.outcome === "error").length,
    skippedChecks: cases.reduce((a, c) => a + c.checks.filter((k) => k.status === "skipped").length, 0),
    runs: cases.reduce((a, c) => a + c.runs, 0),
    passedRuns: cases.reduce((a, c) => a + c.passedRuns, 0),
    passRate: runsTotal === 0 ? 0 : Math.round((cases.reduce((a, c) => a + c.passedRuns, 0) / runsTotal) * 10000) / 10000,
    byDataset: { crm: by("crm"), infra: by("infra") },
  };
}

export const percent = (rate: number) => (rate * 100).toFixed(1);

export function toMarkdown(report: EvalReport): string {
  const s = report.summary;
  const lines = [
    "# Paneloom eval report",
    "",
    `Provider: ${report.provider} (${report.model})`,
    `Mode: ${report.mode}`,
    `Pass rate: ${percent(s.passRate)}% (${s.runs === s.total ? `${s.passed}/${s.total}` : `${s.passedRuns}/${s.runs} runs`})`,
    "",
  ];
  const repeated = report.cases.some((c) => c.runs > 1);
  lines.push(repeated ? "| Case | Dataset | Result | Runs passed | Attempts | Checks |" : "| Case | Dataset | Result | Attempts | Checks |", repeated ? "| --- | --- | --- | --- | --- | --- |" : "| --- | --- | --- | --- | --- |");
  for (const c of report.cases) {
    const passed = c.checks.filter((k) => k.status === "passed").length;
    const failed = c.checks.filter((k) => k.status === "failed").length;
    const skipped = c.checks.filter((k) => k.status === "skipped").length;
    lines.push(`| ${c.id} | ${c.dataset} | ${c.outcome} | ${repeated ? `${c.passedRuns}/${c.runs} | ` : ""}${c.attempts} | ${passed}/${passed + failed}${skipped > 0 ? ` (+${skipped} skipped)` : ""} |`);
  }
  const problems: string[] = [];
  for (const c of report.cases) {
    if (c.outcome === "error") problems.push(`- \`${c.id}\`: error: ${c.error?.message ?? "unknown"}`);
    for (const k of c.checks) if (k.status === "failed") problems.push(`- \`${c.id}\`: ${k.type} failed: ${k.detail ?? ""}`);
  }
  if (problems.length > 0) lines.push("", "## Failures", "", ...problems);
  const codes = new Map<string, number>();
  for (const c of report.cases) for (const [code, n] of Object.entries(c.issueCodes)) codes.set(code, (codes.get(code) ?? 0) + n);
  if (codes.size > 0) {
    lines.push("", "## Issue codes in failed runs", "", "| Code | Count |", "| --- | --- |");
    for (const [code, n] of [...codes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) lines.push(`| ${code} | ${n} |`);
  }
  return lines.join("\n") + "\n";
}

export const toJson = (report: EvalReport): string => JSON.stringify(report, null, 2) + "\n";
