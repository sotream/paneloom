import { describe, expect, it } from "vitest";
import { choiceRows, queryDetails, readableQueryDetails, validateWidget, type Widget } from "../src/index.js";
import { EXAMPLE, SCHEMA, clone } from "./helpers.js";

/*
 * Black-box tests of snapshot-measures (dashboard-validation "The sum_last measure", query-details "Query details name the two steps", and the
 * Choices line of model-prompt), written by the tester from the spec only. The widget is the line chart of the crm fixture with the measure changed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const BASE = EXAMPLE.widgets.find((w) => w.id === "leads-per-month") as Any;
const SNAP = { agg: "sum_last", field: "amount", dateField: "created_at", alias: "mrr" };
const widget = (measures: unknown[], dims?: unknown[], component = "LineChart"): Widget => {
  const w = clone(BASE);
  w.component = component;
  w.query.measures = measures;
  if (dims) w.query.dimensions = dims;
  return w as Widget;
};
const MONTH = { field: "created_at", bucket: "month", alias: "month" };
const issues = (w: Widget, withSchema = true): Any[] => {
  const r = validateWidget(w, withSchema ? { schema: SCHEMA } : {}) as Any;
  return r.ok ? [] : r.errors;
};
const at = (e: Any) => String(e.path);

describe("validation of sum_last", () => {
  it("a valid snapshot measure on a line chart by month", () => {
    expect(issues(widget([SNAP], [MONTH]))).toEqual([]);
    expect(issues(widget([SNAP], [MONTH]), false)).toEqual([]);
  });
  it("it validates on a KPI, with a time dimension and with none", () => {
    const kpi = widget([SNAP], [MONTH], "KpiCard") as Any;
    kpi.props = { title: "MRR", polarity: "higher_is_better" };
    expect(issues(kpi)).toEqual([]);
    expect(issues({ ...kpi, query: { ...kpi.query, dimensions: [], orderBy: [], limit: 1 } })).toEqual([]);
  });
  it("no dateField: fails at /measures/0/dateField", () => {
    const e = issues(widget([{ agg: "sum_last", field: "amount", alias: "mrr" }], [MONTH]), false);
    expect(e.length).toBeGreaterThan(0);
    expect(e.map(at).some((p) => p.endsWith("/measures/0/dateField"))).toBe(true);
  });
  it("a text dateField: type_mismatch", () => {
    const e = issues(widget([{ ...SNAP, dateField: "stage" }], [MONTH]));
    expect(e.some((x) => x.code === "type_mismatch" && at(x).endsWith("/measures/0/dateField"))).toBe(true);
  });
  it("a text field is no number: type_mismatch at /measures/0/field", () => {
    const e = issues(widget([{ ...SNAP, field: "stage" }], [MONTH]));
    expect(e.some((x) => x.code === "type_mismatch" && at(x).endsWith("/measures/0/field"))).toBe(true);
  });
  it("an unknown dateField is unknown_column", () => {
    const e = issues(widget([{ ...SNAP, dateField: "nope" }], [MONTH]));
    expect(e.some((x) => x.code === "unknown_column" && at(x).endsWith("/measures/0/dateField"))).toBe(true);
  });
  it("mixed with a sum: invalid_query at /measures/1/agg", () => {
    const e = issues(widget([SNAP, { agg: "sum", field: "amount", alias: "s" }], [MONTH]));
    expect(e.some((x) => x.code === "invalid_query" && at(x).endsWith("/measures/1/agg"))).toBe(true);
  });
  it("two snapshot measures with another dateField: invalid_query at the second", () => {
    const e = issues(widget([SNAP, { ...SNAP, alias: "b", dateField: "other" }], [MONTH]), false);
    expect(e.some((x) => x.code === "invalid_query" && at(x).endsWith("/measures/1/agg"))).toBe(true);
  });
  it("two snapshot measures with the same dateField are fine", () => {
    expect(issues(widget([SNAP, { ...SNAP, alias: "b" }], [MONTH]))).toEqual([]);
  });
  it("an hour bucket is invalid_query", () => {
    const e = issues(widget([SNAP], [{ ...MONTH, bucket: "hour" }]));
    expect(e.some((x) => x.code === "invalid_query")).toBe(true);
  });
  it("other buckets are fine: day, week, month, quarter, year", () => {
    for (const bucket of ["day", "week", "month", "quarter", "year"]) expect(issues(widget([SNAP], [{ ...MONTH, bucket }])), bucket).toEqual([]);
  });
  it("old widgets: sum, avg, count stay valid and mean what they meant", () => {
    for (const m of [{ agg: "sum", field: "amount", alias: "s" }, { agg: "avg", field: "amount", alias: "a" }, { agg: "count", alias: "n" }])
      expect(issues(widget([m], [MONTH])), m.agg).toEqual([]);
    expect(issues(BASE as Widget)).toEqual([]);
  });
});

describe("Query details of sum_last", () => {
  const w = (dims: unknown[]) => widget([{ agg: "sum_last", field: "amount", dateField: "created_at", alias: "mrr" }], dims);
  it("by month: Sum per day, last day of each month", () => {
    expect(readableQueryDetails(w([MONTH])).aggregation).toBe("Sum per day, last day of each month");
  });
  it("by other buckets the bucket's word", () => {
    for (const b of ["week", "quarter", "year", "day"]) expect(readableQueryDetails(w([{ ...MONTH, bucket: b }])).aggregation, b).toBe(`Sum per day, last day of each ${b}`);
  });
  it("no time dimension: last day of the period", () => {
    expect(readableQueryDetails(w([])).aggregation).toBe("Sum per day, last day of the period");
  });
  it("the plain text form: sum of <field> per day, last day of each <bucket> as <alias>", () => {
    expect(queryDetails((w([MONTH]) as Any).query).aggregation).toBe("sum of amount per day, last day of each month as mrr");
    expect(queryDetails((w([]) as Any).query).aggregation).toContain("last day of the period");
  });
  it("a flow keeps Sum of <label>", () => {
    const f = widget([{ agg: "sum", field: "amount", alias: "s" }], [MONTH]);
    expect(readableQueryDetails(f).aggregation).toMatch(/^Sum of /);
    expect(readableQueryDetails(f).aggregation).not.toContain("per day");
  });
});

describe("the Choices line", () => {
  const LINE = "MRR is the value on the last day of each month, summed over regions, plans and channels.";
  it("the assumption is its own row of the Choices, from the model, with the source badge ai, and can be changed (no pin)", () => {
    const w = { ...widget([SNAP], [MONTH]), assumptions: [LINE, "The period is every month in the data."] } as Any;
    const rows = choiceRows(w);
    const row = rows.find((r) => r.text === LINE)!;
    expect(row).toMatchObject({ kind: "assumption", who: "ai", index: 0 });
    expect(rows.filter((r) => r.text === LINE)).toHaveLength(1);
    expect(rows.find((r) => r.text.startsWith("The period"))!.index).toBe(1);
  });
});
