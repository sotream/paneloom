import { describe, expect, it } from "vitest";
import { formatCompact as c } from "../src/charts/format.js";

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
});
