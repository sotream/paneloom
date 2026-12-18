import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { allRowsModel, barChartModel, dataTableModel, shareText } from "../src/canvas/data-widgets.js";
import type { RunResult } from "../src/types.js";

type Bar = Extract<Widget, { component: "BarChart" }>;
type Tbl = Extract<Widget, { component: "DataTable" }>;

const query = (dimensions: object[] = [{ field: "stage", alias: "stage" }]) => ({
  source: "crm", table: "t", measures: [], dimensions, filters: [], orderBy: [], limit: 50,
});
const layout = { col: 0, row: 0, w: 6, h: 3 };
const run = (columns: RunResult["columns"], rows: Record<string, unknown>[]): RunResult => ({
  columns, rows, rowCount: rows.length, truncated: false, durationMs: 1, sql: "x", params: [],
});

const bar = (props: object = {}): Bar => ({ id: "b", component: "BarChart", props, query: query(), layout }) as unknown as Bar;
const barRun = (values: unknown[]) =>
  run(
    [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }],
    values.map((n, i) => ({ stage: `c${i + 1}`, n })),
  );
const sixteen = barRun(Array.from({ length: 16 }, (_, i) => i + 1));

describe("barChartModel", () => {
  it("summable: top rows, Other last, note", () => {
    const m = barChartModel(bar({ summable: true, top: 7 }), sixteen);
    expect(m.rows).toHaveLength(8);
    expect(m.rows[0]).toMatchObject({ category: "c16", value: "16", amount: 16 });
    expect(m.rows[7]).toEqual({ category: "Other (9)", value: "45", amount: 45, kind: "other" });
    expect(m.note).toEqual({ summary: "Top 7 of 16 categories · 67% of total", actionLabel: "Show all" });
  });
  it("not summable: cut, nothing summed", () => {
    const m = barChartModel(bar({ top: 7 }), sixteen);
    expect(m.rows).toHaveLength(7);
    expect(m.rows.some((r) => r.kind === "other")).toBe(false);
    expect(m.note).toEqual({ summary: "Top 7 of 16 categories", actionLabel: "Show all" });
  });
  it("top defaults to 7", () => {
    expect(barChartModel(bar(), sixteen).rows).toHaveLength(7);
  });
  it("no note when everything fits", () => {
    const m = barChartModel(bar({ summable: true }), barRun([3, 9, 1]));
    expect(m.note).toBeUndefined();
    expect(m.rows.map((r) => r.category)).toEqual(["c2", "c1", "c3"]);
  });
  it("natural order keeps the order and has no note", () => {
    const m = barChartModel(bar({ categoryOrder: "natural", top: 3, summable: true }), sixteen);
    expect(m.rows.map((r) => r.category)).toEqual(sixteen.rows.map((r) => r.stage));
    expect(m.note).toBeUndefined();
  });
  it("Show all is a table of every row: aliases as headers, the measure in yFormat, a note and a way back", () => {
    const m = allRowsModel(bar({ yFormat: "percent" }), barRun([0.5, null, 0.25]));
    expect(m.columns.map((c) => [c.label, c.type])).toEqual([["Stage", "text"], ["N", "percent"]]);
    expect(m.rows).toHaveLength(3);
    expect(m.rows[0]?.["n"]).toBe("50%");
    expect(m.rows[1]?.["n"]).toBeNull();
    expect(m.summary).toBe("3 rows");
    expect(m.actionLabel).toBeUndefined(); // no action in the note: the header toggle is the way back
    expect(allRowsModel(bar(), sixteen).rows).toHaveLength(16);
    expect(barChartModel(bar({ summable: true, top: 7 }), sixteen).note?.summary).not.toMatch(/largest first/);
  });
  it("formats values with yFormat; a missing value is a dash and sorts last", () => {
    const m = barChartModel(bar({ yFormat: "percent" }), barRun([0.5, null, 0.25]));
    expect(m.rows.map((r) => r.value)).toEqual(["50%", "25%", "–"]);
    expect(Number.isNaN(m.rows[2]?.amount)).toBe(true);
  });
  it("one other category is singular", () => {
    const m = barChartModel(bar({ summable: true, top: 3 }), barRun([1, 2, 3, 4]));
    expect(m.rows[3]?.category).toBe("Other (1)");
  });
});

const col = (field: string, type: string, extra: object = {}) => ({ field, label: field.toUpperCase(), type, priority: 1, ...extra });
const tbl = (props: object, dimensions?: object[]): Tbl =>
  ({ id: "t", component: "DataTable", props, query: query(dimensions), layout }) as unknown as Tbl;
const cols = (...names: string[]) => names.map((n) => ({ alias: n, kind: "measure" as const, type: "number" }));
const opts = { sort: null, height: null, showAll: false };

describe("barChartModel, bars that fit", () => {
  const twelve = barRun(Array.from({ length: 12 }, (_, i) => i + 1));
  const eight = barRun(Array.from({ length: 8 }, (_, i) => i + 1));
  const six = barRun([6, 5, 4, 3, 2, 1]);
  const at = (props: object, r: RunResult, height: number | null) => barChartModel(bar(props), r, { height });

  it("a 6x4 summable body (250): 6 rows and Other, with the note", () => {
    const m = at({ summable: true }, twelve, 250);
    expect(m.rows).toHaveLength(7);
    expect(m.rows[6]).toMatchObject({ category: "Other (6)", kind: "other" });
    expect(m.note).toEqual({ summary: "Top 6 of 12 categories · 73% of total", actionLabel: "Show all" });
  });
  it("everything fits: 8 categories, no note", () => {
    const m = at({ summable: true }, eight, 250);
    expect(m.rows).toHaveLength(8);
    expect(m.note).toBeUndefined();
  });
  it("not summable: 7 rows, nothing summed", () => {
    const m = at({}, twelve, 250);
    expect(m.rows).toHaveLength(7);
    expect(m.rows.some((r) => r.kind === "other")).toBe(false);
    expect(m.note).toEqual({ summary: "Top 7 of 12 categories", actionLabel: "Show all" });
  });
  it("top is a maximum", () => {
    const m = at({ summable: true, top: 3 }, twelve, 250);
    expect(m.rows).toHaveLength(4);
    expect(m.rows[3]).toMatchObject({ category: "Other (9)" });
    expect(m.note?.summary).toBe("Top 3 of 12 categories · 42% of total");
  });
  it("a 6x3 body (162): 3 rows and Other", () => {
    const m = at({ summable: true }, six, 162);
    expect(m.rows).toHaveLength(4);
    expect(m.rows[3]).toMatchObject({ category: "Other (3)" });
    expect(m.note?.summary).toBe("Top 3 of 6 categories · 71% of total");
  });
  it("natural order: the first rows that fit, in order, with 'n of m categories'", () => {
    const m = at({ categoryOrder: "natural", top: 3, summable: true }, twelve, 250);
    expect(m.rows.map((r) => r.category)).toEqual(twelve.rows.slice(0, 7).map((r) => r.stage));
    expect(m.note).toEqual({ summary: "7 of 12 categories", actionLabel: "Show all" });
    expect(at({ categoryOrder: "natural" }, eight, 250).note).toBeUndefined();
  });
  it("a height with no room for one row is as good as unknown: no 'Top 0 of N', no lone Other", () => {
    for (const h of [0, -5, 20, 40, Number.NaN]) {
      const m = at({ summable: true }, twelve, h);
      expect(m.rows).toHaveLength(8); // DEFAULT_TOP (7) and Other, as with null
      expect(m.note?.summary).toBe("Top 7 of 12 categories · 81% of total");
      expect(at({ categoryOrder: "natural" }, twelve, h).rows).toHaveLength(12);
    }
    expect(at({ summable: true }, eight, 30).rows).toHaveLength(8);
  });
  it("height null: the old cut at top (7) and natural shows every row", () => {
    const m = at({ summable: true }, sixteen, null);
    expect(m.rows).toHaveLength(8);
    expect(m.note?.summary).toBe("Top 7 of 16 categories · 67% of total");
    expect(at({ categoryOrder: "natural" }, sixteen, null).rows).toHaveLength(16);
    expect(barChartModel(bar(), sixteen).rows).toHaveLength(7);
  });
});

describe("dataTableModel cells", () => {
  it("formats by column type, a missing value is null", () => {
    const w = tbl({ columns: [col("name", "text"), col("n", "number"), col("m", "currency"), col("p", "percent"), col("d", "date")] }, [{ field: "d", alias: "d", bucket: "month" }]);
    const r = run(cols("name", "n", "m", "p", "d"), [
      { name: "a", n: 1234567, m: 1200.5, p: 0.425, d: "2026-03-01T00:00:00.000Z" },
      { name: "", n: null, m: undefined, p: "", d: null },
    ]);
    const m = dataTableModel(w, r, opts);
    expect(m.rows[0]).toEqual({ name: "a", n: "1,234,567", m: "1,200.5", p: "42.5%", d: "Mar 2026" });
    expect(m.rows[1]).toEqual({ name: { text: "(No NAME)", muted: true }, n: null, m: null, p: null, d: null });
    expect(m.columns[1]).toEqual({ field: "n", label: "N", type: "number", priority: 1 });
  });
  it("delta from previous; missing previous is null; missing current has no current", () => {
    const w = tbl({ columns: [col("mrr", "delta", { previous: "prev", polarity: "higher_is_better" })] });
    const r = run(cols("mrr", "prev"), [{ mrr: 110, prev: 100 }, { mrr: 110 }, { mrr: 110, prev: "x" }, { prev: 5 }]);
    const m = dataTableModel(w, r, opts);
    expect(m.rows[0]?.["mrr"]).toEqual({ current: 110, previous: 100 });
    expect(m.rows[1]?.["mrr"]).toEqual({ current: 110, previous: null });
    expect(m.rows[2]?.["mrr"]).toEqual({ current: 110, previous: null });
    expect(m.rows[3]?.["mrr"]).toEqual({ previous: 5 });
    expect(m.columns[0]).toEqual({ field: "mrr", label: "MRR", type: "delta", priority: 1, polarity: "higher_is_better" });
  });
  it("threshold above: strict, only that column, never a missing value", () => {
    const w = tbl({ columns: [col("churn", "percent"), col("other", "number")], threshold: { field: "churn", value: 5, direction: "above" } });
    const r = run(cols("churn", "other"), [{ churn: 6, other: 9 }, { churn: 5, other: 9 }, { churn: null, other: 9 }]);
    const m = dataTableModel(w, r, opts);
    expect(m.rows[0]).toEqual({ churn: { text: "600%", threshold: true }, other: "9" });
    expect(m.rows[1]?.["churn"]).toBe("500%");
    expect(m.rows[2]?.["churn"]).toBeNull();
  });
  it("threshold below", () => {
    const w = tbl({ columns: [col("n", "number")], threshold: { field: "n", value: 5, direction: "below" } });
    const m = dataTableModel(w, run(cols("n"), [{ n: 4 }, { n: 5 }, { n: 6 }]), opts);
    expect(m.rows.map((r) => typeof r["n"])).toEqual(["object", "string", "string"]);
  });
});

describe("dataTableModel sort, fit and note", () => {
  const w = tbl({ columns: [col("name", "text"), col("n", "number"), col("mrr", "delta", { previous: "prev" })] });
  const r = run(cols("name", "n", "mrr", "prev"), [
    { name: "a", n: 2, mrr: 10, prev: 9 },
    { name: "b", n: null, mrr: 10, prev: 1 },
    { name: "c", n: 9, mrr: 3, prev: 4 },
    { name: "d", n: 5 },
  ]);
  const names = (m: { rows: Record<string, unknown>[] }) => m.rows.map((x) => x["name"]);

  it("keeps the query order with no sort", () => {
    const m = dataTableModel(w, r, opts);
    expect(names(m)).toEqual(["a", "b", "c", "d"]);
    expect(m.summary).toBe("4 rows");
    expect(m.actionLabel).toBeUndefined();
  });
  it("sorts numbers, missing last in both directions", () => {
    const desc = dataTableModel(w, r, { ...opts, sort: { field: "n", direction: "desc" } });
    expect(names(desc)).toEqual(["c", "d", "a", "b"]);
    expect(desc.summary).toBe("4 rows · sorted by N, highest first");
    const asc = dataTableModel(w, r, { ...opts, sort: { field: "n", direction: "asc" } });
    expect(names(asc)).toEqual(["a", "d", "c", "b"]);
    expect(asc.summary).toBe("4 rows · sorted by N, lowest first");
  });
  it("sorts a delta column by the change", () => {
    const m = dataTableModel(w, r, { ...opts, sort: { field: "mrr", direction: "desc" } });
    expect(names(m)).toEqual(["b", "a", "c", "d"]);
  });
  it("sorts text", () => {
    expect(names(dataTableModel(w, r, { ...opts, sort: { field: "name", direction: "desc" } }))).toEqual(["d", "c", "b", "a"]);
  });
  it("sorts every fetched row before cutting", () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ name: `r${i}`, n: i }));
    const m = dataTableModel(w, run(cols("name", "n"), rows), { sort: { field: "n", direction: "desc" }, height: 32 + 8 + 28 + 7 * 32, showAll: false });
    expect(names(m)).toEqual(["r24", "r23", "r22", "r21", "r20", "r19", "r18"]);
  });
  it("cuts to the rows that fit and offers Show all", () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ name: `r${i}`, n: i }));
    const rr = run(cols("name", "n"), rows);
    const h = 32 + 8 + 28 + 7 * 32;
    const cut = dataTableModel(w, rr, { sort: null, height: h, showAll: false });
    expect(cut.rows).toHaveLength(7);
    expect(cut.summary).toBe("25 rows");
    expect(cut.actionLabel).toBe("Show all");
    const all = dataTableModel(w, rr, { sort: null, height: h, showAll: true });
    expect(all.rows).toHaveLength(25);
    expect(all.summary).toBe("25 rows");
    expect(all.actionLabel).toBe("Show fewer");
  });
  it("no action when every row fits, even after Show all", () => {
    expect(dataTableModel(w, r, { sort: null, height: 1000, showAll: true }).actionLabel).toBeUndefined();
  });
  it("groups thousands in the note", () => {
    const rows = Array.from({ length: 1234 }, (_, i) => ({ name: `r${i}` }));
    expect(dataTableModel(w, run(cols("name"), rows), { sort: null, height: 200, showAll: false }).summary).toBe("1,234 rows");
  });
});

describe("a category with no value is labelled (No <field>)", () => {
  it("a bar chart: null, undefined, an empty string and whitespace read (No stage), flagged empty; a real value does not", () => {
    const r = run(
      [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }],
      [{ stage: null, n: 11 }, { stage: undefined, n: 10 }, { stage: "", n: 9 }, { stage: "  ", n: 8 }, { stage: "won", n: 7 }],
    );
    const m = barChartModel(bar({ categoryOrder: "natural" }), r);
    // natural order puts the categories with no value last (they keep the order they came in)
    expect(m.rows.map((x) => x.category)).toEqual(["won", "(No stage)", "(No stage)", "(No stage)", "(No stage)"]);
    expect(m.rows.map((x) => x.empty ?? false)).toEqual([false, true, true, true, true]);
    expect(m.rows[1]).toMatchObject({ category: "(No stage)", value: "11", amount: 11, empty: true });
  });
  it("the label survives the top and Other folding", () => {
    const r = run(
      [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }],
      [{ stage: null, n: 50 }, ...Array.from({ length: 9 }, (_, i) => ({ stage: `c${i}`, n: i + 1 }))],
    );
    expect(barChartModel(bar({ top: 3 }), r).rows[0]).toMatchObject({ category: "(No stage)", amount: 50, empty: true });
  });
  it("Show all: the dimension cell reads (No stage) in the subtle style, a missing measure keeps the dash value", () => {
    const m = allRowsModel(bar(), barRun([3, null]));
    expect(m.rows[1]).toEqual({ stage: "c2", n: null });
    const r = run([{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }], [{ stage: null, n: 4 }]);
    expect(allRowsModel(bar(), r).rows[0]).toEqual({ stage: { text: "(No stage)", muted: true }, n: "4" });
  });
  const nameless = { text: "(No NAME)", muted: true };
  it("a table: a text column reads (No <column label>) for null, an empty string and whitespace; number and date columns keep their display", () => {
    const w = tbl({ columns: [col("name", "text"), col("n", "number"), col("d", "date")] }, [{ field: "d", alias: "d", bucket: "month" }]);
    const r = run(cols("name", "n", "d"), [{ name: null, n: null, d: null }, { name: "", n: 1, d: null }, { name: " ", n: 2, d: null }]);
    expect(dataTableModel(w, r, opts).rows).toEqual([
      { name: nameless, n: null, d: null }, { name: nameless, n: "1", d: null }, { name: nameless, n: "2", d: null },
    ]);
  });
  it("sorting by a text column still puts the missing values last", () => {
    const w = tbl({ columns: [col("name", "text")] });
    const r = run(cols("name"), [{ name: null }, { name: "b" }, { name: "a" }]);
    const m = dataTableModel(w, r, { sort: { field: "name", direction: "asc" }, height: null, showAll: false });
    expect(m.rows.map((x) => x.name)).toEqual(["a", "b", { text: "(No NAME)", muted: true }]);
  });
});

describe("allRowsModel dates", () => {
  it("a bucketed date dimension reads like the axis with the year", () => {
    const w = { id: "b", component: "BarChart", props: {}, query: query([{ field: "created", alias: "week", bucket: "week" }]), layout } as unknown as Bar;
    const r = run([{ alias: "week", kind: "dimension", type: "date" }, { alias: "n", kind: "measure", type: "number" }], [{ week: "2025-12-01", n: 3 }]);
    expect(allRowsModel(w, r).rows[0]).toEqual({ week: "1 Dec 2025", n: "3" });
    expect(allRowsModel(w, r).columns.map((c) => c.label)).toEqual(["Week of", "N"]);
  });
});

describe("share of a total", () => {
  it("writes whole percent: <1%, 99%, 100%", () => {
    expect(shareText(0.4)).toBe("40%");
    expect(shareText(0.003)).toBe("<1%");
    expect(shareText(0.997)).toBe("99%");
    expect(shareText(1)).toBe("100%");
  });
});

describe("the note of a bar chart: share and ties", () => {
  const ones = barRun(Array.from({ length: 15 }, () => 1));
  it("count, share, ties, in that order", () => {
    // 6 kept of 15 values; 9 tied at the cut value 1 (the top 5 are 5 above it)
    const r = barRun([...Array.from({ length: 4 }, () => 5), ...Array.from({ length: 11 }, () => 1)]);
    const m = barChartModel(bar({ summable: true, top: 6 }), r);
    expect(m.note?.summary).toBe("Top 6 of 15 categories · 71% of total · 9 more tied at 1");
  });
  it("all equal replaces the Top note", () => {
    expect(barChartModel(bar({ summable: true, top: 6 }), ones).note).toEqual({ summary: "15 categories, all at 1", actionLabel: "Show all" });
    expect(barChartModel(bar({ top: 6 }), ones).note?.summary).toBe("15 categories, all at 1");
  });
  it("equal values are ordered by category, numbers as numbers", () => {
    const r = run(
      [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "n", kind: "measure", type: "number" }],
      ["Item 10", "Item 2", "Item 1"].map((stage) => ({ stage, n: 1 })),
    );
    expect(barChartModel(bar({ top: 3 }), r).rows.map((x) => x.category)).toEqual(["Item 1", "Item 2", "Item 10"]);
  });
  it("no share for a measure that is not summable or has a negative value", () => {
    const r = barRun([9, 8, 7, 6, 5, 4, 3, 2]);
    expect(barChartModel(bar({ top: 7 }), r).note?.summary).toBe("Top 7 of 8 categories");
    expect(barChartModel(bar({ summable: true, top: 3 }), barRun([9, 8, 7, 6, -1])).note?.summary).toBe("Top 3 of 5 categories");
  });
  it("no tie part when the cut falls between different values", () => {
    expect(barChartModel(bar({ summable: true, top: 2 }), barRun([3, 2, 1, 1])).note?.summary).toBe("Top 2 of 4 categories · 71% of total");
  });
});

describe("the note of a table", () => {
  const w = tbl({ columns: [col("name", "text")] });
  const r = (n: number, extra: Partial<RunResult> = {}) => ({ ...run(cols("name"), Array.from({ length: n }, (_, i) => ({ name: `r${i}` }))), ...extra });
  it("counts the data whatever the height and Show all", () => {
    expect(dataTableModel(w, r(15), { sort: null, height: 100, showAll: false }).summary).toBe("15 rows");
    expect(dataTableModel(w, r(15), { sort: null, height: 100, showAll: true }).summary).toBe("15 rows");
    expect(dataTableModel(w, r(15), { sort: null, height: null, showAll: false }).summary).toBe("15 rows");
  });
  it("First 10,000 rows when the result is truncated", () => {
    const t = r(3, { truncated: true, rowCount: 10000 });
    expect(dataTableModel(w, t, { sort: null, height: null, showAll: false }).summary).toBe("First 10,000 rows");
    expect(allRowsModel(bar(), t).summary).toBe("First 10,000 rows");
  });
});
