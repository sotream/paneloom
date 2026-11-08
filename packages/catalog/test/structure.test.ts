import { describe, expect, it } from "vitest";
import { dashboardSchema, querySpecSchema, widgetSchema } from "../src/index.js";
import { EXAMPLE, clone, mutate } from "./helpers.js";

// Structural limits of the dashboard description (spec: dashboard-description). Each row is [input, accepted].
const widget0 = () => clone(EXAMPLE.widgets[0]!);
const query2 = () => clone(EXAMPLE.widgets[2]!.query) as Record<string, unknown>;
const q = (patch: Record<string, unknown>) => ({ ...query2(), ...patch });
const verdict = (schema: { safeParse(v: unknown): { success: boolean } }, v: unknown, want: boolean) =>
  expect(schema.safeParse(v).success, JSON.stringify(v).slice(0, 200)).toBe(want);
const drop = (v: unknown, key: string) => {
  const o = clone(v) as Record<string, unknown>;
  delete o[key];
  return o;
};
const repeat = (n: number, make: (i: number) => unknown) => Array.from({ length: n }, (_, i) => make(i));

describe("unknown keys", () => {
  it.each([
    "/extra",
    "/widgets/0/query/extra",
    "/widgets/0/layout/extra",
    "/widgets/0/query/measures/0/extra",
    "/widgets/2/query/filters/0/extra",
    "/widgets/2/query/orderBy/0/extra",
    "/widgets/2/query/dimensions/0/extra",
  ])("fail at %s", (p) => verdict(dashboardSchema, mutate([p, 1]), false));
});

describe("measures and filters", () => {
  it.each(["count_distinct", "sum", "avg", "min", "max"])("%s needs a field", (agg) => {
    verdict(querySpecSchema, q({ measures: [{ agg, alias: "x" }] }), false);
    verdict(querySpecSchema, q({ measures: [{ agg, field: "amount", alias: "x" }] }), true);
  });
  it("count allows a field, an unknown aggregation fails", () => {
    verdict(querySpecSchema, q({ measures: [{ agg: "count", field: "id", alias: "x" }] }), true);
    verdict(querySpecSchema, q({ measures: [{ agg: "median", field: "id", alias: "x" }] }), false);
  });
  const filter = (c: unknown, want: boolean) => verdict(querySpecSchema, q({ filters: [c] }), want);
  it.each(["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with"])("scalar operator %s", (op) => {
    for (const value of ["x", 1, false]) filter({ field: "f", op, value }, true);
    filter({ field: "f", op, value: ["x"] }, false);
    filter({ field: "f", op }, false);
  });
  it.each(["in", "not_in"])("list operator %s takes 1..100 scalars", (op) => {
    filter({ field: "f", op, value: repeat(100, (i) => i) }, true);
    filter({ field: "f", op, value: repeat(101, (i) => i) }, false);
    filter({ field: "f", op, value: "x" }, false);
    filter({ field: "f", op, value: [null] }, false);
  });
  it("between, is_not_null and value limits", () => {
    filter({ field: "f", op: "between", value: [1] }, false);
    filter({ field: "f", op: "between", value: 1 }, false);
    filter({ field: "f", op: "is_not_null" }, true);
    filter({ field: "f", op: "is_not_null", value: 1 }, false);
    filter({ field: "f", op: "eq", value: "a".repeat(200) }, true);
    filter({ field: "f", op: "eq", value: "" }, true);
    filter({ field: "f", op: "eq", value: "a".repeat(201) }, false);
    filter({ field: "f", op: "eq", value: Infinity }, false);
    filter({ field: "f", op: "eq", value: { a: 1 } }, false);
    filter({ op: "eq", value: 1 }, false);
  });
});

describe("widget and query keys", () => {
  it.each([["row", 199, true], ["row", 200, false], ["row", -1, false], ["w", 1, true], ["w", 12, true], ["w", 0, false], ["w", 13, false],
    ["w", 2.5, false], ["h", 1, true], ["h", 40, true], ["h", 0, false], ["h", 41, false]] as const)(
    "layout.%s = %j -> %s",
    (k, v, want) => verdict(widgetSchema, { ...widget0(), layout: { ...widget0().layout, [k]: v } }, want),
  );
  it.each([["a", true], ["0abc", true], ["a_b-c", true], ["a".repeat(40), true], ["a".repeat(41), false], ["-a", false], ["_a", false],
    ["A", false], ["a b", false], ["", false]] as const)("widget id %j -> %s", (id, want) => verdict(widgetSchema, { ...widget0(), id }, want));
  it.each(["id", "component", "props", "query", "layout", "confidence"])("widget without %s fails", (k) =>
    verdict(widgetSchema, drop(widget0(), k), false),
  );
  it.each(["col", "row", "w", "h"])("layout without %s fails", (k) =>
    verdict(widgetSchema, { ...widget0(), layout: drop(widget0().layout, k) }, false),
  );
  it.each(["source", "table", "measures", "dimensions", "filters", "orderBy", "limit"])("query without %s fails (no defaults)", (k) =>
    verdict(querySpecSchema, drop(query2(), k), false),
  );
  it.each(["source", "table"])("%s has 1 to 128 characters", (k) => {
    for (const [n, want] of [[0, false], [1, true], [128, true], [129, false]] as const) verdict(querySpecSchema, q({ [k]: "s".repeat(n) }), want);
  });
  it("array sizes: measures and dimensions 0..12, filters 0..20, orderBy 0..4", () => {
    const m = (n: number) => repeat(n, (i) => ({ agg: "count", alias: `m${i}` }));
    const d = (n: number) => repeat(n, (i) => ({ field: "f", alias: `d${i}` }));
    const f = (n: number) => repeat(n, () => ({ field: "f", op: "is_null" }));
    const o = (n: number) => repeat(n, () => ({ by: "a", dir: "asc" }));
    for (const [k, v, want] of [["measures", m(0), true], ["measures", m(12), true], ["measures", m(13), false], ["dimensions", d(0), true],
      ["dimensions", d(12), true], ["dimensions", d(13), false], ["filters", f(20), true], ["filters", f(21), false], ["orderBy", o(4), true],
      ["orderBy", o(5), false]] as const)
      verdict(querySpecSchema, q({ [k]: v }), want);
  });
  it("aliases and orderBy.by follow the alias pattern", () => {
    for (const [a, want] of [["a", true], ["a_1", true], ["a".repeat(63), true], ["a".repeat(64), false], ["Total", false], ["_x", false],
      ["1x", false], ["a-b", false]] as const) {
      verdict(querySpecSchema, q({ measures: [{ agg: "count", alias: a }] }), want);
      verdict(querySpecSchema, q({ dimensions: [{ field: "f", alias: a }] }), want);
      verdict(querySpecSchema, q({ orderBy: [{ by: a, dir: "asc" }] }), want);
    }
  });
  it("buckets and directions are enums", () => {
    for (const bucket of ["hour", "day", "week", "month", "quarter", "year"])
      verdict(querySpecSchema, q({ dimensions: [{ field: "f", alias: "d", bucket }] }), true);
    verdict(querySpecSchema, q({ dimensions: [{ field: "f", alias: "d", bucket: "minute" }] }), false);
    verdict(querySpecSchema, q({ dimensions: [{ alias: "d" }] }), false);
    verdict(querySpecSchema, q({ orderBy: [{ by: "a", dir: "desc" }] }), true);
    verdict(querySpecSchema, q({ orderBy: [{ by: "a", dir: "up" }] }), false);
    verdict(querySpecSchema, q({ orderBy: [{ by: "a" }] }), false);
  });
});

describe("dashboard keys", () => {
  it("version 2 only, title 1..120 characters, widgets 0..24, all required", () => {
    verdict(dashboardSchema, { ...clone(EXAMPLE), widgets: [] }, true);
    verdict(dashboardSchema, { ...clone(EXAMPLE), version: 1 }, false);
    verdict(dashboardSchema, { ...clone(EXAMPLE), title: "" }, false);
    verdict(dashboardSchema, { ...clone(EXAMPLE), title: "t".repeat(120) }, true);
    verdict(dashboardSchema, { ...clone(EXAMPLE), title: "t".repeat(121) }, false);
    for (const k of ["version", "title", "widgets"]) verdict(dashboardSchema, drop(EXAMPLE, k), false);
  });
});

describe("forbidden code points", () => {
  it("every one is rejected in a title", () => {
    const cps: number[] = [];
    for (let c = 0; c <= 0x1f; c++) cps.push(c);
    cps.push(0x7f, 0x2028, 0x2029, 0x200b, 0x200c, 0x200d, 0xfeff);
    for (let c = 0x202a; c <= 0x202e; c++) cps.push(c);
    for (let c = 0x2066; c <= 0x2069; c++) cps.push(c);
    const accepted = cps.filter((c) => dashboardSchema.safeParse(mutate(["/title", `A${String.fromCodePoint(c)}B`])).success);
    expect(accepted.map((c) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`)).toEqual([]);
  });
  it.each([
    "/widgets/0/props/title",
    "/widgets/0/query/source",
    "/widgets/0/query/table",
    "/widgets/1/query/dimensions/0/field",
    "/widgets/2/query/filters/0/field",
    "/widgets/2/query/filters/0/value",
  ])("rejected in the string at %s", (p) => verdict(dashboardSchema, mutate([p, "x y"]), false));
  it("rejected in a Filter label", () => {
    verdict(dashboardSchema, mutate(["/widgets/0/component", "Filter"], ["/widgets/0/props", { label: "x y", control: "select" }]), false);
  });
});

describe("component props", () => {
  const props = (component: string, p: unknown, want: boolean) => verdict(widgetSchema, { ...widget0(), component, props: p }, want);
  const ids = (n: number) => repeat(n, (i) => `w${i}`);
  it("KpiCard: format, unit, decimals, title length", () => {
    for (const format of ["number", "percent", "currency"]) props("KpiCard", { title: "x", format }, true);
    props("KpiCard", { title: "x", unit: "€" }, true);
    props("KpiCard", { title: "x", unit: "u".repeat(16) }, true);
    props("KpiCard", { title: "x", unit: "" }, false);
    props("KpiCard", { title: "x", unit: "u".repeat(17) }, false);
    for (const decimals of [0, 6]) props("KpiCard", { title: "x", decimals }, true);
    for (const decimals of [-1, 1.5, "2"]) props("KpiCard", { title: "x", decimals }, false);
    props("KpiCard", { title: "t".repeat(80) }, true);
    props("KpiCard", { title: "t".repeat(81) }, false);
  });
  it("LineChart: title, yFormat, showLegend, strict keys", () => {
    const name = "LineChart";
    props(name, { title: "t", yFormat: "percent", showLegend: true }, true);
    props(name, { yFormat: "currency", showLegend: false }, true);
    props(name, { title: "" }, false);
    props(name, { title: "t".repeat(81) }, false);
    props(name, { yFormat: "euro" }, false);
    props(name, { showLegend: "yes" }, false);
    props(name, { format: "number" }, false);
  });
  it("BarChart: title, yFormat, categoryOrder, summable, top 3..20, strict keys", () => {
    props("BarChart", {}, true);
    props("BarChart", { title: "t", yFormat: "percent", categoryOrder: "natural", summable: true, top: 7 }, true);
    for (const top of [3, 20]) props("BarChart", { top }, true);
    for (const top of [2, 21, 5.5, "5"]) props("BarChart", { top }, false);
    props("BarChart", { categoryOrder: "value_asc" }, false);
    props("BarChart", { summable: "yes" }, false);
    for (const removed of [{ variant: "stacked" }, { variant: "default" }, { showLegend: true }]) props("BarChart", removed, false);
    props("BarChart", { title: "" }, false);
    props("BarChart", { yFormat: "euro" }, false);
  });
  it("DataTable columns: 1 to 8 objects, label 1 to 24 characters, priority 1 to 3", () => {
    const c = (i: number) => ({ field: `c${i}`, label: `C${i}`, type: "text", priority: 1 });
    props("DataTable", { columns: [c(0)] }, true);
    props("DataTable", { columns: repeat(8, c) }, true);
    props("DataTable", { columns: [] }, false);
    props("DataTable", { columns: repeat(9, c) }, false);
    props("DataTable", {}, false);
    props("DataTable", { columns: ["name"] }, false);
    props("DataTable", { columns: [{ ...c(0), field: "Bad" }] }, false);
    props("DataTable", { columns: [{ ...c(0), label: "" }] }, false);
    props("DataTable", { columns: [{ ...c(0), label: "l".repeat(24) }] }, true);
    props("DataTable", { columns: [{ ...c(0), label: "l".repeat(25) }] }, false);
    props("DataTable", { columns: [{ ...c(0), label: "a\nb" }] }, false);
    for (const type of ["text", "number", "currency", "percent", "date", "delta"]) props("DataTable", { columns: [{ ...c(0), type }] }, true);
    props("DataTable", { columns: [{ ...c(0), type: "bar" }] }, false);
    for (const priority of [1, 2, 3]) props("DataTable", { columns: [{ ...c(0), priority }] }, true);
    for (const priority of [0, 4, 1.5]) props("DataTable", { columns: [{ ...c(0), priority }] }, false);
    props("DataTable", { columns: [{ ...c(0), colour: "red" }] }, false);
    props("DataTable", { columns: [c(0)], pageSize: 10 }, false);
  });
  it("DataTable sort and threshold", () => {
    const columns = [{ field: "a", label: "A", type: "number", priority: 1 }];
    props("DataTable", { columns, sort: { field: "a", direction: "desc" } }, true);
    props("DataTable", { columns, sort: { field: "a", direction: "up" } }, false);
    props("DataTable", { columns, sort: { field: "a" } }, false);
    props("DataTable", { columns, threshold: { field: "a", value: 10.5, direction: "above" } }, true);
    props("DataTable", { columns, threshold: { field: "a", value: -3, direction: "below" } }, true);
    props("DataTable", { columns, threshold: { field: "a", value: "10", direction: "above" } }, false);
    props("DataTable", { columns, threshold: { field: "a", value: null, direction: "above" } }, false);
    props("DataTable", { columns, threshold: { field: "a", value: 1, direction: "over" } }, false);
  });
  it("Filter: control enum, label length, targets 1 to 23 widget ids, no title", () => {
    const f = { label: "Stage", control: "select" };
    for (const control of ["select", "multiselect", "date_range"]) props("Filter", { ...f, control }, true);
    props("Filter", { ...f, control: "radio" }, false);
    props("Filter", { ...f, label: "" }, false);
    props("Filter", { ...f, label: "l".repeat(80) }, true);
    props("Filter", { ...f, label: "l".repeat(81) }, false);
    props("Filter", { ...f, targets: ["leads-total"] }, true);
    props("Filter", { ...f, targets: ids(23) }, true);
    props("Filter", { ...f, targets: ids(24) }, false);
    props("Filter", { ...f, targets: [] }, false);
    props("Filter", { ...f, targets: ["Bad Id"] }, false);
    props("Filter", { ...f, title: "x" }, false);
  });
});

describe("KpiCard polarity", () => {
  const withProps = (props: Record<string, unknown>) => ({ ...widget0(), props: { ...(widget0() as { props: object }).props, ...props } });
  it.each([
    ["higher_is_better", true],
    ["lower_is_better", true],
    ["neutral", true],
    ["good", false],
    ["", false],
    [1, false],
  ])("polarity %j is accepted: %s", (polarity, accepted) => verdict(widgetSchema, withProps({ polarity }), accepted));
  it("is optional", () => verdict(widgetSchema, withProps({}), true));
});
