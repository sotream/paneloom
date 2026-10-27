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
};
export type EvalReport = {
  reportVersion: 1;
  provider: string;
  model: string;
  mode: "static" | "execute";
  deterministic: boolean;
  summary: {
    total: number; passed: number; failed: number; errored: number; skippedChecks: number; passRate: number;
    byDataset: { crm: { total: number; passed: number }; infra: { total: number; passed: number } };
  };
  cases: CaseResult[];
  aborted?: true;
};

export function summarize(cases: CaseResult[]): EvalReport["summary"] {
  const passed = cases.filter((c) => c.outcome === "passed").length;
  const by = (ds: "crm" | "infra") => ({ total: cases.filter((c) => c.dataset === ds).length, passed: cases.filter((c) => c.dataset === ds && c.outcome === "passed").length });
  return {
    total: cases.length,
    passed,
    failed: cases.filter((c) => c.outcome === "failed").length,
    errored: cases.filter((c) => c.outcome === "error").length,
    skippedChecks: cases.reduce((a, c) => a + c.checks.filter((k) => k.status === "skipped").length, 0),
    passRate: cases.length === 0 ? 0 : Math.round((passed / cases.length) * 10000) / 10000,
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
    `Pass rate: ${percent(s.passRate)}% (${s.passed}/${s.total})`,
    "",
    "| Case | Dataset | Result | Attempts | Checks |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const c of report.cases) {
    const passed = c.checks.filter((k) => k.status === "passed").length;
    const failed = c.checks.filter((k) => k.status === "failed").length;
    const skipped = c.checks.filter((k) => k.status === "skipped").length;
    lines.push(`| ${c.id} | ${c.dataset} | ${c.outcome} | ${c.attempts} | ${passed}/${passed + failed}${skipped > 0 ? ` (+${skipped} skipped)` : ""} |`);
  }
  const problems: string[] = [];
  for (const c of report.cases) {
    if (c.outcome === "error") problems.push(`- \`${c.id}\`: error: ${c.error?.message ?? "unknown"}`);
    for (const k of c.checks) if (k.status === "failed") problems.push(`- \`${c.id}\`: ${k.type} failed: ${k.detail ?? ""}`);
  }
  if (problems.length > 0) lines.push("", "## Failures", "", ...problems);
  return lines.join("\n") + "\n";
}

export const toJson = (report: EvalReport): string => JSON.stringify(report, null, 2) + "\n";
