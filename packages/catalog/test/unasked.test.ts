import { describe, expect, it } from "vitest";
import { choiceRows, cleaningFilters, conditionText, storedAssumptions, validateDashboard, type ValidationIssue, type Widget } from "../src/index.js";
import { SCHEMA, mutate } from "./helpers.js";

const filters = [{ field: "stage", op: "eq", value: "won" }, { field: "stage", op: "neq", value: "lost" }];
const withU = (unasked: unknown) => mutate(["/widgets/0/query/filters", filters], ["/widgets/0/unasked", unasked]);
const paths = (doc: unknown): string[] => {
  const r = validateDashboard(doc, { schema: SCHEMA });
  return r.ok ? [] : r.errors.map((e: ValidationIssue) => e.path);
};

describe("unasked", () => {
  it("indexes of the query's filters, at the present version; absent is valid", () => {
    for (const ok of [[], [1], [0, 1]]) expect(paths(withU(ok)), JSON.stringify(ok)).toEqual([]);
    expect(paths(mutate(["/widgets/0/query/filters", filters]))).toEqual([]);
    expect(withU([1]).version).toBe(2);
  });
  it("no such filter, a repeated index, or not an index", () => {
    expect(paths(withU([2]))).toEqual(["/widgets/0/unasked"]);
    expect(paths(withU([1, 1]))).toEqual(["/widgets/0/unasked"]);
    for (const bad of [[-1], [0.5], ["0"], 1, null, Array.from({ length: 21 }, (_, i) => i)]) expect(paths(withU(bad)).some((p) => p.startsWith("/widgets/0/unasked")), JSON.stringify(bad)).toBe(true);
  });
  it("is not pinnable", () => {
    expect(paths(mutate(["/widgets/0/pinned", ["/unasked"]])).length).toBeGreaterThan(0);
  });
});

describe("the sentence about all dates", () => {
  const said = (text: string, filtered = true) =>
    storedAssumptions({ component: "BarChart", query: { filters: filtered ? filters : [] }, assumptions: [text] } as unknown as Widget).length > 0;
  it("is hidden only when the query filters rows", () => {
    for (const t of ["No period is named, so all dates are covered.", "No date range was given, so this covers all dates", "All dates are covered."]) {
      expect(said(t), t).toBe(false);
      expect(said(t, false), t).toBe(true);
    }
  });
  it("stays when it says something else, or does not say all", () => {
    for (const t of ["Sales is the sum of amount over all dates.", "No period is named, so sales is the sum of amount over all dates.", "No period is named, so all dates are covered. Refunds are excluded.", "All dates are covered, but drafts are excluded.", "No period is named.", "No datasheet lists every item."])
      expect(said(t), t).toBe(true);
  });
  it("Choices keeps the index of the others", () => {
    const w = { component: "BarChart", props: { title: "T" }, query: { filters, measures: [], dimensions: [], orderBy: [] }, assumptions: ["All dates are covered.", "Net amounts only."] } as unknown as Widget;
    expect(choiceRows(w)).toEqual([{ kind: "assumption", text: "Net amounts only.", who: "ai", index: 1 }]);
  });
});

it("a cleaning filter is 0 or more on a measured column of the same table", () => {
  const q = { table: "sales", measures: [{ agg: "sum", field: "amount", alias: "a" }] };
  const of = (f: object) => cleaningFilters({ ...q, filters: [f] } as never).length;
  expect([of({ field: "amount", op: "gte", value: 0 }), of({ field: "amount", table: "sales", op: "gt", value: 0 })]).toEqual([1, 1]);
  expect([of({ field: "amount", op: "gte", value: 1 }), of({ field: "tax", op: "gte", value: 0 }), of({ field: "amount", table: "other", op: "gte", value: 0 })]).toEqual([0, 0, 0]);
});

it("a condition inside a sentence", () => {
  expect(conditionText({ table: "sales" } as never, { field: "vat_included", op: "eq", value: false })).toBe("vat included is false");
});
