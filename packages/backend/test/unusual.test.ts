import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { unusualRows, type Ask } from "../src/api/unusual.js";

const schema = { tables: [{ name: "tickets", columns: [{ name: "created_at", type: "timestamp" }, { name: "minutes", type: "number" }, { name: "api_token", type: "number" }] }] } as never;
const widget = (query: object = {}, component = "BarChart") =>
  ({ id: "w", component, props: {}, query: { source: "s", table: "tickets", measures: [{ agg: "avg", field: "minutes", alias: "a" }], dimensions: [{ field: "created_at", alias: "d", bucket: "month" }], filters: [], orderBy: [], limit: 10, ...query } }) as unknown as Widget;
type Spec = { filters: { op: string }[]; dimensions: unknown[] };
/** `future` rows after today; `held` rows of 99999; `max` of the other values. */
const source = (future: number, held: number, max: number | null) => {
  const specs: Spec[] = [];
  const ask: Ask = async (s) => {
    const spec = s as Spec;
    specs.push(spec);
    const op = spec.filters.at(-1)!.op;
    if (op === "gt") return [{ n: future, lo: "2027-01-05T10:00:00Z", hi: "2027-01-07T10:00:00Z" }];
    if (op === "in") return held ? [{ v: 99999, n: held }] : [];
    if (op === "not_in") return [{ hi: max }];
    return [{ n: held }];
  };
  return { ask, specs };
};
const run = (ask: Ask, w = widget(), hidden: string[] = []) => unusualRows(ask, schema, w, hidden, "2026-12-27");

describe("unusual rows", () => {
  it("rows after today and nines far above the rest", async () => {
    const { ask, specs } = source(3, 4, 2880);
    expect(await run(ask)).toEqual([
      { kind: "after_today", column: "created_at", count: 3, from: "2027-01-05", to: "2027-01-07" },
      { kind: "nines", column: "minutes", value: 99999, count: 4, agg: "avg" },
    ]);
    expect(specs[0]!.filters).toEqual([{ field: "created_at", op: "gt", value: "2026-12-27" }]);
  });
  it("one row, under 10 times, or no other value above 0: nothing; exactly 10 times counts", async () => {
    for (const [held, max] of [[1, 100], [2, 10000], [2, 0], [2, null]] as const) expect(await run(source(0, held, max).ask)).toEqual([]);
    expect(await run(source(0, 2, 9999.9).ask)).toHaveLength(1);
  });
  it("a hidden column is not checked, and a Filter asks nothing", async () => {
    const a = source(1, 2, 1);
    expect(await run(a.ask, widget(), ["minutes", "tickets.created_at"])).toEqual([]);
    expect(await run(a.ask, widget({}, "Filter"))).toEqual([]);
    expect(await run(a.ask, widget({ dimensions: [], measures: [{ agg: "sum", field: "api_token", alias: "t" }] }))).toEqual([]);
    expect(a.specs).toHaveLength(0);
  });
  it("a failing check leaves only its entry out", async () => {
    const { ask } = source(3, 4, 1);
    const failing: Ask = (s) => ((s as Spec).filters.at(-1)!.op === "gt" ? Promise.reject(new Error("timeout")) : ask(s));
    expect((await run(failing)).map((u) => u.kind)).toEqual(["nines"]);
  });
  it("a KPI with no date is checked on the first date another widget reads, a Filter aside", async () => {
    const kpi = widget({ dimensions: [], measures: [{ agg: "count", alias: "n" }] }, "KpiCard");
    const dated = async (widgets: Widget[], w = kpi) => (await unusualRows(source(3, 0, 1).ask, schema, w, [], "2026-12-27", { widgets })).map((u) => u.column);
    expect(await dated([kpi, widget()])).toEqual(["created_at"]);
    expect(await dated([kpi, widget({}, "Filter"), widget({ table: "other" }), widget({ source: "other" })])).toEqual([]);
    expect(await dated([widget()], widget({ dimensions: [] }))).toEqual([]);
  });
});
