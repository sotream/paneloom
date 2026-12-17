import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { vi } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { compareRecord, compareReports, evalCases, runCli, type CompareOptions, type EvalReport, type RecordOptions } from "../src/index.js";

type Row = [id: string, passed: number, runs: number, category?: string];
const report = (rows: Row[], extra: Partial<EvalReport> = {}): EvalReport => {
  const cases = rows.map(([id, passedRuns, runs, category]) => ({
    id, dataset: "crm" as const, ...(category ? { category: category as never } : {}), outcome: passedRuns === runs ? ("passed" as const) : ("failed" as const),
    result: "ok" as const, attempts: 1, checks: [], runs, passedRuns, issueCodes: (passedRuns === runs ? {} : { "check:filter_on": runs - passedRuns }) as Record<string, number>,
  }));
  const p = cases.reduce((a, c) => a + c.passedRuns, 0);
  const r = cases.reduce((a, c) => a + c.runs, 0);
  return {
    reportVersion: 1, provider: "openai-compatible", model: "model-a", mode: "static", deterministic: false,
    summary: { total: cases.length, passed: cases.filter((c) => c.outcome === "passed").length, failed: 0, errored: 0, skippedChecks: 0, passRate: r === 0 ? 0 : p / r, runs: r, passedRuns: p, byDataset: { crm: { total: 0, passed: 0 }, infra: { total: 0, passed: 0 } } },
    cases, ...extra,
  };
};
const cmp = (before: EvalReport, after: EvalReport, options: CompareOptions = {}) => compareReports(before, after, options);

describe("compareReports", () => {
  it("a case drops: 5 of 5 before, 3 of 5 after, exit 1, marked in the table", () => {
    const r = cmp(report([["a", 5, 5], ["b", 5, 5]]), report([["a", 5, 5], ["b", 3, 5]]));
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/b\s+5\/5\s+3\/5\s+DROP/);
    expect(r.text).not.toMatch(/a\s+5\/5\s+5\/5\s+DROP/);
    expect(r.text).toContain("1 case dropped. Not accepted.");
    expect(r.markdown).toContain("| b |");
    expect(r.markdown).toContain("DROP");
  });
  it("different repeat counts compare exactly: 4 of 5 against 8 of 10 is no drop, 4 of 5 against 7 of 10 is", () => {
    expect(cmp(report([["a", 4, 5]]), report([["a", 8, 10]])).code).toBe(0);
    expect(cmp(report([["a", 4, 5]]), report([["a", 7, 10]])).code).toBe(1);
    expect(cmp(report([["a", 2, 3]]), report([["a", 33, 100]])).code).toBe(1);
  });
  it("a removed case counts as a drop", () => {
    const r = cmp(report([["a", 5, 5], ["b", 5, 5]]), report([["a", 5, 5]]));
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/b\s+5\/5\s+missing\s+DROP/);
  });
  it("a case only in after is listed as new and is not a drop", () => {
    const r = cmp(report([["a", 5, 5]]), report([["a", 5, 5], ["n1", 0, 5], ["n2", 1, 5]]));
    expect(r.code).toBe(0);
    expect(r.text).toContain("new in after: 2 cases (not counted as a drop)");
  });
  it("no drop is exit 0; with --require-gain only if the overall rate is higher", () => {
    const before = report([["a", 4, 5], ["b", 3, 5]]);
    expect(cmp(before, report([["a", 4, 5], ["b", 3, 5]])).code).toBe(0);
    expect(cmp(before, report([["a", 4, 5], ["b", 3, 5]]), { requireGain: true }).code).toBe(1);
    expect(cmp(before, report([["a", 5, 5], ["b", 3, 5]]), { requireGain: true }).code).toBe(0);
  });
  it("the gain is measured on the cases both reports have: a new case that passes is no gain, and the verdict says so", () => {
    const r = cmp(report([["a", 3, 5]]), report([["a", 3, 5], ["n", 5, 5]]), { requireGain: true });
    expect(r.text).toContain("No gain on the common cases (60.0% to 60.0%)");
    expect(r.text).not.toContain("the overall pass rate did not rise"); // the new case is judged by its own rule
  });
  describe("--require-gain with new cases (the owner's rule, 2026-11-16)", () => {
    const before = report([["a", 4, 5], ["b", 5, 5]]);
    it("no gain on the common cases, no drop, and every new case at least 4 of 5: accepted", () => {
      const r = cmp(before, report([["a", 4, 5], ["b", 5, 5], ["n1", 5, 5], ["n2", 4, 5]]), { requireGain: true });
      expect(r.code).toBe(0);
      expect(r.text).toContain("accepted as a change with new cases");
      expect(r.text).toContain("n2 4/5");
    });
    it("a new case at 3 of 5: exit 1, and the case is named", () => {
      const r = cmp(before, report([["a", 4, 5], ["b", 5, 5], ["n1", 5, 5], ["n2", 3, 5]]), { requireGain: true });
      expect(r.code).toBe(1);
      expect(r.text).toContain("a new case passes fewer than 4 of 5 runs: n2 3/5");
    });
    it("no new cases and no gain: exit 1, as before", () => {
      const r = cmp(before, report([["a", 4, 5], ["b", 5, 5]]), { requireGain: true });
      expect(r.code).toBe(1);
      expect(r.text).toContain("did not rise");
    });
    it("a drop still blocks, new cases or not", () => {
      const r = cmp(before, report([["a", 4, 5], ["b", 3, 5], ["n1", 5, 5]]), { requireGain: true });
      expect(r.code).toBe(1);
      expect(r.text).toContain("1 case dropped. Not accepted.");
    });
    it("a gain with a weak new case is accepted as before (the new-case rule is the way out of the gain, not an extra gate)", () => {
      expect(cmp(report([["a", 3, 5]]), report([["a", 5, 5], ["n", 2, 5]]), { requireGain: true }).code).toBe(0);
    });
    it("without --require-gain nothing changes", () => {
      expect(cmp(before, report([["a", 4, 5], ["b", 5, 5], ["n", 1, 5]])).code).toBe(0);
    });
    it("compared exactly across repeats: 8 of 10 passes, 7 of 10 does not", () => {
      expect(cmp(before, report([["a", 4, 5], ["b", 5, 5], ["n", 8, 10]]), { requireGain: true }).code).toBe(0);
      expect(cmp(before, report([["a", 4, 5], ["b", 5, 5], ["n", 7, 10]]), { requireGain: true }).code).toBe(1);
    });
  });
  it("not enough repeats is exit 2 and says why", () => {
    const r = cmp(report([["a", 1, 1]]), report([["a", 5, 5]]), { minRepeat: 5 });
    expect(r.code).toBe(2);
    expect(r.text).toContain("--min-repeat 5");
    expect(cmp(report([["a", 5, 5]]), report([["a", 1, 1]]), { minRepeat: 5 }).code).toBe(2);
    expect(cmp(report([["a", 5, 5]]), report([["a", 5, 5]]), { minRepeat: 5 }).code).toBe(0);
  });
  it("reports that differ in mode or in deterministic cannot be compared", () => {
    expect(cmp(report([["a", 1, 1]]), report([["a", 1, 1]], { mode: "execute" })).code).toBe(2);
    expect(cmp(report([["a", 1, 1]]), report([["a", 1, 1]], { deterministic: true })).code).toBe(2);
  });
  it("an old report: 13 cases and none of the new fields, the rest is new", () => {
    const old = report(Array.from({ length: 13 }, (_, i) => [`c${i}`, 3, 5] as Row));
    delete (old as Partial<EvalReport>).repeat;
    const after = report([...Array.from({ length: 13 }, (_, i) => [`c${i}`, 3, 5, "kpi"] as Row), ...Array.from({ length: 37 }, (_, i) => [`n${i}`, 2, 5, "trend"] as Row)]);
    const r = cmp(old, after);
    expect(r.code).toBe(0);
    expect(r.text).toContain("new in after: 37 cases (not counted as a drop)");
    expect(r.text).toContain("kpi");
  });
  it("prints the overall rate of both reports on the common cases", () => {
    const r = cmp(report([["a", 4, 5], ["b", 4, 5]]), report([["a", 5, 5], ["b", 4, 5]]));
    expect(r.text).toMatch(/Overall\s+80\.0%\s+90\.0%/);
  });

  describe("the current code", () => {
    const current = { promptVersions: ["generate@5", "repair@5"], caseIds: ["a", "b"] };
    const base = report([["a", 5, 5], ["b", 5, 5]]);
    it("a report of an older prompt is exit 2", () => {
      const r = cmp(base, report([["a", 5, 5], ["b", 5, 5]], { promptVersions: ["generate@1"] }), { current });
      expect(r.code).toBe(2);
      expect(r.text).toContain("generate@1");
    });
    it("a report without prompt versions, or without a case id of the checkout, is exit 2", () => {
      expect(cmp(base, report([["a", 5, 5], ["b", 5, 5]]), { current }).code).toBe(2);
      expect(cmp(base, report([["a", 5, 5]], { promptVersions: ["generate@5"] }), { current }).code).toBe(2);
    });
    it("a report of the current prompt and every case is accepted", () => {
      expect(cmp(base, report([["a", 5, 5], ["b", 5, 5]], { promptVersions: ["generate@5", "repair@5"] }), { current }).code).toBe(0);
      expect(cmp(base, report([["a", 5, 5], ["b", 5, 5]], { promptVersions: ["generate@5"] }), { current }).code).toBe(0);
    });
  });

  describe("one re-run of the dropped cases", () => {
    const before = report([["a", 5, 5], ["b", 5, 5], ["c", 5, 5]]);
    const after = report([["a", 5, 5], ["b", 3, 5], ["c", 3, 5]]);
    it("a dropped case that holds in the re-run is accepted, the table says so", () => {
      const r = cmp(before, after, { rerun: report([["b", 5, 5], ["c", 5, 5]]) });
      expect(r.code).toBe(0);
      expect(r.text).toMatch(/b\s+5\/5\s+3\/5\s+re-run 5\/5/);
      expect(r.text).toContain("2 cases dropped and held in the one re-run.");
    });
    it("a drop in the re-run blocks", () => {
      const r = cmp(before, after, { rerun: report([["b", 3, 5], ["c", 5, 5]]) });
      expect(r.code).toBe(1);
      expect(r.text).toMatch(/b\s+5\/5\s+3\/5\s+DROP, re-run 3\/5/);
    });
    it("a dropped case missing in the re-run still blocks", () => {
      expect(cmp(before, after, { rerun: report([["b", 5, 5]]) }).code).toBe(1);
    });
    it("a re-run that holds a case that did not drop, or more runs than allowed to differ, is exit 2", () => {
      expect(cmp(before, after, { rerun: report([["a", 5, 5], ["b", 5, 5], ["c", 5, 5]]) }).code).toBe(2);
      expect(cmp(before, after, { rerun: report([["b", 5, 5], ["c", 5, 5]], { mode: "execute" }), minRepeat: 1 }).code).toBe(2);
      expect(cmp(before, after, { rerun: report([["b", 1, 1], ["c", 1, 1]]), minRepeat: 5 }).code).toBe(2);
    });
    it("a removed case cannot be saved by a re-run", () => {
      expect(cmp(report([["a", 5, 5], ["x", 5, 5]]), report([["a", 5, 5]]), { rerun: report([["x", 5, 5]]) }).code).toBe(2);
    });
    it("the re-run does not change the overall rate used for the gain", () => {
      const r = cmp(before, after, { rerun: report([["b", 5, 5], ["c", 5, 5]]), requireGain: true });
      expect(r.code).toBe(1);
    });
  });

  describe("across models", () => {
    const a = report([["x", 4, 5, "kpi"], ["y", 1, 5, "trend"]], { model: "model-a" });
    const b = report([["x", 2, 5, "kpi"], ["y", 3, 5, "trend"]], { model: "model-b" });
    it("lists both pass counts per case, the categories and the failing codes, exit 0 with no verdict", () => {
      const r = cmp(a, b, { acrossModels: true });
      expect(r.code).toBe(0);
      expect(r.text).toMatch(/model-a/);
      expect(r.text).toMatch(/model-b/);
      expect(r.text).toMatch(/x\s+kpi\s+4\/5\s+2\/5/);
      expect(r.text).toMatch(/kpi\s+80\.0%\s+40\.0%/);
      expect(r.text).toContain("check:filter_on");
      expect(r.text).not.toContain("DROP");
    });
    it("the same model twice, other case ids, or a different mode is exit 2", () => {
      expect(cmp(a, report([["x", 4, 5], ["y", 1, 5]], { model: "model-a" }), { acrossModels: true }).code).toBe(2);
      expect(cmp(a, report([["x", 4, 5], ["z", 1, 5]], { model: "model-b" }), { acrossModels: true }).code).toBe(2);
      expect(cmp(a, { ...b, mode: "execute" }, { acrossModels: true }).code).toBe(2);
    });
  });
});

describe("tolerated drops", () => {
  const one = (b: Row, a: Row, options: CompareOptions = {}) => cmp(report([["ok", 5, 5], b]), report([["ok", 5, 5], a]), options);
  it("one run lost at the same repeat is tolerated: 5/5 to 4/5 and 3/5 to 2/5", () => {
    for (const [b, a] of [[5, 4], [3, 2]] as const) {
      const r = one(["x", b, 5], ["x", a, 5]);
      expect(r.code, `${b} to ${a}`).toBe(0);
      expect(r.text).toMatch(new RegExp(`x\\s+${b}/5\\s+${a}/5\\s+tolerated \\(one run\\)`));
      expect(r.text).toContain("Tolerated drops:");
      expect(r.text).toContain(`x: ${b}/5 to ${a}/5 (one run)`);
      expect(r.text).toContain("No case dropped beyond the tolerance. Accepted.");
      expect(r.markdown).toContain("**Tolerated drops**");
      expect(r.markdown).toContain(`- x: ${b}/5 to ${a}/5 (one run)`);
    }
  });
  it("a case that was at most 1 of 5 is tolerated: 1/5 to 0/5, and 2/10 to 0/10", () => {
    expect(one(["x", 1, 5], ["x", 0, 5]).code).toBe(0);
    expect(one(["x", 1, 5], ["x", 0, 5]).text).toContain("(one run)");
    const r = one(["x", 2, 10], ["x", 0, 10]);
    expect(r.code).toBe(0);
    expect(r.text).toContain("x: 2/10 to 0/10 (was at most 1 of 5)");
  });
  it("any other drop blocks: 5/5 to 3/5, 2/5 to 0/5, 4/5 to 7/10 (not the same repeat)", () => {
    expect(one(["x", 5, 5], ["x", 3, 5]).code).toBe(1);
    expect(one(["x", 2, 5], ["x", 0, 5]).code).toBe(1);
    expect(one(["x", 4, 5], ["x", 7, 10]).code).toBe(1);
  });
  it("a missing case is never tolerated, whatever its old count", () => {
    expect(cmp(report([["ok", 5, 5], ["x", 1, 5]]), report([["ok", 5, 5]])).code).toBe(1);
  });
  it("a blocking drop and a tolerated one: the blocking one decides, both are shown", () => {
    const r = cmp(report([["x", 5, 5], ["y", 5, 5]]), report([["x", 3, 5], ["y", 4, 5]]));
    expect(r.code).toBe(1);
    expect(r.text).toContain("1 case dropped. Not accepted.");
    expect(r.text).toContain("y: 5/5 to 4/5 (one run)");
  });
  it("--require-gain still applies, and the tolerated drops are printed", () => {
    const r = cmp(report([["x", 5, 5]]), report([["x", 4, 5]]), { requireGain: true });
    expect(r.code).toBe(1);
    expect(r.text).toContain("did not rise");
    expect(r.text).toContain("x: 5/5 to 4/5 (one run)");
    expect(cmp(report([["x", 5, 5], ["y", 1, 5]]), report([["x", 4, 5], ["y", 5, 5]]), { requireGain: true }).code).toBe(0);
  });
  it("the re-run uses the same rule: 3/5 to 1/5 with 2/5 is tolerated, with 1/5 it blocks", () => {
    const before = report([["x", 3, 5], ["y", 5, 5]]);
    const after = report([["x", 1, 5], ["y", 5, 5]]);
    const ok = cmp(before, after, { rerun: report([["x", 2, 5]]) });
    expect(ok.code).toBe(0);
    expect(ok.text).toMatch(/x\s+3\/5\s+1\/5\s+tolerated \(one run\), re-run 2\/5/);
    expect(ok.text).toContain("x: 3/5 to 2/5 (one run)");
    expect(cmp(before, after, { rerun: report([["x", 1, 5]]) }).code).toBe(1);
  });
  it("a tolerated case in the re-run is exit 2", () => {
    const r = cmp(report([["x", 5, 5], ["y", 5, 5]]), report([["x", 4, 5], ["y", 3, 5]]), { rerun: report([["x", 5, 5], ["y", 5, 5]]) });
    expect(r.code).toBe(2);
    expect(r.text).toContain("x");
  });
  it("a comparison with no drop prints no Tolerated drops block", () => {
    const r = cmp(report([["x", 4, 5]]), report([["x", 5, 5]]));
    expect(r.text).not.toContain("Tolerated");
    expect(r.markdown).not.toContain("Tolerated");
    expect(r.text).toContain("No case dropped. Accepted.");
  });
});

describe("compareRecord (split reports)", () => {
  const m = (model: string, rows: Row[], extra: Partial<EvalReport> = {}) => report(rows, { model, ...extra });
  const rec = (before: EvalReport[], after: EvalReport[], rerun: EvalReport[] = [], options: RecordOptions = {}) => compareRecord(before, after, rerun, options);
  const pv = { promptVersions: ["generate@5"] };

  it("two models, three tiers each: the cases are the union per model, one table per model", () => {
    const before = [m("h", [["s1", 5, 5]]), m("h", [["n1", 5, 5]]), m("h", [["aw1", 5, 5]]), m("s", [["s1", 5, 5]]), m("s", [["n1", 5, 5]])];
    const r = rec(before, before.map((x) => ({ ...x })));
    expect(r.code).toBe(0);
    expect(r.text).toMatch(/^h$/m);
    expect(r.text).toMatch(/^s$/m);
    expect(r.text).toContain("aw1");
    expect(r.markdown).toContain("## h");
    expect(r.markdown).toContain("## s");
    expect(r.text).toContain("Overall on the common cases of all models");
  });
  it("--current: the union of three after reports of one model holds the ids; offlineOnly ids are never required", () => {
    const current = { promptVersions: ["generate@5", "select@3"], caseIds: ["a", "b", "c"] };
    const base = [m("h", [["a", 5, 5], ["b", 5, 5], ["c", 5, 5]])];
    const after = [m("h", [["a", 5, 5]], pv), m("h", [["b", 5, 5]], { promptVersions: ["select@3"] }), m("h", [["c", 5, 5]], { promptVersions: ["select@3"] })];
    expect(rec(base, after, [], { current }).code).toBe(0);
  });
  it("--current: a missing tier is exit 2 naming the model and the first missing id", () => {
    const r = rec([m("h", [["a", 5, 5], ["b", 5, 5]])], [m("h", [["a", 5, 5]], pv)], [], { current: { promptVersions: ["generate@5"], caseIds: ["a", "b"] } });
    expect(r.code).toBe(2);
    expect(r.text).toContain("h");
    expect(r.text).toContain("such as b");
  });
  it("--current: an unknown prompt version in one of several reports is exit 2 and names the directory", () => {
    const r = rec([m("h", [["a", 5, 5]])], [m("h", [["a", 5, 5]], pv), m("h", [["z", 5, 5]], { promptVersions: ["generate@1"] })], [], {
      current: { promptVersions: ["generate@5"], caseIds: ["a"] }, names: { after: ["docs/eval-runs/x/full-h-s", "docs/eval-runs/x/full-h-n"] },
    });
    expect(r.code).toBe(2);
    expect(r.text).toContain("docs/eval-runs/x/full-h-n");
  });
  it("--current: a model with no generate@ id of the code in any report is exit 2", () => {
    const r = rec([m("h", [["a", 5, 5]])], [m("h", [["a", 5, 5]], { promptVersions: ["select@3"] })], [], { current: { promptVersions: ["generate@5", "select@3"], caseIds: ["a"] } });
    expect(r.code).toBe(2);
  });
  it("a model only in after, and only in before, is exit 2", () => {
    expect(rec([m("h", [["a", 5, 5]])], [m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])]).code).toBe(2);
    expect(rec([m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])], [m("h", [["a", 5, 5]])]).code).toBe(2);
  });
  it("a case id twice in one side of one model is exit 2; the same id on two models is fine", () => {
    expect(rec([m("h", [["a", 5, 5]])], [m("h", [["a", 5, 5]]), m("h", [["a", 5, 5]])]).code).toBe(2);
    expect(rec([m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])], [m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])]).code).toBe(0);
  });
  it("mode differing for one case is exit 2; static on one tier and execute on another is fine", () => {
    expect(rec([m("h", [["a", 5, 5]])], [m("h", [["a", 5, 5]], { mode: "execute" })]).code).toBe(2);
    expect(rec([m("h", [["a", 5, 5]]), m("h", [["b", 5, 5]], { mode: "execute" })], [m("h", [["a", 5, 5]]), m("h", [["b", 5, 5]], { mode: "execute" })]).code).toBe(0);
  });
  it("a case lost with its tier is a drop; a tolerated drop and a new case work across split reports", () => {
    const before = [m("h", [["a", 5, 5]]), m("h", [["b", 5, 5]])];
    const lost = rec(before, [m("h", [["a", 5, 5]])]);
    expect(lost.code).toBe(1);
    expect(lost.text).toMatch(/b\s+5\/5\s+missing\s+DROP/);
    const ok = rec(before, [m("h", [["a", 4, 5]]), m("h", [["b", 5, 5], ["n", 0, 5]])]);
    expect(ok.code).toBe(0);
    expect(ok.text).toContain("a: 5/5 to 4/5 (one run)");
    expect(ok.text).toContain("new in after: 1 case");
  });
  it("a drop on one model blocks while the other is clean", () => {
    const r = rec([m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])], [m("h", [["a", 5, 5]]), m("s", [["a", 3, 5]])]);
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/a\s+5\/5\s+3\/5\s+DROP/);
    expect(r.text).toContain("1 case dropped. Not accepted.");
  });
  it("a re-run per model: the case that held is no drop, a stray case or a model without after is exit 2", () => {
    const before = [m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])];
    const after = [m("h", [["a", 5, 5]]), m("s", [["a", 3, 5]])];
    expect(rec(before, after, [m("s", [["a", 5, 5]])]).code).toBe(0);
    expect(rec(before, after, [m("s", [["a", 2, 5]])]).code).toBe(1);
    expect(rec(before, after, [m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])]).code).toBe(2);
    expect(rec(before, after, [m("x", [["a", 5, 5]])]).code).toBe(2);
  });
  it("--require-gain is judged over all models together: Haiku at 100 % and Sonnet gaining passes; no gain anywhere fails", () => {
    const before = [m("h", [["a", 5, 5]]), m("s", [["a", 3, 5]])];
    expect(rec(before, [m("h", [["a", 5, 5]]), m("s", [["a", 5, 5]])], [], { requireGain: true }).code).toBe(0);
    expect(rec(before, before, [], { requireGain: true }).code).toBe(1);
  });
  it("--require-gain with new cases: every new case must pass 4 of 5 on every model that ran it", () => {
    const before = [m("h", [["a", 5, 5]]), m("s", [["a", 3, 5]])];
    const mk = (sn: number) => [m("h", [["a", 5, 5], ["n", 5, 5]]), m("s", [["a", 3, 5], ["n", sn, 5]])];
    expect(rec(before, mk(4), [], { requireGain: true }).code).toBe(0);
    const weak = rec(before, mk(2), [], { requireGain: true });
    expect(weak.code).toBe(1);
    expect(weak.text).toContain("s n 2/5");
  });
  it("--min-repeat in one report only is exit 2 and names it", () => {
    const r = rec([m("h", [["a", 5, 5]])], [m("h", [["a", 5, 5]]), m("h", [["b", 1, 1]])], [], { minRepeat: 5, names: { after: ["d1", "d2"] } });
    expect(r.code).toBe(2);
    expect(r.text).toContain("d2");
  });
  it("one report per side is the same as compareReports", () => {
    const b = report([["a", 5, 5], ["b", 5, 5]]);
    const a = report([["a", 5, 5], ["b", 3, 5]]);
    expect(rec([b], [a]).code).toBe(compareReports(b, a).code);
    expect(rec([b], [a]).text).toBe(compareReports(b, a).text);
  });
});

describe("paneloom-eval compare", () => {
  const dir = () => mkdtempSync(join(tmpdir(), "pa-compare-"));
  const put = (r: EvalReport) => {
    const d = dir();
    writeFileSync(join(d, "report.json"), JSON.stringify(r));
    return d;
  };
  const cli = async (args: string[]) => {
    let out = "";
    let err = "";
    const code = await runCli(args, {}, { out: (t) => (out += t), err: (t) => (err += t) });
    return { code, out, err };
  };
  const rows = (n: number, p: number): Row[] => [["crm-total-leads", p, n], ["crm-won-amount", p, n]];

  it("prints the table and exits 0 or 1", async () => {
    const ok = await cli(["compare", put(report(rows(5, 4))), put(report(rows(5, 4)))]);
    expect(ok.code).toBe(0);
    expect(ok.out).toContain("crm-total-leads");
    const drop = await cli(["compare", put(report(rows(5, 5))), put(report(rows(5, 3)))]);
    expect(drop.code).toBe(1);
    expect(drop.out).toContain("DROP");
  });
  it("tolerated drops exit 0 and --out writes them in compare.md", async () => {
    const out = dir();
    const r = await cli(["compare", put(report(rows(5, 5))), put(report(rows(5, 4))), "--out", out]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Tolerated drops:");
    expect(readFileSync(join(out, "compare.md"), "utf8")).toContain("**Tolerated drops**");
  });
  it("--out writes compare.md", async () => {
    const out = dir();
    mkdirSync(out, { recursive: true });
    const r = await cli(["compare", put(report(rows(5, 4))), put(report(rows(5, 4))), "--out", out]);
    expect(r.code).toBe(0);
    expect(readFileSync(join(out, "compare.md"), "utf8")).toContain("| Case |");
  });
  it("--min-repeat, --require-gain and --across-models", async () => {
    expect((await cli(["compare", put(report(rows(1, 1))), put(report(rows(1, 1))), "--min-repeat", "5"])).code).toBe(2);
    expect((await cli(["compare", put(report(rows(5, 4))), put(report(rows(5, 4))), "--require-gain"])).code).toBe(1);
    expect((await cli(["compare", put(report(rows(5, 4), { model: "m1" })), put(report(rows(5, 2), { model: "m2" })), "--across-models"])).code).toBe(0);
  });
  it("--rerun takes a directory", async () => {
    const before = put(report([["a", 5, 5], ["b", 5, 5]]));
    const after = put(report([["a", 5, 5], ["b", 3, 5]]));
    expect((await cli(["compare", before, after])).code).toBe(1);
    expect((await cli(["compare", before, after, "--rerun", put(report([["b", 5, 5]]))])).code).toBe(0);
    expect((await cli(["compare", before, after, "--rerun", put(report([["b", 2, 5]]))])).code).toBe(1);
  });
  it("--current checks the prompt versions and the case ids of the checkout", async () => {
    const all = evalCases.map((c): Row => [c.id, 5, 5]);
    const before = put(report(all));
    const good = put(report(all, { promptVersions: ["generate@171"] }));
    expect((await cli(["compare", before, good, "--current"])).code).toBe(0);
    expect((await cli(["compare", before, put(report(all, { promptVersions: ["generate@1"] })), "--current"])).code).toBe(2);
    expect((await cli(["compare", before, put(report(all.slice(1), { promptVersions: ["generate@171"] })), "--current"])).code).toBe(2);
    // a real run uses several families and the selection prompt: every id the code builds counts (prompt-rules-mixed-value-and-entities)
    expect((await cli(["compare", before, put(report(all, { promptVersions: ["chat@179", "chat@180", "generate@175", "generate@177", "generate@178", "select@3"] })), "--current"])).code).toBe(0);
    expect((await cli(["compare", before, put(report(all, { promptVersions: ["generate@175", "generate@6"] })), "--current"])).code).toBe(2);
    expect((await cli(["compare", before, put(report(all, { promptVersions: ["chat@179"] })), "--current"])).code).toBe(2);
  });
  it("usage errors and unreadable reports are exit 2 and name the usage", async () => {
    for (const args of [["compare"], ["compare", "x"], ["compare", "a", "b", "--nope"], ["compare", "a", "b", "--min-repeat", "0"], ["compare", "a", "b", "--min-repeat"], ["compare", "a", "b", "--across-models", "--require-gain"]]) {
      const r = await cli(args);
      expect(r.code, args.join(" ")).toBe(2);
      expect(r.err).toContain("usage: paneloom-eval");
    }
    const missing = await cli(["compare", join(tmpdir(), "pa-no-such-dir"), put(report(rows(1, 1)))]);
    expect(missing.code).toBe(2);
    const bad = dir();
    writeFileSync(join(bad, "report.json"), "{not json");
    expect((await cli(["compare", bad, put(report(rows(1, 1)))])).code).toBe(2);
    const wrong = dir();
    writeFileSync(join(wrong, "report.json"), JSON.stringify({ reportVersion: 2, cases: [] }));
    expect((await cli(["compare", wrong, put(report(rows(1, 1)))])).code).toBe(2);
  });
  describe("a record of split reports", () => {
    afterEach(() => vi.restoreAllMocks());
    /** A repository root in a temp directory (the record paths are from the root); returns a writer of report directories. */
    const repo = () => {
      const root = dir();
      vi.spyOn(process, "cwd").mockReturnValue(root);
      const put2 = (rel: string, r: EvalReport) => {
        mkdirSync(join(root, rel), { recursive: true });
        writeFileSync(join(root, rel, "report.json"), JSON.stringify(r));
      };
      const rec = (slug: string, body: unknown) => {
        mkdirSync(join(root, "docs/eval-runs", slug), { recursive: true });
        writeFileSync(join(root, "docs/eval-runs", slug, "record.json"), typeof body === "string" ? body : JSON.stringify(body));
      };
      return { root, put2, rec };
    };
    const r2 = (model: string, id: string, passed: number) => report([[id, passed, 5]], { model });

    it("--record reads before and after from record.json: two tables, --out writes a section per model", async () => {
      const { root, put2, rec } = repo();
      for (const [d, p] of [["old", 5], ["new", 5]] as const) {
        put2(`docs/eval-runs/${d}/h-s`, r2("h", "x", p));
        put2(`docs/eval-runs/${d}/s-n`, r2("s", "y", p));
      }
      rec("new", { before: ["docs/eval-runs/old/h-s", "docs/eval-runs/old/s-n"], after: ["docs/eval-runs/new/h-s", "docs/eval-runs/new/s-n"] });
      const out = join(root, "o");
      const r = await cli(["compare", "--record", "docs/eval-runs/new", "--min-repeat", "5", "--out", out]);
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/^h$/m);
      expect(r.out).toMatch(/^s$/m);
      const md = readFileSync(join(out, "compare.md"), "utf8");
      expect(md).toContain("## h");
      expect(md).toContain("## s");
    });
    it("a drop on one model is exit 1; --rerun works with the record's rerun key", async () => {
      const { put2, rec } = repo();
      put2("docs/eval-runs/old/h", r2("h", "x", 5));
      put2("docs/eval-runs/new/h", r2("h", "x", 3));
      rec("new", { before: ["docs/eval-runs/old/h"], after: ["docs/eval-runs/new/h"] });
      expect((await cli(["compare", "--record", "docs/eval-runs/new"])).code).toBe(1);
      put2("docs/eval-runs/new/again", r2("h", "x", 5));
      rec("new", { before: ["docs/eval-runs/old/h"], after: ["docs/eval-runs/new/h"], rerun: ["docs/eval-runs/new/again"] });
      expect((await cli(["compare", "--record", "docs/eval-runs/new"])).code).toBe(0);
    });
    it("the older layout is a record of one pair", async () => {
      const { put2 } = repo();
      put2("docs/eval-runs/old/before", r2("h", "x", 5));
      put2("docs/eval-runs/old/after", r2("h", "x", 5));
      expect((await cli(["compare", "--record", "docs/eval-runs/old"])).code).toBe(0);
    });
    it("a bad record.json is exit 2 and says why", async () => {
      const { put2, rec } = repo();
      put2("docs/eval-runs/old/h", r2("h", "x", 5));
      const ok = ["docs/eval-runs/old/h"];
      const bad: [unknown, RegExp][] = [
        ["{not json", /not valid JSON/],
        [{ before: ok, after: ok, extra: 1 }, /unknown key: extra/],
        [{ before: ok, after: [] }, /after must be a non-empty/],
        [{ before: ok }, /after must be a non-empty/],
        [{ before: ok, after: ["docs/eval-runs/old/../x"] }, /without "\.\."/],
        [{ before: ok, after: ["other/dir"] }, /under docs\/eval-runs/],
        [{ before: ok, after: ok, rerun: [3] }, /rerun must be an array/],
        [[], /must be an object/],
      ];
      for (const [body, re] of bad) {
        rec("new", body);
        const r = await cli(["compare", "--record", "docs/eval-runs/new"]);
        expect(r.code, JSON.stringify(body)).toBe(2);
        expect(r.err).toMatch(re);
      }
      expect((await cli(["compare", "--record", "docs/eval-runs/nothing"])).code).toBe(2);
    });
    it("--before and --after by hand, repeatable", async () => {
      const a = put(r2("h", "x", 5));
      const b = put(r2("h", "y", 5));
      const r = await cli(["compare", "--before", a, "--before", b, "--after", a, "--after", b]);
      expect(r.code).toBe(0);
      expect(r.out).toContain("y");
    });
    it("mixed forms are exit 2", async () => {
      const a = put(r2("h", "x", 5));
      for (const args of [["compare", a, a, "--record", "docs/eval-runs/x"], ["compare", a, a, "--before", a], ["compare", "--record", "docs/eval-runs/x", "--after", a], ["compare", "--record", "docs/eval-runs/x", "--rerun", a], ["compare", "--before", a], ["compare", a, a, "--across-models", "--after", a], ["compare", "--across-models", "--before", a, "--after", a]]) {
        const r = await cli(args);
        expect(r.code, args.join(" ")).toBe(2);
        expect(r.err).toContain("usage: paneloom-eval");
      }
    });
    it("--current across split reports: offlineOnly cases are not required", async () => {
      const ids = evalCases.filter((c) => !c.offlineOnly).map((c): Row => [c.id, 5, 5]);
      const half = Math.floor(ids.length / 2);
      const pv = { promptVersions: ["generate@171"] };
      const before = put(report(ids));
      const x = put(report(ids.slice(0, half), pv));
      const y = put(report(ids.slice(half), pv));
      expect((await cli(["compare", "--before", before, "--after", x, "--after", y, "--current"])).code).toBe(0);
      expect((await cli(["compare", "--before", before, "--after", x, "--current"])).code).toBe(2);
    });
  });
  it("the usage text of run lists compare", async () => {
    const r = await cli(["bogus"]);
    expect(r.err).toContain("paneloom-eval compare <before-dir> <after-dir>");
    expect(r.err).toContain("paneloom-eval run");
  });
});
