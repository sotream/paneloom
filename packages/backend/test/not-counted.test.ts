import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { runExtras, type ExtrasOptions } from "../src/api/run-extras.js";

type Spec = { dimensions: object[]; filters: { field: string }[]; measures: { alias: string; field?: string }[] };
const col = (name: string, type: string) => ({ name, type });
const SCHEMA = { tables: [{ name: "sales", columns: [col("amount", "number"), col("issued_on", "date"), col("vat_included", "boolean"), col("region", "text")] }] };
const vat = { field: "vat_included", op: "eq", value: false };
const north = { field: "region", op: "eq", value: "North" };
const clean = { field: "amount", op: "gte", value: 0 };
const widget = (filters: object[], unasked?: number[], more: object = {}) =>
  ({ id: "w", component: "BarChart", props: {}, query: { source: "s", table: "sales", measures: [{ agg: "max", field: "amount", alias: "top" }], dimensions: [], filters, orderBy: [], limit: 1, ...more }, ...(unasked && { unasked }) }) as unknown as Widget;
const ALL = { n: 3044, lo: "2026-01-01", hi: "2026-12-31" };
const STAY = { n: 2096, lo: "2026-01-01", hi: "2026-08-31T22:00:00Z" };

async function run(w: Widget, o: { answers?: (object | Error)[]; options?: ExtrasOptions; schema?: object } = {}) {
  const answers = [...(o.answers ?? [ALL, STAY])];
  const specs: Spec[] = [];
  const adapter = {
    compile: (s: unknown) => s,
    execute: async (_c: unknown, s: Spec) => {
      // not the unusual-row checks
      if (s.measures[0]!.alias !== "n" || s.dimensions.length > 0 || s.filters.some((f) => "op" in f && (f as { op: string }).op === "gt")) return { rows: [] };
      specs.push(s);
      const a = answers.shift();
      if (a instanceof Error) throw a;
      return { rows: a ? [a] : [] };
    },
  } as never;
  const result = { columns: [], rows: [{}], rowCount: 1, truncated: false, durationMs: 1 } as never;
  return { fact: (await runExtras(adapter, {} as never, (o.schema ?? SCHEMA) as never, w, result, { timeoutMs: 1000, maxRows: 10 }, o.options)).notCounted, specs };
}

describe("the rows that unasked filters leave out", () => {
  it("rows, total and the last day of the rows that stay, from two counts", async () => {
    const { fact, specs } = await run(widget([north, vat], [1]));
    expect(fact).toEqual({ rows: 948, total: 3044, until: "2026-08-31" });
    expect(specs.map((s) => s.filters)).toEqual([[north], [north, vat]]);
  });
  it("several are counted together; from too", async () => {
    const { fact, specs } = await run(widget([north, vat], [0, 1]), { answers: [ALL, { n: 1, lo: "2026-03-01", hi: "2026-03-01" }] });
    expect(fact).toEqual({ rows: 3043, total: 3044, from: "2026-03-01", until: "2026-03-01" });
    expect(specs[0]!.filters).toEqual([]);
  });
  it("nothing left out, no mark, a failure or no time: no fact", async () => {
    expect((await run(widget([vat], [0]), { answers: [ALL, ALL] })).fact).toBeUndefined();
    expect((await run(widget([vat])))).toEqual({ fact: undefined, specs: [] });
    expect((await run(widget([vat], [0]), { answers: [ALL, new Error("timeout")] })).fact).toBeUndefined();
    expect((await run(widget([vat], [0]), { options: { deadline: performance.now() - 1 } }))).toEqual({ fact: undefined, specs: [] });
  });
  it("no row stays: no dates", async () => {
    expect((await run(widget([vat], [0]), { answers: [ALL, { n: 0, lo: null, hi: null }] })).fact).toEqual({ rows: 3044, total: 3044 });
  });
  it("a cleaning filter is not among them, and applies to both counts", async () => {
    const sum = { measures: [{ agg: "sum", field: "amount", alias: "total" }] };
    expect((await run(widget([clean], [0], sum))).specs).toEqual([]);
    expect((await run(widget([clean, vat], [0, 1], sum))).specs.map((s) => s.filters)).toEqual([[clean], [clean, vat]]);
  });
  it("a filter that a dashboard filter replaced is not counted, one it added applies to both", async () => {
    const period = { field: "issued_on", op: "between", value: ["2026-01-01", "2026-12-31"] };
    const stored = widget([period, vat], [0, 1]);
    const range = { ...period, value: ["2026-02-01", "2026-02-28"] };
    const ran = { ...stored, query: { ...stored.query, filters: [stored.query.filters[1], range] } } as Widget;
    expect((await run(ran, { options: { stored } })).specs.map((s) => s.filters)).toEqual([[range], [vat, range]]);
    // the viewer picked the same value: it is theirs
    const same = { ...stored, query: { ...stored.query, filters: [...stored.query.filters, { ...vat }] } } as Widget;
    expect((await run(same, { options: { stored } })).specs[0]!.filters).toEqual([vat]);
  });
  it("the date column: the widget's, for a KPI another widget's, else the only one; never a hidden one", async () => {
    const dated = async (w: Widget, options: ExtrasOptions = {}, columns: object[] = []) =>
      (await run(w, { options, schema: { tables: [{ name: "sales", columns: [...SCHEMA.tables[0]!.columns, ...columns] }] } })).specs[0]!.measures.find((m) => m.alias === "lo")?.field;
    const paid = [col("paid_on", "timestamp")];
    const reads = widget([], undefined, { dimensions: [{ field: "paid_on", alias: "m", bucket: "month" }] });
    expect(await dated(widget([vat], [0]))).toBe("issued_on");
    expect(await dated(widget([vat], [0]), {}, paid)).toBeUndefined();
    expect(await dated(widget([vat], [0], { dimensions: reads.query.dimensions }), {}, paid)).toBe("paid_on");
    expect(await dated(widget([vat], [0]), { widgets: [reads] }, paid)).toBeUndefined();
    expect(await dated({ ...widget([vat], [0]), component: "KpiCard" } as Widget, { widgets: [reads] }, paid)).toBe("paid_on");
    expect(await dated(widget([vat], [0]), { hidden: ["sales.issued_on"] })).toBeUndefined();
  });
});
