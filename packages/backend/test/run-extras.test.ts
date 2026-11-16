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

const S = { tables: [] } as never;
describe("runExtras never fails the run", () => {
  const widget = { id: "w", component: "KpiCard", props: { title: "T" }, query: { source: "crm", table: "leads", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 1 } } as unknown as Widget;
  const result = { columns: [], rows: [{ total: 1 }], rowCount: 1, truncated: false, durationMs: 1 } as never;
  const limits = { timeoutMs: 1000, maxRows: 10 };
  it("an error in the extra query leaves the facts out", async () => {
    const adapter = { compile: () => ({}), execute: async () => { throw new Error("timeout"); } } as never;
    expect(await runExtras(adapter, {} as never, S, widget, result, limits)).toEqual({});
  });
  it("a compile rejection leaves the facts out", async () => {
    const adapter = { compile: () => { throw new Error("type_mismatch"); }, execute: async () => ({ rows: [] }) } as never;
    expect(await runExtras(adapter, {} as never, S, widget, result, limits)).toEqual({});
  });
  it("nothing to ask for a count measure or a grouped bar chart: no query at all", async () => {
    let calls = 0;
    const adapter = { compile: () => { calls++; return {}; }, execute: async () => ({ rows: [] }) } as never;
    const count = { ...widget, query: { ...widget.query, measures: [{ agg: "count", alias: "n" }] } } as Widget;
    expect(await runExtras(adapter, {} as never, S, count, result, limits)).toEqual({});
    expect(calls).toBe(0);
  });
  it("a day bucket says not partial without asking, and a truncated series says nothing", async () => {
    let calls = 0;
    const adapter = { compile: () => { calls++; return {}; }, execute: async () => ({ rows: [] }) } as never;
    const daily = { ...widget, component: "LineChart", query: { ...widget.query, measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", alias: "d", bucket: "day" }] } } as unknown as Widget;
    expect(await runExtras(adapter, {} as never, S, daily, result, limits)).toEqual({ partialBuckets: { first: false, last: false } });
    expect(await runExtras(adapter, {} as never, S, daily, { ...(result as object), truncated: true } as never, limits)).toEqual({});
    expect(calls).toBe(0);
  });
  it("counts: missing is the total minus the present count, only above 0", async () => {
    const adapter = { compile: (s: unknown) => s, execute: async () => ({ rows: [{ n_total: 150, n_f0: 40 }] }) } as never;
    expect(await runExtras(adapter, {} as never, S, widget, result, limits)).toEqual({ missing: [{ field: "amount", missing: 110, total: 150 }] });
    const full = { compile: (s: unknown) => s, execute: async () => ({ rows: [{ n_total: 150, n_f0: 150 }] }) } as never;
    expect(await runExtras(full, {} as never, S, widget, result, limits)).toEqual({});
  });
});

describe("data-quality facts", () => {
  const S2 = { tables: [{ name: "tickets", columns: [{ name: "ticket_no", type: "text" }, { name: "id", type: "number" }, { name: "resolution_minutes", type: "number" }] }] } as never;
  const q = { source: "h", table: "tickets", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "priority", alias: "p" }], filters: [], orderBy: [], limit: 10 };
  const w = { id: "w", component: "BarChart", props: { title: "T" }, query: q } as unknown as Widget;
  const avgW = { ...w, query: { ...q, measures: [{ agg: "count", alias: "n" }, { agg: "avg", field: "resolution_minutes", alias: "a" }] } } as unknown as Widget;
  const res = { columns: [], rows: [{ n: 1 }], rowCount: 1, truncated: false, durationMs: 1 } as never;
  const limits = { timeoutMs: 1000, maxRows: 10 };
  const run = (rows: Record<string, unknown>[][], widget = w, hidden: string[] = [], schema = S2) => {
    const specs: { filters: { op: string }[] }[] = [];
    const adapter = { compile: (s: unknown) => { specs.push(s as never); return s; }, execute: async () => ({ rows: rows[specs.length - 1] ?? [] }) } as never;
    return runExtras(adapter, {} as never, schema, widget, res, limits, { hidden }).then((facts) => ({ facts, specs }));
  };
  it("a repeating id-like column is reported with rows and distinct", async () => {
    const { facts, specs } = await run([[{ n_total: 400, n_d0: 380, n_d1: 400 }]]);
    expect(facts).toEqual({ repeats: [{ column: "ticket_no", rows: 400, distinct: 380 }] });
    expect(specs).toHaveLength(1);
  });
  it("a column that does not repeat, or a hidden one, is not compared", async () => {
    expect((await run([[{ n_total: 5, n_d0: 5, n_d1: 5 }]])).facts).toEqual({});
    const { specs } = await run([[{ n_total: 5, n_d0: 5 }]], w, ["tickets.ticket_no"]);
    expect(JSON.stringify(specs)).not.toContain("ticket_no");
  });
  it("a dimension of the widget is not compared", async () => {
    const dim = { ...w, query: { ...q, dimensions: [{ field: "ticket_no", alias: "t" }] } } as unknown as Widget;
    expect(JSON.stringify((await run([[{ n_total: 5, n_d0: 5 }]], dim)).specs)).not.toContain("count_distinct\",\"field\":\"ticket_no");
  });
  it("avg: rows of 0 or less, from a second query with the widget's filters plus lte 0", async () => {
    const { facts, specs } = await run([[{ n_total: 10, n_d0: 10, n_d1: 10 }], [{ n_bad: 7 }]], avgW);
    expect(facts).toEqual({ nonPositive: { field: "resolution_minutes", count: 7, negativeOnly: false } });
    expect(specs[1]!.filters).toEqual([{ field: "resolution_minutes", op: "lte", value: 0 }]);
  });
  it("sum: only negative rows; nothing when the count is 0", async () => {
    const sumW = { ...avgW, query: { ...avgW.query, measures: [{ agg: "sum", field: "resolution_minutes", alias: "a" }] } } as unknown as Widget;
    const { facts, specs } = await run([[{ n_total: 10, n_f0: 10 }], [{ n_bad: 2 }]], sumW);
    expect(facts.nonPositive).toEqual({ field: "resolution_minutes", count: 2, negativeOnly: true });
    expect(specs[1]!.filters[0]!.op).toBe("lt");
    expect((await run([[{ n_total: 10, n_f0: 10 }], [{ n_bad: 0 }]], sumW)).facts).toEqual({});
  });
  const sumW = { ...avgW, query: { ...avgW.query, measures: [{ agg: "count", alias: "n" }, { agg: "sum", field: "resolution_minutes", alias: "a" }] } } as unknown as Widget;
  it("a sum: the second query is skipped when two notes are already known", async () => {
    const { facts, specs } = await run([[{ n_total: 10, n_f0: 8, n_d0: 9, n_d1: 10 }]], sumW);
    expect(specs).toHaveLength(1);
    expect(facts.missing).toHaveLength(1);
    expect(facts.repeats).toHaveLength(1);
    expect(facts.nonPositive).toBeUndefined();
  });
  it("an avg: the second query runs whatever notes are known", async () => {
    const { facts, specs } = await run([[{ n_total: 10, n_f0: 8, n_d0: 9, n_d1: 10 }], [{ n_bad: 3 }]], avgW);
    expect(specs).toHaveLength(2);
    expect(facts.missing).toHaveLength(1);
    expect(facts.repeats).toHaveLength(1);
    expect(facts.nonPositive).toEqual({ field: "resolution_minutes", count: 3, negativeOnly: false });
  });
  it("a failing second query keeps the first facts", async () => {
    let n = 0;
    const adapter = { compile: (s: unknown) => s, execute: async () => { if (++n === 2) throw new Error("timeout"); return { rows: [{ n_total: 400, n_d0: 380, n_d1: 400, n_f0: 400 }] }; } } as never;
    expect(await runExtras(adapter, {} as never, S2, avgW, res, limits)).toEqual({ repeats: [{ column: "ticket_no", rows: 400, distinct: 380 }] });
  });
  it("no time left skips an extra", async () => {
    let calls = 0;
    const adapter = { compile: (s: unknown) => s, execute: async () => { calls++; return { rows: [] }; } } as never;
    expect(await runExtras(adapter, {} as never, S2, avgW, res, limits, { deadline: performance.now() - 1 })).toEqual({});
    expect(calls).toBe(0);
  });
});

describe("partial buckets carry the data's dates", () => {
  const line = { id: "w", component: "LineChart", props: {}, query: { source: "s", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", alias: "m", bucket: "month" }], filters: [], orderBy: [], limit: 20 } } as unknown as Widget;
  const res = (rows: object[]) => ({ columns: [], rows, rowCount: rows.length, truncated: false, durationMs: 1 }) as never;
  const run = (lo: string, hi: string) => runExtras({ compile: (s: unknown) => s, execute: async () => ({ rows: [{ n_total: 5, n_min: lo, n_max: hi }] }) } as never, {} as never, { tables: [] } as never, line, res([{ m: "2026-01-01" }, { m: "2026-03-01" }]), { timeoutMs: 1000, maxRows: 10 });
  it("from and until when an end is partial", async () => {
    expect(await run("2026-01-14", "2026-03-31")).toEqual({ partialBuckets: { first: true, last: false, from: "2026-01-14", until: "2026-03-31" } });
  });
  it("no dates when neither end is partial", async () => {
    expect(await run("2026-01-01", "2026-03-31")).toEqual({ partialBuckets: { first: false, last: false } });
  });
});

describe("a Filter asks the source for nothing more", () => {
  it("no extra query, whatever its rows", async () => {
    let calls = 0;
    const adapter = { compile: (s: unknown) => { calls++; return s; }, execute: async () => ({ rows: [] }) } as never;
    const filter = { id: "f", component: "Filter", props: { label: "Name", control: "select" }, query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "name", alias: "name" }], filters: [], orderBy: [], limit: 50 } } as unknown as Widget;
    const rows = Array.from({ length: 50 }, (_, i) => ({ name: `n${i}` }));
    expect(await runExtras(adapter, {} as never, { tables: [] } as never, filter, { columns: [], rows, rowCount: 50, truncated: false, durationMs: 1 } as never, { timeoutMs: 1000, maxRows: 10000 })).toEqual({});
    expect(calls).toBe(0);
  });
});
