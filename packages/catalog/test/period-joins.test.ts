import { describe, expect, it } from "vitest";
import { emptyTitle, periodFilterIndexes, periodOf, queryDetails, readableQueryDetails, type QuerySpec } from "../src/index.js";

const Q = (o: object) => ({ source: "x", table: "orders", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 10, ...o }) as unknown as QuerySpec;
const between = (field: string, table?: string) => ({ field, ...(table && { table }), op: "between" as const, value: ["2026-01-01", "2026-02-01"] });

describe("the period of a query with joins", () => {
  it("a between on the field that is bucketed is the period, base or joined", () => {
    const base = Q({ dimensions: [{ field: "placed_at", bucket: "month", alias: "m" }], filters: [between("placed_at")] });
    expect(periodOf(base)).toMatchObject({ field: "placed_at" });
    const joined = Q({ joins: [{ table: "customers" }], dimensions: [{ field: "born", table: "customers", bucket: "month", alias: "m" }], filters: [between("born", "customers")] });
    expect(periodOf(joined)).toMatchObject({ field: "born", table: "customers" });
  });
  it("a date-bounds between on the base table is the period without a bucket; on a joined table it is not", () => {
    expect(periodOf(Q({ joins: [{ table: "customers" }], filters: [between("placed_at")] }))).toMatchObject({ field: "placed_at" });
    const onJoined = Q({ joins: [{ table: "customers" }], filters: [between("born", "customers")] });
    expect(periodOf(onJoined)).toBeNull();
    expect((queryDetails(onJoined) as { period: unknown }).period).toBeNull();
  });
  it("a between on the base's own name counts as the base", () => {
    expect(periodOf(Q({ joins: [{ table: "customers" }], filters: [between("placed_at", "orders")] }))).not.toBeNull();
  });
  it("a joined between is not the period when only the base field is bucketed, and stays a filter line", () => {
    const q = Q({ joins: [{ table: "customers" }], dimensions: [{ field: "born", bucket: "month", alias: "m" }], filters: [between("born", "customers")] });
    expect(periodOf(q)).toBeNull();
    expect(JSON.stringify((queryDetails(q) as { filters: unknown }).filters)).toContain("customers.born");
  });
});

describe("periodFilterIndexes with baseOnly", () => {
  it("never returns a condition that names a joined table, and still finds the base one", () => {
    const q = Q({ joins: [{ table: "customers" }], dimensions: [{ field: "born", table: "customers", bucket: "month", alias: "m" }], filters: [between("born", "customers"), between("placed_at")] });
    expect(periodFilterIndexes(q)).toEqual([0]);
    expect(periodFilterIndexes(q, true)).toEqual([1]);
    expect(periodFilterIndexes(Q({ joins: [{ table: "customers" }], filters: [between("born", "customers")] }), true)).toEqual([]);
  });
});

describe("a period written as bounds", () => {
  const at = (op: string, value: string, field = "placed_at") => ({ field, op, value });
  const read = (filters: object[]) => periodOf(Q({ filters }));

  it("two bounds are one period; `lt` and `gt` leave their day out", () => {
    const filters = [at("gte", "2026-02-01"), at("lt", "2026-03-01")];
    expect(periodFilterIndexes(Q({ filters }))).toEqual([0, 1]);
    expect(read(filters)).toEqual({ field: "placed_at", from: "2026-02-01", to: "2026-02-28" });
    expect(read([at("gt", "2026-01-31"), at("lte", "2026-02-28")])).toEqual({ field: "placed_at", from: "2026-02-01", to: "2026-02-28" });
  });

  it("an exclusive end at a midnight ends the day before, later in a day it does not", () => {
    expect(read([at("gte", "2026-02-01"), at("lt", "2026-03-01T00:00:00Z")])?.to).toBe("2026-02-28");
    expect(read([at("gte", "2026-02-01"), at("lt", "2026-03-01T14:30:00Z")])?.to).toBe("2026-03-01T14:30:00Z");
  });

  it("is read in the details and the empty title, not as filters", () => {
    const query = Q({ filters: [at("gte", "2026-02-01"), at("lt", "2026-03-01")] });
    expect(readableQueryDetails({ component: "DataTable", props: {}, query } as never)).toMatchObject({ period: "1 – 28 Feb 2026", dateColumn: "Placed at", filters: [] });
    expect(emptyTitle(query)).toBe("No orders from 1 to 28 Feb 2026");
    // the keyed lines keep the conditions as stored
    expect(queryDetails(query)).toMatchObject({ period: null, filters: ["placed_at is at least 2026-02-01", "placed_at is less than 2026-03-01"] });
  });

  it("a lone bound is not a period, nor are two of one side: they stay filters", () => {
    for (const filters of [[at("gte", "2026-02-01")], [at("lt", "2026-03-01")], [at("gte", "2026-02-01"), at("gt", "2026-01-01")]]) {
      const query = Q({ filters });
      expect(periodFilterIndexes(query)).toEqual([]);
      expect(periodOf(query)).toBeNull();
      expect(readableQueryDetails({ component: "DataTable", props: {}, query } as never).filters).toHaveLength(filters.length);
    }
  });

  it("a number bound is no period, and another column's bound is not part of it", () => {
    expect(read([{ field: "total", op: "gte", value: 0 }])).toBeNull();
    expect(periodFilterIndexes(Q({ filters: [at("lt", "2027-01-01", "due_at"), between("placed_at")] }))).toEqual([1]);
  });
});
