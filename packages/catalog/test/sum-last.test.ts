import { describe, expect, it } from "vitest";
import { describeQuery, queryDetails, readableQueryDetails, validateDashboard, type QuerySpec, type Widget } from "../src/index.js";
import { SCHEMA, mutate } from "./helpers.js";

const SNAP = { agg: "sum_last", field: "amount", dateField: "created_at", alias: "mrr" };
const errs = (doc: unknown, schema?: typeof SCHEMA) => {
  const r = validateDashboard(doc, schema ? { schema } : {});
  return r.ok ? [] : r.errors;
};
const line = (...edits: [string, unknown][]) => mutate(["/widgets/1/query/measures/0", SNAP], ["/widgets/1/query/orderBy", []], ...edits);

describe("sum_last in the contract", () => {
  it("a valid snapshot measure", () => {
    expect(errs(line(), SCHEMA)).toEqual([]);
  });
  it("a missing dateField", () => {
    expect(errs(line(["/widgets/1/query/measures/0", { agg: "sum_last", field: "amount", alias: "mrr" }]))[0]).toMatchObject({ path: "/widgets/1/query/measures/0/dateField" });
  });
  it("a text dateField", () => {
    expect(errs(line(["/widgets/1/query/measures/0/dateField", "stage"]), SCHEMA)).toMatchObject([
      { code: "type_mismatch", path: "/widgets/1/query/measures/0/dateField", received: "text" },
    ]);
  });
  it("mixed with another measure", () => {
    const m = [SNAP, { agg: "sum", field: "amount", alias: "s" }];
    expect(errs(line(["/widgets/1/query/measures", m]))).toMatchObject([{ code: "invalid_query", path: "/widgets/1/query/measures/1/agg" }]);
  });
  it("another dateField", () => {
    const m = [SNAP, { ...SNAP, dateField: "other", alias: "b" }];
    expect(errs(line(["/widgets/1/query/measures", m]))).toMatchObject([{ code: "invalid_query", path: "/widgets/1/query/measures/1/agg" }]);
  });
  it("another table", () => {
    const m = [SNAP, { ...SNAP, table: "accounts", alias: "b" }];
    expect(errs(line(["/widgets/1/query/measures", m]))).toMatchObject([{ code: "invalid_query", path: "/widgets/1/query/measures/1/agg" }]);
  });
  it("an hour bucket", () => {
    expect(errs(line(["/widgets/1/query/dimensions/0/bucket", "hour"]))).toMatchObject([{ code: "invalid_query", path: "/widgets/1/query/dimensions/0/bucket" }]);
  });
  it("old widgets validate", () => {
    expect(errs(mutate(), SCHEMA)).toEqual([]);
  });
});

const q = (m: QuerySpec["measures"], bucket?: "month"): QuerySpec => ({
  source: "m", table: "metrics", measures: m, dimensions: bucket ? [{ field: "date", bucket, alias: "month" }] : [], filters: [], orderBy: [], limit: 100,
});
const snap: QuerySpec["measures"] = [{ agg: "sum_last", field: "mrr_usd", dateField: "date", alias: "mrr" }];

describe("sum_last in query details", () => {
  it("by month", () => {
    expect(queryDetails(q(snap, "month")).aggregation).toBe("sum of mrr_usd per day, last day of each month as mrr");
    expect(describeQuery(q(snap, "month"))).toContain("sum of mrr_usd per day, last day of each month as mrr");
    const w = { component: "KpiCard", props: {}, query: q(snap, "month") } as unknown as Widget;
    expect(readableQueryDetails(w).aggregation).toBe("Sum per day, last day of each month");
  });
  it("no bucket", () => {
    const w = { component: "KpiCard", props: {}, query: q(snap) } as unknown as Widget;
    expect(readableQueryDetails(w).aggregation).toBe("Sum per day, last day of the period");
  });
  it("a flow stays", () => {
    const w = { component: "KpiCard", props: {}, query: q([{ agg: "sum", field: "signups", alias: "s" }], "month") } as unknown as Widget;
    expect(readableQueryDetails(w).aggregation).toBe("Sum of Signups");
  });
});
