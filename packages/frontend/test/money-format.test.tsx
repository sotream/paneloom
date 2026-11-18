import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Widget } from "@paneloom/catalog";
import { allRowsModel, barChartModel, dataTableModel } from "../src/canvas/data-widgets.js";
import { kpiValue } from "../src/canvas/money.js";
import { KpiCard } from "../src/canvas/widgets.js";
import { exactCurrency, formatValue, hasFraction } from "../src/charts/format.js";
import type { RunResult } from "../src/types.js";
import { D, fakeApi } from "./helpers.js";
import { answerAll, renderCanvas, RUN, viewport } from "./canvas-helpers.js";

describe("formatValue fraction: auto, full, none", () => {
  const eur = (v: number, o: object = {}) => formatValue(v, "currency", { currency: "EUR", ...o });
  it("auto: the digits only under 1,000, rounded (not truncated) above", () => {
    const auto = { fraction: "auto" as const };
    expect(eur(12.5, auto)).toBe("€12.50");
    expect(eur(999.99, auto)).toBe("€999.99");
    expect(eur(1000, auto)).toBe("€1,000");
    expect(eur(1000.6, auto)).toBe("€1,001");
    expect(eur(1344500, auto)).toBe("€1,344,500");
    expect(eur(-1344500, auto)).toBe("-€1,344,500");
    expect(eur(-12.5, auto)).toBe("-€12.50");
  });
  it("an explicit decimals still wins, and a unit keeps its own path", () => {
    expect(eur(1344500, { fraction: "auto", decimals: 2 })).toBe("€1,344,500.00");
    expect(formatValue(1344500, "currency", { currency: "EUR", unit: "UAH", fraction: "auto" })).toBe("UAH 1,344,500");
  });
  it("full and none, and no currency is unchanged", () => {
    expect(eur(1200.5, { fraction: "full" })).toBe("€1,200.50");
    expect(eur(1200.5)).toBe("€1,200.50");
    expect(eur(1200.5, { fraction: "none" })).toBe("€1,201");
    expect(formatValue(1344500, "currency", { fraction: "auto" })).toBe("1,344,500");
    expect(formatValue(12.5, "currency", { fraction: "auto" })).toBe("12.5");
  });
  it("exactCurrency is the currency with its own digits; hasFraction looks at those digits", () => {
    expect(exactCurrency(1344500, "EUR")).toBe("€1,344,500.00");
    expect(exactCurrency(1344500, null)).toBeUndefined();
    expect(hasFraction(890.4, "EUR")).toBe(true);
    expect(hasFraction(890, "EUR")).toBe(false);
    expect(hasFraction(890.001, "EUR")).toBe(false);
    expect(hasFraction(890.5, "JPY")).toBe(false);
    expect(hasFraction(null, "EUR")).toBe(false);
  });
});

const kpi = (props: object = {}): Extract<Widget, { component: "KpiCard" }> =>
  ({ id: "k", component: "KpiCard", props: { title: "Total pipeline", format: "currency", ...props }, query: { source: "s", table: "t", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 4, h: 3 }, confidence: 0.9 }) as never;
const run = (total: number, over: Partial<RunResult> = {}): RunResult => ({ columns: [{ alias: "total", kind: "measure", type: "number" }], rows: [{ total }], rowCount: 1, truncated: false, durationMs: 1, sql: "", params: [], currency: "EUR", ...over });

describe("the KPI value and its exact text", () => {
  it("a big amount loses its cents and keeps the exact text; a small one keeps both and needs no tooltip text", () => {
    expect(kpiValue(kpi(), run(1344500))).toEqual({ value: "€1,344,500", exact: "€1,344,500.00" });
    expect(kpiValue(kpi(), run(12.5))).toEqual({ value: "€12.50" });
  });
  it("no exact text with decimals, a unit, no currency or another format", () => {
    expect(kpiValue(kpi({ decimals: 2 }), run(1344500))).toEqual({ value: "€1,344,500.00" });
    expect(kpiValue(kpi({ unit: "UAH" }), run(1344500))).toEqual({ value: "UAH 1,344,500" });
    expect(kpiValue(kpi(), run(1344500, { currency: null }))).toEqual({ value: "1,344,500" });
    expect(kpiValue(kpi({ format: "number" }), run(1344500))).toEqual({ value: "1,344,500" });
  });
  it("the card passes the exact text as the tooltip of its value, which takes the keyboard focus", () => {
    const { container } = render(<KpiCard widget={kpi()} result={run(1344500)} />);
    const value = within(container).getByText("€1,344,500");
    expect(value.tabIndex).toBe(0);
  });
  it("a value that was not cut has no tab stop", () => {
    const { container } = render(<KpiCard widget={kpi()} result={run(12.5)} />);
    expect(within(container).getByText("€12.50").getAttribute("tabindex")).toBeNull();
  });
});

describe("a table currency column has one format", () => {
  const widget = { id: "t", component: "DataTable", props: { columns: [{ field: "stage", label: "Stage", type: "text", priority: 1 }, { field: "total", label: "Total", type: "currency", priority: 1 }] }, query: { source: "s", table: "t", measures: [], dimensions: [], filters: [], orderBy: [], limit: 10 }, layout: { col: 0, row: 0, w: 8, h: 4 }, confidence: 0.9 } as never;
  const table = (totals: unknown[], currency: string | null = "EUR") =>
    dataTableModel(widget, { columns: [], rows: totals.map((total, i) => ({ stage: `s${i}`, total })), rowCount: totals.length, truncated: false, durationMs: 1, sql: "", params: [], currency }, { sort: null, height: null, showAll: false }).rows.map((r) => r["total"]);
  it("a fraction anywhere gives every value the currency's digits", () => {
    expect(table([1200, 890.4, 5])).toEqual(["€1,200.00", "€890.40", "€5.00"]);
  });
  it("no fraction anywhere gives none", () => {
    expect(table([1200, 890, 5])).toEqual(["€1,200", "€890", "€5"]);
  });
  it("a missing value stays empty and does not decide; no currency is the plain number", () => {
    expect(table([1200, null, 5])).toEqual(["€1,200", null, "€5"]);
    expect(table([1200.5, 3], null)).toEqual(["1,200.5", "3"]);
  });
  it("the decision looks at every fetched row, also the ones not shown", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ stage: `s${i}`, total: i === 29 ? 5.25 : 100 }));
    const m = dataTableModel(widget, { columns: [], rows, rowCount: 30, truncated: false, durationMs: 1, sql: "", params: [], currency: "EUR" }, { sort: null, height: 200, showAll: false });
    expect(m.rows.length).toBeLessThan(30);
    expect(m.rows[0]!["total"]).toBe("€100.00");
  });
});

describe("the Result row", () => {
  const T = viewport;
  it("reads 1 row, and gives a currency KPI's exact value", async () => {
    T(1280);
    const api = fakeApi();
    answerAll(api);
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const d = JSON.parse(JSON.stringify(D));
    d.widgets[0].props = { title: "Leads", format: "currency" };
    api.on("POST", "/api/v1/dashboards/d1/widgets/leads-total/run", { body: { ...RUN["leads-total"], rows: [{ lead_count: 1344500 }], currency: "EUR" } });
    const { user } = renderCanvas(api, { dashboard: d });
    await screen.findByText("€1,344,500");
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    expect(within(screen.getByRole("complementary", { name: "Leads" })).getByText("1 row · €1,344,500.00")).toBeTruthy();
  });
  it("other widgets and a KPI whose value was not cut keep the plain count", async () => {
    T(1280);
    const api = fakeApi();
    answerAll(api);
    api.on("GET", "/api/v1/sources", { body: { sources: [] } });
    const { user } = renderCanvas(api);
    await screen.findAllByText("30");
    await user.click(screen.getByRole("button", { name: "Show query for Leads" }));
    expect(within(screen.getByRole("complementary", { name: "Leads" })).getByText("1 row")).toBeTruthy();
  });
});

describe("a bar chart's labels share one format", () => {
  const bar = (props: object = {}): never =>
    ({ id: "b", component: "BarChart", props: { yFormat: "currency", ...props }, query: { source: "s", table: "t", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 0, w: 6, h: 3 }, confidence: 0.9 }) as never;
  const result = (totals: number[], currency: string | null = "EUR"): RunResult => ({
    columns: [{ alias: "stage", kind: "dimension", type: "text" }, { alias: "total", kind: "measure", type: "number" }],
    rows: totals.map((total, i) => ({ stage: `s${i}`, total })), rowCount: totals.length, truncated: false, durationMs: 1, sql: "", params: [], currency,
  });
  const labels = (w: never, r: RunResult) => barChartModel(w, r).rows.map((x) => x.value);

  it("a large value decides: no label has digits", () => {
    expect(labels(bar(), result([1344500, 890.4]))).toEqual(["€1,344,500", "€890"]);
  });
  it("only small values: every label has the currency's digits", () => {
    expect(labels(bar(), result([890.4, 12]))).toEqual(["€890.40", "€12.00"]);
  });
  it("exactly 1,000 decides none, and the sign does not matter", () => {
    expect(labels(bar(), result([1000, 5.5]))).toEqual(["€1,000", "€6"]);
    expect(labels(bar(), result([-1500, 5.5]))).toEqual(["€6", "-€1,500"]); // sorted largest first; the sign does not decide, the size does
  });
  it("the Other row's sum decides when it is the largest, and the rows folded into it do not decide alone", () => {
    const totals = [900, 800, 700, 600, 500, 400, 300, 200.5, 100.5, 50.5];
    const model = barChartModel(bar({ summable: true, top: 3 }), result(totals));
    const other = model.rows.find((r) => r.kind === "other")!;
    expect(other.value).toBe("€2,152"); // 600 + 500 + 400 + 300 + 200.5 + 100.5 + 50.5, so no label has digits
    expect(model.rows.every((r) => !r.value.includes("."))).toBe(true);
    // the same shown rows with a small Other: every label has the digits
    const small = barChartModel(bar({ summable: true, top: 3 }), result([9.5, 8.5, 7.5, 1.25, 1.25, 1.25]));
    expect(small.rows.map((r) => r.value)).toEqual(["€9.50", "€8.50", "€7.50", "€3.75"]);
  });
  it("natural order decides over every row", () => {
    expect(labels(bar({ categoryOrder: "natural" }), result([5.5, 1200, 7]))).toEqual(["€6", "€1,200", "€7"]);
  });
  it("no currency is the plain number, and another format is untouched", () => {
    expect(labels(bar(), result([1344500, 890.4], null))).toEqual(["1,344,500", "890.4"]);
    expect(labels(bar({ yFormat: "number" }), result([1344500, 890.4]))).toEqual(["1,344,500", "890.4"]);
  });
  it("Show all decides once over every fetched row of the measure column", () => {
    expect(allRowsModel(bar(), result([1344500, 890.4])).rows.map((r) => r["total"])).toEqual(["€1,344,500", "€890"]);
    expect(allRowsModel(bar(), result([890.4, 12])).rows.map((r) => r["total"])).toEqual(["€890.40", "€12.00"]);
  });
});
