import { describe, expect, it } from "vitest";
import type { Schema } from "@paneloom/data";
import type { Widget } from "@paneloom/catalog";
import { applyFilters, filterText, parseFilters } from "../src/api/dashboard-filters.js";

const filterWidget = (id: string, control: string, field: string, extra: object = {}): Widget =>
  ({ id, component: "Filter", props: { label: field[0]!.toUpperCase() + field.slice(1), control, ...extra }, query: { source: "s", table: "leads", measures: [], dimensions: [{ field, alias: field }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 0, w: 2, h: 1 } }) as unknown as Widget;
const kpi = (table = "leads", filters: unknown[] = []): Widget =>
  ({ id: "k", component: "KpiCard", props: { title: "T" }, query: { source: "s", table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters, orderBy: [], limit: 1 }, layout: { col: 0, row: 1, w: 3, h: 2 } }) as unknown as Widget;
const schema = {
  tables: [
    { name: "leads", columns: [{ name: "stage", type: "text" }, { name: "amount", type: "number" }, { name: "closed", type: "boolean" }, { name: "created_at", type: "timestamp" }, { name: "api_token", type: "text" }] },
    { name: "notes", columns: [{ name: "body", type: "text" }] },
  ],
} as unknown as Schema;
const widgets = [filterWidget("stage-f", "select", "stage"), filterWidget("stage-m", "multiselect", "stage"), filterWidget("when", "date_range", "created_at"), kpi()];
const body = (...filters: unknown[]) => ({ filters });
const issuesOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    const err = e as { status: number; code: string; extra: { issues: { path: string }[] } };
    return { status: err.status, code: err.code, paths: err.extra.issues.map((i) => i.path) };
  }
  return null;
};

describe("parseFilters", () => {
  it("no body, no filters, or only empty values: nothing", () => {
    expect(parseFilters(undefined, widgets)).toEqual([]);
    expect(parseFilters(null, widgets)).toEqual([]);
    expect(parseFilters({}, widgets)).toEqual([]);
    expect(parseFilters(body({ filterId: "stage-f", value: "" }, { filterId: "stage-m", value: [] }, { filterId: "when", value: {} }), widgets)).toEqual([]);
  });
  it("a select takes a string or null (no value); the value by control", () => {
    const f = parseFilters(body({ filterId: "stage-f", value: "won" }, { filterId: "stage-m", value: ["a", "b"] }, { filterId: "when", value: { from: "2026-01-01" } }), widgets);
    expect(f.map((x) => x.value)).toEqual([{ control: "select", value: "won" }, { control: "multiselect", values: ["a", "b"] }, { control: "date_range", from: "2026-01-01" }]);
    expect(parseFilters(body({ filterId: "stage-f", value: null }), widgets)[0]!.value).toEqual({ control: "select", value: null });
  });
  it("bad requests are 400 invalid_filters with the path", () => {
    expect(issuesOf(() => parseFilters(body({ filterId: "nope", value: "x" }), widgets))).toEqual({ status: 400, code: "invalid_filters", paths: ["/filters/0/filterId"] });
    expect(issuesOf(() => parseFilters(body({ filterId: "k", value: "x" }), widgets))?.paths).toEqual(["/filters/0/filterId"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "stage-f", value: "a" }, { filterId: "stage-f", value: "b" }), widgets))?.paths).toEqual(["/filters/1/filterId"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "stage-f", value: 5 }), widgets))?.paths).toEqual(["/filters/0/value"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "stage-f", value: "x".repeat(201) }), widgets))?.paths).toEqual(["/filters/0/value"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "stage-f", value: "a\u0000" }), widgets))?.paths).toEqual(["/filters/0/value"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "stage-m", value: Array.from({ length: 51 }, (_, i) => String(i)) }), widgets))?.paths).toEqual(["/filters/0/value"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "stage-m", value: "won" }), widgets))?.paths).toEqual(["/filters/0/value"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "when", value: { from: "2026-02-01", to: "2026-01-01" } }), widgets))?.paths).toEqual(["/filters/0/value"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "when", value: { from: "2026-02-30" } }), widgets))?.paths).toEqual(["/filters/0/value/from"]);
    expect(issuesOf(() => parseFilters(body({ filterId: "when", value: { col: "x" } }), widgets))?.paths).toEqual(["/filters/0/value"]);
    expect(issuesOf(() => parseFilters({ filters: "x" }, widgets))?.paths).toEqual(["/filters"]);
    expect(issuesOf(() => parseFilters({ filters: [], sql: "x" }, widgets))?.paths).toEqual(["/sql"]);
    expect(issuesOf(() => parseFilters([], widgets))?.paths).toEqual([""]);
    expect(issuesOf(() => parseFilters({ filters: Array.from({ length: 25 }, () => ({})) }, widgets))?.paths).toEqual(["/filters"]);
  });
});

describe("filterText", () => {
  it("sentences for people", () => {
    expect(filterText("Plan", { control: "select", value: "Pro" })).toBe("Plan is Pro");
    expect(filterText("Plan", { control: "select", value: null })).toBe("Plan has no value");
    expect(filterText("Plan", { control: "multiselect", values: ["Pro", "Team"] })).toBe("Plan is one of Pro, Team");
    expect(filterText("Created", { control: "date_range", from: "2026-01-01", to: "2026-03-26" })).toBe("Created is from 1 Jan 2026 to 26 Mar 2026");
    expect(filterText("Created", { control: "date_range", from: "2026-01-01" })).toBe("Created is from 1 Jan 2026");
    expect(filterText("Created", { control: "date_range", to: "2026-03-26" })).toBe("Created is until 26 Mar 2026");
  });
});

describe("applyFilters", () => {
  const parse = (...f: unknown[]) => parseFilters(body(...f), widgets);
  const run = (w: Widget, f: ReturnType<typeof parse>, hidden: string[] = []) => applyFilters(w, f, schema, hidden);

  it("no filters: the stored query, no result", () => {
    const w = kpi();
    const r = run(w, []);
    expect(r.query).toBe(w.query);
    expect(r.result).toBeUndefined();
  });
  it("select, multiselect and date range become bound filters after the widget's own; the stored query is not changed", () => {
    const w = kpi("leads", [{ field: "amount", op: "gt", value: 0 }]);
    const before = JSON.stringify(w.query);
    const r = run(w, parse({ filterId: "stage-f", value: "won" }, { filterId: "when", value: { from: "2026-02-01", to: "2026-03-28" } }));
    expect(r.query.filters).toEqual([
      { field: "amount", op: "gt", value: 0 },
      { field: "stage", op: "eq", value: "won" },
      { field: "created_at", op: "between", value: ["2026-02-01", "2026-03-28"] },
    ]);
    expect(r.result!.applied.map((a) => a.text)).toEqual(["Stage is won", "Created_at is from 1 Feb 2026 to 28 Mar 2026"]);
    expect(JSON.stringify(w.query)).toBe(before);
    expect(run(w, parse({ filterId: "stage-m", value: ["new", "lost"] })).query.filters[1]).toEqual({ field: "stage", op: "in", value: ["new", "lost"] });
    expect(run(w, parse({ filterId: "stage-f", value: null })).query.filters[1]).toEqual({ field: "stage", op: "is_null" });
    expect(run(w, parse({ filterId: "when", value: { from: "2026-02-01" } })).query.filters[1]).toEqual({ field: "created_at", op: "gte", value: "2026-02-01" });
    expect(run(w, parse({ filterId: "when", value: { to: "2026-02-01" } })).query.filters[1]).toEqual({ field: "created_at", op: "lte", value: "2026-02-01" });
  });
  it("not a target when the filter has targets that do not include the widget", () => {
    const ws = [...widgets, filterWidget("t", "select", "stage", { targets: ["other"] })];
    const r = run(kpi(), parseFilters(body({ filterId: "t", value: "won" }), ws));
    expect(r.result).toEqual({ applied: [], skipped: [{ filterId: "t", reason: "not_a_target" }] });
    expect(r.query.filters).toEqual([]);
  });
  it("column_not_in_table, column_hidden (settings and the default pattern), type_mismatch", () => {
    expect(run(kpi("notes"), parse({ filterId: "stage-f", value: "won" })).result!.skipped).toEqual([{ filterId: "stage-f", reason: "column_not_in_table" }]);
    expect(run(kpi(), parse({ filterId: "stage-f", value: "won" }), ["stage"]).result!.skipped).toEqual([{ filterId: "stage-f", reason: "column_hidden" }]);
    expect(run(kpi(), parse({ filterId: "stage-f", value: "won" }), ["leads.stage"]).result!.skipped[0]!.reason).toBe("column_hidden");
    const ws = [...widgets, filterWidget("tok", "select", "api_token"), filterWidget("amt", "select", "amount"), filterWidget("cl", "select", "closed"), filterWidget("ca", "multiselect", "created_at"), filterWidget("st", "date_range", "stage")];
    const p = (id: string, value: unknown) => applyFilters(kpi(), parseFilters(body({ filterId: id, value }), ws), schema, []);
    expect(p("tok", "x").result!.skipped[0]!.reason).toBe("column_hidden");
    expect(p("amt", "abc").result!.skipped[0]!.reason).toBe("type_mismatch");
    // a type_mismatch names the column's type (a timestamp is a date); no other reason does
    expect(p("amt", "abc").result!.skipped).toEqual([{ filterId: "amt", reason: "type_mismatch", columnType: "number" }]);
    const odd = applyFilters(kpi(), parse({ filterId: "stage-f", value: "x" }), { tables: [{ name: "leads", columns: [{ name: "stage", type: "other" }] }] } as never, []);
    expect(odd.result!.skipped).toEqual([{ filterId: "stage-f", reason: "type_mismatch", columnType: "other" }]);
    expect(p("ca", ["x"]).result!.skipped).toEqual([{ filterId: "ca", reason: "type_mismatch", columnType: "date" }]);
    expect(p("st", { from: "2026-01-01" }).result!.skipped).toEqual([{ filterId: "st", reason: "type_mismatch", columnType: "text" }]);
    expect(p("amt", "20").query.filters).toEqual([{ field: "amount", op: "eq", value: 20 }]);
    expect(p("cl", "true").query.filters).toEqual([{ field: "closed", op: "eq", value: true }]);
    expect(p("cl", "maybe").result!.skipped[0]!.reason).toBe("type_mismatch");
    expect(p("ca", ["x"]).result!.skipped[0]!.reason).toBe("type_mismatch");
    expect(p("st", { from: "2026-01-01" }).result!.skipped[0]!.reason).toBe("type_mismatch");
  });
  it("a Filter widget's own run takes no filter and reports none", () => {
    const r = run(widgets[0]!, parse({ filterId: "stage-f", value: "won" }));
    expect(r.result).toBeUndefined();
    expect(r.query).toBe(widgets[0]!.query);
  });
});

describe("a date range replaces the widget's period", () => {
  const range = (from?: string, to?: string) => parseFilters(body({ filterId: "when", value: { ...(from && { from }), ...(to && { to }) } }), widgets);
  const withPeriod = (field = "created_at", extra: unknown[] = []): Widget => kpi("leads", [{ field, op: "between", value: ["2025-10-01", "2025-12-31"] }, ...extra]);
  const sc = { tables: [{ name: "leads", columns: [...(schema as { tables: { columns: unknown[] }[] }).tables[0]!.columns, { name: "closed_at", type: "timestamp" }] }, ...((schema as { tables: unknown[] }).tables.slice(1))] } as unknown as Schema;
  it("the period between leaves the query and the range is applied on the widget's period column; the other conditions stay; the period is reported", () => {
    const w = withPeriod("created_at", [{ field: "stage", op: "eq", value: "won" }]);
    const r = applyFilters(w, range("2026-03-02", "2026-03-22"), sc, []);
    expect(r.query.filters).toEqual([{ field: "stage", op: "eq", value: "won" }, { field: "created_at", op: "between", value: ["2026-03-02", "2026-03-22"] }]);
    expect(r.result!.applied[0]).toMatchObject({ filterId: "when", field: "created_at", period: { field: "created_at", from: "2026-03-02", to: "2026-03-22" } });
    expect(r.dateRange).toEqual({ field: "created_at", from: "2026-03-02", to: "2026-03-22" });
    expect(w.query.filters).toHaveLength(2); // the stored widget is not changed
    expect((w.query.filters[0] as { value: string[] }).value).toEqual(["2025-10-01", "2025-12-31"]);
  });
  it("the Filter's own column does not decide: a closed_at Filter applies on the widget's created_at period", () => {
    const ws = [filterWidget("when", "date_range", "closed_at")];
    const f = parseFilters(body({ filterId: "when", value: { from: "2026-03-02", to: "2026-03-22" } }), ws);
    const r = applyFilters(withPeriod("created_at"), f, sc, []);
    expect(r.query.filters).toEqual([{ field: "created_at", op: "between", value: ["2026-03-02", "2026-03-22"] }]);
    expect(r.result!.applied[0]!.field).toBe("created_at");
  });
  it("a range with one end replaces the period by gte or lte, and reports no period (it has no length)", () => {
    const r = applyFilters(withPeriod(), range("2026-03-02"), sc, []);
    expect(r.query.filters).toEqual([{ field: "created_at", op: "gte", value: "2026-03-02" }]);
    expect(r.result!.applied[0]).not.toHaveProperty("period");
    expect(r.dateRange).toBeUndefined();
    expect(applyFilters(withPeriod(), range(undefined, "2026-03-22"), sc, []).query.filters).toEqual([{ field: "created_at", op: "lte", value: "2026-03-22" }]);
  });
  it("a period written as two bounds leaves the query as a whole; a lone bound is a condition that stays", () => {
    const from = { field: "created_at", op: "gte", value: "2025-10-01" };
    const added = { field: "created_at", op: "between", value: ["2026-03-02", "2026-03-22"] };
    const two = applyFilters(kpi("leads", [from, { field: "created_at", op: "lt", value: "2026-01-01" }]), range("2026-03-02", "2026-03-22"), sc, []);
    expect(two.query.filters).toEqual([added]);
    expect(two.result!.applied[0]).toMatchObject({ period: { from: "2026-03-02", to: "2026-03-22" } });
    const one = applyFilters(kpi("leads", [from]), range("2026-03-02", "2026-03-22"), sc, []);
    expect(one.query.filters).toEqual([from, added]);
    expect(one.result!.applied[0]).not.toHaveProperty("period");
  });
  it("no period but the Filter's column in the table: the range is added on it, as before, with no period reported", () => {
    const r = applyFilters(kpi("leads", [{ field: "stage", op: "eq", value: "won" }]), range("2026-03-02", "2026-03-22"), sc, []);
    expect(r.query.filters).toEqual([{ field: "stage", op: "eq", value: "won" }, { field: "created_at", op: "between", value: ["2026-03-02", "2026-03-22"] }]);
    expect(r.result!.applied[0]).not.toHaveProperty("period");
    expect(r.dateRange).toEqual({ field: "created_at", from: "2026-03-02", to: "2026-03-22" });
  });
  it("neither a period nor the Filter's column: skipped as column_not_in_table, the query unchanged", () => {
    const w = kpi("notes");
    const r = applyFilters(w, range("2026-03-02", "2026-03-22"), sc, []);
    expect(r.result!.skipped).toEqual([{ filterId: "when", reason: "column_not_in_table" }]);
    expect(r.query).toBe(w.query);
  });
  it("the reasons keep their order: not a target, hidden, type mismatch come first", () => {
    const ws = [filterWidget("when", "date_range", "created_at", { targets: ["other"] })];
    const f = parseFilters(body({ filterId: "when", value: { from: "2026-03-02", to: "2026-03-22" } }), ws);
    expect(applyFilters(withPeriod(), f, sc, []).result!.skipped).toEqual([{ filterId: "when", reason: "not_a_target" }]);
    expect(applyFilters(withPeriod(), range("2026-03-02", "2026-03-22"), sc, ["created_at"]).result!.skipped).toEqual([{ filterId: "when", reason: "column_hidden" }]);
    const bad = kpi("leads", [{ field: "amount", op: "between", value: ["2025-10-01", "2025-12-31"] }]);
    expect(applyFilters(bad, range("2026-03-02", "2026-03-22"), sc, []).result!.skipped).toEqual([{ filterId: "when", reason: "type_mismatch", columnType: "number" }]);
  });
  it("a bucketed widget's period (a between on its bucketed field) is replaced too", () => {
    const w = { ...kpi("leads", [{ field: "created_at", op: "between", value: ["2025-10-01T00:00:00.000Z", "2025-12-31T00:00:00.000Z"] }]), query: { ...kpi().query, table: "leads", dimensions: [{ field: "created_at", alias: "m", bucket: "month" }], filters: [{ field: "created_at", op: "between", value: ["2025-10-01T00:00:00.000Z", "2025-12-31T00:00:00.000Z"] }] } } as unknown as Widget;
    expect(applyFilters(w, range("2026-03-02", "2026-03-22"), sc, []).query.filters).toEqual([{ field: "created_at", op: "between", value: ["2026-03-02", "2026-03-22"] }]);
  });
});
