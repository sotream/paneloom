import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import type { Schema } from "@paneloom/data";
import { applyFilters } from "../src/api/dashboard-filters.js";
import { runExtras } from "../src/api/run-extras.js";

// fk-joins, "Every place that matches a field by name knows its table": the extras copy `joins` and the reference's `table` into each statement and judge a hidden
// column by the real table of the reference; a dashboard filter matches the base table's column only and a condition with `table` is never its period.
const S = { tables: [
  { name: "orders", columns: [{ name: "created_at", type: "timestamp" }, { name: "amount", type: "number" }, { name: "id", type: "number" }] },
  { name: "customers", columns: [{ name: "created_at", type: "timestamp" }, { name: "score", type: "number" }, { name: "tax_id", type: "text" }] },
] } as unknown as Schema;
const JOIN = { joins: [{ table: "customers" }] };
const card = (query: Record<string, unknown>): Widget => ({ id: "k", component: "KpiCard", props: { title: "T" }, query: { source: "s", table: "orders", ...JOIN, measures: [], dimensions: [], filters: [], orderBy: [], limit: 1, ...query }, layout: { col: 0, row: 0, w: 2, h: 2 }, confidence: 0.9 }) as unknown as Widget;
const res = { columns: [], rows: [{ total: 1 }], rowCount: 1, truncated: false, durationMs: 1 } as never;
const limits = { timeoutMs: 1000, maxRows: 100 };
const recorder = () => {
  const specs: Record<string, any>[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const adapter = { compile: (s: unknown) => { specs.push(s as never); return s; }, execute: async () => ({ rows: [{ lo: "2026-01-01", hi: "2026-02-01", n_total: 10, n_f0: 8, n_bad: 2, total: 3, n_min: "2026-01-01", n_max: "2026-02-01" }] }) } as never;
  return { adapter, specs };
};

describe("the extras copy the joins and the reference's table", () => {
  it("missing values and non-positive rows of a joined measure are counted on that column, with the join", async () => {
    const { adapter, specs } = recorder();
    const w = card({ measures: [{ agg: "avg", field: "score", table: "customers", alias: "total" }] });
    const facts = await runExtras(adapter, {} as never, S, w, res, limits);
    expect(specs.length).toBeGreaterThan(0);
    for (const s of specs) expect(s["joins"]).toEqual([{ table: "customers" }]);
    expect(specs[0]!["measures"]).toContainEqual({ agg: "count", field: "score", table: "customers", alias: "n_f0" });
    const bad = specs.find((s) => s["measures"][0]?.alias === "n_bad")!;
    expect(bad["filters"]).toContainEqual({ field: "score", table: "customers", op: "lte", value: 0 });
    expect(facts.missing).toEqual([{ field: "customers.score", missing: 2, total: 10 }]);
    expect(facts.nonPositive).toMatchObject({ field: "customers.score" });
  });
  it("a base measure of the same name stays unqualified, and a same-name pair is two fields", async () => {
    const { adapter, specs } = recorder();
    const w = card({ measures: [{ agg: "sum", field: "created_at", alias: "a" }, { agg: "sum", field: "created_at", table: "customers", alias: "b" }] });
    await runExtras(adapter, {} as never, S, w, res, limits);
    const counted = specs[0]!["measures"].filter((m: { alias: string }) => m.alias.startsWith("n_f"));
    expect(counted).toEqual([{ agg: "count", field: "created_at", alias: "n_f0" }, { agg: "count", field: "created_at", table: "customers", alias: "n_f1" }]);
  });
  it("the data bounds of an empty result read the period's own table", async () => {
    const { adapter, specs } = recorder();
    const w = card({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", table: "customers", bucket: "month", alias: "m" }], filters: [{ field: "created_at", table: "customers", op: "between", value: ["2026-01-01", "2026-02-01"] }] });
    const facts = await runExtras(adapter, {} as never, S, w, { ...(res as object), rowCount: 0, rows: [] } as never, limits);
    expect(specs[0]!["measures"]).toEqual([{ agg: "min", field: "created_at", table: "customers", alias: "lo" }, { agg: "max", field: "created_at", table: "customers", alias: "hi" }]);
    expect(specs[0]!["joins"]).toEqual([{ table: "customers" }]);
    expect(facts.dataBounds).toMatchObject({ column: "created_at" });
  });
  it("a comparison under a date range copies the joins, swaps only the base table's between and never reads a hidden joined column", async () => {
    const range = { field: "created_at", from: "2026-03-01", to: "2026-03-31" };
    const filters = [{ field: "created_at", table: "customers", op: "between", value: ["2026-03-01", "2026-03-31"] }, { field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] }];
    const { adapter, specs } = recorder();
    const w = card({ measures: [{ agg: "max", field: "score", table: "customers", alias: "total" }], filters });
    await runExtras(adapter, {} as never, S, w, res, limits, { dateRange: range });
    const mine = specs.find((s) => s["measures"][0]?.alias === "total" && s["measures"][0]?.table === "customers")!;
    expect(mine["joins"]).toEqual([{ table: "customers" }]);
    expect(mine["filters"][0]).toEqual(filters[0]); // the joined condition is not the period
    expect(mine["filters"][1].value).toEqual(["2026-01-29", "2026-02-28"]);
    const hidden = recorder();
    const h = card({ measures: [{ agg: "max", field: "tax_id", table: "customers", alias: "total" }] });
    const facts = await runExtras(hidden.adapter, {} as never, S, h, res, limits, { dateRange: range, hidden: ["customers.tax_id"] });
    expect(facts.comparison).toBeUndefined();
    expect(hidden.specs.some((s) => JSON.stringify(s).includes("tax_id"))).toBe(false);
    // a hidden column of the base table of the same name does not hide the joined one
    const base = recorder();
    await runExtras(base.adapter, {} as never, S, card({ measures: [{ agg: "max", field: "score", table: "customers", alias: "total" }] }), res, limits, { dateRange: range, hidden: ["orders.score"] });
    expect(base.specs.length).toBeGreaterThan(0);
  });
});

describe("a dashboard filter and the period of a joined widget", () => {
  const dateFilter = { id: "when", component: "Filter", props: { label: "Created", control: "date_range" }, query: { source: "s", table: "orders", measures: [], dimensions: [{ field: "created_at", alias: "created_at" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 0, w: 2, h: 1 }, confidence: 0.9 } as unknown as Widget;
  const parsed = [{ widget: dateFilter, value: { control: "date_range", from: "2026-02-01", to: "2026-02-28" } }] as never;
  it("replaces the period on the base table's column and leaves a joined condition alone", () => {
    const w = card({ measures: [{ agg: "count", alias: "n" }], filters: [{ field: "created_at", table: "customers", op: "between", value: ["2026-01-01", "2026-01-31"] }, { field: "created_at", op: "between", value: ["2025-01-01", "2025-12-31"] }] });
    const r = applyFilters(w, parsed, S, []);
    const filters = r.query.filters as { field: string; table?: string; value: unknown }[];
    expect(filters).toContainEqual({ field: "created_at", table: "customers", op: "between", value: ["2026-01-01", "2026-01-31"] });
    expect(filters.filter((f) => f.table === undefined)).toEqual([{ field: "created_at", op: "between", value: ["2026-02-01", "2026-02-28"] }]);
  });
  it("a joined between whose field is bucketed is not the period: the filter is added and the joined condition stays", () => {
    const w = card({ measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", table: "customers", bucket: "month", alias: "m" }], filters: [{ field: "created_at", table: "customers", op: "between", value: ["2026-01-01", "2026-01-31"] }] });
    const r = applyFilters(w, parsed, S, []);
    expect(r.query.filters).toHaveLength(2);
    expect(r.query.filters[0]).toMatchObject({ table: "customers" });
    expect(r.result?.applied[0]).not.toHaveProperty("period");
  });
  it("a filter whose column name only a joined table has does not apply", () => {
    const only = { ...dateFilter, query: { ...(dateFilter as { query: object }).query, dimensions: [{ field: "score", alias: "score" }] }, props: { label: "Score", control: "select" } } as unknown as Widget;
    const r = applyFilters(card({ measures: [{ agg: "count", alias: "n" }] }), [{ widget: only, value: { control: "select", value: "1" } }] as never, S, []);
    expect(r.result?.skipped).toEqual([{ filterId: "when", reason: "column_not_in_table" }]);
  });
});
