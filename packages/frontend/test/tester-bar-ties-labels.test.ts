import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { allRowsModel, barChartModel, dataTableModel } from "../src/canvas/data-widgets.js";
import type { RunResult } from "../src/types.js";

/*
 * Black-box tests of openspec/changes/bar-ties-labels (#1146), written from its specs only: the note of a bar chart (share, ties,
 * all equal), the order of equal values, "Other" at its true length, the share rounding ("A share of a total") and the note of a table.
 * Heights: visibleBarCount(h, n) = floor((h - 36) / 28) rows once not everything fits, so 232 fits 7 rows (6 and "Other" of a summable
 * chart) and 204 fits 6 (a chart that is not summable).
 */

type Bar = Extract<Widget, { component: "BarChart" }>;
type Tbl = Extract<Widget, { component: "DataTable" }>;
const query = { source: "crm", table: "t", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 };
const layout = { col: 0, row: 0, w: 6, h: 4 };
const bar = (props: object = {}): Bar => ({ id: "b", component: "BarChart", props, query, layout }) as unknown as Bar;
const run = (names: string[], values: (number | null)[], extra: Partial<RunResult> = {}): RunResult => ({
  columns: [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }],
  rows: names.map((stage, i) => ({ stage, n: values[i] })), rowCount: names.length, truncated: false, durationMs: 1, sql: "x", params: [], ...extra,
});
const named = (values: (number | null)[]) => run(values.map((_, i) => `c${String(i + 1).padStart(2, "0")}`), values);
const SUMMABLE_H = 232;
const PLAIN_H = 204;
const note = (props: object, r: RunResult, height = SUMMABLE_H) => barChartModel(bar(props), r, { height }).note;

describe("the note of a bar chart", () => {
  it.fails("count, share, ties in that order: 'Top 6 of 15 categories · 50% of total · 9 more tied at 5'", () => {
    // kept: 8 8 8 8 8 5 = 45; not kept: nine 5s = 45; the 6th kept and every one not kept have the value 5
    const r = named([8, 8, 8, 8, 8, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
    expect(note({ summable: true }, r)).toEqual({ summary: "Top 6 of 15 categories · 50% of total · 9 more tied at 5", actionLabel: "Show all" });
  });

  it.fails("a share: the shown categories without Other over all fetched ones, whole percent", () => {
    // kept 100 90 80 70 60 50 = 450; the other nine are 40 each = 360; 450 / 810 = 55.6%
    const r = named([100, 90, 80, 70, 60, 50, ...Array(9).fill(40)]);
    expect(note({ summable: true }, r)).toEqual({ summary: "Top 6 of 15 categories · 56% of total", actionLabel: "Show all" });
  });

  it.fails("40%: 3 kept (top 3) of 20, 10, 10 and twelve 5s", () => {
    const r = named([20, 10, 10, ...Array(12).fill(5)]);
    expect(note({ summable: true, top: 3 }, r)?.summary).toBe("Top 3 of 15 categories · 40% of total");
  });

  it.fails("a share that is above 0 and rounds to 0 reads '<1%'", () => {
    // 6 of 1,300 categories at 1, one slightly below: 6 / 1300 = 0.46%
    const r = named([...Array(1299).fill(1), 0.9999]);
    expect(note({ summable: true }, r)?.summary).toMatch(/ · <1% of total/);
  });

  it.fails("a share below 100% that rounds to 100 reads '99%'", () => {
    // 6000 of 6018: 99.7%
    const r = named([...Array(6).fill(1000), ...Array(9).fill(2)]);
    expect(note({ summable: true }, r)?.summary).toBe("Top 6 of 15 categories · 99% of total");
  });

  it.fails("exactly 100% reads '100%' when the rest sums to 0", () => {
    const r = named([...Array(6).fill(5), ...Array(9).fill(0)]);
    expect(note({ summable: true }, r)?.summary).toBe("Top 6 of 15 categories · 100% of total");
  });

  it("a measure that is not summable has no share: 'Top 6 of 15 categories'", () => {
    const r = named([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(note({}, r, PLAIN_H)).toEqual({ summary: "Top 6 of 15 categories", actionLabel: "Show all" });
  });

  it.fails("a not summable measure with a tie still says it, without a share", () => {
    const r = named([9, 9, 9, 9, 9, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
    expect(note({}, r, PLAIN_H)?.summary).toBe("Top 6 of 15 categories · 9 more tied at 5");
  });

  it.fails("a summable measure with a negative value has no share", () => {
    const r = named([50, 40, 30, 20, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, -5]);
    expect(note({ summable: true }, r)?.summary).toBe("Top 6 of 15 categories");
  });

  it("no tie part when the two categories at the cut differ", () => {
    const r = named([20, 19, 18, 17, 16, 15, 14, 14, 14, 13, 12, 11, 10, 9, 8]);
    expect(note({ summable: true }, r)?.summary).not.toMatch(/tied/);
  });

  it("a tie only inside the kept categories is not a tie at the cut", () => {
    const r = named([20, 20, 20, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6]);
    expect(note({ summable: true }, r)?.summary).not.toMatch(/tied/);
  });

  it.fails("every value equal: '15 categories, all at 1' replaces the whole note, with 'Show all'", () => {
    const r = named(Array(15).fill(1));
    expect(note({ summable: true }, r)).toEqual({ summary: "15 categories, all at 1", actionLabel: "Show all" });
    expect(note({}, r, PLAIN_H)).toEqual({ summary: "15 categories, all at 1", actionLabel: "Show all" });
  });

  it.fails("all equal says the bar's own value text (the compact label of a currency)", () => {
    const r = { ...named(Array(15).fill(1)), currency: "UAH" };
    const m = barChartModel(bar({ summable: true, yFormat: "currency" }), r, { height: SUMMABLE_H });
    expect(m.rows[0]?.value).toMatch(/1$/);
    expect(m.note?.summary).toBe(`15 categories, all at ${m.rows[0]?.value}`);
  });

  it("a chart whose rows all fit has no note, even with every value equal", () => {
    expect(note({ summable: true }, named([1, 1, 1]), 400)).toBeUndefined();
  });

  it.fails("the old tail '; the rest summed as Other' is gone", () => {
    const r = named([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(note({ summable: true }, r)?.summary).not.toMatch(/summed/);
  });
});

describe("equal values are ordered by category, A to Z, numbers read as numbers", () => {
  const shuffled = ["Item 7", "Item 12", "Item 2", "Item 15", "Item 1", "Item 10", "Item 9", "Item 3", "Item 14", "Item 6", "Item 13", "Item 5", "Item 11", "Item 4", "Item 8"];
  const sorted = Array.from({ length: 15 }, (_, i) => `Item ${i + 1}`);
  const cats = (m: ReturnType<typeof barChartModel>) => m.rows.filter((r) => r.kind !== "other").map((r) => r.category);

  it.fails("15 categories of value 1 in any order: the same 6 first by name, Item 2 before Item 10", () => {
    const a = barChartModel(bar({ summable: true }), run(shuffled, Array(15).fill(1)), { height: SUMMABLE_H });
    const b = barChartModel(bar({ summable: true }), run([...shuffled].reverse(), Array(15).fill(1)), { height: SUMMABLE_H });
    expect(cats(a)).toEqual(["Item 1", "Item 2", "Item 3", "Item 4", "Item 5", "Item 6"]);
    expect(cats(b)).toEqual(cats(a));
  });

  it.fails("when nothing is cut the order of equal values is by name too", () => {
    const m = barChartModel(bar({ summable: true }), run(["Item 10", "Item 2", "Item 1"], [4, 4, 4]), { height: null });
    expect(m.rows.map((r) => r.category)).toEqual(["Item 1", "Item 2", "Item 10"]);
    expect(m.note).toBeUndefined();
  });

  it.fails("values still decide first; names only break ties", () => {
    const m = barChartModel(bar({ summable: true }), run(["b", "a", "c"], [1, 1, 2]), { height: null });
    expect(m.rows.map((r) => r.category)).toEqual(["c", "a", "b"]);
  });

  it.fails("not summable: the cut is by name, not by the order of the query", () => {
    const m = barChartModel(bar({}), run(shuffled, Array(15).fill(1)), { height: PLAIN_H });
    expect(m.rows.map((r) => r.category)).toEqual(sorted.slice(0, 6));
  });
});

describe("Other stays last at its true length", () => {
  it("15 categories of value 1, 6 shown: 'Other (9)' is last and its amount is 9, longer than every kept bar", () => {
    const m = barChartModel(bar({ summable: true }), named(Array(15).fill(1)), { height: SUMMABLE_H });
    expect(m.rows).toHaveLength(7);
    const other = m.rows[6]!;
    expect(other).toMatchObject({ category: "Other (9)", kind: "other", amount: 9 });
    expect(Math.max(...m.rows.slice(0, 6).map((r) => r.amount))).toBeLessThan(other.amount);
  });

  it("Other is last even when it is the longest, with the exact sum", () => {
    const m = barChartModel(bar({ summable: true }), named([50, 40, 30, 20, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1]), { height: SUMMABLE_H });
    const last = m.rows[m.rows.length - 1]!;
    expect(last.kind).toBe("other");
    expect(last.amount).toBe(37); // 8 + 7 + 6 + 5 + 4 + 3 + 2 + 1 + 1
  });
});

describe("the note of a table", () => {
  const col = (field: string, type: string, label: string) => ({ field, label, type, priority: 1 });
  const tbl = (): Tbl => ({ id: "t", component: "DataTable", props: { columns: [col("stage", "text", "Stage"), col("n", "number", "MRR, $")] }, query, layout }) as unknown as Tbl;
  const fifteen = run(Array.from({ length: 15 }, (_, i) => `s${i}`), Array.from({ length: 15 }, (_, i) => i + 1));
  const opts = { sort: null, height: null, showAll: false };
  const rowsAt = (h: number) => 32 + 8 + 28 + h * 32; // visibleRowCount(h) = rows that fit

  it.fails("'15 rows' with every row in view, with rows cut, after Show all", () => {
    expect(dataTableModel(tbl(), fifteen, opts).summary).toBe("15 rows");
    const cut = dataTableModel(tbl(), fifteen, { ...opts, height: rowsAt(6) });
    expect(cut.summary).toBe("15 rows");
    expect(cut.actionLabel).toBe("Show all");
    expect(cut.rows).toHaveLength(6);
    const all = dataTableModel(tbl(), fifteen, { ...opts, height: rowsAt(6), showAll: true });
    expect(all.summary).toBe("15 rows");
    expect(all.actionLabel).toBe("Show fewer");
    expect(all.rows).toHaveLength(15);
  });

  it.fails("the note does not depend on the scroll: there is no viewport counter on the model", () => {
    const all = dataTableModel(tbl(), fifteen, { ...opts, height: rowsAt(6), showAll: true }) as Record<string, unknown>;
    expect(all["partial"]).toBeUndefined();
  });

  it.fails("the same at any height", () => {
    for (const h of [0, 100, rowsAt(3), rowsAt(15), 5000]) expect(dataTableModel(tbl(), fifteen, { ...opts, height: h }).summary).toBe("15 rows");
  });

  it.fails("n is grouped: '12,480 rows'", () => {
    const big = run(Array.from({ length: 12480 }, (_, i) => `s${i}`), Array.from({ length: 12480 }, (_, i) => i));
    expect(dataTableModel(tbl(), big, opts).summary).toBe("12,480 rows");
  });

  it.fails("then the sort text: '15 rows · sorted by MRR, $, highest first'", () => {
    expect(dataTableModel(tbl(), fifteen, { ...opts, sort: { field: "n", direction: "desc" } }).summary).toBe("15 rows · sorted by MRR, $, highest first");
    expect(dataTableModel(tbl(), fifteen, { ...opts, sort: { field: "n", direction: "asc" }, height: rowsAt(6) }).summary).toBe("15 rows · sorted by MRR, $, lowest first");
  });

  it.fails("a result cut at the row limit reads 'First 10,000 rows'", () => {
    const cut = run(Array.from({ length: 20 }, (_, i) => `s${i}`), Array.from({ length: 20 }, (_, i) => i), { truncated: true, rowCount: 10000 });
    expect(dataTableModel(tbl(), cut, opts).summary).toBe("First 10,000 rows");
    expect(dataTableModel(tbl(), cut, { ...opts, height: rowsAt(6) }).summary).toBe("First 10,000 rows");
    expect(dataTableModel(tbl(), cut, { ...opts, sort: { field: "n", direction: "desc" } }).summary).toMatch(/^First 10,000 rows/);
  });

  it.fails("the table of 'Show all' of a bar chart: '16 rows'; truncated: 'First 10,000 rows'", () => {
    const sixteen = named(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(allRowsModel(bar(), sixteen).summary).toBe("16 rows");
    expect((allRowsModel(bar(), sixteen) as Record<string, unknown>)["partial"]).toBeUndefined();
    expect(allRowsModel(bar(), { ...sixteen, truncated: true, rowCount: 10000 }).summary).toBe("First 10,000 rows");
  });
});
