import { describe, expect, it } from "vitest";
import { formatCompact as c, labelDecimals } from "../src/charts/format.js";

describe("formatCompact", () => {
  it("report numbers in UAH", () => {
    expect([147320, 90240, 11510, 1634].map((v) => c(v, "currency", { unit: "UAH" }))).toEqual(["UAH 147K", "UAH 90.2K", "UAH 11.5K", "UAH 1,634"]);
    expect(c(1634, "currency", { currency: "UAH" })).toBe("UAH\u00a01,634"); // the space Intl writes
  });
  it("axis ticks have no currency", () => {
    expect([0, 25000, 50000, 75000, 100000].map((v) => c(v, "currency", { currency: "UAH", axis: true }))).toEqual(["0", "25K", "50K", "75K", "100K"]);
  });
  it("millions and billions", () => {
    expect([1000000, 1534000, 147000000, 999600, 2500000000, 1.23e12].map((v) => c(v))).toEqual(["1M", "1.53M", "147M", "1M", "2.5B", "1,230B"]);
  });
  it("below 10,000 and roll-ups", () => {
    expect([9999, 1000, 999.4, 12.5, 0.125, 0, 9999.6, 0.000123].map((v) => c(v))).toEqual(["9,999", "1,000", "999", "12.5", "0.125", "0", "10K", "0.000123"]);
  });
  it("ties round half away from zero on the unscaled value", () => {
    expect([12350, -12350, 10450, 1005000, 1005000000].map((v) => c(v))).toEqual(["12.4K", "-12.4K", "10.5K", "1.01M", "1.01B"]);
  });
  it("ISK has a non-breaking space; the text is the Intl one", () => {
    expect(c(890, "currency", { currency: "ISK" }).replace(/\u00a0/g, " ")).toBe("ISK 890");
  });
  it("negatives", () => {
    expect([c(-25000), c(-1634), c(-147320, "currency", { currency: "USD" }), c(-147320, "currency", { unit: "UAH" })]).toEqual(["-25K", "-1,634", "-$147K", "UAH -147K"]);
  });
  it("currency, no currency, blanks, percent", () => {
    expect(c(147320, "currency", { currency: "USD" })).toBe("$147K");
    expect(c(1344500, "currency", { currency: "EUR" })).toBe("€1.34M");
    expect(c(890.4, "currency", { currency: "EUR" })).toBe("€890");
    expect(c(5, "currency", { currency: "ZZZZ" })).toBe("5");
    expect(c(5, "currency")).toBe("5");
    expect([c(null), c(undefined), c(Number.NaN), c("")]).toEqual(["–", "–", "–", "–"]);
    expect(c(0.25, "percent")).toBe("25%");
  });
  it("bar labels share one number of decimals (labelDecimals)", () => {
    expect(labelDecimals([424, 413, 331, 225, 105, 29.9])).toBe(0);
    expect([424, 413, 331, 225, 105, 29.9].map((v) => c(v, "number", { decimals: 0 }))).toEqual(["424", "413", "331", "225", "105", "30"]);
    expect(labelDecimals([30, 29.9])).toBe(1);
    expect([30, 29.9].map((v) => c(v, "number", { decimals: 1 }))).toEqual(["30.0", "29.9"]);
    expect(labelDecimals([12, 0.4])).toBe(1);
    expect(labelDecimals([29.9, 29.9])).toBe(0);
    expect(labelDecimals([29.900000001, 29.9])).toBe(0); // float noise adds no decimals
    expect(labelDecimals([0.004, 0.001])).toBe(3);
    expect(labelDecimals([1344500, 890.4])).toBe(0); // K, M, B labels are not counted
    expect(labelDecimals([null, 12, "x", 0.4])).toBe(1); // missing values skipped
    expect(labelDecimals([1344500, 30, 29.9])).toBe(1); // a chart with K labels: the K label keeps its digits
    expect([1344500, 30, 29.9].map((v) => c(v, "currency", { currency: "EUR", decimals: 1 }))).toEqual(["€1.34M", "€30.0", "€29.9"]);
    expect([30, 29.9].map((v) => c(v, "currency", { unit: "UAH", decimals: 1 }))).toEqual(["UAH 30.0", "UAH 29.9"]);
  });
  it("decimals pad and round half away from zero; a value that rounds to 1,000 keeps 1,000", () => {
    expect([c(-0.04, "number", { decimals: 1 }), c(2.25, "number", { decimals: 1 }), c(999.6, "number", { decimals: 0 }), c(1634, "number", { decimals: 1 })]).toEqual(["0.0", "2.3", "1,000", "1,634"]);
    expect(c(-12.34, "currency", { currency: "USD", decimals: 1 })).toBe("-$12.3");
    expect(c(0.125, "percent", { decimals: 1 })).toBe("12.5%");
    expect(c(0.2975, "percent", { decimals: 0 })).toBe("30%");
    expect(c(25, "percent", { decimals: 1 })).toBe("2,500%");
  });
});
