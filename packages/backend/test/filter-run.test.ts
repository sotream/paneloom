import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { dateBounds, filterCompileOptions, filterRunQuery, isDateFilter, trimFilterResult } from "../src/api/filter-run.js";

const query = { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "s" }], filters: [], orderBy: [{ by: "s", dir: "desc" }], limit: 3 } as unknown as Widget["query"];
const filter = { component: "Filter" } as Pick<Widget, "component">;
const bar = { component: "BarChart" } as Pick<Widget, "component">;
const result = (n: number, truncated = false) => ({ columns: [], rows: Array.from({ length: n }, (_, i) => ({ s: `v${i}` })), rowCount: n, truncated, durationMs: 1 }) as never;

describe("a Filter's run", () => {
  it("is ordered by its dimension ascending whatever is stored; another widget is not touched", () => {
    expect(filterRunQuery(filter, query).orderBy).toEqual([{ by: "s", dir: "asc" }]);
    expect(query.orderBy).toEqual([{ by: "s", dir: "desc" }]);
    expect(filterRunQuery(bar, query)).toBe(query);
  });
  it("is SELECT DISTINCT with one extra row; another widget gets neither", () => {
    expect(filterCompileOptions(filter)).toEqual({ distinct: true, extraRow: true });
    expect(filterCompileOptions(bar)).toEqual({});
  });
  it("keeps at most the limit and says truncated only when the extra row came", () => {
    const cut = trimFilterResult(filter, 3, result(4));
    expect([cut.rows.map((r) => r["s"]), cut.rowCount, cut.truncated]).toEqual([["v0", "v1", "v2"], 3, true]);
    const exact = result(3);
    expect(trimFilterResult(filter, 3, exact)).toBe(exact);
    const capped = result(2, true); // the server's own row cap was reached below the limit
    expect(trimFilterResult(filter, 3, capped)).toBe(capped);
    expect(trimFilterResult(filter, 3, capped).truncated).toBe(true);
    const other = result(4);
    expect(trimFilterResult(bar, 3, other)).toBe(other);
  });
});

describe("a date-range Filter's run", () => {
  const dateFilter = { component: "Filter", props: { control: "date_range" } } as Pick<Widget, "component"> & { props: unknown };
  const dq = { source: "crm", table: "leads", measures: [], dimensions: [{ field: "created_at", alias: "created_at" }], filters: [{ field: "stage", op: "eq", value: "won" }], orderBy: [{ by: "created_at", dir: "desc" }], limit: 50 } as unknown as Widget["query"];
  it("is one min and max aggregate under its own conditions, no distinct, no extra row", () => {
    expect(filterRunQuery(dateFilter, dq)).toMatchObject({ measures: [{ agg: "min", field: "created_at", alias: "lo" }, { agg: "max", field: "created_at", alias: "hi" }], dimensions: [], orderBy: [], limit: 1, filters: [{ field: "stage", op: "eq", value: "won" }] });
    expect(filterCompileOptions(dateFilter)).toEqual({});
    expect(isDateFilter(dateFilter)).toBe(true);
    expect(isDateFilter({ component: "Filter", props: { control: "select" } } as Pick<Widget, "component"> & { props: unknown })).toBe(false);
  });
  it("a hidden column is only counted, never read", () => {
    expect(JSON.stringify(filterRunQuery(dateFilter, dq, ["created_at"]).measures)).toBe('[{"agg":"count","alias":"n"}]');
    expect(dateBounds(dateFilter, dq, { rows: [{ n: 5 }] } as never, ["leads.created_at"])).toBeUndefined();
  });
  it("returns no rows and the bounds as ISO days; null for a table with no value", () => {
    const raw = { columns: [], rows: [{ lo: "2026-01-03T00:00:00.000Z", hi: "2026-03-25T15:00:00.000Z" }], rowCount: 1, truncated: false, durationMs: 1 } as never;
    expect(trimFilterResult(dateFilter, 50, raw)).toMatchObject({ columns: [], rows: [], rowCount: 0, truncated: false });
    expect(dateBounds(dateFilter, dq, raw, [])).toEqual({ column: "created_at", min: "2026-01-03", max: "2026-03-25" });
    expect(dateBounds(dateFilter, dq, { rows: [{ lo: null, hi: null }] } as never, [])).toEqual({ column: "created_at", min: null, max: null });
    expect(dateBounds({ component: "BarChart" } as Pick<Widget, "component">, dq, raw, [])).toBeUndefined();
  });
});
