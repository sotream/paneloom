import { describe, expect, it } from "vitest";
import { describeQuery, emptyTitle, periodFilterIndexes, periodOf, queryDetails, type QuerySpec } from "../src/index.js";

const q = (over: Record<string, unknown>): QuerySpec =>
  ({ source: "crm", table: "orders", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10, ...over }) as QuerySpec;

describe("describeQuery with joins", () => {
  it("a joined grouping: the base field stays bare, the joined one is qualified", () => {
    const query = q({
      joins: [{ table: "customers" }],
      measures: [{ agg: "sum", field: "amount", alias: "revenue" }],
      dimensions: [{ field: "region", table: "customers", alias: "region" }],
    });
    expect(describeQuery(query)).toEqual(["from orders of crm", "joined: customers", "sum of amount as revenue", "by customers.region as region", "nothing is filtered", "first 10 rows"]);
    expect(queryDetails(query)).toMatchObject({ joins: "joined: customers", grouping: "by customers.region as region", aggregation: "sum of amount as revenue" });
  });
  it("a renamed join names the table once and never a relation", () => {
    const query = q({
      joins: [{ table: "addresses", as: "billing", via: "orders_billing_fk" }, { table: "customers", as: "customers" }],
      dimensions: [{ field: "city", table: "billing", alias: "city" }],
    });
    const lines = describeQuery(query);
    expect(lines).toContain("joined: addresses (as billing), customers");
    expect(lines).toContain("by billing.city as city");
    expect(lines.join("\n")).not.toContain("orders_billing_fk");
  });
  it("a table that is the base table's own name is the base", () => {
    expect(describeQuery(q({ dimensions: [{ field: "status", table: "orders", alias: "s" }] }))).toContain("by status as s");
  });
  it.each([
    [{ field: "region", table: "customers", op: "eq", value: "EU" }, "customers.region is EU"],
    [{ field: "region", table: "customers", op: "is_null" }, "customers.region is empty or has no match"],
    [{ field: "region", table: "customers", op: "is_not_null" }, "customers.region is not empty"],
    [{ field: "region", op: "is_null" }, "region is empty"],
    [{ field: "n", table: "customers", op: "between", value: [1, 2] }, "customers.n between 1 and 2"],
    [{ field: "n", table: "customers", op: "in", value: [1, 2] }, "customers.n is one of 1, 2"],
  ])("a condition %j reads %s", (cond, line) => {
    expect(queryDetails(q({ joins: [{ table: "customers" }], filters: [cond] })).filters).toEqual([line]);
  });
  it("a count of a joined field is qualified", () => {
    expect(queryDetails(q({ joins: [{ table: "customers" }], measures: [{ agg: "count_distinct", field: "id", table: "customers", alias: "n" }] })).aggregation).toBe("number of distinct of customers.id as n");
  });
  it("no join: details carry joins null and no line is added", () => {
    const query = q({ measures: [{ agg: "count", alias: "n" }] });
    expect(describeQuery(query)).toEqual(["from orders of crm", "count of rows as n", "nothing is filtered", "first 10 rows"]);
    expect(queryDetails(query).joins).toBeNull();
    expect(queryDetails({ ...query, joins: [] }).joins).toBeNull();
  });

  describe("the period is keyed by (table, field)", () => {
    const between = (table?: string) => ({ field: "created_at", ...(table ? { table } : {}), op: "between", value: ["2026-01-01", "2026-02-01"] });
    const bucket = (table?: string) => ({ field: "created_at", ...(table ? { table } : {}), alias: "m", bucket: "month" });
    const joins = [{ table: "customers" }];
    it("a bucket on the base and a between on a joined field are not one period (non-date bounds)", () => {
      const query = q({ joins, dimensions: [bucket()], filters: [{ field: "created_at", table: "customers", op: "between", value: [1, 9] }] });
      expect(queryDetails(query).period).toBeNull();
      expect(periodFilterIndexes(query)).toEqual([]);
    });
    it("same table is one period; the joined name shows in the line and in periodOf", () => {
      const query = q({ joins, dimensions: [bucket("customers")], filters: [{ field: "created_at", table: "customers", op: "between", value: [1, 9] }] });
      expect(queryDetails(query).period).toBe("period: customers.created_at from 1 to 9");
      expect(periodOf(query)).toEqual({ field: "created_at", table: "customers", from: "1", to: "9" });
    });
    it("a base period is unchanged: periodOf has no table key", () => {
      const query = q({ joins, dimensions: [bucket()], filters: [between()] });
      expect(periodOf(query)).toEqual({ field: "created_at", from: "2026-01-01", to: "2026-02-01" });
      expect(emptyTitle(query)).toBe("No orders from 1 Jan to 1 Feb 2026");
    });
    it("the empty title leaves out only the period filter", () => {
      const query = q({ joins, filters: [between(), { field: "region", table: "customers", op: "eq", value: "EU" }] });
      expect(emptyTitle(query)).toBe("No orders from 1 Jan to 1 Feb 2026 where region (customers) is EU");
    });
  });
  it("does not change its input", () => {
    const query = q({ joins: [{ table: "customers", as: "c" }], dimensions: [{ field: "region", table: "c", alias: "r" }] });
    const copy = structuredClone(query);
    describeQuery(query);
    queryDetails(query);
    expect(query).toEqual(copy);
  });
});
