import { describe, expect, it } from "vitest";
import { formatReading, readingNumber } from "../src/index.js";

const card = { component: "KpiCard", query: { dimensions: [{ alias: "day", bucket: "day" }], measures: [{ alias: "n" }] } };
const cols = [{ alias: "day", kind: "dimension", type: "date" }, { alias: "n", kind: "measure", type: "number" }];
const rows = [{ day: "2026-11-17", n: 80 }, { day: "2026-11-15", n: 50 }, { day: "2026-11-16", n: "100" }];

describe("readingNumber", () => {
  it("reads the last row in time order, or the previous one", () => {
    expect(readingNumber(card, { columns: cols, rows })).toEqual({ ok: true, value: 80, bucket: "2026-11-17" });
    expect(readingNumber(card, { columns: cols, rows }, { point: "previous" })).toEqual({ ok: true, value: 100, bucket: "2026-11-16" });
  });
  it("no data is null, never a value", () => {
    expect(readingNumber(card, { columns: cols, rows: [] })).toEqual({ ok: true, value: null });
    expect(readingNumber(card, { columns: cols, rows: [{ day: "2026-11-17", n: null }] })).toEqual({ ok: true, value: null });
  });
  it("fails on a text or date measure, a cut result and a gone measure", () => {
    const text = cols.map((c) => (c.alias === "n" ? { ...c, type: "date" } : c));
    expect(readingNumber(card, { columns: text, rows })).toEqual({ ok: false, reason: "not_numeric" });
    expect(readingNumber(card, { columns: cols, rows, truncated: true })).toEqual({ ok: false, reason: "truncated" });
    expect(readingNumber(card, { columns: cols, rows }, { measure: "x" })).toEqual({ ok: false, reason: "measure_gone" });
  });
});

describe("formatReading", () => {
  it("follows formatValue", () => {
    expect(formatReading(null)).toBe("–");
    expect(formatReading(1234.567)).toBe("1,234.57");
    expect(formatReading(0.256, "percent", { decimals: 1 })).toBe("25.6%");
    expect(formatReading(1500, "currency", { currency: "USD", fraction: "auto" })).toBe("$1,500");
    expect(formatReading(5, "currency", { unit: "EUR", decimals: 2 })).toBe("EUR 5.00");
    expect(formatReading(3, "number", { unit: "pcs" })).toBe("3 pcs");
    expect(formatReading("abc")).toBe("abc");
  });
});
