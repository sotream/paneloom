import { describe, expect, it } from "vitest";
import { evalCases, lintCases, type LintAllow } from "../src/index.js";

/** The only findings of the lints that are accepted, each with its reason (eval-case-fairness). The test below fails when one of them silences nothing. */
export const ALLOWLIST: LintAllow[] = [
  // task 5.2 of eval-case-fairness removes this entry when a prompt change states MAX_JOIN_DEPTH in JOIN_RULES
  { case: "aw-units-by-category-too-deep", lint: "no-failed", reason: "the prompt does not state the depth limit of 3; JOIN_RULES says at most 4 joins" },
  { case: "hd-direction-resolution-time", lint: "category-word", reason: "minutes is the unit of resolution_minutes, not a value of sla_unit" },
  { case: "chat-refuse-scoped-add", lint: "category-word", reason: "new means a new chart, not the stage new" },
];

describe("the lints of the cases", () => {
  it("the committed cases have no finding but the allowlist", () => {
    expect(lintCases(evalCases, ALLOWLIST)).toEqual([]);
  });
  it("the allowlist is exactly these three entries, each with a reason", () => {
    expect(ALLOWLIST.map((a) => `${a.case} ${a.lint}`)).toEqual(["aw-units-by-category-too-deep no-failed", "hd-direction-resolution-time category-word", "chat-refuse-scoped-add category-word"]);
    for (const a of ALLOWLIST) expect(a.reason.length).toBeGreaterThan(10);
  });
  it("without the allowlist these three findings remain", () => {
    expect(lintCases(evalCases, []).map((f) => f.split(":").slice(0, 2).join(":"))).toEqual(["hd-direction-resolution-time: category-word", "chat-refuse-scoped-add: category-word", "aw-units-by-category-too-deep: no-failed"]);
  });
});
