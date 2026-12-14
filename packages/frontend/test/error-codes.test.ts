import { describe, expect, it } from "vitest";
import { tooExpensiveSentence, widgetErrorCode, words } from "../src/canvas/error-codes.js";

describe("widgetErrorCode", () => {
  it.each([
    ["query_timeout", "E_QUERY_TIMEOUT", "The query took too long."],
    ["source_unreachable", "E_SOURCE_UNREACHABLE", "The data source could not be reached."],
    ["source_error", "E_SOURCE_ERROR", "The data source returned an error. Ask an admin to check that its database user can read the tables."],
    ["query_rejected", "E_QUERY_REJECTED", "This query can't be run on the source as it is. Try editing the widget."],
  ])("maps %s", (c, code, sentence) => {
    expect(widgetErrorCode(c)).toEqual({ code, sentence });
  });

  it("maps a rate limit by status", () => {
    expect(widgetErrorCode(undefined, 429)).toEqual({ code: "E_RATE_LIMITED", sentence: "Too many requests. Wait a moment and try again." });
    expect(widgetErrorCode("query_timeout", 429).code).toBe("E_RATE_LIMITED");
  });

  it("maps anything else to E_UNKNOWN and never echoes raw text", () => {
    for (const raw of [undefined, "", "SELECT secret FROM x", "boom", "toString", "__proto__", "E_QUERY_TIMEOUT"]) {
      const r = widgetErrorCode(raw, 500);
      expect(r).toEqual({ code: "E_UNKNOWN", sentence: "This widget could not load." });
    }
  });

  it("maps query_too_expensive to its sentence, built from the numbers", () => {
    expect(widgetErrorCode("query_too_expensive", 422, { reason: "rows", estimated: 12000000, limit: 5000000 })).toEqual({
      code: "E_QUERY_TOO_EXPENSIVE",
      sentence: "This query is expected to sort or group about 12 million rows. The limit is 5 million. Narrow the period or add a filter.",
    });
    expect(widgetErrorCode("query_too_expensive", 422, { reason: "cost", estimated: 1200000, limit: 1000000 }).sentence).toBe(
      "This query is expected to be very heavy for the data source. Narrow the period or add a filter.",
    );
    expect(widgetErrorCode("query_too_expensive", 422, { reason: "cost", estimated: 1200000, limit: 1000000 }).sentence).not.toMatch(/\d/);
    expect(widgetErrorCode("query_too_expensive", 422, { reason: "rows", estimated: 12000000, limit: 5000000 }).sentence).toMatch(/12 million.*5 million/);
  });

  it("a missing or non-numeric number gives the fixed sentence", () => {
    const fixed = "This query is too heavy to run. Narrow the period or add a filter.";
    for (const d of [undefined, {}, { reason: "rows", limit: 5 }, { reason: "other", estimated: 9, limit: 5 }, { reason: "rows", estimated: Number.NaN, limit: 5 }])
      expect(tooExpensiveSentence(d)).toBe(fixed);
    expect(widgetErrorCode("query_too_expensive", 422).code).toBe("E_QUERY_TOO_EXPENSIVE");
  });

  // the same cases are in packages/backend/test/cost-guard.test.ts: the two wordings and the rounding stay equal
  it("writes numbers as the server does", () => {
    const cases: [number, string][] = [
      [0, "0"], [999, "999"], [1000, "1 thousand"], [100_000, "100 thousand"], [850_000, "850 thousand"], [999_999, "999 thousand"], [1_000_000, "1 million"],
      [1_200_000, "1.2 million"], [1_299_999, "1.2 million"], [5_000_000, "5 million"], [12_000_000, "12 million"], [1_500_000_000, "1.5 billion"],
    ];
    for (const [n, text] of cases) expect(words(n), String(n)).toBe(text);
  });
});

describe("source read failure texts", () => {
  it("source_error and query_timeout have a sentence, never 'could not be reached'", async () => {
    const { sourceErrors, readFailures } = await import("../src/messages.js");
    expect(sourceErrors["source_error"]).toBe("The data source returned an error. Ask an admin to check that its database user can read the tables.");
    expect(sourceErrors["query_timeout"]).toBe("The data source took too long to answer. Try again.");
    expect(readFailures).toEqual({ source_error: sourceErrors["source_error"], query_timeout: sourceErrors["query_timeout"] });
  });
});
