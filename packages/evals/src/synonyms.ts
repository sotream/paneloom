import { readFileSync } from "node:fs";
import { createScriptedProvider, suggestSynonyms, synonymPromptVersions, type ModelProvider, type SynonymResult } from "@paneloom/model";

/**
 * The synonym suite (`eval-harness`, "Cases for spelling synonyms"): it tests the request of `value-synonyms` (prompt `synonyms@1`) alone, not a dashboard, and has a report of its own
 * (`kind: "synonyms"`) that is never part of the dashboard suite's summary or gate. Only the `values` of a case are sent, with the fixed instruction.
 */
export type SynonymCheck =
  | { type: "valid_shape" }
  | { type: "groups_equal"; groups: string[][] }
  | { type: "no_group_with"; values: string[] };
export type SynonymCase = {
  id: string;
  /** The rule of `value-synonyms` the expected groups are the reading of. */
  rule: string;
  values: string[];
  /** Row counts for the name; never sent. */
  rows?: Record<string, number>;
  /** The expected groups (documentation of `groups_equal`). */
  groups?: string[][];
  checks: SynonymCheck[];
  /** The run passes when the request fails with this code (`any`: any code): the answer of the scripted case is not one a model is asked to make. */
  expectFailure?: string;
  /** Scripted only: the signal aborts the call after this many milliseconds, so a scripted time-out does not wait the 8 seconds. */
  abortAfterMs?: number;
  offlineOnly?: boolean;
};

export const synonymCases = JSON.parse(readFileSync(new URL("../cases/synonyms.json", import.meta.url), "utf8")) as SynonymCase[];

/** The groups as sets: members sorted, groups sorted; order of groups and members is ignored. */
const norm = (groups: readonly (readonly string[])[]): string[] => groups.map((g) => JSON.stringify([...g].sort())).sort();

export type CheckOutcome = { type: string; passed: boolean; detail?: string };

/** `valid_shape` is true of a result that parsed (the run produced a well-formed answer); the others read its groups. A failed request fails every check. */
export function evaluateSynonymCheck(check: SynonymCheck, result: SynonymResult): CheckOutcome {
  if (result.type === "failed") return { type: check.type, passed: false, detail: `the request failed: ${result.code}` };
  if (check.type === "valid_shape") return { type: check.type, passed: true };
  if (check.type === "groups_equal") {
    const a = norm(result.groups);
    const b = norm(check.groups);
    return a.length === b.length && a.every((x, i) => x === b[i]) ? { type: check.type, passed: true } : { type: check.type, passed: false, detail: `got ${JSON.stringify(result.groups)}, expected ${JSON.stringify(check.groups)}` };
  }
  const hit = result.groups.find((g) => check.values.every((v) => g.includes(v)));
  return hit ? { type: check.type, passed: false, detail: `${JSON.stringify(check.values)} are in the group ${JSON.stringify(hit)}` } : { type: check.type, passed: true };
}

/** One run of a case: the request, then the checks (or, for `expectFailure`, the failure). A run that does not parse is a failed run, not an error of the harness. */
export async function runSynonymCase(c: SynonymCase, provider: ModelProvider, allowRemote: boolean): Promise<{ passed: boolean; failures: string[]; result: SynonymResult }> {
  const result = await suggestSynonyms(provider, c.values, { allowRemote, ...(c.abortAfterMs !== undefined && { signal: AbortSignal.timeout(c.abortAfterMs) }) });
  if (c.expectFailure !== undefined) {
    const ok = result.type === "failed" && (c.expectFailure === "any" || result.code === c.expectFailure);
    return { passed: ok, failures: ok ? [] : [`expected the request to fail with ${c.expectFailure}, got ${result.type === "failed" ? result.code : "groups"}`], result };
  }
  const outcomes = c.checks.map((k) => evaluateSynonymCheck(k, result));
  const failures = outcomes.filter((o) => !o.passed).map((o) => `${o.type}: ${o.detail ?? "failed"}`);
  return { passed: failures.length === 0, failures, result };
}

export type SynonymCaseResult = { id: string; runs: number; passedRuns: number; failures: string[]; inputTokens: number; outputTokens: number };
export type SynonymReport = {
  kind: "synonyms";
  provider: string;
  model: string;
  promptId: string;
  repeat: number;
  summary: { cases: number; runs: number; passedRuns: number; passRate: number; failedCases: string[]; inputTokens: number; outputTokens: number; costUsd?: number };
  cases: SynonymCaseResult[];
  /** The `offlineOnly` cases not run because the provider is not scripted. */
  skipped?: string[];
};

/** USD per million input and output tokens (`docs/eval-runs`); a model that is not listed has no cost line. */
const PRICES: { match: RegExp; input: number; output: number }[] = [
  { match: /haiku/i, input: 0.1, output: 0.5 },
  { match: /sonnet/i, input: 2, output: 10 },
];

export function scriptedForSynonymCase(c: SynonymCase): ModelProvider {
  const file = JSON.parse(readFileSync(new URL(`../scripted/synonyms/${c.id}.json`, import.meta.url), "utf8")) as { responses: ({ timeout: true } | string)[] };
  return createScriptedProvider({ responses: file.responses.map((r) => (typeof r === "string" ? r : () => new Promise<string>(() => undefined))), onExhausted: "error" });
}

export async function runSynonyms(o: { cases: SynonymCase[]; provider: ModelProvider | ((c: SynonymCase) => ModelProvider); repeat: number; allowRemote: boolean }): Promise<SynonymReport> {
  const cases: SynonymCaseResult[] = [];
  const skipped: string[] = [];
  let providerId = "unknown";
  let model = "unknown";
  for (const c of o.cases) {
    const provider = typeof o.provider === "function" ? o.provider(c) : o.provider;
    if (c.offlineOnly && provider.id !== "scripted") {
      skipped.push(c.id);
      continue;
    }
    providerId = provider.id;
    const r: SynonymCaseResult = { id: c.id, runs: 0, passedRuns: 0, failures: [], inputTokens: 0, outputTokens: 0 };
    for (let i = 0; i < o.repeat; i++) {
      // a scripted case has one stored answer: each run gets a fresh provider
      const p = typeof o.provider === "function" && i > 0 ? o.provider(c) : provider;
      const one = await runSynonymCase(c, p, o.allowRemote);
      r.runs++;
      if (one.passed) r.passedRuns++;
      else r.failures.push(...one.failures);
      r.inputTokens += one.result.usage?.inputTokens ?? 0;
      r.outputTokens += one.result.usage?.outputTokens ?? 0;
      if (one.result.type === "groups") model = one.result.model;
    }
    cases.push(r);
  }
  const runs = cases.reduce((n, c) => n + c.runs, 0);
  const passedRuns = cases.reduce((n, c) => n + c.passedRuns, 0);
  const inputTokens = cases.reduce((n, c) => n + c.inputTokens, 0);
  const outputTokens = cases.reduce((n, c) => n + c.outputTokens, 0);
  const price = PRICES.find((p) => p.match.test(model));
  return {
    kind: "synonyms", provider: providerId, model, promptId: `synonyms@${synonymPromptVersions.synonyms}`, repeat: o.repeat,
    summary: {
      cases: cases.length, runs, passedRuns, passRate: runs === 0 ? 0 : Math.round((passedRuns / runs) * 10000) / 10000,
      failedCases: cases.filter((c) => c.passedRuns < c.runs).map((c) => c.id), inputTokens, outputTokens,
      ...(price && { costUsd: Math.round(((inputTokens * price.input + outputTokens * price.output) / 1e6) * 1e6) / 1e6 }),
    },
    cases, ...(skipped.length > 0 && { skipped }),
  };
}

export function synonymsMarkdown(r: SynonymReport): string {
  const s = r.summary;
  const lines = [
    "# Paneloom synonym eval report", "", `Provider: ${r.provider} (${r.model})`, `Prompt: ${r.promptId}`, `Repeat: ${r.repeat}`,
    `Pass rate: ${(s.passRate * 100).toFixed(1)}% (${s.passedRuns}/${s.runs} runs)`,
    `Tokens: ${s.inputTokens} in, ${s.outputTokens} out${s.costUsd === undefined ? "" : `, about ${s.costUsd} USD`}`, "",
    "| Case | Runs passed |", "| --- | --- |", ...r.cases.map((c) => `| ${c.id} | ${c.passedRuns}/${c.runs} |`),
  ];
  const problems = r.cases.flatMap((c) => c.failures.map((f) => `- \`${c.id}\`: ${f}`));
  if (r.skipped?.length) lines.push("", "## Skipped (offline only)", "", ...r.skipped.map((id) => `- \`${id}\``));
  if (problems.length > 0) lines.push("", "## Failures", "", ...problems);
  return `${lines.join("\n")}\n`;
}

