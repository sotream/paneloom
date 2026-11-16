import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { filterCompileOptions, filterRunQuery, trimFilterResult } from "../src/api/filter-run.js";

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
