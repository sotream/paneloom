import { describe, expect, it } from "vitest";
import { issueCodes, validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, SCHEMA, STAGE_FILTER, clone, mutate, withWidgets } from "./helpers.js";

type Fail = { ok: false; errors: ValidationIssue[]; truncated: boolean };
const run = (doc: unknown, schema?: typeof SCHEMA): Fail => {
  const r = schema ? validateDashboard(doc, { schema }) : validateDashboard(doc);
  if (r.ok) throw new Error("expected failure");
  return r;
};
const errs = (doc: unknown, schema?: typeof SCHEMA) => run(doc, schema).errors;
const deepFreeze = <T>(v: T): T => {
  if (typeof v === "object" && v !== null) for (const x of Object.values(v)) deepFreeze(x);
  return Object.freeze(v);
};
const filterAbove = () => {
  const doc = withWidgets({ ...clone(STAGE_FILTER), layout: { col: 0, row: 0, w: 3, h: 1 } });
  doc.widgets[0]!.layout = { col: 0, row: 1, w: 3, h: 2 };
  return doc;
};

describe("API and result shapes", () => {
  it("success is an independent deep copy", () => {
    const r = validateDashboard(EXAMPLE);
    expect(r).toEqual({ ok: true, value: EXAMPLE });
    if (!r.ok) return;
    expect(r.value).not.toBe(EXAMPLE);
    r.value.widgets[0]!.props = { title: "changed" };
    expect(EXAMPLE.widgets[0]!.props).toEqual({ title: "Leads", format: "number" });
  });
  it("accepts a frozen input", () => {
    expect(validateDashboard(deepFreeze(clone(EXAMPLE))).ok).toBe(true);
  });
  it("never throws", () => {
    let deep: unknown[] = [];
    for (let i = 0; i < 100000; i++) deep = [deep];
    const cyclic: Record<string, unknown> = { version: 1, title: "t", widgets: [] };
    cyclic["self"] = cyclic;
    const thrower = { get version(): number { throw new Error("boom"); }, title: "t", widgets: [] };
    const inputs = [undefined, null, 0, "", [], [[]], {}, { widgets: 5 }, Symbol("x"), () => 1, BigInt(1), thrower, deep, cyclic];
    for (const input of inputs) {
      for (const r of [validateDashboard(input), validateWidget(input)]) {
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
      }
    }
  });
  it("not an object", () => {
    expect(run(null).errors).toEqual([expect.objectContaining({ code: "invalid_type", path: "", expected: "object", received: "null" })]);
  });
  it("prototype key", () => {
    const input = JSON.parse('{"version":1,"title":"t","widgets":[],"__proto__":{"polluted":true}}');
    expect(errs(input)).toMatchObject([{ code: "unknown_key", path: "/__proto__" }]);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });
  it("pointer escaping", () => {
    const doc = clone(EXAMPLE);
    (doc.widgets[0]!.props as Record<string, unknown>)["a/b~c"] = 1;
    expect(errs(doc)).toContainEqual(expect.objectContaining({ code: "unknown_key", path: "/widgets/0/props/a~1b~0c" }));
  });
  it("messages stay one short line even when they echo input", () => {
    const doc = clone(EXAMPLE);
    const props = doc.widgets[0]!.props as Record<string, unknown>;
    props["a\nb" + "x".repeat(1000)] = 1;
    const e = errs(doc);
    expect(e).toHaveLength(1);
    expect(e[0]!.message).toMatch(/^[^\n]{1,300}$/);
  });
  it("issue fields", () => {
    const keys = ["code", "path", "message", "widgetIndex", "widgetId", "expected", "received", "allowed"];
    const docs = [mutate(["/widgets/0/props/format", "euro"], ["/widgets/1/query/orderBy/0/by", "nope"], ["/title", ""]), {}];
    for (const d of docs)
      for (const i of errs(d)) {
        expect(issueCodes).toContain(i.code);
        expect(i.path === "" || i.path.startsWith("/")).toBe(true);
        expect(i.message).toMatch(/^[^\n]{1,300}$/);
        expect(Object.keys(i).every((k) => keys.includes(k))).toBe(true);
      }
  });
});

describe("structural issues", () => {
  it("empty object", () => {
    expect(errs({}).map(({ code, path }) => ({ code, path }))).toEqual([
      { code: "required", path: "/title" }, { code: "required", path: "/version" }, { code: "required", path: "/widgets" },
    ]);
  });
  it("version problems", () => {
    const got = [2, 0, -1, "1", 1.5].map((v) => errs(mutate(["/version", v]))[0]);
    expect(got).toMatchObject([
      { code: "unsupported_version", path: "/version", expected: 1, received: 2 },
      { code: "unsupported_version", received: 0 },
      { code: "unsupported_version", received: -1 },
      { code: "invalid_type", path: "/version", expected: "integer", received: "string" },
      { code: "invalid_type", path: "/version", expected: "integer", received: "number" },
    ]);
  });
  it("a wrong version stops widget checks", () => {
    const doc = mutate(["/version", 2], ["/widgets/0/colour", 1]);
    expect(errs(doc)).toMatchObject([{ code: "unsupported_version" }]);
    expect(errs(doc)).toHaveLength(1);
  });
  it("too many widgets", () => {
    const doc = { version: 1, title: "t", widgets: Array.from({ length: 25 }, () => ({})) };
    expect(errs(doc)).toMatchObject([{ code: "too_big", path: "/widgets", expected: 24, received: 25 }]);
    expect(errs(doc)).toHaveLength(1);
  });
  it("unknown component", () => {
    expect(errs(mutate(["/widgets/0/component", "Gauge"]))).toEqual([
      expect.objectContaining({
        code: "unknown_component", path: "/widgets/0/component", received: "Gauge", widgetIndex: 0, widgetId: "leads-total",
        allowed: ["KpiCard", "LineChart", "BarChart", "DataTable", "Filter"],
      }),
    ]);
  });
  it("component of the wrong type or missing", () => {
    expect(errs(mutate(["/widgets/0/component", 7]))).toMatchObject([{ code: "invalid_type", path: "/widgets/0/component", expected: "string", received: "number" }]);
    expect(errs(mutate(["/widgets/0/component", undefined]))).toMatchObject([{ code: "required", path: "/widgets/0/component" }]);
  });
  it("enum value", () => {
    expect(errs(mutate(["/widgets/0/props/format", "euro"]))).toEqual([
      expect.objectContaining({
        code: "invalid_value", path: "/widgets/0/props/format", allowed: ["number", "percent", "currency"], received: "euro", widgetIndex: 0, widgetId: "leads-total",
      }),
    ]);
  });
  it("missing required prop and unknown prop", () => {
    const e = errs(mutate(["/widgets/0/props", { format: "number", colour: "red" }]));
    expect(e.map(({ code, path }) => ({ code, path }))).toEqual([
      { code: "unknown_key", path: "/widgets/0/props/colour" }, { code: "required", path: "/widgets/0/props/title" },
    ]);
  });
  it("numeric ranges", () => {
    const e = errs(mutate(["/widgets/0/layout/col", 12], ["/widgets/1/confidence", 1.5]));
    expect(e).toContainEqual(expect.objectContaining({ code: "too_big", path: "/widgets/0/layout/col", expected: 11, received: 12 }));
    expect(e).toContainEqual(expect.objectContaining({ code: "too_big", path: "/widgets/1/confidence", expected: 1, received: 1.5 }));
  });
  it("wrong id", () => {
    expect(errs(mutate(["/widgets/0/id", "Bad Id"]))).toEqual([
      expect.objectContaining({ code: "invalid_value", path: "/widgets/0/id", received: "Bad Id", widgetIndex: 0, widgetId: "Bad Id" }),
    ]);
  });
  it("measure without field", () => {
    expect(errs(mutate(["/widgets/0/query/measures/0", { agg: "sum", alias: "lead_count" }]))).toMatchObject([
      { code: "required", path: "/widgets/0/query/measures/0/field" },
    ]);
  });
  it("unknown agg", () => {
    expect(errs(mutate(["/widgets/0/query/measures/0/agg", "median"]))).toMatchObject([
      { code: "invalid_value", path: "/widgets/0/query/measures/0/agg", allowed: ["count", "count_distinct", "sum", "avg", "min", "max"], received: "median" },
    ]);
  });
  it("filter condition errors", () => {
    expect(errs(mutate(["/widgets/2/query/filters", [{ field: "amount", op: "like", value: "a" }]]))).toEqual([
      expect.objectContaining({
        code: "invalid_value", path: "/widgets/2/query/filters/0/op", received: "like",
        allowed: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "in", "not_in", "between", "is_null", "is_not_null"],
      }),
    ]);
  });
  it("between needs two values", () => {
    expect(errs(mutate(["/widgets/2/query/filters", [{ field: "amount", op: "between", value: [1, 2, 3] }]]))).toContainEqual(
      expect.objectContaining({ code: "too_big", path: "/widgets/2/query/filters/0/value", expected: 2, received: 3 }),
    );
  });
  it("null filter value", () => {
    expect(errs(mutate(["/widgets/2/query/filters", [{ field: "a", op: "eq", value: null }]]))).toMatchObject([
      { code: "invalid_type", path: "/widgets/2/query/filters/0/value", received: "null" },
    ]);
  });
  it("control character in text", () => {
    const e = errs(mutate(["/title", "A\nB"]));
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ code: "invalid_value", path: "/title" });
    expect(e[0]).not.toHaveProperty("received");
  });
  it("a structural error isolates the widget", () => {
    const e = errs(mutate(["/widgets/0/colour", 1], ["/widgets/2/layout", { col: 0, row: 3, w: 6, h: 3 }]));
    expect(e.map((i) => i.code)).toEqual(["unknown_key", "layout_overlap"]);
  });
});

describe("semantic rules", () => {
  it("duplicate id", () => {
    expect(errs(mutate(["/widgets/1/id", "leads-total"]))).toEqual([
      expect.objectContaining({ code: "duplicate_id", path: "/widgets/1/id", received: "leads-total", widgetIndex: 1, widgetId: "leads-total" }),
    ]);
  });
  it("too few dimensions", () => {
    expect(errs(mutate(["/widgets/1/query/dimensions", []], ["/widgets/1/query/orderBy", []]))).toMatchObject([
      { code: "data_requirement", path: "/widgets/1/query/dimensions", expected: { min: 1, max: 1 }, received: 0 },
    ]);
  });
  it("line chart needs a bucket", () => {
    expect(errs(mutate(["/widgets/1/query/dimensions/0", { field: "created_at", alias: "month" }]))).toMatchObject([
      { code: "data_requirement", path: "/widgets/1/query/dimensions/0", expected: "bucket" },
    ]);
  });
  it("too many measures for a KPI", () => {
    const m = [...EXAMPLE.widgets[0]!.query.measures, { agg: "sum", field: "amount", alias: "total" }];
    expect(errs(mutate(["/widgets/0/query/measures", m]))).toMatchObject([
      { code: "data_requirement", path: "/widgets/0/query/measures", expected: { min: 1, max: 1 }, received: 2 },
    ]);
  });
  it("too many columns", () => {
    const measures = Array.from({ length: 7 }, (_, i) => ({ agg: "count", alias: `m${i}` }));
    const dimensions = Array.from({ length: 6 }, (_, i) => ({ field: "name", alias: `d${i}` }));
    expect(errs(mutate(["/widgets/3/query/measures", measures], ["/widgets/3/query/dimensions", dimensions], ["/widgets/3/query/orderBy", []]))).toContainEqual(
      expect.objectContaining({ code: "data_requirement", path: "/widgets/3/query", expected: { max: 12 }, received: 13 }),
    );
  });
  it("empty query", () => {
    expect(errs(mutate(["/widgets/3/query/dimensions", []], ["/widgets/3/query/orderBy", []]))).toMatchObject([
      { code: "data_requirement", path: "/widgets/3/query", expected: { min: 1 }, received: 0 },
    ]);
  });
  it("duplicate alias", () => {
    expect(errs(mutate(["/widgets/3/query/dimensions/1/alias", "name"]))).toMatchObject([
      { code: "duplicate_alias", path: "/widgets/3/query/dimensions/1/alias", received: "name" },
    ]);
  });
  it("orderBy names no alias", () => {
    expect(errs(mutate(["/widgets/1/query/orderBy/0/by", "nope"]))).toMatchObject([
      { code: "unknown_alias", path: "/widgets/1/query/orderBy/0/by", allowed: ["lead_count", "month"], received: "nope" },
    ]);
  });
  it("table columns", () => {
    expect(errs(mutate(["/widgets/3/props/columns", ["name", "nope", "name"]])).map(({ code, path, allowed, received }) => ({ code, path, allowed, received }))).toEqual([
      { code: "unknown_alias", path: "/widgets/3/props/columns/1", allowed: ["name", "stage", "created"], received: "nope" },
      { code: "duplicate_value", path: "/widgets/3/props/columns/2", allowed: undefined, received: "name" },
    ]);
  });
  it("filter targets", () => {
    const doc = filterAbove();
    (doc.widgets[4]!.props as Record<string, unknown>)["targets"] = ["stage-filter", "nope", "leads-by-stage"];
    expect(errs(doc)).toMatchObject([
      { code: "invalid_target", path: "/widgets/4/props/targets/0", allowed: ["leads-total", "leads-per-month", "leads-by-stage", "recent-leads"], received: "stage-filter" },
      { code: "invalid_target", path: "/widgets/4/props/targets/1", received: "nope" },
    ]);
    expect(errs(doc)).toHaveLength(2);
  });
  it("targeting another filter", () => {
    const f1 = { ...clone(STAGE_FILTER), id: "f1", layout: { col: 0, row: 0, w: 3, h: 1 }, props: { label: "A", control: "select", targets: ["f2"] } };
    const f2 = { ...clone(STAGE_FILTER), id: "f2", layout: { col: 3, row: 0, w: 3, h: 1 } };
    const doc = { version: 1, title: "t", widgets: [f1, f2] };
    expect(errs(doc)).toContainEqual(expect.objectContaining({ code: "invalid_target", path: "/widgets/0/props/targets/0" }));
  });
  it("filter query shape", () => {
    const doc = filterAbove();
    doc.widgets[4]!.query.dimensions[0]!.bucket = "day";
    expect(errs(doc)).toContainEqual(expect.objectContaining({ code: "data_requirement", path: "/widgets/4/query/dimensions/0/bucket", expected: "no bucket" }));
  });
});

describe("schema-aware checks", () => {
  it("unknown source", () => {
    expect(errs(mutate(["/widgets/0/query/source", "erp"]), SCHEMA)).toMatchObject([
      { code: "unknown_source", path: "/widgets/0/query/source", allowed: ["crm"], received: "erp" },
    ]);
  });
  it("unknown table", () => {
    expect(errs(mutate(["/widgets/0/query/table", "leadz"]), SCHEMA)).toMatchObject([
      { code: "unknown_table", path: "/widgets/0/query/table", allowed: ["leads"], received: "leadz" },
    ]);
  });
  it("unknown column", () => {
    expect(errs(mutate(["/widgets/1/query/dimensions/0/field", "createdat"]), SCHEMA)).toMatchObject([
      { code: "unknown_column", path: "/widgets/1/query/dimensions/0/field", allowed: ["id", "name", "stage", "amount", "created_at", "closed"], received: "createdat" },
    ]);
  });
  it("column names are not interpreted", () => {
    const doc = mutate(["/widgets/1/query/dimensions/0/field", "created_at; DROP TABLE leads"]);
    expect(validateDashboard(doc).ok).toBe(true);
    expect(errs(doc, SCHEMA)).toHaveLength(1);
    expect(errs(doc, SCHEMA)[0]!.code).toBe("unknown_column");
  });
  it("prototype names are not sources", () => {
    expect(errs(mutate(["/widgets/0/query/source", "__proto__"]), SCHEMA)[0]!.code).toBe("unknown_source");
    expect(errs(mutate(["/widgets/0/query/source", "constructor"]), SCHEMA)[0]!.code).toBe("unknown_source");
  });
  it("without a schema the checks are skipped", () => {
    expect(validateDashboard(mutate(["/widgets/0/query/table", "leadz"])).ok).toBe(true);
  });
  it("sum of text", () => {
    expect(errs(mutate(["/widgets/0/query/measures/0", { agg: "sum", field: "stage", alias: "lead_count" }]), SCHEMA)).toMatchObject([
      { code: "type_mismatch", path: "/widgets/0/query/measures/0/field", allowed: ["number"], received: "text" },
    ]);
  });
  it("bucket on text", () => {
    expect(errs(mutate(["/widgets/1/query/dimensions/0/field", "stage"]), SCHEMA)).toMatchObject([
      { code: "type_mismatch", path: "/widgets/1/query/dimensions/0/field", allowed: ["date", "timestamp"], received: "text" },
    ]);
  });
  it("operator does not fit", () => {
    expect(errs(mutate(["/widgets/2/query/filters", [{ field: "stage", op: "gte", value: "a" }]]), SCHEMA)).toMatchObject([
      { code: "type_mismatch", path: "/widgets/2/query/filters/0/op", allowed: ["number", "date", "timestamp"], received: "text" },
    ]);
  });
  it("value does not fit", () => {
    expect(errs(mutate(["/widgets/2/query/filters", [{ field: "amount", op: "eq", value: "abc" }]]), SCHEMA)).toMatchObject([
      { code: "type_mismatch", path: "/widgets/2/query/filters/0/value", expected: "number", received: "string" },
    ]);
  });
  it.each([
    ["2026-01-31", true], ["2026-01-31T10:30:00Z", true], ["2026-01-31T10:30:00.123+02:00", true], ["2024-02-29", true],
    ["2026-02-30", false], ["yesterday", false], ["2026-1-1", false], ["2026-01-31T25:00", false],
  ])("date %s -> %s", (value, ok) => {
    const doc = mutate(["/widgets/2/query/filters", [{ field: "created_at", op: "gte", value }]]);
    const r = validateDashboard(doc, { schema: SCHEMA });
    expect(r.ok).toBe(ok);
    if (!r.ok) expect(r.errors).toMatchObject([{ code: "type_mismatch", path: "/widgets/2/query/filters/0/value", expected: "timestamp", received: "string" }]);
  });
  it("list and range values", () => {
    expect(errs(mutate(["/widgets/2/query/filters", [{ field: "amount", op: "between", value: [1, "x"] }]]), SCHEMA)).toMatchObject([
      { code: "type_mismatch", path: "/widgets/2/query/filters/0/value/1", expected: "number", received: "string" },
    ]);
  });
  it("is_null fits every column", () => {
    expect(validateDashboard(mutate(["/widgets/2/query/filters", [{ field: "stage", op: "is_null" }]]), { schema: SCHEMA }).ok).toBe(true);
  });
  it("date range control", () => {
    const w = { ...clone(STAGE_FILTER), props: { label: "Created", control: "date_range" } };
    const r = validateWidget(w, { schema: SCHEMA });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toMatchObject([{ code: "type_mismatch", path: "/query/dimensions/0/field", allowed: ["date", "timestamp"], received: "text", widgetId: "stage-filter" }]);
  });
  it("a failed level hides deeper ones", () => {
    const doc = mutate(["/widgets/0/query/table", "leadz"], ["/widgets/0/query/measures/0", { agg: "sum", field: "nope", alias: "lead_count" }]);
    expect(errs(doc, SCHEMA).map((i) => i.code)).toEqual(["unknown_table"]);
  });
});

describe("ordering, truncation, determinism", () => {
  it("order", () => {
    const e = errs(mutate(["/widgets/2/query/orderBy/0/by", "nope"], ["/widgets/0/props/format", "euro"], ["/title", ""]));
    expect(e.map((i) => i.path)).toEqual(["/title", "/widgets/0/props/format", "/widgets/2/query/orderBy/0/by"]);
    expect(e[0]).not.toHaveProperty("widgetIndex");
  });
  const bad = (n: number) => ({
    version: 1, title: "t",
    widgets: Array.from({ length: n }, (_, i) => ({ ...clone(EXAMPLE.widgets[0]!), id: `w${i}`, a: 1, b: 1, c: 1 })),
  });
  it("truncation", () => {
    const r = run(bad(24));
    expect(r.errors).toHaveLength(50);
    expect(r.truncated).toBe(true);
  });
  it("exactly 50 is not truncated", () => {
    const r = run(bad(16)); // 16 widgets x 3 issues = 48, plus two more
    const doc = bad(16);
    (doc as Record<string, unknown>)["x"] = 1;
    (doc as Record<string, unknown>)["y"] = 1;
    expect(r.truncated).toBe(false);
    const r50 = run(doc);
    expect(r50.errors).toHaveLength(50);
    expect(r50.truncated).toBe(false);
  });
  it("determinism", () => {
    const doc = bad(3);
    expect(errs(doc)).toEqual(errs(doc));
  });
  it("bounded work", () => {
    const t0 = Date.now();
    const many = run({ version: 1, title: "t", widgets: Array.from({ length: 100000 }, () => ({})) });
    const huge = run({ version: 1, title: "x".repeat(10_000_000), widgets: [] });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(many.errors).toHaveLength(1);
    expect(huge.errors[0]).toMatchObject({ code: "too_big", path: "/title" });
  });
});

describe("validateWidget", () => {
  const widget = () => clone(EXAMPLE.widgets[2]!);
  const others = () => EXAMPLE.widgets.filter((w) => w.id !== "leads-by-stage");
  it("valid replacement", () => {
    const w = { ...widget(), props: { title: "Stages", variant: "horizontal" } };
    expect(validateWidget(w, { schema: SCHEMA, others: others() })).toEqual({ ok: true, value: w });
  });
  it("overlapping replacement", () => {
    const r = validateWidget({ ...widget(), layout: { col: 0, row: 3, w: 6, h: 3 } }, { others: others() });
    expect(r).toMatchObject({ ok: false, errors: [{ code: "layout_overlap", path: "/layout", received: { overlapsWith: "leads-per-month" }, widgetId: "leads-by-stage" }] });
    if (!r.ok) expect(r.errors[0]).not.toHaveProperty("widgetIndex");
  });
  it("id clash", () => {
    const r = validateWidget({ ...widget(), id: "leads-total" }, { others: others() });
    expect(r.ok === false && r.errors).toContainEqual(expect.objectContaining({ code: "duplicate_id", path: "/id", received: "leads-total" }));
  });
  it("others omitted", () => {
    expect(validateWidget({ ...widget(), id: "leads-total", layout: { col: 0, row: 0, w: 4, h: 3 } }).ok).toBe(true);
  });
  it("structural error path", () => {
    const r = validateWidget({ ...widget(), props: { title: "" } });
    expect(r).toMatchObject({ ok: false, errors: [{ code: "too_small", path: "/props/title", expected: 1, received: 0, widgetId: "leads-by-stage" }] });
    if (!r.ok) expect(r.errors[0]).not.toHaveProperty("widgetIndex");
  });
  it("targets with others", () => {
    const f = { ...clone(STAGE_FILTER), props: { label: "S", control: "select", targets: ["nope", "stage-filter"] } };
    const r = validateWidget(f, { others: EXAMPLE.widgets });
    expect(r.ok === false && r.errors.map((i) => i.path)).toEqual(["/props/targets/0", "/props/targets/1"]);
    const self = validateWidget(f);
    expect(self.ok === false && self.errors.map((i) => i.path)).toEqual(["/props/targets/1"]);
  });
});
