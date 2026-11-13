import { describe, expect, it } from "vitest";
import { noCategory } from "../src/messages.js";
import { categoryText, formatBucket, formatValue, isBlank } from "../src/charts/format.js";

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
