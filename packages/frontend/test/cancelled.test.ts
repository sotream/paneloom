import { describe, expect, it } from "vitest";
import { QUERY_CANCELLED, cancelledDetail } from "../src/messages.js";

describe("a cancelled widget", () => {
  it("says the whole seconds of the run, at least one", () => {
    expect(QUERY_CANCELLED).toBe("Query cancelled");
    expect(cancelledDetail(4200)).toBe("You stopped it after 4 s.");
    expect(cancelledDetail(4600)).toBe("You stopped it after 5 s.");
    expect(cancelledDetail(300)).toBe("You stopped it after 1 s.");
    expect(cancelledDetail(0)).toBe("You stopped it after 1 s.");
  });
  it("has no time when the run had not started", () => {
    expect(cancelledDetail(undefined)).toBe("You stopped it.");
  });
});
