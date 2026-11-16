import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api.js";
import { chosenFilterTexts, dashboardText, failureClass } from "../src/screens/dashboard-copy.js";

const texts = (title: string, filters: string[], source = "CRM", schema = "table leads\n  id: integer") => ({
  forAi: "",
  sql: "",
  parts: { opening: "OPEN", requests: [], filters, widget: `Widget: ${title}\nSQL:\nSELECT 1\n\nSource: ${source}\n\nSchema:\n${schema}`, source, schema },
});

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

  it("opens with the dashboard's own line and says Source and Schema once when every widget shares them", () => {
    const t = dashboardText("D", [
      { title: "A", texts: texts("A", []) },
      { title: "B", texts: texts("B", []) },
    ])!;
    expect(t).toContain("Help me understand and check this dashboard. The query and schema of each widget are below; no data is included.");
    expect(t).not.toContain("dashboard widget");
    expect(t.split("Source: CRM")).toHaveLength(2);
    expect(t.split("Schema:")).toHaveLength(2);
    expect(t).toContain("No filters applied\n\nSource: CRM\n\nSchema:\n  table leads\n".replace("  table", "table"));
    expect(t).toContain("Widget: A\nSQL:\nSELECT 1\n\n---\n\nWidget: B\nSQL:\nSELECT 1");
  });

  it("keeps Source and Schema in each widget when they differ", () => {
    const t = dashboardText("D", [
      { title: "A", texts: texts("A", []) },
      { title: "B", texts: texts("B", [], "Other", "table x") },
    ])!;
    expect(t.split("Source: ")).toHaveLength(3);
    expect(t.split("Schema:")).toHaveLength(3);
  });

  it("says chosen filters that no widget applied, and 'No filters applied' when none was chosen", () => {
    const w = [{ title: "A", texts: texts("A", []) }];
    expect(dashboardText("D", w, ["Plan is Pro", "Created is from 1 Jan 2026"])).toContain("Filters chosen but not applied to any widget: Plan is Pro; Created is from 1 Jan 2026");
    expect(dashboardText("D", w, [])).toContain("No filters applied");
    expect(dashboardText("D", [{ title: "A", texts: texts("A", ["Plan is Pro"]) }], ["Plan is Pro"])).not.toContain("chosen but not applied");
  });

  it("words the chosen filters", () => {
    const label = (id: string) => id.toUpperCase();
    expect(chosenFilterTexts([{ filterId: "a", value: "x" }, { filterId: "b", value: null }, { filterId: "c", value: ["p", "q"] }, { filterId: "d", value: { from: "2026-01-01", to: "2026-03-26" } }, { filterId: "e", value: { to: "2026-03-26" } }], label)).toEqual([
      "A is x", "B has no value", "C is one of p, q", "D is from 1 Jan 2026 to 26 Mar 2026", "E is until 26 Mar 2026",
    ]);
  });

  it("is undefined when nothing could be copied", () => {
    expect(dashboardText("D", [{ title: "A", error: new ApiError(500) }])).toBeUndefined();
  });

  it("names a class of failure, never the message", () => {
    expect([403, 404, 422, 429, 502, 400].map((s) => failureClass(new ApiError(s, "x")))).toEqual(["not allowed", "widget not found", "query rejected", "too many requests", "server error", "request refused"]);
    expect(failureClass(new TypeError("fetch failed: details"))).toBe("network error");
  });
});
