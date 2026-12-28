import { describe, expect, it } from "vitest";
import { asksToMerge, columnsRead, findingText, parseMerge, undecidedOf, resolveFindings } from "../src/api/findings.js";
import type { RuleRecord } from "../src/api/value-rules.js";

const v = (value: string, rows: number) => ({ value, rows });
const rec = (kind: "merge" | "kept", values: string[], name: string | null = "Kyiv"): RuleRecord => ({
  id: kind + values.join(), kind, table_name: "orders", column_name: "city", name: kind === "kept" ? null : name, values,
  actor_id: null, actor_kind: null, actor_label: null, renamed_by_id: null, renamed_by_kind: null, renamed_by_label: null, dashboard_id: null, version: 1, created_at: new Date(0),
});
const variants = (groups: { name: string; values: { value: string; rows: number }[] }[]) => ({
  rows: 40, groups: groups.map((g) => ({ ...g, rows: g.values.reduce((n, x) => n + x.rows, 0) })),
});
const KYIV = { name: "Kyiv", values: [v("Kyiv", 5), v("kyiv", 3), v("KYIV", 2), v("Kyiv ", 1)] };

describe("parseMerge (part 3)", () => {
  it("count and join need quoted values", () => {
    expect(parseMerge("count orders by status and region")).toBeUndefined();
    expect(parseMerge("join orders and customers")).toBeUndefined();
    expect(parseMerge('join "Kiev" and "Kyiv"')).toEqual({ values: ["Kiev", "Kyiv"] });
  });

  it("treat A and B as C", () => {
    expect(parseMerge("treat Kiev and Київ as Kyiv")).toEqual({ values: ["Kiev", "Київ"], name: "Kyiv" });
  });
  it("lists by comma, and, & and +; no name", () => {
    expect(parseMerge("merge Kyiv, kyiv and KYIV")).toEqual({ values: ["Kyiv", "kyiv", "KYIV"] });
    expect(parseMerge("combine a & b + c")).toEqual({ values: ["a", "b", "c"] });
  });
  it("quoted values keep their spaces; straight and curly quotes", () => {
    expect(parseMerge('treat "Kyiv " and “kyiv” into “Kyiv city”')).toEqual({ values: ["Kyiv ", "kyiv"], name: "Kyiv city" });
  });
  it("bare phrases of several words; the verb in any case; a trailing full stop", () => {
    expect(parseMerge("Unify New York and new  york to New York.")).toEqual({ values: ["New York", "new  york"], name: "New York" });
  });
  it("other phrasing, one value, a bad name: undefined (the model answers)", () => {
    for (const m of ["remove duplicates", "fix typos", "merge Kyiv", "merge these two widgets please", "treat a and b as " + "x".repeat(101), "sort by revenue"]) expect(parseMerge(m), m).toBeUndefined();
  });
});

describe("the guard words", () => {
  it("matches the words of the requirement and their endings", () => {
    for (const m of ["merge Kyiv and kyiv", "remove duplicates", "fix typos", "Normalize the cities", "same value spelled twice", "dedupe city", "misspelled names"]) expect(asksToMerge(m), m).toBe(true);
    for (const m of ["sort by revenue", "show orders by city"]) expect(asksToMerge(m), m).toBe(false);
  });
});

describe("undecidedOf", () => {
  it("a group nobody decided is a finding, with the denominator", () => {
    const d = undecidedOf("orders", "city", variants([KYIV]), [])!;
    expect(d).toMatchObject({ kind: "merge", table: "orders", column: "city", rows: 40 });
    expect(d.groups).toHaveLength(1);
    expect(d.groups[0]).toMatchObject({ name: "Kyiv", rows: 11, changeRows: 6, status: "pending" });
    expect(findingText(d)).toBe("In “city” I found 4 spellings of one value. Merge them?");
  });
  it("a group held by one rule, or by a kept record, is decided; another column's rule is not", () => {
    expect(undecidedOf("orders", "city", variants([KYIV]), [rec("merge", ["Kyiv", "kyiv", "KYIV", "Kyiv "])])).toBeUndefined();
    expect(undecidedOf("orders", "city", variants([KYIV]), [rec("kept", ["Kyiv", "kyiv", "KYIV", "Kyiv "])])).toBeUndefined();
    expect(undecidedOf("orders", "city", variants([KYIV]), [{ ...rec("merge", ["Kyiv", "kyiv", "KYIV", "Kyiv "]), column_name: "town" }])).toBeDefined();
  });
  it("several groups: largest change first, the plural text", () => {
    const d = undecidedOf("orders", "city", variants([{ name: "A", values: [v("A", 1), v("a", 1)] }, KYIV]), [])!;
    expect(d.groups.map((g) => g.name)).toEqual(["Kyiv", "A"]);
    expect(findingText(d)).toBe("In “city” I found 2 groups of spellings of one value. Merge them?");
  });
  it("a new spelling of a merged value is one add group, with the Replace file words", () => {
    const g = { name: "Kyiv", values: [...KYIV.values, v("KYIV ", 3)] };
    const d = undecidedOf("orders", "city", variants([g]), [rec("merge", ["Kyiv", "kyiv", "KYIV", "Kyiv "])])!;
    expect(d.kind).toBe("add");
    expect(d.groups[0]).toMatchObject({ name: "Kyiv", values: [v("KYIV ", 3)], add: expect.any(String) });
    expect(findingText(d, true)).toBe("You replaced the file. Your rule for “city” still applies. 1 new spelling appeared: “KYIV ” (3 rows)");
    expect(findingText(d)).not.toContain("replaced");
    // a new spelling kept apart is decided
    expect(undecidedOf("orders", "city", variants([g]), [rec("merge", ["Kyiv", "kyiv", "KYIV", "Kyiv "]), rec("kept", ["KYIV "])])).toBeUndefined();
  });
});

describe("columnsRead", () => {
  it("the base table's dimensions and filter fields in widget order, never a bucket or a join's column", () => {
    const w = (query: object) => ({ query });
    const doc = { widgets: [
      w({ table: "orders", dimensions: [{ field: "city", alias: "c" }, { field: "at", bucket: "day", alias: "d" }], filters: [{ field: "status", op: "eq", value: "x" }] }),
      w({ table: "orders", dimensions: [{ field: "city", alias: "c" }, { field: "name", table: "customers", alias: "n" }], filters: [] }),
    ] } as never;
    expect(columnsRead(doc)).toEqual([{ table: "orders", column: "city" }, { table: "orders", column: "status" }]);
  });
});

describe("resolveFindings, a merge by hand", () => {
  const card = (name: string, requested?: true) => ({ outcome: "propose_merge", seq: 1, detail: { codeMade: true, kind: "merge", table: "t", column: "city", rows: 2, ...(requested && { requested }), groups: [{ name, rows: 2, changeRows: 1, status: "pending", values: [{ value: "Kyiv", rows: 1 }, { value: "KYIV", rows: 1 }] }] } });
  const rule = [{ id: "r", kind: "merge", table_name: "t", column_name: "city", name: "Kyiv", values: ["Kyiv", "KYIV"], dashboard_id: "d" }];
  const status = (name: string, requested?: true) => (resolveFindings([card(name, requested)] as never, rule as never, "d", 0)[0]!.detail as { groups: { status: string }[] }).groups[0]!.status;
  it("stays pending under another name, and reads as merged under the rule's name", () => {
    expect(status("Kyiv three", true)).toBe("pending");
    expect(status("Kyiv", true)).toBe("merged");
    expect(status("Kyiv three")).toBe("merged");
  });
});
