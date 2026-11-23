import { describe, expect, it } from "vitest";
import { evalCases, lintCases, type LintAllow } from "../src/index.js";

/** The only findings of the lints that are accepted, each with its reason (eval-case-fairness). The test below fails when one of them silences nothing. */
export const ALLOWLIST: LintAllow[] = [
  { case: "hd-direction-resolution-time", lint: "category-word", reason: "minutes is the unit of resolution_minutes, not a value of sla_unit" },
  { case: "chat-refuse-scoped-add", lint: "category-word", reason: "new means a new chart, not the stage new" },
];

describe("the lints of the cases", () => {
  it("the committed cases have no finding but the allowlist", () => {
    expect(lintCases(evalCases, ALLOWLIST)).toEqual([]);
  });
  it("the allowlist is exactly these two entries, each with a reason", () => {
    expect(ALLOWLIST.map((a) => `${a.case} ${a.lint}`)).toEqual(["hd-direction-resolution-time category-word", "chat-refuse-scoped-add category-word"]);
    for (const a of ALLOWLIST) expect(a.reason.length).toBeGreaterThan(10);
  });
  it("without the allowlist these two findings remain", () => {
    expect(lintCases(evalCases, []).map((f) => f.split(":").slice(0, 2).join(":"))).toEqual(["hd-direction-resolution-time: category-word", "chat-refuse-scoped-add: category-word"]);
  });
});
