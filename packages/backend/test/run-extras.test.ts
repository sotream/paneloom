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
    // the data-quality queries only: the check for unusual rows (its `in` list) is outside their limit of two
    return runExtras(adapter, {} as never, schema, widget, res, limits, { hidden }).then((facts) => ({ facts, specs: specs.filter((s) => !s.filters.some((f) => f.op === "in")) }));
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
  it("repeats are noted on a sum and on a distinct count too", async () => {
    for (const measure of [{ agg: "sum", field: "resolution_minutes", alias: "a" }, { agg: "count_distinct", field: "ticket_no", alias: "a" }]) {
      const total = { ...w, component: "KpiCard", query: { ...q, dimensions: [], measures: [measure] } } as unknown as Widget;
      expect((await run([[{ n_total: 117, n_f0: 117, n_d0: 116, n_d1: 117 }]], total)).facts.repeats).toEqual([{ column: "ticket_no", rows: 117, distinct: 116 }]);
    }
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
  it("a KpiCard with a month bucket reports it as a LineChart does; a day bucket reports nothing partial", async () => {
    const kpi = { ...line, component: "KpiCard" } as unknown as Widget;
    const go = (w: Widget) => runExtras({ compile: (s: unknown) => s, execute: async () => ({ rows: [{ n_total: 5, n_min: "2026-09-01", n_max: "2026-11-16" }] }) } as never, {} as never, { tables: [] } as never, w, res([{ m: "2026-09-01" }, { m: "2026-11-01" }]), { timeoutMs: 1000, maxRows: 10 });
    expect(await go(kpi)).toEqual({ partialBuckets: { first: false, last: true, from: "2026-09-01", until: "2026-11-16" } });
    const day = { ...kpi, query: { ...kpi.query, dimensions: [{ field: "created_at", alias: "m", bucket: "day" }] } } as unknown as Widget;
    expect(await go(day)).toEqual({ partialBuckets: { first: false, last: false } });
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

describe("a KpiCard under a date range", () => {
  const S4 = { tables: [{ name: "leads", columns: [{ name: "created_at", type: "timestamp" }, { name: "amount", type: "number" }, { name: "api_token", type: "text" }] }] } as never;
  const card = (over: Record<string, unknown> = {}, bucket = false, measure: Record<string, unknown> = { agg: "sum", field: "amount", alias: "total" }) =>
    ({ id: "k", component: "KpiCard", props: { title: "T" }, query: { source: "crm", table: "leads", measures: [measure], dimensions: bucket ? [{ field: "created_at", alias: "m", bucket: "month" }] : [], filters: [{ field: "stage", op: "eq", value: "won" }, { field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] }], orderBy: [], limit: 12, ...over } }) as unknown as Widget;
  const res = { columns: [], rows: [{ total: 1 }], rowCount: 1, truncated: false, durationMs: 1 } as never;
  const limits = { timeoutMs: 1000, maxRows: 10000 };
  const go = (widget: Widget, range: { field: string; from: string; to: string } | undefined, answers: unknown[] = [10, 7], hidden: string[] = [], deadline?: number) => {
    const specs: Record<string, unknown>[] = [];
    let k = 0;
    // only the comparison's own queries (the card's measure, no bucket) are answered and recorded; the data-quality queries of the same run get nothing
    const mine = (s: unknown) => (s as { measures?: { alias?: string }[]; dimensions?: unknown[] }).measures?.[0]?.alias === "total" && (s as { dimensions?: unknown[] }).dimensions?.length === 0;
    const adapter = { compile: (s: unknown) => { if (mine(s)) specs.push(s as never); return s; }, execute: async (_c: unknown, compiled: unknown) => { if (!mine(compiled)) return { rows: [] }; const a = answers[k++]; if (a instanceof Error) throw a; return { rows: [{ total: a }] }; } } as never;
    return runExtras(adapter, {} as never, S4, widget, res, limits, { hidden, ...(range && { dateRange: range }), ...(deadline !== undefined && { deadline }) }).then((facts) => ({ facts, specs }));
  };
  const march = { field: "created_at", from: "2026-03-01", to: "2026-03-31" };
  it("a card with no bucket: the previous period of the same length right before the range, inclusive days (1 to 31 Mar: 29 Jan to 28 Feb), no total", async () => {
    const { facts, specs } = await go(card(), march, [7]);
    expect(facts.comparison).toEqual({ previous: { from: "2026-01-29", to: "2026-02-28", value: 7 } });
    expect(specs).toHaveLength(1);
    expect(specs[0]).toMatchObject({ measures: [{ agg: "sum", field: "amount" }], dimensions: [], limit: 1 });
    expect(specs[0]!["filters"]).toEqual([{ field: "stage", op: "eq", value: "won" }, { field: "created_at", op: "between", value: ["2026-01-29", "2026-02-28"] }]); // the card's other conditions stay
  });
  it("last 7 days: 20 to 26 Mar compares with 13 to 19 Mar", async () => {
    const r = await go(card({ filters: [{ field: "created_at", op: "between", value: ["2026-03-20", "2026-03-26"] }] }), { field: "created_at", from: "2026-03-20", to: "2026-03-26" }, [3]);
    expect(r.facts.comparison!.previous).toMatchObject({ from: "2026-03-13", to: "2026-03-19" });
  });
  it("year and leap-day edges: 1 Jan to 31 Mar 2024 (91 days) compares with 2 Oct to 31 Dec 2023", async () => {
    const r = await go(card({ filters: [{ field: "created_at", op: "between", value: ["2024-01-01", "2024-03-31"] }] }), { field: "created_at", from: "2024-01-01", to: "2024-03-31" }, [3]);
    expect(r.facts.comparison!.previous).toMatchObject({ from: "2023-10-02", to: "2023-12-31" });
    const one = await go(card({ filters: [{ field: "created_at", op: "between", value: ["2024-03-01", "2024-03-01"] }] }), { field: "created_at", from: "2024-03-01", to: "2024-03-01" }, [3]);
    expect(one.facts.comparison!.previous).toMatchObject({ from: "2024-02-29", to: "2024-02-29" }); // one day: the day before, a leap day
  });
  it("a bucketed card also gets the total over the range, with no bucket, from a second query", async () => {
    const { facts, specs } = await go(card({}, true, { agg: "avg", field: "amount", alias: "total" }), march, [4.5, 5.5]);
    expect(facts.comparison).toEqual({ previous: { from: "2026-01-29", to: "2026-02-28", value: 4.5 }, total: 5.5 });
    expect(specs).toHaveLength(2);
    expect(specs[1]).toMatchObject({ measures: [{ agg: "avg" }], dimensions: [] }); // avg is not additive: a query over the range, not the buckets
    expect(specs[1]!["filters"]).toEqual([{ field: "stage", op: "eq", value: "won" }, { field: "created_at", op: "between", value: ["2026-03-01", "2026-03-31"] }]);
  });
  it("a count of rows works (no field)", async () => {
    const r = await go(card({}, false, { agg: "count", alias: "total" }), march, [12]);
    expect(r.facts.comparison!.previous.value).toBe(12);
  });
  it("no previous: an error, no time left, no value, or a number that is not one leaves the value null and the run intact", async () => {
    expect((await go(card(), march, [new Error("timeout")])).facts.comparison).toEqual({ previous: { from: "2026-01-29", to: "2026-02-28", value: null } });
    expect((await go(card(), march, [null])).facts.comparison!.previous.value).toBeNull();
    expect((await go(card(), march, ["x"])).facts.comparison!.previous.value).toBeNull();
    const late = await go(card(), march, [5], [], performance.now() - 1);
    expect(late.facts.comparison!.previous.value).toBeNull();
    expect(late.specs).toHaveLength(0);
  });
  it("a hidden measure column is never read and no comparison is made", async () => {
    for (const hidden of ["amount", "leads.amount", "*.amount"]) {
      const r = await go(card(), march, [5], [hidden]);
      expect(r.facts, hidden).not.toHaveProperty("comparison");
      expect(r.specs, hidden).toHaveLength(0);
    }
    expect((await go(card({}, false, { agg: "sum", field: "api_token", alias: "total" }), march, [5])).facts).not.toHaveProperty("comparison"); // the default redaction pattern
  });
  it("no range, or another widget: no comparison and no query", async () => {
    const none = await go(card(), undefined, [5]);
    expect(none.facts).not.toHaveProperty("comparison");
    expect(none.specs).toHaveLength(0);
    const bar = { ...card(), component: "BarChart" } as unknown as Widget;
    expect((await go(bar, march, [5])).facts).not.toHaveProperty("comparison");
  });
});

describe("the bounds of a widget under a date range", () => {
  const S5 = { tables: [{ name: "leads", columns: [{ name: "created_at", type: "timestamp" }, { name: "amount", type: "number" }] }] } as never;
  const kpi5 = { id: "k", component: "KpiCard", props: { title: "T" }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [{ field: "created_at", op: "between", value: ["2026-03-27", "2026-03-31"] }], orderBy: [], limit: 1 } } as unknown as Widget;
  const one = { columns: [], rows: [{ n: 0 }], rowCount: 1, truncated: false, durationMs: 1 } as never;
  const limits = { timeoutMs: 1000, maxRows: 10000 };
  const range = { field: "created_at", from: "2026-03-27", to: "2026-03-31" };
  const go = (widget: Widget, opts: { dateRange?: typeof range; hidden?: string[]; fail?: boolean; deadline?: number } = {}) => {
    const specs: Record<string, unknown>[] = [];
    const adapter = { compile: (s: unknown) => { specs.push(s as never); return s; }, execute: async (_c: unknown, s: unknown) => {
      if (opts.fail) throw new Error("timeout");
      const m = (s as { measures: { alias: string }[] }).measures[0]!.alias;
      return { rows: [m === "lo" ? { lo: "2026-01-03T00:00:00.000Z", hi: "2026-03-25T15:00:00.000Z" } : { n: 0 }] };
    } } as never;
    return runExtras(adapter, {} as never, S5, widget, one, limits, { hidden: opts.hidden ?? [], ...(opts.dateRange && { dateRange: opts.dateRange }), ...(opts.deadline !== undefined && { deadline: opts.deadline }) }).then((facts) => ({ facts, specs }));
  };
  it("a card with a row of 0 (a count over no rows) still gets the table's bounds of the range's column, with no filter, as ISO days", async () => {
    const { facts, specs } = await go(kpi5, { dateRange: range });
    expect(facts.dataBounds).toEqual({ column: "created_at", min: "2026-01-03", max: "2026-03-25" });
    const spec = specs.find((s) => (s as { measures: { alias: string }[] }).measures[0]!.alias === "lo")!;
    expect(spec).toMatchObject({ measures: [{ agg: "min", field: "created_at" }, { agg: "max", field: "created_at" }], filters: [], dimensions: [], limit: 1 });
  });
  it("none without a range, for a Filter, for a hidden column; a failure or no time leaves it out and the run intact", async () => {
    expect((await go(kpi5)).facts).not.toHaveProperty("dataBounds");
    expect((await go({ ...kpi5, component: "Filter" } as unknown as Widget, { dateRange: range })).facts).not.toHaveProperty("dataBounds");
    for (const hidden of ["created_at", "leads.created_at", "*.created_at"]) expect((await go(kpi5, { dateRange: range, hidden: [hidden] })).facts, hidden).not.toHaveProperty("dataBounds");
    expect((await go(kpi5, { dateRange: range, fail: true })).facts).not.toHaveProperty("dataBounds");
    expect((await go(kpi5, { dateRange: range, deadline: performance.now() - 1 })).facts).not.toHaveProperty("dataBounds");
  });
});

describe("a bucket that today has not left is partial", () => {
  const line = { id: "w", component: "LineChart", props: {}, query: { source: "s", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "created_at", alias: "m", bucket: "month" }], filters: [], orderBy: [], limit: 20 } } as unknown as Widget;
  const run = async (today: string, months: string[], hi: string, until?: string | Error) => {
    const specs: { filters: object[] }[] = [];
    const adapter = {
      compile: (s: unknown) => { specs.push(s as never); return s; },
      execute: async () => {
        if (specs.length === 1) return { rows: [{ n_total: 5, n_min: "2026-10-01", n_max: hi }] };
        if (until instanceof Error) throw until;
        return { rows: [{ n_until: until }] };
      },
    } as never;
    const result = { columns: [], rows: months.map((m) => ({ m })), rowCount: months.length, truncated: false, durationMs: 1 } as never;
    const facts = await runExtras(adapter, {} as never, { tables: [] } as never, line, result, { timeoutMs: 1000, maxRows: 100 }, { today });
    return { pb: facts.partialBuckets, specs };
  };
  const MONTHS = ["2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01"];
  it("rows dated in the future: two partial months, data until the latest date not after today", async () => {
    const { pb, specs } = await run("2026-12-27", MONTHS, "2027-01-07", "2026-12-02");
    expect(pb).toEqual({ first: false, last: true, lastCount: 2, from: "2026-10-01", until: "2026-12-02" });
    expect(specs[1]!.filters).toEqual([{ field: "created_at", op: "lte", value: "2026-12-27" }]);
  });
  it("a failed lookup leaves until out and keeps the calendar rule", async () => {
    expect((await run("2026-12-27", MONTHS, "2027-01-07", new Error("timeout"))).pb).toEqual({ first: false, last: true, lastCount: 2, from: "2026-10-01" });
  });
  it("the current month on its last day is partial; no additional query", async () => {
    const { pb, specs } = await run("2026-12-31", MONTHS.slice(0, 3), "2026-12-31");
    expect(pb).toEqual({ first: false, last: true, from: "2026-10-01", until: "2026-12-31" });
    expect(specs).toHaveLength(1);
  });
  it("a finished month is not partial", async () => {
    expect((await run("2027-01-02", MONTHS.slice(0, 3), "2026-12-31")).pb).toEqual({ first: false, last: false });
  });
});

describe("cleaning filters", () => {
  const limits = { timeoutMs: 1000, maxRows: 10000 };
  const result = (rows: object[]) => ({ columns: [], rows, rowCount: rows.length, truncated: false, durationMs: 1 }) as never;
  type Spec = { filters: object[]; dimensions: object[]; measures: { alias: string }[] };
  const run = async (widget: Widget, answer: (s: Spec) => object[] | Error, rows: object[] = [{ total: 1 }]) => {
    const specs: Spec[] = [];
    const adapter = { compile: (s: unknown) => { specs.push(s as never); return s; }, execute: async (_c: unknown, s: Spec) => { const a = answer(s); if (a instanceof Error) throw a; return { rows: a }; } } as never;
    return { facts: await runExtras(adapter, {} as never, { tables: [] } as never, widget, result(rows), limits), specs };
  };
  const widget = (measure: object, filters: object[], component = "KpiCard") =>
    ({ id: "w", component, props: {}, query: { source: "s", table: "t", measures: [measure], dimensions: [], filters, orderBy: [], limit: 1 } }) as unknown as Widget;
  const sum = { agg: "sum", field: "amount", alias: "total" };
  const email = { field: "channel", op: "eq", value: "email" };
  const clean = { field: "amount", op: "gte", value: 0 };
  const answers = (out: number) => (s: Spec) => [s.measures[0]!.alias === "n_out" ? { n_out: out } : s.measures[0]!.alias === "n_total" ? { n_total: 8978, n_f0: 8792 } : { n_bad: 0 }];

  it("missing is counted under the other filters only; the left-out rows are counted below 0", async () => {
    const { facts, specs } = await run(widget(sum, [email, clean]), answers(54));
    expect(facts).toEqual({ missing: [{ field: "amount", missing: 186, total: 8978 }], leftOut: [{ field: "amount", count: 54, zeroToo: false }] });
    expect(specs.find((s) => s.measures[0]!.alias === "n_total")!.filters).toEqual([email]);
    expect(specs.find((s) => s.measures[0]!.alias === "n_bad")!.filters.slice(0, 2)).toEqual([email, clean]);
    expect(specs.find((s) => s.measures[0]!.alias === "n_out")!.filters).toEqual([email, { field: "amount", op: "lt", value: 0 }]);
  });
  it("gt counts 0 too; nothing removed or a failure leaves leftOut absent; other filters are not cleaning ones", async () => {
    expect((await run(widget(sum, [{ ...clean, op: "gt" }]), answers(3))).facts.leftOut).toEqual([{ field: "amount", count: 3, zeroToo: true }]);
    expect((await run(widget(sum, [clean]), answers(0))).facts.leftOut).toBeUndefined();
    expect((await run(widget(sum, [clean]), (s) => (s.measures[0]!.alias === "n_out" ? new Error("timeout") : answers(1)(s)))).facts).not.toHaveProperty("leftOut");
    for (const f of [{ ...clean, value: 1 }, { ...clean, field: "other" }]) expect((await run(widget(sum, [f]), answers(5))).facts.leftOut, JSON.stringify(f)).toBeUndefined();
  });

  const last = { agg: "sum_last", field: "mrr_usd", dateField: "day", alias: "mrr" };
  const byPlan = { ...widget(last, [], "BarChart"), query: { ...widget(last, []).query, dimensions: [{ field: "plan", alias: "plan" }] } } as unknown as Widget;
  const days = [
    { plan: "a", n_day: "2026-10-31", n_total: 3, n_f0: 1 },
    { plan: "b", n_day: "2026-10-31", n_total: 2, n_f0: 2 },
    { plan: "a", n_day: "2026-10-12", n_total: 9, n_f0: 0 },
  ];
  it("sum_last: gaps only on the latest day of each shown group", async () => {
    const { facts, specs } = await run(byPlan, () => days, [{ plan: "a" }, { plan: "b" }]);
    expect(facts.missing).toEqual([{ field: "mrr_usd", missing: 2, total: 5, days: ["2026-10-31"] }]);
    expect(specs[0]!.dimensions).toEqual([{ field: "plan", alias: "plan" }, { field: "day", alias: "n_day", bucket: "day" }]);
    expect((await run(byPlan, () => days.map((d) => (d.n_day === "2026-10-31" ? { ...d, n_f0: d.n_total } : d)), [{ plan: "a" }])).facts.missing).toBeUndefined();
  });
  it("sum_last: the day is picked under the cleaning filters, its gaps are counted without them", async () => {
    const card = widget(last, [{ field: "mrr_usd", op: "gte", value: 0 }]);
    // 31 Oct has nothing the filter keeps (all empty), so the value uses 30 Oct
    const grouped = [
      { n_day: "2026-10-31", n_total: 2, n_f0: 0, n_c0: null },
      { n_day: "2026-10-30", n_total: 3, n_f0: 2, n_c0: 5 },
    ];
    const { facts, specs } = await run(card, (s) => (s.dimensions.length > 0 ? grouped : [{ n_out: 0, n_total: 5, n_bad: 0 }]));
    expect(facts.missing).toEqual([{ field: "mrr_usd", missing: 1, total: 3, days: ["2026-10-30"] }]);
    expect(specs.find((s) => s.dimensions.length > 0)!.filters).toEqual([{ field: "day", op: "is_not_null" }]);
  });
  it("sum_last: a KpiCard counts the shown bucket, not the partial last one", async () => {
    const card = { ...widget(last, []), query: { ...widget(last, []).query, dimensions: [{ field: "day", alias: "m", bucket: "month" }] } } as unknown as Widget;
    const answer = (s: Spec) =>
      s.measures[0]!.alias === "n_total" && s.dimensions.length === 0
        ? [{ n_total: 5, n_min: "2026-09-01", n_max: "2026-10-12" }]
        : [{ m: "2026-10-01", n_day: "2026-10-12", n_total: 4, n_f0: 1 }, { m: "2026-09-01", n_day: "2026-09-30", n_total: 4, n_f0: 3 }];
    expect((await run(card, answer, [{ m: "2026-10-01" }, { m: "2026-09-01" }])).facts.missing).toEqual([{ field: "mrr_usd", missing: 1, total: 4, days: ["2026-09-30"] }]);
  });
});
