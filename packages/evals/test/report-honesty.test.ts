import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ModelError, createScriptedProvider } from "@paneloom/model";
import { evalCases, evaluateCheck, runEvals, toMarkdown } from "../src/index.js";
import type { RawRecord } from "../src/runner.js";
import { passRateLine } from "../src/report.js";

const stored = (id: string) => (JSON.parse(readFileSync(new URL(`../scripted/${id}.json`, import.meta.url), "utf8")) as { responses: string[] }).responses;
const leads = evalCases.filter((c) => c.id === "crm-total-leads");
const down = (code: "provider_http_error" | "provider_unreachable" = "provider_http_error") => new ModelError(code, "down");

describe("provider failures are error runs", () => {
  it("a rate limit is an error, a model code stays failed", async () => {
    const r = await runEvals({ cases: leads, provider: createScriptedProvider({ responses: [down()], onExhausted: "repeat-last" }) });
    expect(r.cases[0]).toMatchObject({ outcome: "error", result: "failed", checks: [], error: { code: "provider_http_error" }, erroredRuns: 1, errorCodes: { provider_http_error: 1 }, issueCodes: {} });
    expect(r.summary).toMatchObject({ failed: 0, errored: 1, erroredRuns: 1 });
    const miss = await runEvals({ cases: leads, provider: createScriptedProvider({ responses: ["nope", "nope"] as never }) });
    expect(miss.cases[0]).toMatchObject({ outcome: "failed" });
    expect(miss.cases[0]!.checks[0]).toMatchObject({ type: "status", status: "failed" });
    expect(miss.cases[0]!.erroredRuns).toBeUndefined();
    expect(miss.summary.erroredRuns).toBeUndefined();
  });

  it("a usable first try then a provider error counts normally; a miss then an error is an error", async () => {
    const good = stored("crm-total-leads")[0]!;
    const ok = await runEvals({ cases: leads, generate: { attempts: 2 }, provider: createScriptedProvider({ responses: [good, down("provider_unreachable")] as never }) });
    expect(ok.cases[0]!.outcome).not.toBe("error");
    const bad = await runEvals({ cases: leads, generate: { attempts: 2 }, provider: createScriptedProvider({ responses: ["{}", down("provider_unreachable")] as never }) });
    expect(bad.cases[0]).toMatchObject({ outcome: "error", error: { code: "provider_unreachable" } });
  });

  it("the case entry is the first failed run, else the first errored run", async () => {
    const good = stored("crm-total-leads")[0]!;
    const r = await runEvals({ cases: leads, repeat: 3, provider: createScriptedProvider({ responses: [good, down(), "bad", "bad"] as never }) });
    expect(r.cases[0]).toMatchObject({ outcome: "failed", runs: 3, passedRuns: 1, erroredRuns: 1, errorCodes: { provider_http_error: 1 } });
    expect(r.cases[0]!.issueCodes).not.toHaveProperty("provider_http_error");
    const only = await runEvals({ cases: leads, repeat: 2, provider: createScriptedProvider({ responses: [good, down()] as never }) });
    expect(only.cases[0]).toMatchObject({ outcome: "error", passedRuns: 1 });
  });

  it("the Pass rate line and the error tables", async () => {
    const r = await runEvals({ cases: leads, provider: createScriptedProvider({ responses: [down()], onExhausted: "repeat-last" }) });
    expect(passRateLine(r.summary)).toBe("Pass rate: 0.0% (0/1, 1 errored)");
    const md = toMarkdown(r);
    expect(md).toContain("- `crm-total-leads`: error provider_http_error: ");
    expect(md).toContain("## Error codes in errored runs\n\n| Code | Count |\n| --- | --- |\n| provider_http_error | 1 |");
    const clean = await runEvals({ cases: leads, provider: createScriptedProvider({ responses: stored("crm-total-leads") as never }) });
    expect(passRateLine(clean.summary)).toBe("Pass rate: 100.0% (1/1)");
    expect(toMarkdown(clean)).not.toContain("Error codes");
  });
});

describe("any_of paths", () => {
  const of = (...alts: { type: string; [k: string]: unknown }[][]) => ({ type: "any_of", of: alts });
  const o = { status: "failed" as const };
  it("names the alternative that held, and the first failed check of each when none does", async () => {
    expect(await evaluateCheck(of([{ type: "status", equals: "ok" }], [{ type: "status", equals: "failed" }]), o, {})).toEqual({ type: "any_of", status: "passed", alternative: 2 });
    const r = await evaluateCheck(of([{ type: "status", equals: "ok" }], [{ type: "status_in", values: ["partial"] }]), o, {});
    expect(r.status).toBe("failed");
    expect(r.alternatives).toEqual([{ type: "status", detail: expect.any(String) }, { type: "status_in", detail: expect.any(String) }]);
    expect(r.detail).toContain("no alternative holds");
  });

  it("counts paths per case over the runs", async () => {
    const good = stored("crm-total-leads")[0]!;
    const c = { ...leads[0]!, checks: [...leads[0]!.checks, of([{ type: "status", equals: "partial" }], [{ type: "status", equals: "ok" }])] };
    const r = await runEvals({ cases: [c], repeat: 2, provider: createScriptedProvider({ responses: [good, good] as never }) });
    expect(r.cases[0]!.anyOf).toEqual([{ check: c.checks.length, held: [0, 2], none: 0 }]);
  });
});

describe("--debug-raw writes every run", () => {
  it("a run that passed at once, and an errored run", async () => {
    const good = stored("crm-total-leads")[0]!;
    const a: RawRecord[] = [];
    await runEvals({ cases: leads, repeat: 2, provider: createScriptedProvider({ responses: [good, good] as never }), onRaw: (r) => a.push(r) });
    expect(a.map((r) => [r.run, r.attempt, r.runOutcome, r.attemptOutcome])).toEqual([[0, 1, "passed", "valid"], [1, 1, "passed", "valid"]]);
    const b: RawRecord[] = [];
    await runEvals({ cases: leads, provider: createScriptedProvider({ responses: [down()], onExhausted: "repeat-last" }), onRaw: (r) => b.push(r) });
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ attempt: 1, runOutcome: "error", attemptOutcome: "provider_error", errorCode: "provider_http_error", text: null });
    expect(b[0]!.promptId).toMatch(/^generate@/);
  });
});

describe("a chat turn that leaves new widgets out", () => {
  it("is a failed run, whatever its checks say", async () => {
    const card = (JSON.parse(readFileSync(new URL("../../catalog/fixtures/v2/crm-overview.json", import.meta.url), "utf8")) as { widgets: object[] }).widgets[0]!;
    const answer = JSON.stringify({ outcome: "changes", text: "Done.", widgets: [card, { ...card, id: "broken", component: "Nope" }] });
    const c = { id: "chat-partial", dataset: "crm" as const, category: "chat" as const, title: "t", prompt: "Add two widgets.", chat: { dashboard: { version: 2 as const, title: "New dashboard", widgets: [] } }, checks: [{ type: "chat_outcome" as const, equals: "changes" as const }] };
    const r = await runEvals({ cases: [c], provider: createScriptedProvider({ responses: [answer, answer] }) });
    expect(r.cases[0]).toMatchObject({ outcome: "failed", passedRuns: 0, checks: [{ status: "passed" }], issueCodes: { widgets_dropped: 1 } });
  });
});
