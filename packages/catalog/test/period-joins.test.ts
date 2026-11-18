import { describe, expect, it } from "vitest";
import { periodFilterIndex, periodOf, queryDetails, type QuerySpec } from "../src/index.js";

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

describe("periodFilterIndex with baseOnly", () => {
  it("never returns a condition that names a joined table, and still finds the base one", () => {
    const q = Q({ joins: [{ table: "customers" }], dimensions: [{ field: "born", table: "customers", bucket: "month", alias: "m" }], filters: [between("born", "customers"), between("placed_at")] });
    expect(periodFilterIndex(q)).toBe(0);
    expect(periodFilterIndex(q, true)).toBe(1);
    expect(periodFilterIndex(Q({ joins: [{ table: "customers" }], filters: [between("born", "customers")] }), true)).toBe(-1);
  });
});
