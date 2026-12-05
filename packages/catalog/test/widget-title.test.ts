import { describe, expect, it } from "vitest";
import { widgetTitle } from "../src/index.js";

const w = (component: string, props: object) => ({ id: "w_1", component, props }) as never;

describe("widgetTitle", () => {
  it("is the title, else a Filter's label, else the type name; never the id", () => {
    expect(widgetTitle(w("KpiCard", { title: "Revenue" }))).toBe("Revenue");
    expect(widgetTitle(w("Filter", { label: "Channel" }))).toBe("Channel");
    expect(widgetTitle(w("KpiCard", { title: "" }))).toBe("KPI");
    expect(widgetTitle(w("Filter", {}))).toBe("Filter");
    expect(widgetTitle(w("LineChart", {}))).toBe("Line chart");
    expect(widgetTitle(w("BarChart", {}))).toBe("Bar chart");
    expect(widgetTitle(w("DataTable", {}))).toBe("Data table");
  });
});
