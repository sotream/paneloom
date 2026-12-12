import { describe, expect, it } from "vitest";
import { validateDashboard, type ValidationIssue } from "../src/index.js";
import { SCHEMA, mutate } from "./helpers.js";

const column = "stage";
const withS = (assumptions: string[], spellings: unknown) => mutate(["/widgets/0/assumptions", assumptions], ["/widgets/0/spellings", spellings]);
const paths = (doc: unknown): string[] => {
  const r = validateDashboard(doc, { schema: SCHEMA });
  return r.ok ? [] : r.errors.map((e: ValidationIssue) => e.path);
};

describe("spellings", () => {
  it("a valid entry, and an old widget without it", () => {
    expect(paths(withS(["a", "b"], [{ assumption: 1, column }]))).toEqual([]);
    expect(paths(mutate(["/widgets/0/assumptions", ["a"]]))).toEqual([]);
  });
  it("an index out of range", () => {
    expect(paths(withS(["a"], [{ assumption: 1, column }]))).toEqual(["/widgets/0/spellings/0/assumption"]);
  });
  it("too many, or a repeated index, or another key", () => {
    const six = Array.from({ length: 6 }, (_, i) => `a${i}`);
    const e = (i: number) => ({ assumption: i, column });
    expect(paths(withS(six, [0, 1, 2, 3, 4, 5, 0].map(e)))).toContain("/widgets/0/spellings");
    expect(paths(withS(six, [e(1), e(1)]))).toEqual(["/widgets/0/spellings/1/assumption"]);
    expect(paths(withS(six, [{ ...e(1), extra: 1 }])).length).toBeGreaterThan(0);
    expect(paths(withS(six, [{ assumption: 1, column: 3 }])).length).toBeGreaterThan(0);
  });
  it("the column must be a column of the widget's tables; it is not pinnable", () => {
    expect(paths(withS(["a"], [{ assumption: 0, column: "no_such_column" }]))).toEqual(["/widgets/0/spellings/0/column"]);
    expect(paths(mutate(["/widgets/0/pinned", ["/spellings"]])).length).toBeGreaterThan(0);
  });
});
