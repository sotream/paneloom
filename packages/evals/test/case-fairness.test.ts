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

describe("result checks over several widgets of the named component", () => {
  const widget = (id: string, component: string) => ({ ...EXAMPLE_DASHBOARD.widgets[0]!, id, component, props: { columns: [] } }) as unknown as Dashboard["widgets"][number];
  const run = async (check: Record<string, unknown>, rowsOf: Record<string, unknown[][]>, order: string[]) => {
    const outcome: EvalOutcome = { status: "ok", dashboard: { ...EXAMPLE_DASHBOARD, widgets: order.map((id) => widget(id, "BarChart")) } };
    const execute = async (w: Dashboard["widgets"][number]) => {
      const rows = rowsOf[w.id]!;
      return { columns: (rows[0] ?? []).map((_, i) => ({ alias: `c${i}` })), rows: rows.map((r) => Object.fromEntries(r.map((v, i) => [`c${i}`, v]))) };
    };
    return evaluateCheck(check as never, outcome, { execute });
  };
  const rows = { a: [["x", 1]], b: [["y", 2]] };
  it("passes when the second widget holds, in either order", async () => {
    expect((await run({ type: "result_values", component: "BarChart", values: [["y", 2]] }, rows, ["a", "b"])).status).toBe("passed");
    expect((await run({ type: "result_values", component: "BarChart", values: [["y", 2]] }, rows, ["b", "a"])).status).toBe("passed");
    expect((await run({ type: "result_scalar", component: "BarChart", value: 2 }, { a: [[1]], b: [[2]] }, ["a", "b"])).status).toBe("passed");
    expect((await run({ type: "result_row_count", component: "BarChart", min: 1, max: 1 }, { a: [["x", 1], ["z", 3]], b: [["y", 2]] }, ["a", "b"])).status).toBe("passed");
  });
  it("fails with 'no <component> widget' when the dashboard has none of the component", async () => {
    for (const check of [{ type: "result_values", component: "DataTable", values: [["y", 2]] }, { type: "result_scalar", component: "DataTable", value: 2 }]) {
      const r = await run(check, { a: [[1]], b: [[2]] }, ["a", "b"]);
      expect(r.status).toBe("failed");
      expect(r.detail).toBe("no DataTable widget");
    }
  });
  it("fails when two widgets are both wrong, with the detail of the first, for result_values and result_row_count", async () => {
    const values = await run({ type: "result_values", component: "BarChart", values: [["z", 9]] }, rows, ["a", "b"]);
    expect(values.status).toBe("failed");
    expect(values.detail).toBe("the rows differ from the expected values");
    const wrongCount = { a: [["x", 1], ["y", 2], ["z", 3]], b: [["y", 2]] };
    const count = await run({ type: "result_row_count", component: "BarChart", min: 2, max: 2 }, wrongCount, ["a", "b"].reverse());
    expect(count.status).toBe("failed");
    expect(count.detail).toBe("1 rows, expected 2 to 2"); // the first widget in order is b
    const first = await run({ type: "result_row_count", component: "BarChart", min: 5, max: 5 }, wrongCount, ["a", "b"]);
    expect(first.detail).toBe("3 rows, expected 5 to 5");
  });
  it("fails when none holds, and reports the detail of the first widget", async () => {
    const r = await run({ type: "result_scalar", component: "BarChart", value: 9 }, { a: [[1]], b: [[2]] }, ["a", "b"]);
    expect(r.status).toBe("failed");
    expect(r.detail).toContain("the first value is 1");
  });
});
