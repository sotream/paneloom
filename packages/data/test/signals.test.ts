import { describe, expect, it } from "vitest";
import { resolveOptions, applySignals, signalBudget, type ColumnRead } from "../src/introspect-shared.js";
import type { SchemaTable } from "../src/types.js";

const table = (): SchemaTable => ({
  name: "t", kind: "table",
  columns: ["a", "b"].map((name) => ({ name, type: "number" as const, nativeType: "int", nullable: false })),
});
const run = (n: number, a: ColumnRead) => {
  const t = table();
  applySignals(t, n, new Map([["a", a]]));
  return t;
};

describe("applySignals", () => {
  it("rows are exact up to 100 000 and capped with rowsMore above", () => {
    expect(run(100000, {})).toMatchObject({ rows: 100000 });
    expect(run(100000, {}).rowsMore).toBeUndefined();
    expect(run(100001, {})).toMatchObject({ rows: 100000, rowsMore: true });
  });
  it("uniqueness is never reported on a cut of a bigger table", () => {
    expect(run(100001, { nn: 100001, d: 100001 }).columns[0]).not.toHaveProperty("unique");
    expect(run(100000, { nn: 100000, d: 100000 }).columns[0]).toMatchObject({ unique: true });
  });
  it("the 90 % edge: at 90 % duplicates is set, just under it nothing", () => {
    expect(run(10, { nn: 10, d: 9 }).columns[0]).toMatchObject({ duplicates: 1 });
    expect(run(100, { nn: 100, d: 90 }).columns[0]).toMatchObject({ duplicates: 10 });
    expect(run(100, { nn: 100, d: 89 }).columns[0]).not.toHaveProperty("duplicates");
    expect(run(1000, { nn: 1000, d: 900 }).columns[0]).toMatchObject({ duplicates: 100 });
    expect(run(1000, { nn: 1000, d: 899 }).columns[0]).not.toHaveProperty("duplicates");
  });
  it("rounding: 3 of 7 and 6 of 7 are integer counts, 6/7 is under 90 %", () => {
    expect(run(7, { nn: 7, d: 6 }).columns[0]).not.toHaveProperty("duplicates");
    expect(run(11, { nn: 11, d: 10 }).columns[0]).toMatchObject({ duplicates: 1 });
  });
  it("an empty column is not unique", () => {
    expect(run(5, { nn: 0, d: 0 }).columns[0]).not.toHaveProperty("unique");
  });
  it("a flag that is not found is never set to false", () => {
    const c = run(5, { negative: false, zero: false }).columns[0]!;
    expect(c).not.toHaveProperty("hasNegative");
    expect(c).not.toHaveProperty("hasZero");
    expect(run(5, { negative: true, zero: true }).columns[0]).toMatchObject({ hasNegative: true, hasZero: true });
    expect(run(5, {}).columns[1]).not.toHaveProperty("hasNegative");
  });
});

describe("resolveOptions signals", () => {
  it("defaults to false, accepts a boolean, refuses anything else", () => {
    expect(resolveOptions(undefined).signals).toBe(false);
    expect(resolveOptions({}).signals).toBe(false);
    expect(resolveOptions({ signals: true }).signals).toBe(true);
    for (const bad of ["yes", 1]) expect(() => resolveOptions({ signals: bad })).toThrow(/not valid/);
  });
});

describe("signalBudget", () => {
  it("is the table limit, cut to what is left of the 8 s, and stops at 0", () => {
    expect(signalBudget(0, 0)).toBe(2000);
    expect(signalBudget(0, 6000)).toBe(2000);
    expect(signalBudget(0, 7900)).toBe(100);
    expect(signalBudget(0, 8000)).toBeLessThanOrEqual(0);
  });
});
