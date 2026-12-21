import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataTable, KpiCard } from "../src/canvas/widgets.js";
import type { RunResult } from "../src/types.js";

// jsdom has no layout: the heights themselves are measured in a browser by `pnpm --filter @paneloom/storybook layout` (packages/storybook/layout/run.ts).
// These tests keep the structure that check relies on.
const kpi = (h: number, props: object = {}) =>
  ({ id: "k", component: "KpiCard", props: { title: "T", ...props }, query: { source: "s", table: "t", measures: [{ agg: "count", alias: "n" }], dimensions: [{ field: "d", alias: "m", bucket: "month" }], filters: [], orderBy: [], limit: 12 }, layout: { col: 0, row: 0, w: 3, h } }) as never;
const result = (rows: Record<string, unknown>[]): RunResult =>
  ({ columns: [{ alias: "m", kind: "dimension", type: "timestamp" }, { alias: "n", kind: "measure", type: "number" }], rows, rowCount: rows.length, truncated: false, durationMs: 1, sql: "", params: [] }) as unknown as RunResult;
const rows = [{ m: "2026-01-01", n: 4 }, { m: "2026-02-01", n: 6 }];

describe("a KPI card is the size its height picks", () => {
  it("2 rows are the inline card (its sparkline beside the value, from 240 px); 3 rows the default one with its sparkline", () => {
    expect(render(<KpiCard widget={kpi(2)} result={result(rows)} />).container.querySelector(".pl-kpi--inline")).toBeTruthy();
    // the drawn height wins over the stored one (a KPI card alone on its line is 2 rows)
    expect(render(<KpiCard widget={kpi(4)} result={result(rows)} drawnRows={2} />).container.querySelector(".pl-kpi--inline")).toBeTruthy();
    const tall = render(<KpiCard widget={kpi(3)} result={result(rows)} />).container;
    expect(tall.querySelector(".pl-kpi--default")).toBeTruthy();
    expect(tall.querySelector(".pl-spark")).toBeTruthy();
  });
  it("an explicit compact stays compact at every height; an explicit default at 2 rows is inline", () => {
    expect(render(<KpiCard widget={kpi(3, { variant: "compact" })} result={result(rows)} />).container.querySelector(".pl-kpi--compact")).toBeTruthy();
    expect(render(<KpiCard widget={kpi(2, { variant: "default" })} result={result(rows)} />).container.querySelector(".pl-kpi--inline")).toBeTruthy();
  });
});

describe("what is measured stays out of the flow", () => {
  it("the standalone table is a measured box with the table inside it, not the table itself", () => {
    const w = { id: "t", component: "DataTable", props: { title: "T", columns: [{ field: "n", label: "N", type: "number", priority: 1 }] }, query: { source: "s", table: "t", measures: [], dimensions: [{ field: "n", alias: "n" }], filters: [], orderBy: [], limit: 100 }, layout: { col: 0, row: 0, w: 6, h: 5 } } as never;
    const r: RunResult = { columns: [{ alias: "n", kind: "dimension", type: "number" }], rows: Array.from({ length: 100 }, (_, i) => ({ n: i })), rowCount: 100, truncated: false, durationMs: 1, sql: "", params: [] } as unknown as RunResult;
    const { container } = render(<DataTable widget={w} result={r} notes={[]} />);
    expect(container.querySelector(".table-fill > .data-table")).toBeTruthy();
  });
  it("the stylesheet takes the table, the chart table and the line chart out of the flow inside their box", () => {
    const css = readFileSync(join(__dirname, "../src/canvas/canvas.css"), "utf8");
    expect(css).toMatch(/\.chart-table, \.table-fill \{[^}]*position: relative[^}]*height: 100%[^}]*min-height: 0/);
    expect(css).toMatch(/\.table-fill > \.data-table \{[^}]*position: absolute[^}]*inset: 0/);
    expect(css).toMatch(/\.line-chart__box \{[^}]*position: relative/);
    expect(css).toMatch(/\.line-chart__fill \{[^}]*position: absolute[^}]*inset: 0/);
  });
});
