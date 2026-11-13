import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { activeFilters, BLANK, filterOptions, relevantFilters, requestFilters, structuralSkips, filterNote } from "../src/canvas/dashboard-filters.js";

type FilterWidget = Extract<Widget, { component: "Filter" }>;
const fw = (id: string, control: string, label = id, targets?: string[]): FilterWidget =>
  ({ id, component: "Filter", props: { label, control, ...(targets && { targets }) }, query: { dimensions: [{ field: "stage", alias: "stage" }] } }) as unknown as FilterWidget;

describe("activeFilters", () => {
  const ws = [fw("s", "select", "Stage"), fw("m", "multiselect", "Stages", ["w1"]), fw("d", "date_range", "Created")];
  it("only the filters with a value; the request has the id and the value, never a column or a label", () => {
    const a = activeFilters(ws, { s: "won", m: ["a", "b"], d: { from: "2026-01-01", to: "" } });
    expect(requestFilters(a)).toEqual([{ filterId: "s", value: "won" }, { filterId: "m", value: ["a", "b"] }, { filterId: "d", value: { from: "2026-01-01" } }]);
    expect(a[1]!.targets).toEqual(["w1"]);
    expect(activeFilters(ws, {})).toEqual([]);
    expect(activeFilters(ws, { s: "", m: [], d: { from: "", to: "" } })).toEqual([]);
  });
  it("the no-value option is sent as null (select) and dropped from a multiselect", () => {
    expect(requestFilters(activeFilters(ws, { s: BLANK }))).toEqual([{ filterId: "s", value: null }]);
    expect(activeFilters(ws, { m: [BLANK] })).toEqual([]);
    expect(requestFilters(activeFilters(ws, { m: [BLANK, "a"] }))).toEqual([{ filterId: "m", value: ["a"] }]);
  });
  it("never sends what the server would refuse for every run: a range the wrong way round, more than 50 values, a value over 200 characters", () => {
    expect(activeFilters(ws, { d: { from: "2026-02-01", to: "2026-01-01" } })).toEqual([]);
    expect(requestFilters(activeFilters(ws, { m: Array.from({ length: 60 }, (_, i) => String(i)) }))[0]!.value).toHaveLength(50);
    expect(activeFilters(ws, { s: "x".repeat(201) })).toEqual([]);
    expect(activeFilters(ws, { s: "a\u0000" })).toEqual([]);
  });
});

describe("filterOptions", () => {
  const rows = [{ stage: "won" }, { stage: "won" }, { stage: "new" }, { stage: null }, { stage: "" }, { stage: "  " }];
  it("distinct text values; a select gets the no-value option only for null", () => {
    const s = filterOptions(rows, "stage", "select");
    expect(s.values).toEqual(["won", "new", BLANK]);
    expect([...s.blank]).toEqual([BLANK]);
    expect(filterOptions(rows, "stage", "multiselect").values).toEqual(["won", "new"]);
    expect(filterOptions(rows.filter((r) => r.stage !== null), "stage", "select").values).toEqual(["won", "new"]);
  });
  it("a value too long to send is not offered", () => {
    expect(filterOptions([{ stage: "x".repeat(201) }, { stage: "ok" }], "stage", "select").values).toEqual(["ok"]);
  });
});

describe("what a run says", () => {
  const info = { applied: [{ filterId: "a", field: "stage", text: "Stage is won" }], skipped: [{ filterId: "b", reason: "column_not_in_table" as const }, { filterId: "c", reason: "type_mismatch" as const }, { filterId: "d", reason: "column_hidden" as const }] };
  it("only a skip that does not depend on the value is structural", () => {
    expect([...structuralSkips(info)]).toEqual(["b", "d"]);
    expect([...structuralSkips(undefined)]).toEqual([]);
  });
  it("the filters a widget is re-run for: those that target it and are not known to skip it; never a Filter widget", () => {
    const active = [{ filterId: "a", label: "A", value: "x" }, { filterId: "b", label: "B", value: "y" }, { filterId: "t", label: "T", value: "z", targets: ["other"] }];
    expect(relevantFilters("w1", false, active, new Set(["b"])).map((f) => f.filterId)).toEqual(["a"]);
    expect(relevantFilters("w1", true, active, new Set())).toEqual([]);
  });
  it("the header note: the chosen filters that were not applied, a reason each; not a target is none", () => {
    const active = [{ filterId: "b", label: "Plan", value: "x" }, { filterId: "zz", label: "Other", value: "x" }];
    expect(filterNote(info, active)).toEqual({ text: "Not filtered by Plan", reasons: ["No Plan column in this table"] });
    expect(filterNote(undefined, active)).toBeUndefined();
    const two = { applied: [], skipped: [{ filterId: "a", reason: "type_mismatch" as const, columnType: "date" as const }, { filterId: "h", reason: "column_hidden" as const }, { filterId: "n", reason: "not_a_target" as const }, { filterId: "o", reason: "type_mismatch" as const, columnType: "other" as const }] };
    const all = [{ filterId: "a", label: "Stage", value: "x" }, { filterId: "h", label: "Owner", value: ["y"] }, { filterId: "n", label: "N", value: "z" }, { filterId: "o", label: "Created", value: { from: "2026-01-01" } }];
    expect(filterNote(two, all)).toEqual({
      text: "Not filtered by Stage, Owner, Created",
      reasons: ["Stage is a date here, the filter is a list", "Owner isn’t in this widget’s data", "Created does not fit this column"],
    });
    expect(filterNote({ applied: [], skipped: [{ filterId: "a", reason: "type_mismatch" as const, columnType: "number" as const }] }, [{ filterId: "a", label: "Created", value: { from: "2026-01-01" } }])!.reasons).toEqual(["Created is a number here, the filter is a date range"]);
  });
});

describe("which skips are sticky", () => {
  it("type_mismatch depends on the value, so it is re-checked: only the schema reasons stick", () => {
    const info = { applied: [], skipped: [{ filterId: "a", reason: "type_mismatch" as const }, { filterId: "b", reason: "column_not_in_table" as const }, { filterId: "c", reason: "column_hidden" as const }, { filterId: "d", reason: "not_a_target" as const }] };
    expect([...structuralSkips(info)].sort()).toEqual(["b", "c"]);
  });
});
