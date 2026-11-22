import { describe, expect, it } from "vitest";
import { evaluateCheck, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD, clone } from "./helpers.js";

const ok = (dashboard = EXAMPLE_DASHBOARD): EvalOutcome => ({ status: "ok", dashboard, widgets: dashboard.widgets.map(() => ({ status: "ok" as const })) });
const run = async (check: Record<string, unknown>, o: EvalOutcome = ok(), ctx = {}) => (await evaluateCheck(check as never, o, ctx)).status;

describe("static checks on a dashboard", () => {
  it.each([
    [{ type: "has_component", component: "KpiCard" }, "passed"], [{ type: "has_component", component: "Filter" }, "failed"], [{ type: "has_component", component: "DataTable", min: 2 }, "failed"],
    [{ type: "widget_count", min: 4, max: 4 }, "passed"], [{ type: "widget_count", max: 3 }, "failed"],
    [{ type: "uses_table", table: "leads" }, "passed"], [{ type: "uses_table", table: "other" }, "failed"],
    [{ type: "uses_column", column: "created_at" }, "passed"], [{ type: "uses_column", column: "stage" }, "passed"], [{ type: "uses_column", column: "amount" }, "failed"],
    [{ type: "uses_aggregation", agg: "count" }, "passed"], [{ type: "uses_aggregation", agg: "sum" }, "failed"],
    [{ type: "uses_bucket", bucket: "month", field: "created_at" }, "passed"], [{ type: "uses_bucket", bucket: "day" }, "failed"],
    [{ type: "filter_on", field: "created_at" }, "passed"], [{ type: "filter_on", field: "created_at", op: "gte", value: "2026-01-01" }, "passed"], [{ type: "filter_on", field: "created_at", op: "lte" }, "failed"],
    [{ type: "limit_at_most", component: "DataTable", n: 100 }, "passed"], [{ type: "limit_at_most", component: "DataTable", n: 99 }, "failed"],
    [{ type: "ordered_by", field: "created_at", dir: "desc" }, "passed"], [{ type: "ordered_by", field: "created_at", dir: "asc" }, "failed"],
    [{ type: "no_error_widgets" }, "passed"], [{ type: "has_filter_widget_on", field: "stage" }, "failed"],
  ])("%j is %s", async (check, status) => {
    expect(await run(check)).toBe(status);
  });
  it("has_filter_widget_on passes for a Filter widget", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    d.widgets.push({ id: "f", component: "Filter", props: { label: "S", control: "select" }, query: { ...clone(d.widgets[0]!.query), measures: [], dimensions: [{ field: "stage", alias: "stage" }] }, layout: { col: 0, row: 8, w: 3, h: 1 }, confidence: 0.5 } as never);
    expect(await run({ type: "has_filter_widget_on", field: "stage" }, ok(d))).toBe("passed");
  });
});

describe("status, clarification and failures", () => {
  const clar: EvalOutcome = { status: "clarification", clarification: { options: ["a", "b", "c"] } };
  const failed: EvalOutcome = { status: "failed" };
  const partial: EvalOutcome = { ...ok(), status: "partial", widgets: [{ status: "ok" }, { status: "error" }] };
  it("status and clarification", async () => {
    expect(await run({ type: "status", equals: "clarification" }, clar)).toBe("passed");
    expect(await run({ type: "status", equals: "clarification" }, failed)).toBe("failed");
    expect(await run({ type: "status", equals: "clarification" }, partial)).toBe("failed");
    expect(await run({ type: "clarification" }, clar)).toBe("passed");
    expect(await run({ type: "clarification" }, failed)).toBe("failed");
    expect(await run({ type: "clarification" }, partial)).toBe("failed");
  });
  it("the clarification check bounds: minOptions and maxOptions", async () => {
    const four: EvalOutcome = { status: "clarification", clarification: { options: ["A", "B", "C", "D"] } };
    expect(await run({ type: "clarification", minOptions: 2, maxOptions: 3 }, four)).toBe("failed");
    expect(await run({ type: "clarification" }, four)).toBe("passed");
  });
  it("a CheckResult has only type, status and a one-line detail without data values", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    d.widgets[2]!.query.filters = [{ field: "stage", op: "eq", value: "SECRET-VAL-q9" }];
    for (const check of [{ type: "filter_on", field: "stage", op: "eq", value: "other" }, { type: "uses_table", table: "nope" }]) {
      const x = await evaluateCheck(check as never, ok(d), {});
      for (const k of Object.keys(x)) expect(["type", "status", "detail"]).toContain(k);
      expect(["passed", "failed", "skipped"]).toContain(x.status);
      if (x.detail !== undefined) {
        expect(x.detail).toMatch(/^[^\n]{0,200}$/);
        expect(x.detail).not.toContain("SECRET-VAL-q9");
      }
    }
  });
  it("no_error_widgets and dashboard checks", async () => {
    expect(await run({ type: "no_error_widgets" }, partial)).toBe("failed");
    expect(await run({ type: "no_error_widgets" }, failed)).toBe("failed");
    for (const o of [clar, failed]) for (const c of [{ type: "has_component", component: "KpiCard" }, { type: "uses_table", table: "leads" }, { type: "uses_column", column: "stage" }]) expect(await run(c, o)).toBe("failed");
  });
  it("skipped in static mode", async () => {
    expect(await run({ type: "result_scalar", component: "KpiCard", value: 1 })).toBe("skipped");
    expect(await run({ type: "result_values", component: "KpiCard", values: [] })).toBe("skipped");
  });
});

describe("execute checks", () => {
  const execute = (rows: Record<string, unknown>[], columns: string[]) => ({ execute: async () => ({ columns: columns.map((alias) => ({ alias })), rows }) });
  it("scalar", async () => {
    const ctx = execute([{ lead_count: 200 }], ["lead_count"]);
    expect(await run({ type: "result_scalar", component: "KpiCard", value: 200 }, ok(), ctx)).toBe("passed");
    expect(await run({ type: "result_scalar", component: "KpiCard", value: 201 }, ok(), ctx)).toBe("failed");
  });
  it("values ignore the row order", async () => {
    const rows = [{ s: "won", n: 15 }, { s: "new", n: 60 }];
    const ctx = execute(rows, ["s", "n"]);
    expect(await run({ type: "result_values", component: "BarChart", values: [["new", 60], ["won", 15]] }, ok(), ctx)).toBe("passed");
    expect(await run({ type: "result_values", component: "BarChart", values: [["new", 60], ["won", 16]] }, ok(), ctx)).toBe("failed");
    expect(await run({ type: "result_values", component: "BarChart", values: [["new", 60.0004], ["won", 15]], tolerance: 0.001 }, ok(), ctx)).toBe("passed");
  });
  it("execution failures fail the check", async () => {
    expect(await run({ type: "result_scalar", component: "KpiCard", value: 1 }, ok(), { execute: async () => { throw new Error("boom"); } })).toBe("failed");
  });
});

describe("a check can name several components (any of them)", () => {
  // EXAMPLE_DASHBOARD has a KpiCard, a LineChart, a BarChart and a DataTable (limit 100)
  it("has_component: a string, an array with a match, an array with none, and min", async () => {
    expect(await run({ type: "has_component", component: "BarChart" })).toBe("passed");
    expect(await run({ type: "has_component", component: ["Filter", "BarChart"] })).toBe("passed");
    expect(await run({ type: "has_component", component: ["Filter", "LineChart", "DataTable"], min: 2 })).toBe("passed");
    expect(await run({ type: "has_component", component: ["Filter"] })).toBe("failed");
    expect(await run({ type: "has_component", component: [] })).toBe("failed");
  });
  it("limit_at_most: every widget of any listed component must be within n, so a real error is still caught", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    for (const w of d.widgets) if (w.component === "BarChart") w.query.limit = 6;
    expect(await run({ type: "limit_at_most", component: ["DataTable", "BarChart"], n: 6 }, ok(d))).toBe("failed"); // the DataTable has limit 100
    expect(await run({ type: "limit_at_most", component: "BarChart", n: 3 }, ok(d))).toBe("failed");
    expect(await run({ type: "limit_at_most", component: ["Filter", "BarChart"], n: 6 }, ok(d))).toBe("passed");
    for (const w of d.widgets) if (w.component === "BarChart") w.query.limit = 3;
    expect(await run({ type: "limit_at_most", component: ["Filter", "BarChart"], n: 3 }, ok(d))).toBe("passed");
    expect(await run({ type: "limit_at_most", component: ["Filter", "KpiCard2"], n: 3 })).toBe("failed"); // no matching widget
  });
  it("result_values: the first widget of any listed component is executed", async () => {
    const ctx = { execute: async () => ({ columns: [{ alias: "host" }, { alias: "value" }], rows: [{ host: "db-1", value: 40.8125 }] }) };
    expect(await run({ type: "result_values", component: ["DataTable", "BarChart"], values: [["db-1", 40.8125]] }, ok(), ctx)).toBe("passed");
    expect(await run({ type: "result_values", component: ["Filter", "BarChart"], values: [["db-1", 41]] }, ok(), ctx)).toBe("failed");
    expect(await run({ type: "result_values", component: ["Filter"], values: [] }, ok(), ctx)).toBe("failed");
  });
  it("limit_at_most: a BarChart's top is how many bars it shows, so it counts min(query.limit, top)", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    const bar = d.widgets.find((w) => w.component === "BarChart")!;
    bar.query.limit = 50;
    expect(await run({ type: "limit_at_most", component: "BarChart", n: 3 }, ok(d))).toBe("failed");
    (bar.props as { top?: number }).top = 3;
    expect(await run({ type: "limit_at_most", component: "BarChart", n: 3 }, ok(d))).toBe("passed");
    (bar.props as { top?: number }).top = 4;
    expect(await run({ type: "limit_at_most", component: "BarChart", n: 3 }, ok(d))).toBe("failed");
    bar.query.limit = 2;
    expect(await run({ type: "limit_at_most", component: "BarChart", n: 3 }, ok(d))).toBe("passed");
  });
  it("result_values: a BarChart with top is compared on the bars it shows, the largest unless its order is natural", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    const bar = d.widgets.find((w) => w.component === "BarChart")!;
    (bar.props as { top?: number }).top = 3;
    const rows = [{ k: "a", v: 1 }, { k: "b", v: 4 }, { k: "c", v: 3 }, { k: "d", v: 2 }];
    const ctx = { execute: async () => ({ columns: [{ alias: "k" }, { alias: "v" }], rows }) };
    expect(await run({ type: "result_values", component: "BarChart", values: [["b", 4], ["c", 3], ["d", 2]] }, ok(d), ctx)).toBe("passed");
    expect(await run({ type: "result_values", component: "BarChart", values: [["a", 1], ["b", 4], ["c", 3], ["d", 2]] }, ok(d), ctx)).toBe("failed");
    const withNull = { execute: async () => ({ columns: [{ alias: "k" }, { alias: "v" }], rows: [{ k: "n", v: null }, ...rows] }) };
    expect(await run({ type: "result_values", component: "BarChart", values: [["b", 4], ["c", 3], ["d", 2]] }, ok(d), withNull)).toBe("passed"); // an empty value sorts last, not as 0
    (bar.props as { categoryOrder?: string }).categoryOrder = "natural";
    // the chart ignores top in natural order and shows every row
    expect(await run({ type: "result_values", component: "BarChart", values: [["a", 1], ["b", 4], ["c", 3], ["d", 2]] }, ok(d), ctx)).toBe("passed");
  });
  it("limit_at_most: a BarChart in natural order ignores top, as the chart does", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    const bar = d.widgets.find((w) => w.component === "BarChart")!;
    bar.query.limit = 50;
    Object.assign(bar.props, { top: 3, categoryOrder: "natural" });
    expect(await run({ type: "limit_at_most", component: "BarChart", n: 3 }, ok(d))).toBe("failed");
  });
  it("selection_chosen_includes reads the model's own choice, not the step-2 schema", async () => {
    const o = (selection: unknown): EvalOutcome => ({ ...ok(), selection }) as never;
    const sel = { via: "model", tables: ["rpt_shipment_carrier", "wh_shipments", "wh_carriers"], total: 206, chosen: ["rpt_shipment_carrier"] };
    expect(await run({ type: "selection_includes", tables: ["wh_shipments"] }, o(sel))).toBe("passed");
    expect(await run({ type: "selection_chosen_includes", tables: ["wh_shipments"] }, o(sel))).toBe("failed");
    expect(await run({ type: "selection_chosen_includes", tables: ["rpt_shipment_carrier"] }, o(sel))).toBe("passed");
    expect(await run({ type: "selection_chosen_includes", tables: ["wh_shipments"] }, o({ via: "filter", tables: ["wh_shipments"], total: 206, chosen: [] }))).toBe("failed");
    expect(await run({ type: "selection_chosen_includes", tables: ["a"] }, ok())).toBe("failed");
  });
  it("a failure names the components it looked for", async () => {
    const r = await evaluateCheck({ type: "has_component", component: ["Filter", "DataTable", "BarChart"], min: 5 } as never, ok(), {});
    expect(r.status).toBe("failed");
    expect(JSON.stringify(r)).toContain("Filter or DataTable or BarChart");
  });
});

describe("the checks of the 50-value rule", () => {
  const withFilter = (field: string) => {
    const d = clone(EXAMPLE_DASHBOARD) as never as { widgets: Record<string, unknown>[] };
    d.widgets.push({ id: "f", component: "Filter", props: { label: field, control: "select" }, query: { source: "crm", table: "leads", measures: [], dimensions: [{ field, alias: field }], filters: [], orderBy: [], limit: 20 }, layout: { col: 0, row: 20, w: 3, h: 1 }, confidence: 0.9 });
    return ok(d as never);
  };
  it("no_filter_widget_on passes without a Filter on the column and fails with one", async () => {
    expect(await run({ type: "no_filter_widget_on", field: "name" })).toBe("passed");
    expect(await run({ type: "no_filter_widget_on", field: "name" }, withFilter("stage"))).toBe("passed");
    expect(await run({ type: "no_filter_widget_on", field: "name" }, withFilter("name"))).toBe("failed");
  });
  it("assumptions_include matches an assumption of any widget, ignoring case", async () => {
    const d = clone(EXAMPLE_DASHBOARD) as never as { widgets: { assumptions?: string[] }[] };
    d.widgets[0]!.assumptions = ["Counts every lead.", "No filter by lead name: it has MORE THAN 50 values."];
    expect(await run({ type: "assumptions_include", pattern: "more than 50" }, ok(d as never))).toBe("passed");
    expect(await run({ type: "assumptions_include", pattern: "more than 500" }, ok(d as never))).toBe("failed");
  });
});
