import { describe, expect, it } from "vitest";
import { noCategory } from "../src/messages.js";
import { categoryText, formatBucket, formatValue, isBlank } from "../src/charts/format.js";
import { linePaths, niceTicks, scale } from "../src/charts/math.js";

describe("scale", () => {
  it("maps the domain to the range", () => {
    const s = scale([0, 10], [100, 0]);
    expect([s(0), s(5), s(10)]).toEqual([100, 50, 0]);
  });
  it("flat domain gives the middle", () => expect(scale([3, 3], [0, 10])(3)).toBe(5));
});

describe("niceTicks", () => {
  it("covers the range with round steps", () => expect(niceTicks(0, 30)).toEqual([0, 10, 20, 30]));
  it("never exceeds the count", () => {
    for (const [a, b] of [[0, 7], [0, 1234], [3, 97], [-5, 5], [0, 0.3]] as const) {
      const t = niceTicks(a, b, 5);
      expect(t.length).toBeLessThanOrEqual(5);
      expect(t[0]).toBeLessThanOrEqual(a);
      expect(t[t.length - 1]).toBeGreaterThanOrEqual(b);
    }
  });
  it("flat input", () => {
    expect(niceTicks(0, 0)).toEqual([0, 1]);
    expect(niceTicks(4, 4).length).toBeGreaterThan(1);
  });
  it("avoids float noise", () => expect(niceTicks(0, 0.3, 4)).toEqual([0, 0.1, 0.2, 0.3]));
});

describe("linePaths", () => {
  it("one polyline per series, y up", () => {
    const [p] = linePaths([[0, 10]], { w: 100, h: 50 }, [0, 10]);
    expect(p?.points).toBe("0,50 100,0");
    expect(p?.area).toBe("0,50 0,50 100,0 100,50");
  });
  it("skips missing values and handles one point", () => {
    expect(linePaths([[null, 5, null]], { w: 100, h: 10 }, [0, 10])[0]?.points).toBe("50,5");
    expect(linePaths([[4]], { w: 100, h: 10 }, [0, 10])[0]?.points).toBe("50,6");
  });
});

describe("format", () => {
  it("formats", () => {
    expect(formatValue(0.425, "percent")).toBe("42.5%");
    expect(formatValue(1234.56, "number", { decimals: 1 })).toBe("1,234.6");
    expect(formatValue(1200, "currency", { unit: "EUR" })).toBe("EUR 1,200");
    expect(formatValue(5, "number", { unit: "pts" })).toBe("5 pts");
    expect(formatValue(null)).toBe("–");
  });
  it("buckets", () => {
    expect(formatBucket("2026-03-01T00:00:00.000Z", "month")).toBe("2026-03-01");
    expect(formatBucket("2026-03-01T07:00:00.000Z", "hour")).toBe("2026-03-01 07:00");
  });
});

describe("categoryText", () => {
  it("no value is (No <label>): null, undefined, an empty string, whitespace; (No value) with no label", () => {
    for (const v of [null, undefined, "", "   ", "\t"]) {
      expect(isBlank(v)).toBe(true);
      expect(categoryText(v)).toBe("(No value)");
      expect(categoryText(v, "month")).toBe("(No value)");
      expect(categoryText(v, undefined, "owner")).toBe("(No owner)");
    }
  });
  it("a value is formatted as before: text, a number, a bucketed date; zero and false are values", () => {
    expect(categoryText("won")).toBe("won");
    expect(categoryText(1234)).toBe("1,234");
    expect(categoryText(0)).toBe("0");
    expect(categoryText(false)).toBe("false");
    expect(categoryText("2026-03-01T00:00:00.000Z", "month")).toBe("2026-03-01");
    expect(categoryText("(No owner)")).toBe("(No owner)");
  });
});

describe("noCategory", () => {
  it("lower-cases one capitalised word, keeps other writings, turns underscores into spaces, and falls back to (No value)", () => {
    expect(noCategory("Owner")).toBe("(No owner)");
    expect(noCategory("owner")).toBe("(No owner)");
    expect(noCategory("lead_source")).toBe("(No lead source)");
    expect(noCategory("Lead source")).toBe("(No lead source)");
    expect(noCategory("SKU")).toBe("(No SKU)");
    expect(noCategory("Sales Rep")).toBe("(No Sales Rep)");
    expect(noCategory("")).toBe("(No value)");
    expect(noCategory(undefined)).toBe("(No value)");
    expect(noCategory("  ")).toBe("(No value)");
  });
});
