import { describe, expect, it } from "vitest";
import type { Dashboard } from "@paneloom/catalog";
import { checkShape, evalCases, evaluateCheck, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD } from "./helpers.js";

/** A BarChart/DataTable outcome whose widget query returns the given rows (columns c0, c1, ...). */
const withRows = async (check: Record<string, unknown>, rows: unknown[][]) => {
  const table = { ...EXAMPLE_DASHBOARD.widgets[0]!, component: "DataTable", props: { columns: [] } } as unknown as Dashboard["widgets"][number];
  const outcome: EvalOutcome = { status: "ok", dashboard: { ...EXAMPLE_DASHBOARD, widgets: [table] } };
  const columns = (rows[0] ?? []).map((_, i) => ({ alias: `c${i}` }));
  const execute = async () => ({ columns, rows: rows.map((r) => Object.fromEntries(r.map((v, i) => [`c${i}`, v]))) });
  return (await evaluateCheck({ type: "result_values", component: "DataTable", ...check } as never, outcome, { execute })).status;
};

describe("result_values anyColumnOrder", () => {
  const expected = [["business", "Toys", 3757.5]];
  it("accepts swapped dimensions with the flag, and not without it", async () => {
    expect(await withRows({ values: expected, anyColumnOrder: true }, [["Toys", "business", 3757.5]])).toBe("passed");
    expect(await withRows({ values: expected }, [["Toys", "business", 3757.5]])).toBe("failed");
    expect(await withRows({ values: expected, anyColumnOrder: false }, [["Toys", "business", 3757.5]])).toBe("failed");
  });
  it("compares numbers within the tolerance, and a different cell fails", async () => {
    expect(await withRows({ values: expected, anyColumnOrder: true }, [["Toys", "business", 3757]])).toBe("failed");
    expect(await withRows({ values: expected, anyColumnOrder: true, tolerance: 1 }, [["Toys", "business", 3757]])).toBe("passed");
    expect(await withRows({ values: expected, anyColumnOrder: true }, [["Toys", "consumer", 3757.5]])).toBe("failed");
  });
  it("the rows stay a multiset: a cell is used once, and the row count must match", async () => {
    expect(await withRows({ values: [["a", "a", 1]], anyColumnOrder: true }, [["a", 1, 1]])).toBe("failed");
    expect(await withRows({ values: [["x", 1], ["y", 2]], anyColumnOrder: true }, [[2, "y"], [1, "x"]])).toBe("passed");
    expect(await withRows({ values: [["x", 1], ["y", 2]], anyColumnOrder: true }, [[2, "y"]])).toBe("failed");
  });
});

describe("the shape of a case", () => {
  const base = { id: "x", checks: [{ type: "result_values", component: "DataTable", values: [], anyColumnOrder: true }] };
  it("a boolean anyColumnOrder and a good rule are accepted", () => {
    expect(() => checkShape({ ...base, rule: { quote: "q", names: ["a"], absent: ["b"], gap: true } })).not.toThrow();
  });
  it("a malformed anyColumnOrder or rule is refused, naming the case", () => {
    expect(() => checkShape({ id: "x", checks: [{ type: "any_of", of: [[{ type: "result_values", values: [], anyColumnOrder: "yes" }]] }] })).toThrow(/case x .*anyColumnOrder/);
    for (const rule of [{ quote: "" }, { quote: 3 }, {}, { quote: "q", names: "a" }, { quote: "q", absent: [1] }, { quote: "q", gap: "yes" }, { quote: "q", extra: 1 }, "q", null, []]) expect(() => checkShape({ ...base, rule }), JSON.stringify(rule)).toThrow(/case x has a rule/);
  });
  it("the committed cases all have a valid shape", () => {
    for (const c of evalCases) expect(() => checkShape(c), c.id).not.toThrow();
  });
});
