import { describe, expect, it } from "vitest";
import { issueCodes, validateDashboard, validateWidget, type ValidationIssue } from "../src/index.js";
import { EXAMPLE, SCHEMA, STAGE_FILTER, clone, mutate, withWidgets } from "./helpers.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Fail = { ok: false; errors: ValidationIssue[]; truncated: boolean };
const run = (doc: unknown, schema?: typeof SCHEMA): Fail => {
  const r = schema ? validateDashboard(doc, { schema }) : validateDashboard(doc);
  if (r.ok) throw new Error("expected failure");
  return r;
};
const errs = (doc: unknown, schema?: typeof SCHEMA) => run(doc, schema).errors;
const col = (field: string) => ({ field, label: field, type: "text", priority: 1 });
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
  it("accepts a dashboard with no widgets, with or without a schema (a new dashboard of the chat panel starts empty)", () => {
    const empty = { version: 2, title: "New dashboard", widgets: [] };
    expect(validateDashboard(empty)).toEqual({ ok: true, value: empty });
    expect(validateDashboard(empty, { schema: SCHEMA, requireReason: true })).toEqual({ ok: true, value: empty });
  });
  it("accepts a frozen input", () => {
    expect(validateDashboard(deepFreeze(clone(EXAMPLE))).ok).toBe(true);
  });
  it("never throws", () => {
    let deep: unknown[] = [];
    for (let i = 0; i < 100000; i++) deep = [deep];
    const cyclic: Record<string, unknown> = { version: 2, title: "t", widgets: [] };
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
    const input = JSON.parse('{"version":2,"title":"t","widgets":[],"__proto__":{"polluted":true}}');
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
    const got = [1, 0, -1, "1", 1.5].map((v) => errs(mutate(["/version", v]))[0]);
    expect(got).toMatchObject([
      { code: "unsupported_version", path: "/version", expected: 2, received: 1 },
      { code: "unsupported_version", received: 0 },
      { code: "unsupported_version", received: -1 },
      { code: "invalid_type", path: "/version", expected: "integer", received: "string" },
      { code: "invalid_type", path: "/version", expected: "integer", received: "number" },
    ]);
  });
  it("a wrong version stops widget checks", () => {
    const doc = mutate(["/version", 1], ["/widgets/0/colour", 1]);
    expect(errs(doc)).toMatchObject([{ code: "unsupported_version" }]);
    expect(errs(doc)).toHaveLength(1);
  });
  it("too many widgets", () => {
    const doc = { version: 2, title: "t", widgets: Array.from({ length: 25 }, () => ({})) };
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
      { code: "invalid_value", path: "/widgets/0/query/measures/0/agg", allowed: ["count", "count_distinct", "sum", "avg", "min", "max", "sum_last"], received: "median" },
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
    expect(errs(mutate(["/widgets/3/query/dimensions", []], ["/widgets/3/query/orderBy", []]))).toContainEqual(
      expect.objectContaining({ code: "data_requirement", path: "/widgets/3/query", expected: { min: 1 }, received: 0 }),
    );
  });
  it("duplicate alias", () => {
    expect(errs(mutate(["/widgets/3/query/dimensions/1/alias", "name"]))).toContainEqual(
      expect.objectContaining({ code: "duplicate_alias", path: "/widgets/3/query/dimensions/1/alias", received: "name" }),
    );
  });
  it("orderBy names no alias", () => {
    expect(errs(mutate(["/widgets/1/query/orderBy/0/by", "nope"]))).toMatchObject([
      { code: "unknown_alias", path: "/widgets/1/query/orderBy/0/by", allowed: ["lead_count", "month"], received: "nope" },
    ]);
  });
  it("table columns", () => {
    expect(errs(mutate(["/widgets/3/props/columns", ["name", "nope", "name"].map((field) => col(field))], ["/widgets/3/props/sort", undefined])).map(({ code, path, allowed, received }) => ({ code, path, allowed, received }))).toEqual([
      { code: "unknown_alias", path: "/widgets/3/props/columns/1/field", allowed: ["name", "stage", "created"], received: "nope" },
      { code: "duplicate_value", path: "/widgets/3/props/columns/2/field", allowed: undefined, received: "name" },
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
    const doc = { version: 2, title: "t", widgets: [f1, f2] };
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
    if (!r.ok) expect(r.errors).toMatchObject([{ code: "type_mismatch", path: "/widgets/2/query/filters/0/value", expected: "timestamp", received: "string",
      message: "The value does not fit a timestamp column. Write it as ISO 8601: 2025-02-01 or 2025-02-01T00:00:00Z." }]);
  });
  it("a date column names its format; other types do not", () => {
    const schema = clone(SCHEMA) as Any;
    schema.sources.crm.tables[0].columns.push({ name: "due_on", type: "date" });
    const date = errs(mutate(["/widgets/2/query/filters", [{ field: "due_on", op: "gte", value: "next week" }]]), schema);
    expect(date).toMatchObject([{ code: "type_mismatch", expected: "date", message: "The value does not fit a date column. Write it as ISO 8601: 2025-02-01." }]);
    const num = errs(mutate(["/widgets/2/query/filters", [{ field: "amount", op: "gt", value: "x" }]]), SCHEMA);
    expect(num).toMatchObject([{ code: "type_mismatch", message: "The value does not fit a number column." }]);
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
    version: 2, title: "t",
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
    const many = run({ version: 2, title: "t", widgets: Array.from({ length: 100000 }, () => ({})) });
    const huge = run({ version: 2, title: "x".repeat(10_000_000), widgets: [] });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(many.errors).toHaveLength(1);
    expect(huge.errors[0]).toMatchObject({ code: "too_big", path: "/title" });
  });
});

describe("validateWidget", () => {
  const widget = () => clone(EXAMPLE.widgets[2]!);
  const others = () => EXAMPLE.widgets.filter((w) => w.id !== "leads-by-stage");
  it("valid replacement", () => {
    const w = { ...widget(), props: { title: "Stages", categoryOrder: "natural" } };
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

describe("hostile values inside a widget", () => {
  it("never throws and reports at least one issue", () => {
    let deep: unknown = {};
    for (let i = 0; i < 100_000; i++) deep = { a: deep };
    const getter = clone(EXAMPLE.widgets[0]!);
    Object.defineProperty(getter.props, "title", { enumerable: true, get: () => { throw new Error("getter boom"); } });
    const boom = () => { throw new Error("proxy boom"); };
    const proxy = new Proxy({}, { ownKeys: boom, get: boom });
    const w0 = (f: (w: Record<string, Any>) => void) => {
      const w = clone(EXAMPLE.widgets[0]!) as unknown as Record<string, Any>;
      f(w);
      return w;
    };
    const widgets = [
      w0((w) => (w.props = deep)),
      w0((w) => (w.query.filters = [{ field: "f", op: "in", value: [deep] }])),
      getter,
      proxy,
      w0((w) => (w.confidence = 10n)),
      w0((w) => (w.props.title = Symbol("s"))),
    ];
    for (const w of widgets) {
      const a = validateDashboard({ ...clone(EXAMPLE), widgets: [w] });
      const b = validateWidget(w);
      expect(a.ok === false && a.errors.length).toBeGreaterThanOrEqual(1);
      expect(b.ok === false && b.errors.length).toBeGreaterThanOrEqual(1);
    }
    expect(() => validateDashboard(proxy)).not.toThrow();
  });
});

describe("issue fields", () => {
  it("a string in received is cut at 100 characters", () => {
    const i = errs(mutate(["/widgets/0/component", "G".repeat(150)])).find((x) => x.code === "unknown_component");
    expect(typeof i?.received).toBe("string");
    expect((i?.received as string).length).toBeLessThanOrEqual(100);
    expect(i?.received as string).toMatch(/^GGGG/);
  });
  it("allowed has at most 50 strings", () => {
    const columns = Array.from({ length: 60 }, (_, k) => ({ name: `c${k}`, type: "number" }));
    const schema = { sources: { crm: { tables: [{ name: "leads", columns }] } } } as unknown as typeof SCHEMA;
    const i = errs(mutate(["/widgets/1/query/dimensions/0/field", "nope"]), schema).find((x) => x.code === "unknown_column");
    expect(Array.isArray(i?.allowed) && i.allowed.length).toBeGreaterThan(0);
    expect((i?.allowed as string[]).length).toBeLessThanOrEqual(50);
  });
  it("widgetId is absent when the id is not a string of at most 40 characters", () => {
    for (const [id, code] of [["a".repeat(41), undefined], [5, "invalid_type"]] as const) {
      const all = errs(mutate(["/widgets/0/id", id]));
      expect(all.some((i) => i.path === "/widgets/0/id" && (code === undefined || i.code === code))).toBe(true);
      for (const i of all.filter((x) => x.widgetIndex === 0)) expect(i).not.toHaveProperty("widgetId");
    }
  });
  it("too_small carries the bound and the value", () => {
    expect(errs(mutate(["/widgets/0/layout/w", 0]))).toContainEqual(
      expect.objectContaining({ code: "too_small", path: "/widgets/0/layout/w", expected: 1, received: 0 }),
    );
    expect(errs(mutate(["/widgets/0/query/limit", 0]))).toContainEqual(
      expect.objectContaining({ code: "too_small", path: "/widgets/0/query/limit", expected: 1, received: 0 }),
    );
  });
});

describe("structurally invalid widgets", () => {
  it("get no semantic issues", () => {
    const doc = mutate(["/widgets/0/colour", "red"], ["/widgets/0/layout/w", 1], ["/widgets/0/query/measures", []]);
    expect(errs(doc).filter((i) => i.widgetIndex === 0)).toMatchObject([{ code: "unknown_key", path: "/widgets/0/colour" }]);
  });
  it("take no part in duplicate-id and overlap checks", () => {
    const doc = mutate(["/widgets/0/colour", "red"]);
    doc.widgets.push(clone(EXAMPLE.widgets[0]!));
    const all = errs(doc);
    expect(all.map((i) => i.code)).not.toContain("duplicate_id");
    expect(all.map((i) => i.code)).not.toContain("layout_overlap");
    expect(all).toMatchObject([{ code: "unknown_key", path: "/widgets/0/colour" }]);
  });
});

describe("more data requirements and aliases", () => {
  it("KpiCard dimension without bucket", () => {
    expect(errs(mutate(["/widgets/0/query/dimensions", [{ field: "stage", alias: "stage" }]]))).toMatchObject([
      { code: "data_requirement", path: "/widgets/0/query/dimensions/0", expected: "bucket" },
    ]);
  });
  it("too few measures and a measure on a Filter", () => {
    const k = mutate(["/widgets/0/query/measures", []], ["/widgets/0/query/dimensions", [{ field: "created_at", bucket: "month", alias: "m" }]]);
    expect(errs(k)).toContainEqual(expect.objectContaining({ code: "data_requirement", path: "/widgets/0/query/measures", expected: { min: 1, max: 1 }, received: 0 }));
    const f = { ...clone(STAGE_FILTER), layout: { col: 0, row: 0, w: 3, h: 1 } };
    f.query.measures = [{ agg: "count", alias: "n" }] as never;
    expect(errs({ version: 2, title: "t", widgets: [f] })).toContainEqual(
      expect.objectContaining({ code: "data_requirement", path: "/widgets/0/query/measures", expected: { min: 0, max: 0 }, received: 1 }),
    );
  });
  it("a dimension alias equal to a measure alias is the duplicate (measures first)", () => {
    expect(errs(mutate(["/widgets/2/query/dimensions/0/alias", "lead_count"], ["/widgets/2/query/orderBy", []]))).toContainEqual(
      expect.objectContaining({ code: "duplicate_alias", path: "/widgets/2/query/dimensions/0/alias", received: "lead_count" }),
    );
  });
  it("a repeated filter target is duplicate_value", () => {
    const doc = filterAbove();
    doc.widgets[4]!.props = { label: "Stage", control: "select", targets: ["leads-total", "leads-total"] };
    expect(errs(doc)).toContainEqual(expect.objectContaining({ code: "duplicate_value", path: "/widgets/4/props/targets/1", received: "leads-total" }));
  });
});

describe("more schema-aware rules", () => {
  const withFilters = (filters: unknown[]) => mutate(["/widgets/2/query/filters", filters]);
  const columns = ["id", "name", "stage", "amount", "created_at", "closed"];
  const has = (doc: unknown, want: Record<string, unknown>, schema = SCHEMA) =>
    expect(errs(doc, schema)).toContainEqual(expect.objectContaining(want));
  it("names are compared case-sensitively", () => {
    has(mutate(["/widgets/0/query/table", "Leads"]), { code: "unknown_table", path: "/widgets/0/query/table" });
    has(mutate(["/widgets/3/query/dimensions/0/field", "Name"]), { code: "unknown_column", path: "/widgets/3/query/dimensions/0/field" });
  });
  it("unknown columns are found in measures and filters too", () => {
    has(mutate(["/widgets/0/query/measures/0", { agg: "count", field: "nope", alias: "lead_count" }]), {
      code: "unknown_column",
      path: "/widgets/0/query/measures/0/field",
    });
    has(withFilters([{ field: "nope", op: "is_null" }]), { code: "unknown_column", path: "/widgets/2/query/filters/0/field" });
  });
  it("measure type rules: avg needs number, min/max take number, date or timestamp, counts fit any", () => {
    const m = (agg: string, field: string) => mutate(["/widgets/0/query/measures/0", { agg, field, alias: "lead_count" }]);
    has(m("avg", "closed"), { code: "type_mismatch", path: "/widgets/0/query/measures/0/field", allowed: ["number"], received: "boolean" });
    const minText = errs(m("min", "name"), SCHEMA).find((i) => i.code === "type_mismatch");
    expect([...((minText?.allowed as string[]) ?? [])].sort()).toEqual(["date", "number", "timestamp"]);
    expect(minText?.received).toBe("text");
    for (const [agg, field] of [["max", "created_at"], ["min", "amount"], ["count", "name"], ["count_distinct", "closed"], ["sum", "amount"]] as const)
      expect(validateDashboard(m(agg, field), { schema: SCHEMA }).ok, `${agg}(${field})`).toBe(true);
  });
  it("after an op misfit the value of that condition is not checked", () => {
    expect(errs(withFilters([{ field: "stage", op: "gt", value: 5 }]), SCHEMA)).toMatchObject([
      { code: "type_mismatch", path: "/widgets/2/query/filters/0/op" },
    ]);
  });
  it("op table: contains on number, gt on boolean, null checks everywhere", () => {
    has(withFilters([{ field: "amount", op: "contains", value: "1" }]), {
      code: "type_mismatch", path: "/widgets/2/query/filters/0/op", allowed: ["text"], received: "number",
    });
    has(withFilters([{ field: "closed", op: "gt", value: true }]), {
      code: "type_mismatch", path: "/widgets/2/query/filters/0/op", allowed: ["number", "date", "timestamp"], received: "boolean",
    });
    for (const field of columns)
      for (const op of ["is_null", "is_not_null"]) expect(validateDashboard(withFilters([{ field, op }]), { schema: SCHEMA }).ok, `${field} ${op}`).toBe(true);
    for (const [field, op, value] of [["stage", "starts_with", "n"], ["stage", "in", ["new", "won"]], ["closed", "eq", true], ["closed", "not_in", [false]],
      ["amount", "between", [1, 10]], ["created_at", "lt", "2026-01-31"]] as const)
      expect(validateDashboard(withFilters([{ field, op, value }]), { schema: SCHEMA }).ok, `${field} ${op}`).toBe(true);
  });
  it("a column of type other supports only is_null and is_not_null", () => {
    const schema = clone(SCHEMA) as Any;
    schema.sources.crm.tables[0].columns.push({ name: "blob", type: "other" });
    has(withFilters([{ field: "blob", op: "eq", value: "x" }]), { code: "type_mismatch", path: "/widgets/2/query/filters/0/op", received: "other" }, schema);
    expect(validateDashboard(withFilters([{ field: "blob", op: "is_null" }]), { schema }).ok).toBe(true);
  });
  it("boolean and text values must have their JSON type", () => {
    has(withFilters([{ field: "closed", op: "eq", value: "true" }]), {
      code: "type_mismatch", path: "/widgets/2/query/filters/0/value", expected: "boolean", received: "string",
    });
    has(withFilters([{ field: "stage", op: "in", value: ["a", 1] }]), {
      code: "type_mismatch", path: "/widgets/2/query/filters/0/value/1", expected: "text", received: "number",
    });
  });
  it("date forms: leap day with offset and minutes with Z pass; month 13, 29 Feb 2025 and a number fail", () => {
    for (const v of ["2024-02-29T00:00:00-05:00", "2026-01-31T23:59Z"])
      expect(validateDashboard(withFilters([{ field: "created_at", op: "gte", value: v }]), { schema: SCHEMA }).ok, v).toBe(true);
    for (const v of ["2026-13-01", "2025-02-29", 20260131])
      has(withFilters([{ field: "created_at", op: "gte", value: v }]), { code: "type_mismatch", path: "/widgets/2/query/filters/0/value" });
  });
});

describe("issue uniqueness", () => {
  it("at most one issue per (path, code) outside layout_overlap", () => {
    const withKeys = (widgets: number, keys: number) => ({
      version: 2,
      title: "t",
      widgets: Array.from({ length: widgets }, (_, k) => {
        const w = clone(EXAMPLE.widgets[0]!) as unknown as Record<string, unknown>;
        w["id"] = `w${k}`;
        w["layout"] = { col: 0, row: k * 2, w: 3, h: 2 };
        for (let j = 0; j < keys; j++) w[`x${j}`] = j;
        return w;
      }),
    });
    const doc = mutate(["/widgets/0/props/colour", "red"], ["/widgets/1/query/orderBy/0/by", "nope"], ["/widgets/3/props/columns", ["nope", "nope", "name"]]);
    for (const all of [errs(doc), errs(withKeys(24, 3))]) {
      const seen = new Set<string>();
      for (const i of all.filter((x) => x.code !== "layout_overlap")) {
        const k = `${i.path}\u0000${i.code}`;
        expect(seen.has(k), k).toBe(false);
        seen.add(k);
      }
    }
  });
});

describe("BarChart data rules", () => {
  const bar = (edit: (w: Any) => void) => {
    const doc = clone(EXAMPLE);
    edit(doc.widgets[2]!);
    return doc;
  };
  it("the fixture bar chart is valid, also with every prop", () => {
    expect(validateDashboard(EXAMPLE, { schema: SCHEMA }).ok).toBe(true);
    const doc = bar((w) => (w.props = { title: "t", yFormat: "number", categoryOrder: "natural", summable: true, top: 7 }));
    expect(validateDashboard(doc, { schema: SCHEMA }).ok).toBe(true);
  });
  it("two measures", () => {
    const doc = bar((w) => w.query.measures.push({ agg: "count", alias: "other" }));
    expect(errs(doc)).toContainEqual(expect.objectContaining({ code: "data_requirement", path: "/widgets/2/query/measures", expected: { min: 1, max: 1 }, received: 2 }));
  });
  it("a time dimension says to use a LineChart", () => {
    const doc = bar((w) => (w.query.dimensions[0].bucket = "month"));
    const e = errs(doc).find((i) => i.path === "/widgets/2/query/dimensions/0/bucket");
    expect(e).toMatchObject({ code: "data_requirement" });
    expect(e?.message).toContain("LineChart");
  });
  it("limit at most 50", () => {
    expect(errs(bar((w) => (w.query.limit = 200)))).toContainEqual(expect.objectContaining({ code: "data_requirement", path: "/widgets/2/query/limit", received: 200 }));
    expect(validateDashboard(bar((w) => (w.query.limit = 50)), { schema: SCHEMA }).ok).toBe(true);
  });
  it("a removed prop is named", () => {
    expect(errs(bar((w) => (w.props = { variant: "stacked" })))).toContainEqual(expect.objectContaining({ path: "/widgets/2/props/variant" }));
  });
  it("top out of range", () => {
    for (const top of [2, 21]) expect(errs(bar((w) => (w.props = { top })))).not.toHaveLength(0);
  });
});

describe("DataTable columns", () => {
  const delta = { field: "lead_count", label: "Leads, vs before", type: "delta", priority: 1, polarity: "higher_is_better", previous: "prior_count" };
  const table = (edit: (p: Any) => void) => {
    const doc = clone(EXAMPLE);
    const w = doc.widgets[3] as Any;
    w.query.measures = [{ agg: "count", alias: "lead_count" }, { agg: "count", alias: "prior_count" }];
    w.props.columns = [col("name"), { ...delta }];
    delete w.props.sort;
    edit(w.props);
    return doc;
  };
  it("a valid table with a delta, a sort and a threshold", () => {
    const ok = table((p) => {
      p.columns.push({ field: "prior_count", label: "Before", type: "number", priority: 2 });
      p.sort = { field: "lead_count", direction: "desc" };
      p.threshold = { field: "prior_count", value: 3, direction: "below" };
    });
    expect(validateDashboard(ok).ok).toBe(true);
  });
  it("a threshold on a text column", () => {
    const doc = table((p) => (p.threshold = { field: "name", value: 3, direction: "above" }));
    expect(errs(doc)).toContainEqual(expect.objectContaining({ path: "/widgets/3/props/threshold/field" }));
  });
  it("a field that is not in the query", () => {
    expect(errs(table((p) => p.columns.push(col("nope"))))).toContainEqual(expect.objectContaining({ code: "unknown_alias", path: "/widgets/3/props/columns/2/field" }));
  });
  it("duplicate fields", () => {
    expect(errs(table((p) => p.columns.push(col("name"))))).toContainEqual(expect.objectContaining({ code: "duplicate_value", path: "/widgets/3/props/columns/2/field" }));
    // the message says what to do, so a repair does not move the repeat to another column
    expect(errs(table((p) => p.columns.push(col("name")))).find((e) => e.code === "duplicate_value")?.message).toBe('"name" is listed twice; each column shows a different alias, so remove one of them.');
  });
  it("a null bucket says to leave the key out, not to pick a bucket", () => {
    const doc = clone(EXAMPLE) as Any;
    doc.widgets[2].query.dimensions[0].bucket = null;
    const e = errs(doc).find((x) => x.path === "/widgets/2/query/dimensions/0/bucket")!;
    expect(e).toMatchObject({ code: "invalid_value", received: null });
    expect(e.message).toMatch(/^Leave bucket out for a dimension that is not grouped by time; a time bucket is one of: hour, day, week, month, quarter, year\.$/);
    doc.widgets[2].query.dimensions[0].bucket = "fortnight";
    expect(errs(doc).find((x) => x.path === "/widgets/2/query/dimensions/0/bucket")!.message).toMatch(/^Must be one of: /);
  });
  it("a string length limit says characters, not a bare number", () => {
    const long = table((p) => (p.columns[0].label = "x".repeat(27)));
    expect(errs(long)).toContainEqual(expect.objectContaining({ code: "too_big", path: "/widgets/3/props/columns/0/label", message: "Must be at most 24 characters." }));
    const short = table((p) => (p.columns[0].label = ""));
    expect(errs(short)).toContainEqual(expect.objectContaining({ code: "too_small", path: "/widgets/3/props/columns/0/label", message: "Must be at least 1 character." }));
  });
  it("a delta without previous, with an unknown or own previous", () => {
    expect(errs(table((p) => delete p.columns[1].previous))).toContainEqual(expect.objectContaining({ code: "required", path: "/widgets/3/props/columns/1/previous" }));
    expect(errs(table((p) => (p.columns[1].previous = "name")))).toContainEqual(expect.objectContaining({ path: "/widgets/3/props/columns/1/previous" }));
    expect(errs(table((p) => (p.columns[1].previous = "lead_count")))).toContainEqual(expect.objectContaining({ path: "/widgets/3/props/columns/1/previous" }));
  });
  it("a previous measure that no column shows is valid", () => {
    expect(validateDashboard(table(() => undefined)).ok).toBe(true);
  });
  it("previous or polarity on another type", () => {
    expect(errs(table((p) => (p.columns[0].polarity = "neutral")))).toContainEqual(expect.objectContaining({ path: "/widgets/3/props/columns/0/polarity" }));
    expect(errs(table((p) => (p.columns[0].previous = "prior_count")))).toContainEqual(expect.objectContaining({ path: "/widgets/3/props/columns/0/previous" }));
  });
  it("sort by an unshown field", () => {
    expect(errs(table((p) => (p.sort = { field: "stage", direction: "asc" })))).toContainEqual(expect.objectContaining({ code: "unknown_alias", path: "/widgets/3/props/sort/field" }));
  });
  it("a threshold on an unshown field", () => {
    expect(errs(table((p) => (p.threshold = { field: "stage", value: 1, direction: "above" })))).toContainEqual(expect.objectContaining({ path: "/widgets/3/props/threshold/field" }));
  });
});

describe("a categorical Filter needs a column of at most 50 values", () => {
  const withDistinct = (distinct: Record<string, number>) => {
    const schema = clone(SCHEMA);
    for (const src of Object.values(schema.sources)) for (const t of src.tables) for (const c of t.columns) if (distinct[c.name] !== undefined) c.distinct = distinct[c.name]!;
    return schema;
  };
  const at = (d: Any) => d.widgets.findIndex((w: Any) => w.component === "Filter") as number;
  const doc = (control: string, field = "stage") => {
    const d = filterAbove() as Any;
    const f = d.widgets[at(d)];
    f.props = { label: "Filter", control };
    f.query.dimensions = [{ field, alias: field }];
    return d;
  };
  const issues = (d: unknown, schema: typeof SCHEMA) => {
    const r = validateDashboard(d, { schema });
    return r.ok ? [] : r.errors.filter((e) => e.code === "filter_too_many_values");
  };
  it("a select or multiselect on a column with about 312 values is refused, naming the column and the count", () => {
    for (const control of ["select", "multiselect"]) {
      const found = issues(doc(control), withDistinct({ stage: 312 }));
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ code: "filter_too_many_values", expected: 50, received: 312, path: `/widgets/${at(doc(control))}/query/dimensions/0/field` });
      expect(found[0]!.message).toContain("Leave this filter out");
    }
  });
  it("50 values is allowed, 51 is not", () => {
    expect(issues(doc("select"), withDistinct({ stage: 50 }))).toHaveLength(0);
    expect(issues(doc("select"), withDistinct({ stage: 51 }))).toHaveLength(1);
  });
  it("a column with no count is allowed", () => {
    expect(issues(doc("select"), SCHEMA)).toHaveLength(0);
  });
  it("a date_range filter and a widget that is not a Filter are not affected", () => {
    expect(issues(doc("date_range", "created_at"), withDistinct({ created_at: 900 }))).toHaveLength(0);
    expect(issues(clone(EXAMPLE), withDistinct({ amount: 900, name: 900 }))).toHaveLength(0); // a KpiCard or a table on a column with many values is fine
  });
  it("is a known issue code", () => {
    expect(issueCodes).toContain("filter_too_many_values");
  });
});
