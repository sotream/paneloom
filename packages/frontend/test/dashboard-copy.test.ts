import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api.js";
import { dashboardText, failureClass } from "../src/screens/dashboard-copy.js";

const texts = (title: string, filters: string[]) => ({ forAi: "", sql: "", parts: { opening: "OPEN", requests: [], filters, widget: `Widget: ${title}\nSQL:\nSELECT 1` } });

describe("dashboardText", () => {
  it("says a filter that reached only some widgets where it applies", () => {
    const t = dashboardText("D", [
      { title: "A", texts: texts("A", ["Stage is won"]) },
      { title: "B", texts: texts("B", []) },
    ])!;
    expect(t).toContain("not part of the widgets): Stage is won");
    expect(t).toContain("Widget: B\nNo dashboard filter applied to this widget\nSQL:");
    expect(t).not.toContain("Filters applied to this widget");
  });

  it("is undefined when nothing could be copied", () => {
    expect(dashboardText("D", [{ title: "A", error: new ApiError(500) }])).toBeUndefined();
  });

  it("names a class of failure, never the message", () => {
    expect([403, 404, 422, 429, 502, 400].map((s) => failureClass(new ApiError(s, "x")))).toEqual(["not allowed", "widget not found", "query rejected", "too many requests", "server error", "request refused"]);
    expect(failureClass(new TypeError("fetch failed: details"))).toBe("network error");
  });
});
