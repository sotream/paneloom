import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { lastDayOf, partialOf, runExtras } from "../src/api/run-extras.js";

describe("the last day of a bucket", () => {
  it("week, month, quarter and year, in UTC", () => {
    expect(lastDayOf("week", "2026-03-02")).toBe("2026-03-08");
    expect(lastDayOf("month", "2026-02-01")).toBe("2026-02-28");
    expect(lastDayOf("month", "2024-02-01")).toBe("2024-02-29");
    expect(lastDayOf("month", "2026-12-01")).toBe("2026-12-31");
    expect(lastDayOf("quarter", "2026-04-01")).toBe("2026-06-30");
    expect(lastDayOf("quarter", "2026-10-01")).toBe("2026-12-31");
    expect(lastDayOf("year", "2026-01-01")).toBe("2026-12-31");
  });
});

describe("partial buckets from the data's bounds", () => {
  it("a monthly series that starts mid-month and ends mid-month is partial at both edges", () => {
    expect(partialOf("month", "2026-01-01", "2026-03-01", "2026-01-14", "2026-03-15")).toEqual({ first: true, last: true });
  });
  it("only the first when the data ends on the last day", () => {
    expect(partialOf("month", "2026-01-01", "2026-03-01", "2026-01-14", "2026-03-31")).toEqual({ first: true, last: false });
  });
  it("neither when the data covers the edges", () => {
    expect(partialOf("month", "2026-01-01", "2026-03-01", "2026-01-01", "2026-03-31")).toEqual({ first: false, last: false });
    expect(partialOf("week", "2026-03-02", "2026-03-09", "2026-03-02", "2026-03-15")).toEqual({ first: false, last: false });
  });
  it("quarter and year", () => {
    expect(partialOf("quarter", "2026-01-01", "2026-04-01", "2026-02-10", "2026-06-30")).toEqual({ first: true, last: false });
    expect(partialOf("year", "2025-01-01", "2026-01-01", "2025-01-01", "2026-05-02")).toEqual({ first: false, last: true });
  });
  it("an hour or day bucket is never reported", () => {
    expect(partialOf("day", "2026-01-01", "2026-01-31", "2026-01-14", "2026-01-20")).toEqual({ first: false, last: false });
    expect(partialOf("hour", "2026-01-01", "2026-01-31", "2026-01-14", "2026-01-20")).toEqual({ first: false, last: false });
  });
});

describe("runExtras never fails the run", () => {
  const widget = { id: "w", component: "KpiCard", props: { title: "T" }, query: { source: "crm", table: "leads", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 1 } } as unknown as Widget;
  const result = { columns: [], rows: [{ total: 1 }], rowCount: 1, truncated: false, durationMs: 1 } as never;
  const limits = { timeoutMs: 1000, maxRows: 10 };
  it("an error in the extra query leaves the facts out", async () => {
    const adapter = { compile: () => ({}), execute: async () => { throw new Error("timeout"); } } as never;
    expect(await runExtras(adapter, {} as never, {} as never, widget, result, limits)).toEqual({});
  });
  it("a compile rejection leaves the facts out", async () => {
    const adapter = { compile: () => { throw new Error("type_mismatch"); }, execute: async () => ({ rows: [] }) } as never;
    expect(await runExtras(adapter, {} as never, {} as never, widget, result, limits)).toEqual({});
  });
  it("nothing to ask for a count measure or a grouped bar chart: no query at all", async () => {
    let calls = 0;
    const adapter = { compile: () => { calls++; return {}; }, execute: async () => ({ rows: [] }) } as never;
    const count = { ...widget, query: { ...widget.query, measures: [{ agg: "count", alias: "n" }] } } as Widget;
    expect(await runExtras(adapter, {} as never, {} as never, count, result, limits)).toEqual({});
    expect(calls).toBe(0);
  });
  it("a day bucket says not partial without asking, and a truncated series says nothing", async () => {
    let calls = 0;
    const adapter = { compile: () => { calls++; return {}; }, execute: async () => ({ rows: [] }) } as never;
    const daily = { ...widget, component: "LineChart", query: { ...widget.query, measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", alias: "d", bucket: "day" }] } } as unknown as Widget;
    expect(await runExtras(adapter, {} as never, {} as never, daily, result, limits)).toEqual({ partialBuckets: { first: false, last: false } });
    expect(await runExtras(adapter, {} as never, {} as never, daily, { ...(result as object), truncated: true } as never, limits)).toEqual({});
    expect(calls).toBe(0);
  });
  it("counts: missing is the total minus the present count, only above 0", async () => {
    const adapter = { compile: (s: unknown) => s, execute: async () => ({ rows: [{ n_total: 150, n_f0: 40 }] }) } as never;
    expect(await runExtras(adapter, {} as never, {} as never, widget, result, limits)).toEqual({ missing: [{ field: "amount", missing: 110, total: 150 }] });
    const full = { compile: (s: unknown) => s, execute: async () => ({ rows: [{ n_total: 150, n_f0: 150 }] }) } as never;
    expect(await runExtras(full, {} as never, {} as never, widget, result, limits)).toEqual({});
  });
});
