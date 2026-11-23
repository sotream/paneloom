// Black-box tests of the offline guards of eval-case-fairness (eval-harness spec: "Result rows in any column order", "A cited rule for every question",
// "Lints of the cases", "Guard functions"), through evaluateCheck, lintCases and checkRules, on in-memory copies of the committed cases.
// Assumptions (spec names only the function names): LintAllow is { case, lint, reason }; a finding or failure is a one-line string naming the case.
import { describe, expect, it } from "vitest";
import { evalCases, evaluateCheck, checkRules, lintCases, type EvalCase, type EvalOutcome, type LintAllow } from "../src/index.js";
import { EXAMPLE_DASHBOARD } from "./helpers.js";

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const byId = (id: string): EvalCase => structuredClone(evalCases.find((c) => c.id === id)!);
const mut = (id: string, f: (c: Obj) => void, newId = id): EvalCase => { const c = byId(id) as unknown as Obj; c.id = newId; f(c); return c as EvalCase; };
const oneLine = (xs: string[]) => { expect(xs.every((x) => !x.includes("\n"))).toBe(true); return xs; };

// The three entries that the spec's scenario "The allowlist" names.
const ALLOW: LintAllow[] = [
  { case: "aw-units-by-category-too-deep", lint: "no-failed", reason: "the prompt does not state the depth limit of 3; JOIN_RULES says at most 4 joins" },
  { case: "hd-direction-resolution-time", lint: "category-word", reason: "minutes is the unit of resolution_minutes, not a value of sla_unit" },
  { case: "chat-refuse-scoped-add", lint: "category-word", reason: "new means a new chart, not the stage new" },
];

describe("anyColumnOrder (evaluateCheck)", () => {
  const ok: EvalOutcome = { status: "ok", dashboard: EXAMPLE_DASHBOARD, widgets: EXAMPLE_DASHBOARD.widgets.map(() => ({ status: "ok" as const })) };
  const run = async (rows: unknown[][], extra: Obj, values: unknown[][] = [["business", "Toys", 3757.5]]) => {
    const ctx = { execute: async () => ({ columns: rows[0]!.map((_, i) => ({ alias: `c${i}` })), rows: rows.map((r) => Object.fromEntries(r.map((v, i) => [`c${i}`, v]))) }) };
    return (await evaluateCheck({ type: "result_values", component: "DataTable", values, ...extra } as never, ok, ctx)).status;
  };
  it("with the flag: swapped dimensions pass, a number outside tolerance fails", async () => {
    expect(await run([["Toys", "business", 3757.5]], { anyColumnOrder: true })).toBe("passed");
    expect(await run([["Toys", "business", 3757]], { anyColumnOrder: true })).toBe("failed");
  });
  it("without the flag, or with false: both swaps fail", async () => {
    for (const extra of [{}, { anyColumnOrder: false }]) {
      expect(await run([["Toys", "business", 3757.5]], extra)).toBe("failed");
      expect(await run([["Toys", "business", 3757]], extra)).toBe("failed");
    }
  });
  it("the same order passes with and without the flag", async () => {
    expect(await run([["business", "Toys", 3757.5]], {})).toBe("passed");
    expect(await run([["business", "Toys", 3757.5]], { anyColumnOrder: true })).toBe("passed");
  });
  it("the cells are a multiset: a repeated cell must be repeated", async () => {
    expect(await run([["a", "b", "b"]], { anyColumnOrder: true }, [["b", "a", "b"]])).toBe("passed");
    expect(await run([["a", "a", "b"]], { anyColumnOrder: true }, [["b", "a", "b"]])).toBe("failed");
  });
  it("the rows stay a multiset: a missing or extra row fails", async () => {
    expect(await run([["b", "a", 1], ["d", "c", 2]], { anyColumnOrder: true }, [["a", "b", 1], ["c", "d", 2]])).toBe("passed");
    expect(await run([["b", "a", 1]], { anyColumnOrder: true }, [["a", "b", 1], ["c", "d", 2]])).toBe("failed");
    expect(await run([["b", "a", 1], ["d", "c", 2], ["d", "c", 2]], { anyColumnOrder: true }, [["a", "b", 1], ["c", "d", 2]])).toBe("failed");
  });
});

describe("checkRules", () => {
  it("returns nothing on the committed cases", () => { expect(checkRules(evalCases)).toEqual([]); });
  it("a missing rule fails, naming the case", () => {
    const f = oneLine(checkRules([mut("crm-ambiguous", (c) => { delete c.rule; })]));
    expect(f).toHaveLength(1); expect(f[0]).toContain("crm-ambiguous");
  });
  it("a quote that is not in the prompt fails", () => {
    const f = oneLine(checkRules([mut("crm-ambiguous", (c) => { c.rule.quote = "zebra crossing sentence that no prompt holds"; })]));
    expect(f).toHaveLength(1); expect(f[0]).toContain("crm-ambiguous");
  });
  it("a name that does not exist fails and names it (scenario: A name that does not exist)", () => {
    const f = oneLine(checkRules([mut("aw-orders-by-status-ambiguous", (c) => { c.rule.names = ["workorder.status", "purchaseorderheader.status"]; })]));
    expect(f).toHaveLength(1); expect(f[0]).toContain("aw-orders-by-status-ambiguous"); expect(f[0]).toContain("workorder.status");
  });
  it("an absent word that is a column fails (case-insensitive)", () => {
    for (const word of ["owner", "OWNER", "Amount"]) {
      const f = oneLine(checkRules([mut("crm-revenue-by-region", (c) => { c.rule.absent = ["region", word]; })]));
      expect(f, word).toHaveLength(1); expect(f[0]).toContain("crm-revenue-by-region");
    }
  });
  it("an absent word that is a table name fails", () => {
    const f = oneLine(checkRules([mut("crm-revenue-by-region", (c) => { c.rule.absent = ["leads"]; })]));
    expect(f).toHaveLength(1);
  });
  it("a name of a relation, a table and a table.column all pass (rules of the spec)", () => {
    expect(checkRules([byId("shop-orders-by-city-ambiguous"), byId("shop-revenue-by-card-brand"), byId("infra-average-value-per-host")])).toEqual([]);
  });
  it("every question case of the scenario 'The rules' has a rule, with the listed gap flags", () => {
    const gap = ["aw-orders-by-status-ambiguous", "shop-orders-by-city-ambiguous", "aw-units-by-category-too-deep", "chat-missing-column-no-candidate", "chat-refuse-capability"];
    for (const id of gap) expect((byId(id) as unknown as Obj).rule.gap, id).toBe(true);
    const noGap = ["chat-person-means-owner", "crm-ambiguous", "crm-lead-name-filter-only", "chat-join-add-widget", "chat-refuse-scoped-add", "crm-forecast-next-quarter"];
    for (const id of noGap) { const r = (byId(id) as unknown as Obj).rule; expect(r, id).toBeDefined(); expect(r.gap, id).not.toBe(true); }
    expect((byId("chat-person-means-owner") as unknown as Obj).rule.absent).toEqual(["person"]);
    expect((byId("infra-average-value-per-host") as unknown as Obj).rule.names).toEqual(["metrics.metric"]);
  });
});

describe("lintCases", () => {
  const lint = (cases: EvalCase[], allow: LintAllow[] = []) => oneLine(lintCases(cases, allow));
  const base = (): EvalCase => ({ id: "ecf-lint", dataset: "crm", category: "table", title: "t", prompt: "Show the leads.", checks: [{ type: "status", equals: "ok" }] }) as never;
  const withChecks = (checks: unknown[], prompt = "Show the leads."): EvalCase => ({ ...base(), prompt, checks }) as never;

  it("the committed cases with the spec's three allowlist entries give no finding", () => { expect(lint(evalCases, ALLOW)).toEqual([]); });
  it("without the allowlist exactly those three are found", () => {
    const f = lint(evalCases);
    expect(f).toHaveLength(3);
    for (const [id, lintName] of [["aw-units-by-category-too-deep", "no-failed"], ["hd-direction-resolution-time", "category-word"], ["chat-refuse-scoped-add", "category-word"]]) {
      expect(f.filter((x) => x.includes(id!) && x.includes(lintName!)), id).toHaveLength(1);
    }
  });
  it("a clean crafted case gives nothing", () => { expect(lint([base()])).toEqual([]); });

  it("filter-value: a filter_on without op, and without value, each fire; is_null needs no value", () => {
    const f1 = lint([withChecks([{ type: "status", equals: "ok" }, { type: "filter_on", field: "stage" }])]);
    expect(f1).toHaveLength(1); expect(f1[0]).toContain("ecf-lint"); expect(f1[0]).toContain("filter-value");
    const f2 = lint([withChecks([{ type: "status", equals: "ok" }, { type: "filter_on", field: "stage", op: "eq" }])]);
    expect(f2).toHaveLength(1); expect(f2[0]).toContain("filter-value");
    expect(lint([withChecks([{ type: "status", equals: "ok" }, { type: "filter_on", field: "owner", op: "is_null" }])])).toEqual([]);
    expect(lint([withChecks([{ type: "status", equals: "ok" }, { type: "filter_on", field: "owner", op: "is_not_null" }])])).toEqual([]);
    expect(lint([withChecks([{ type: "status", equals: "ok" }, { type: "filter_on", field: "stage", op: "eq", value: "won" }])])).toEqual([]);
  });
  it("no-failed: status failed, and status_in holding failed", () => {
    for (const check of [{ type: "status", equals: "failed" }, { type: "status_in", values: ["clarification", "failed"] }]) {
      const f = lint([withChecks([check])]);
      expect(f).toHaveLength(1); expect(f[0]).toContain("ecf-lint"); expect(f[0]).toContain("no-failed");
    }
    expect(lint([withChecks([{ type: "status", equals: "clarification" }])])).toEqual([]);
  });
  it("null-group: a null in a cell other than the last fires; a null in the last cell does not; a sibling without it silences", () => {
    const rv = (values: unknown[][]) => ({ type: "result_values", component: "DataTable", values });
    const f = lint([withChecks([{ type: "status", equals: "ok" }, rv([[null, "x", 1], ["a", "y", 2]])])]);
    expect(f).toHaveLength(1); expect(f[0]).toContain("null-group");
    expect(lint([withChecks([{ type: "status", equals: "ok" }, rv([["a", null]])])])).toEqual([]);
    const sib = withChecks([{ type: "status", equals: "ok" }, { type: "any_of", of: [[rv([[null, "x", 1], ["a", "y", 2]])], [rv([["a", "y", 2]])]] }]);
    expect(lint([sib])).toEqual([]);
    const nested = withChecks([{ type: "status", equals: "ok" }, { type: "any_of", of: [[rv([[null, "x", 1], ["a", "y", 2]])], [{ type: "any_of", of: [[rv([["a", "y", 2]])]] }]] }]);
    expect(lint([nested])).toEqual([]);
    const unrelated = withChecks([{ type: "status", equals: "ok" }, { type: "any_of", of: [[rv([[null, "x", 1], ["a", "y", 2]])], [rv([["a", "y", 3]])]] }]);
    expect(lint([unrelated])).toHaveLength(1);
  });
  it("category-word: a prompt word that is a category value, held by no check, fires; a check value or pattern silences it", () => {
    const prompt = "How many leads are won?";
    const checks = [{ type: "status", equals: "ok" }, { type: "uses_table", table: "leads" }];
    const f = lint([withChecks(checks, prompt)]);
    expect(f).toHaveLength(1); expect(f[0]).toContain("ecf-lint"); expect(f[0]).toContain("category-word"); expect(f[0]!.toLowerCase()).toContain("won");
    expect(lint([withChecks(checks, "How many leads are WON?")])).toHaveLength(1); // ignoring case
    expect(lint([withChecks([...checks, { type: "filter_on", field: "stage", op: "eq", value: "won" }], prompt)])).toEqual([]);
    expect(lint([withChecks([...checks, { type: "assumptions_include", pattern: "won" }], prompt)])).toEqual([]);
    // a case that cannot pass with status ok is not linted for it
    expect(lint([withChecks([{ type: "status", equals: "clarification" }], prompt)])).toEqual([]);
  });
  it("join-depth: a table with no relation path from the base fires; a one-step join does not", () => {
    const shop = (join: string) => ({ ...base(), dataset: "shop", checks: [{ type: "status", equals: "ok" }, { type: "uses_table", table: "orders" }, { type: "uses_join", table: join }] }) as never;
    expect(lint([shop("customers")])).toEqual([]);
    const f = lint([shop("audit_events")]);
    expect(f).toHaveLength(1); expect(f[0]).toContain("join-depth"); expect(f[0]).toContain("audit_events");
  });
  it("offlineOnly cases are not linted", () => {
    expect(lint([{ ...withChecks([{ type: "status", equals: "failed" }]), offlineOnly: true } as never])).toEqual([]);
  });

  it("an allowlist entry silences one lint of one case, and nothing else", () => {
    const c = withChecks([{ type: "status_in", values: ["clarification", "failed"] }, { type: "filter_on", field: "stage" }]);
    expect(lint([c])).toHaveLength(2);
    const f = lint([c], [{ case: "ecf-lint", lint: "no-failed", reason: "test" }]);
    expect(f).toHaveLength(1); expect(f[0]).toContain("filter-value");
    expect(lint([c], [{ case: "other-case", lint: "no-failed", reason: "test" }]).some((x) => x.includes("no-failed") && x.includes("ecf-lint"))).toBe(true);
  });
  it("a stale entry is itself a finding that names it", () => {
    const f = lint(evalCases, [...ALLOW, { case: "crm-total-leads", lint: "no-failed", reason: "stale on purpose" }]);
    expect(f).toHaveLength(1); expect(f[0]).toContain("crm-total-leads"); expect(f[0]).toContain("no-failed");
    // a real entry that no longer silences anything (the case is clean)
    const g = lint([base()], [{ case: "ecf-lint", lint: "join-depth", reason: "stale" }]);
    expect(g).toHaveLength(1); expect(g[0]).toContain("ecf-lint");
  });
});
