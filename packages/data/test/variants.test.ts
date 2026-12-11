import { describe, expect, it } from "vitest";
import { groupVariants, variantKey } from "../src/index.js";
import { variantsOfRead } from "../src/variants.js";
import { resolveOptions } from "../src/introspect-shared.js";

const r = (value: string, rows: number) => ({ value, rows });

describe("variantKey", () => {
  it("folds case, white space (NBSP, double, edge) and Unicode form", () => {
    expect(variantKey("  New  York ")).toBe("new york");
    expect(variantKey("New  York")).toBe(variantKey("New York"));
    expect(variantKey("ﬁnance")).toBe("finance");
    expect(variantKey("KYIV")).toBe(variantKey("Kyiv "));
  });
  it("keeps different letters apart and gives an empty key for blanks", () => {
    expect(variantKey("Kiev")).not.toBe(variantKey("Київ"));
    for (const v of ["", " ", " ", "\u0085﻿"]) expect(variantKey(v)).toBe("");
  });
});

describe("groupVariants", () => {
  it("the dirty cities: one group, Kiev and Київ in none", () => {
    const g = groupVariants([r("Kyiv", 5), r("kyiv", 3), r("KYIV", 2), r("Kyiv ", 1), r("Kiev", 4), r("Київ", 6), r("Lviv", 2)]);
    expect(g).toEqual({ rows: 23, groups: [{ name: "Kyiv", rows: 11, values: [r("Kyiv", 5), r("kyiv", 3), r("KYIV", 2), r("Kyiv ", 1)] }] });
  });
  it("a tie names the first in byte order", () => {
    expect(groupVariants([r("lviv", 3), r("Lviv", 3)])!.groups[0]!.name).toBe("Lviv");
  });
  it("NBSP and double space are one group, kept as stored", () => {
    const g = groupVariants([r("New York", 3), r("New  York", 2), r("New York", 1)])!;
    expect(g.groups).toHaveLength(1);
    expect(g.groups[0]!.values.map((v) => v.value)).toEqual(["New York", "New  York", "New York"]);
  });
  it("blank values are in no group, and no group gives undefined", () => {
    expect(groupVariants([r("", 1), r(" ", 1), r(" ", 1)])).toBeUndefined();
    expect(groupVariants([r("a", 1), r("b", 1)])).toBeUndefined();
  });
  it("caps: 51 groups give 50 and more; 21 values give 20 and more with the full rows", () => {
    const many = Array.from({ length: 51 }, (_, i) => [r(`v${i}`, 2), r(`V${i}`, 1)]).flat();
    const g = groupVariants(many)!;
    expect(g.groups).toHaveLength(50);
    expect(g.more).toBe(true);
    const wide = groupVariants(Array.from({ length: 21 }, (_, i) => r(" ".repeat(i + 1) + "x", 1)))!;
    expect(wide.groups[0]).toMatchObject({ rows: 21, more: true });
    expect(wide.groups[0]!.values).toHaveLength(20);
    expect(wide.more).toBeUndefined();
  });
  it("partial when more than 100 000 rows were read; groups are largest first", () => {
    const g = groupVariants([r("a", 60000), r("A", 40001), r("b", 5), r("B", 6)])!;
    expect(g.partial).toBe(true);
    expect(g.groups.map((x) => x.name)).toEqual(["a", "B"]);
    expect(groupVariants([r("a", 100000), r("A", 0)])).not.toHaveProperty("partial");
  });
});

describe("the suggested name and rows read", () => {
  it("a tie prefers a clean spelling, more rows wins over it", () => {
    const g = groupVariants([r("New  York", 3), r("New York", 3), r("Lviv ", 2), r("Lviv", 2)])!;
    expect(g.groups.map((x) => x.name).sort()).toEqual(["Lviv", "New York"]);
    expect(groupVariants([r("New  York", 4), r("New York", 3)])!.groups[0]!.name).toBe("New  York");
  });
  it("rows is the sum of the rows read", () => {
    expect(groupVariants([r("a", 30), r("A", 5), r("b", 5)])!.rows).toBe(40);
  });
});

describe("variantsOfRead", () => {
  it("a column over 1 000 distinct values or with a value of 101 characters gets nothing", () => {
    const dup = [r("a", 1), r("A", 1)];
    expect(variantsOfRead(dup)).toBeDefined();
    expect(variantsOfRead([...dup, ...Array.from({ length: 999 }, (_, i) => r(`x${i}`, 1))])).toBeUndefined(); // 1 001
    expect(variantsOfRead([...dup, r("y".repeat(101), 1)])).toBeUndefined();
    expect(variantsOfRead([...dup, r("y".repeat(100), 1)])).toBeDefined();
  });
});

describe("resolveOptions variants", () => {
  it("defaults to false; another type is invalid_config", () => {
    expect(resolveOptions(undefined).variants).toBe(false);
    expect(resolveOptions({ variants: true }).variants).toBe(true);
    for (const bad of ["yes", 1]) expect(() => resolveOptions({ variants: bad })).toThrow(/not valid/);
  });
});
