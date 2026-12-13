import { describe, expect, it } from "vitest";
import { validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, SCHEMA, clone, mutate } from "./helpers.js";

/*
 * Black-box tests of value-rules-in-prompt, widget-assumptions "Spelling entries name the column of an assumption" (and docs/catalog.md),
 * written by the tester from the spec text only. The widget 0 of the CRM example reads the table `leads`; `stage` is one of its columns.
 */
const A = ["Counts leads per stage", "Stage names are used as stored"];
const doc = (spellings: unknown, assumptions: unknown = A) =>
  mutate(["/widgets/0/assumptions", assumptions], ["/widgets/0/spellings", spellings]);
const issues = (d: unknown): ValidationIssue[] => {
  const r = validateDashboard(d, { schema: SCHEMA });
  return r.ok ? [] : r.errors;
};
const paths = (d: unknown) => issues(d).map((e) => e.path);

describe("spellings on a widget", () => {
  it("a valid entry validates, on the dashboard and on the widget", () => {
    const d = doc([{ assumption: 1, column: "stage" }]);
    expect(validateDashboard(d, { schema: SCHEMA }).ok).toBe(true);
    expect(validateWidget(clone(d.widgets[0]!), { schema: SCHEMA }).ok).toBe(true);
  });
  it("the value is kept as written", () => {
    const r = validateDashboard(doc([{ assumption: 1, column: "stage" }]), { schema: SCHEMA });
    expect(r.ok && (r.value.widgets[0] as Record<string, unknown>)["spellings"]).toEqual([
      { assumption: 1, column: "stage" },
    ]);
  });
  it("an index out of range fails at /spellings/0/assumption", () => {
    expect(paths(doc([{ assumption: 1, column: "stage" }], ["only one"]))).toEqual([
      "/widgets/0/spellings/0/assumption",
    ]);
    expect(paths(doc([{ assumption: 0, column: "stage" }], []))).toEqual([
      "/widgets/0/spellings/0/assumption",
    ]);
  });
  it("a repeated index fails at the second entry", () => {
    expect(
      paths(
        doc([
          { assumption: 1, column: "stage" },
          { assumption: 1, column: "stage" },
        ]),
      ),
    ).toContain("/widgets/0/spellings/1/assumption");
  });
  it("seven entries fail at /spellings, six hold", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ assumption: i, column: "stage" }));
    const A6 = Array.from({ length: 6 }, (_, i) => `Sentence ${i}`);
    expect(paths(doc(six, A6))).toEqual([]);
    expect(paths(doc([...six, { assumption: 0, column: "stage" }], A6))).toContain(
      "/widgets/0/spellings",
    );
  });
  it("another key in an entry is an unknown key", () => {
    const e = issues(doc([{ assumption: 1, column: "stage", note: "x" }]));
    expect(e.some((i) => i.code === "unknown_key")).toBe(true);
  });
  it("a column that is not a string, empty or over 64 characters fails", () => {
    expect(paths(doc([{ assumption: 1, column: 5 }])).length).toBeGreaterThan(0);
    expect(paths(doc([{ assumption: 1, column: "" }])).length).toBeGreaterThan(0);
    expect(paths(doc([{ assumption: 1, column: "c".repeat(65) }])).length).toBeGreaterThan(0);
  });
  it("an index that is not an integer fails", () => {
    expect(paths(doc([{ assumption: 1.5, column: "stage" }])).length).toBeGreaterThan(0);
    expect(paths(doc([{ assumption: "1", column: "stage" }])).length).toBeGreaterThan(0);
  });
  it("a column that is no column of the widget's tables fails at /spellings/0/column (docs/catalog.md)", () => {
    expect(paths(doc([{ assumption: 1, column: "no_such_column" }]))).toEqual([
      "/widgets/0/spellings/0/column",
    ]);
  });
  it("an entry for a column that has no rule validates (the code knows no rules)", () => {
    expect(paths(doc([{ assumption: 0, column: "stage" }]))).toEqual([]);
  });
  it("an old widget without spellings stays valid at version 2", () => {
    const r = validateDashboard(EXAMPLE, { schema: SCHEMA });
    expect(r.ok && r.value.version).toBe(2);
    expect(r.ok && "spellings" in r.value.widgets[0]!).toBe(false);
    expect(paths(mutate(["/widgets/0/assumptions", A]))).toEqual([]);
  });
  it("an empty list is valid", () => {
    expect(paths(doc([]))).toEqual([]);
  });
  it("spellings is a key of the widget: under props it is an unknown key; at the top of the dashboard too", () => {
    expect(
      issues(mutate(["/widgets/0/props/spellings", [{ assumption: 0, column: "stage" }]])).some(
        (i) => i.code === "unknown_key",
      ),
    ).toBe(true);
    const top = { ...clone(EXAMPLE), spellings: [{ assumption: 0, column: "stage" }] };
    expect(issues(top).some((i) => i.code === "unknown_key")).toBe(true);
  });
  it("is not pinnable", () => {
    expect(
      paths(
        mutate(
          ["/widgets/0/assumptions", A],
          ["/widgets/0/spellings", [{ assumption: 1, column: "stage" }]],
          ["/widgets/0/pinned", ["/spellings"]],
        ),
      ).length,
    ).toBeGreaterThan(0);
  });
});
