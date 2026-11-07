import { describe, expect, it } from "vitest";
import { widgetErrorCode } from "../src/canvas/error-codes.js";

describe("widgetErrorCode", () => {
  it.each([
    ["query_timeout", "E_QUERY_TIMEOUT", "The query took too long."],
    ["source_unreachable", "E_SOURCE_UNREACHABLE", "The data source could not be reached."],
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
});
