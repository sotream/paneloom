import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { LineChart } from "../src/canvas/line-chart.js";
import type { RunResult } from "../src/types.js";

type Line = Extract<Widget, { component: "LineChart" }>;

const widget = {
  id: "l", component: "LineChart", props: { title: "Leads per month", showLegend: true },
  query: { source: "crm", table: "t", measures: [{ agg: "count", alias: "leads" }], dimensions: [{ field: "created", alias: "month", bucket: "month" }], filters: [], orderBy: [], limit: 50 },
  layout: { col: 0, row: 0, w: 6, h: 3 },
} as unknown as Line;
const result: RunResult = {
  columns: [{ alias: "month", kind: "dimension", type: "timestamp" }, { alias: "leads", kind: "measure", type: "number" }],
  rows: [{ month: null, leads: 2 }, { month: "2026-03-01T00:00:00.000Z", leads: 5 }],
  rowCount: 2, truncated: false, durationMs: 1, sql: "x", params: [],
};

describe("a line chart point with no time value", () => {
  it("is labelled (No month) on the axis and in the table view; the tooltip keeps the measure alias", async () => {
    const { container } = render(<LineChart widget={widget} result={result} />);
    expect([...container.querySelectorAll("text.pl-lc__tick")].map((t) => t.textContent).join(" ")).toContain("(No month)");
    expect(within(container.querySelector(".pl-lc__sr") as HTMLElement).queryByText("leads")).toBeNull();
    expect(within(container.querySelector("table.pl-lc__sr") as HTMLElement).getByText("leads")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Show as table" }));
    const rows = screen.getAllByRole("row").map((r) => r.textContent);
    expect(rows.some((t) => t?.startsWith("(No month)"))).toBe(true);
    expect(rows.some((t) => t?.startsWith("2026-03-01"))).toBe(true);
  });
});
