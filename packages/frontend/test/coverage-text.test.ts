import { describe, expect, it } from "vitest";
import { coverageText } from "../src/messages.js";

describe("the second line of an answer", () => {
  const part = { rows: 2096, total: 3044, from: "2026-01-02", until: "2026-08-31" };
  it("rows, months, mixed", () => {
    expect(coverageText(part)).toBe("2,096 of 3,044 rows, Jan–Aug");
    expect(coverageText({ rows: 3044, total: 3044, mixed: true })).toBe("All 3,044 rows, mixed");
    expect(coverageText({ rows: 0, total: 3044 })).toBe("0 of 3,044 rows");
    expect(coverageText({ rows: 9, total: 3044, from: "2026-05-02", until: "2026-05-30" })).toBe("9 of 3,044 rows, May");
  });
  it("the year when the dates of the table cross one", () => {
    expect(coverageText(part, true)).toBe("2,096 of 3,044 rows, Jan–Aug 2026");
    expect(coverageText({ ...part, from: "2025-11-02", until: "2026-02-01" }, true)).toBe("2,096 of 3,044 rows, Nov 2025–Feb 2026");
  });
});
