import { describe, expect, it } from "vitest";
import { catalog, validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, SCHEMA, clone, mutate } from "./helpers.js";

const kpi = (pinned: unknown) => mutate(["/widgets/0/pinned", pinned]);
const found = (doc: unknown): [string, string][] => {
  const r = validateDashboard(doc, { schema: SCHEMA });
  return r.ok ? [] : r.errors.map((e: ValidationIssue) => [e.code, e.path]);
};

describe("pinned", () => {
  it("a valid pin", () => {
    expect(validateDashboard(kpi(["/props/polarity", "/props/title"]), { schema: SCHEMA }).ok).toBe(true);
    const w = clone(EXAMPLE.widgets[0]!) as unknown as Record<string, unknown>;
    w["pinned"] = ["/props/polarity"];
    expect(validateWidget(w, { schema: SCHEMA }).ok).toBe(true);
  });
  it("an empty list is valid; a dashboard without pinned stays valid at version 2", () => {
    expect(validateDashboard(kpi([]), { schema: SCHEMA }).ok).toBe(true);
    const r = validateDashboard(EXAMPLE, { schema: SCHEMA });
    expect(r.ok && r.value.version).toBe(2);
    expect(r.ok && "pinned" in r.value.widgets[0]!).toBe(false);
  });
  it("the sort order can be pinned", () => {
    expect(validateDashboard(kpi(["/query/orderBy"]), { schema: SCHEMA }).ok).toBe(true);
  });
  it("a pin the component cannot have names /pinned/<index>", () => {
    const line = EXAMPLE.widgets.findIndex((w) => w.component === "LineChart");
    const doc = mutate([`/widgets/${line}/pinned`, ["/props/title", "/props/polarity"]]);
    expect(found(doc)).toEqual([["invalid_value", `/widgets/${line}/pinned/1`]]);
    const w = clone(EXAMPLE.widgets[line]!) as unknown as Record<string, unknown>;
    w["pinned"] = ["/props/polarity"];
    const r = validateWidget(w);
    expect(!r.ok && r.errors.map((e) => e.path)).toEqual(["/pinned/0"]);
  });
  it("every prop of a component can be pinned, derived from its props", () => {
    const doc = kpi(Object.keys(catalog.KpiCard.props.shape).map((k) => `/props/${k}`));
    expect(validateDashboard(doc, { schema: SCHEMA }).ok).toBe(true);
  });
  it("outside the closed set", () => {
    for (const p of ["/layout", "/query/measures", "/query/orderBy/0", "/id", "/component", "props/title", "/props/", "/props/a/b", "/pinned"])
      expect(found(kpi([p])), p).toEqual([["invalid_value", "/widgets/0/pinned/0"]]);
  });
  it("duplicates and a ninth entry", () => {
    expect(found(kpi(["/props/title", "/props/title"]))).toEqual([["duplicate_value", "/widgets/0/pinned/1"]]);
    const nine = ["title", "format", "unit", "decimals", "variant", "polarity", "a", "b", "c"].map((k) => `/props/${k}`);
    expect(found(kpi(nine))).toContainEqual(["too_big", "/widgets/0/pinned"]);
  });
  it("not a list", () => {
    expect(found(kpi({ a: 1 }))).toEqual([["invalid_type", "/widgets/0/pinned"]]);
    expect(found(kpi([3]))).toEqual([["invalid_type", "/widgets/0/pinned/0"]]);
  });
});

describe("a pin on one column's polarity", () => {
  const table = (pinned: unknown, over: Record<string, unknown> = {}) => ({
    id: "by-stage",
    component: "DataTable",
    props: {
      title: "By stage",
      columns: [
        { field: "stage", label: "Stage", type: "text", priority: 1 },
        { field: "total", label: "Total vs average", type: "delta", priority: 1, previous: "avg_total" },
        { field: "rate", label: "Rate", type: "delta", priority: 1, previous: "avg_rate", polarity: "higher_is_better" },
      ],
    },
    query: {
      source: "crm", table: "leads",
      measures: ["total", "avg_total", "rate", "avg_rate"].map((alias) => ({ agg: "count", alias })),
      dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 20,
    },
    layout: { col: 0, row: 0, w: 8, h: 4 },
    confidence: 0.8,
    pinned,
    ...over,
  });
  const check = (w: unknown) => {
    const r = validateWidget(w);
    return r.ok ? [] : r.errors.map((e) => [e.code, e.path]);
  };
  it("a delta column of the table can be pinned, alone or with the other pins", () => {
    expect(check(table(["/props/columns/total/polarity"]))).toEqual([]);
    expect(check(table(["/props/title", "/props/columns/total/polarity", "/props/columns/rate/polarity", "/props/sort"]))).toEqual([]);
  });
  it("a column that is not a delta column, or does not exist, is invalid_value at its /pinned/<index>", () => {
    expect(check(table(["/props/columns/stage/polarity"]))).toEqual([["invalid_value", "/pinned/0"]]);
    expect(check(table(["/props/title", "/props/columns/nope/polarity"]))).toEqual([["invalid_value", "/pinned/1"]]);
  });
  it("a widget that is not a table cannot have it", () => {
    expect(found(kpi(["/props/columns/total/polarity"]))).toEqual([["invalid_value", "/widgets/0/pinned/0"]]);
  });
  it("only the polarity of a column, only an alias as the field", () => {
    for (const p of ["/props/columns/total/label", "/props/columns/Total/polarity", "/props/columns//polarity", "/props/columns/total", "/props/columns/total/polarity/x"])
      expect(check(table([p])), p).toEqual([["invalid_value", "/pinned/0"]]);
  });
  it("a duplicate is still duplicate_value, and the limit of 8 holds", () => {
    expect(check(table(["/props/columns/total/polarity", "/props/columns/total/polarity"]))).toEqual([["duplicate_value", "/pinned/1"]]);
    const nine = ["/props/title", "/props/sort", "/props/threshold", "/props/variant", "/props/columns/total/polarity", "/props/columns/rate/polarity", "/query/orderBy", "/props/columns", "/props/columns/total/polarity"];
    expect(check(table(nine))).toContainEqual(["too_big", "/pinned"]);
  });
  it("a document without such a path validates as before", () => {
    expect(check(table(["/props/columns"]))).toEqual([]);
  });
});
