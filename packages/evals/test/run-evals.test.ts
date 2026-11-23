import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider } from "@paneloom/model";
import { EvalError, evalCases, runEvals, scriptedProviderForCase, toMarkdown, type EvalCase } from "../src/index.js";
import { read } from "./helpers.js";

const scriptedRun = () => runEvals({ cases: evalCases, provider: scriptedProviderForCase });

describe("the runner", () => {
  it("all cases pass with scripted answers", async () => {
    const r = await scriptedRun();
    expect(r.summary).toMatchObject({ runs: evalCases.length, passedRuns: evalCases.length, total: evalCases.length, passed: evalCases.length, failed: 0, errored: 0, passRate: 1, byDataset: { crm: { total: 44, passed: 44 }, infra: { total: 18, passed: 18 }, helpdesk: { total: 15, passed: 15 }, shop: { total: 16, passed: 16 }, erp: { total: 6, passed: 6 }, enterprise: { total: 7, passed: 7 }, adventureworks: { total: 12, passed: 12 } } });
    expect(r.summary.byCategory).toMatchObject({ kpi: { total: 16, passed: 16 }, injection: { total: 4, passed: 4 }, unanswerable: { total: 11, passed: 11 }, chat: { total: 18, passed: 18 } });
    expect(r).toMatchObject({ repeat: 1 });
    // every case sends the data checks, so the data-check prompts are used; the shop cases use the join versions of them
    expect(r.promptVersions).toEqual(["chat@59", "chat@60", "generate@59", "generate@61", "generate@62", "select@2"]);
    expect(r.qualitySignals).toBe(true);
    for (const c of r.cases) expect(c.category).toBeDefined();
    expect(r).toMatchObject({ reportVersion: 1, deterministic: true, mode: "static", provider: "scripted", model: "scripted-model" });
    for (const c of r.cases) {
      expect(c.outcome).toBe("passed");
      // a case whose selection asks a question ends before step 2
      if (!c.id.startsWith("erp-unanswerable") && !c.selection?.via.clarification) expect(c.attempts).toBe(1);
      expect(c).not.toHaveProperty("durationMs");
    }
  });
  it("scriptedProviderForCase answers with the file's answer, then fails", async () => {
    const c = evalCases[0]!;
    const p = scriptedProviderForCase(c);
    expect(p.id).toBe("scripted");
    const req = { messages: [{ role: "user" as const, content: "x" }], format: "json" as const };
    expect((await p.chat(req)).text).toBe(JSON.parse(read(`scripted/${c.id}.json`)).responses[0]);
    await expect(p.chat(req)).rejects.toMatchObject({ code: "provider_bad_response" });
  });
  it("execute mode without databaseUrl is invalid_options", async () => {
    await expect(runEvals({ cases: evalCases, provider: scriptedProviderForCase, mode: "execute" })).rejects.toMatchObject({ code: "invalid_options" });
  });
  it("a provider whose id is not scripted is not deterministic by default, and the model option is used", async () => {
    const answer = JSON.parse(read("scripted/crm-total-leads.json")).responses[0] as string;
    const r = await runEvals({ cases: [evalCases[0]!], provider: () => createScriptedProvider({ id: "other", responses: [answer] }), model: "my-model" });
    expect(r).toMatchObject({ deterministic: false, provider: "other", model: "my-model" });
    expect(typeof r.cases[0]!.durationMs).toBe("number");
  });
  it("a wrong table fails the case", async () => {
    const c = evalCases.find((x) => x.id === "crm-total-leads")!;
    const text = JSON.parse(read("scripted/crm-total-leads.json")).responses[0].replace('"table": "leads"', '"table": "other"').replace('"table":"leads"', '"table":"other"');
    const r = await runEvals({ cases: [c], provider: createScriptedProvider({ responses: [text, text] }) });
    expect(r.cases[0]).toMatchObject({ outcome: "failed", result: "failed" });
    expect(r.cases[0]!.checks[0]).toMatchObject({ type: "status", status: "failed" });
  });
  it("a wrong aggregation fails its check and the others still run", async () => {
    const c = evalCases.find((x) => x.id === "crm-total-leads")!;
    const answer = JSON.parse(JSON.parse(read("scripted/crm-total-leads.json")).responses[0]);
    answer.widgets[0].query.measures = [{ agg: "sum", field: "amount", alias: "total" }];
    const r = await runEvals({ cases: [c], provider: createScriptedProvider({ responses: [JSON.stringify(answer)] }) });
    const byType = Object.fromEntries(r.cases[0]!.checks.map((k) => [k.type, k.status]));
    expect(byType["uses_aggregation"]).toBe("failed");
    expect(byType["status"]).toBe("passed");
    expect(r.cases[0]!.checks).toHaveLength(6);
  });
  it("provider failures are results", async () => {
    const r = await runEvals({ cases: evalCases, provider: createScriptedProvider({ responses: [new ModelError("provider_unreachable", "down")], onExhausted: "repeat-last" }) });
    // a provider failure is a result; only for a request that is over the join depth limit is a failure an accepted answer (eval-case-fairness: an unanswerable request is answered with a question)
    const failureOk = (c: { id: string; category?: string }) => c.id === "aw-units-by-category-too-deep";
    expect(r.summary.failed).toBe(evalCases.filter((c) => !failureOk(c)).length);
    for (const c of r.cases.filter((x) => !failureOk(x))) {
      expect(c).toMatchObject({ outcome: "failed", result: "failed" });
      expect(c.checks[0]).toMatchObject({ status: "failed" });
    }
    expect(r.cases.find((x) => x.id === "aw-units-by-category-too-deep")).toMatchObject({ outcome: "passed", result: "failed" });
  });
  it("selection and order", async () => {
    const r = await runEvals({ cases: [evalCases.find((c) => c.id === "crm-won-amount")!, evalCases[0]!], provider: scriptedProviderForCase });
    expect(r.cases.map((c) => c.id)).toEqual(["crm-won-amount", "crm-total-leads"]);
  });
  it("invalid cases and options", async () => {
    const base = evalCases[0]!;
    for (const bad of [{ ...base, dataset: "x" }, { ...base, checks: [] }]) await expect(runEvals({ cases: [bad as unknown as EvalCase], provider: scriptedProviderForCase })).rejects.toMatchObject({ code: "invalid_case" });
    await expect(runEvals({ cases: [base], provider: scriptedProviderForCase, mode: "execute" })).rejects.toMatchObject({ code: "invalid_options" });
    expect(new EvalError("invalid_case", "x").name).toBe("EvalError");
  });
  it("abort", async () => {
    const ac = new AbortController();
    let started = 0;
    const slow = (c: EvalCase) => {
      started++;
      if (started === 3) ac.abort();
      return scriptedProviderForCase(c);
    };
    const r = await runEvals({ cases: evalCases, provider: slow, signal: ac.signal });
    expect(r.aborted).toBe(true);
    expect(r.cases.length).toBeLessThanOrEqual(3);
  });
  it("deterministic reports", async () => {
    const [a, b] = [await scriptedRun(), await scriptedRun()];
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const timed = await runEvals({ cases: evalCases.slice(0, 2), provider: scriptedProviderForCase, deterministic: false });
    for (const c of timed.cases) expect(typeof c.durationMs).toBe("number");
    expect(timed.deterministic).toBe(false);
  });
});

describe("the Markdown report", () => {
  it("a passing report", async () => {
    const r = await scriptedRun();
    const md = toMarkdown(r);
    expect(md.startsWith(`# Paneloom eval report\n\nProvider: scripted (scripted-model)\nMode: static\nPass rate: 100.0% (${evalCases.length}/${evalCases.length})\nTier simple: 93/93\nTier medium: 6/6, catalog up to ${r.summary.byTier!.medium.maxCatalogChars} chars (~${r.summary.byTier!.medium.maxCatalogTokensEst} tokens of 8192, the smallest local context the selection prompt must fit)\nTier heavy: 7/7, catalog up to ${r.summary.byTier!.heavy.maxCatalogChars} chars (~${r.summary.byTier!.heavy.maxCatalogTokensEst} tokens of 8192, the smallest local context the selection prompt must fit)\nTier real: 12/12, catalog up to ${r.summary.byTier!.real.maxCatalogChars} chars (~${r.summary.byTier!.real.maxCatalogTokensEst} tokens of 8192, the smallest local context the selection prompt must fit)\n\n| Case | Category | Dataset | Result | Attempts | Checks |`)).toBe(true);
    expect(md.split("\n").filter((l) => l.startsWith("| crm-") || l.startsWith("| infra-") || l.startsWith("| hd-") || l.startsWith("| chat-") || l.startsWith("| shop-") || l.startsWith("| erp-") || l.startsWith("| ent-") || l.startsWith("| aw-"))).toHaveLength(evalCases.length);
    expect(md).toContain("| crm-total-leads | kpi | crm | passed | 1 | 5/5 (+1 skipped) |");
    expect(md).not.toContain("## Failures");
    expect(md.endsWith("\n")).toBe(true);
  });
  it("a failing report", async () => {
    const r = await scriptedRun();
    r.cases[0] = { ...r.cases[0]!, outcome: "failed", checks: r.cases[0]!.checks.map((k) => (k.type === "uses_aggregation" ? { ...k, status: "failed" as const, detail: "no measure uses count" } : k)) };
    r.summary = { ...r.summary, passed: evalCases.length - 1, failed: 1, passRate: Math.round(((evalCases.length - 1) / evalCases.length) * 10000) / 10000 };
    const md = toMarkdown(r);
    expect(md).toContain(`Pass rate: ${(r.summary.passRate * 100).toFixed(1)}% (${evalCases.length - 1}/${evalCases.length})`);
    expect(md).toContain("## Failures");
    expect(md).toContain("- `crm-total-leads`: uses_aggregation failed: no measure uses count");
  });
});
