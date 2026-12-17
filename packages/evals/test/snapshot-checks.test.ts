import { describe, expect, it } from "vitest";
import { evaluateCheck, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD, clone } from "./helpers.js";

const dash = (agg: object, assumptions: string[]) => {
  const d = clone(EXAMPLE_DASHBOARD);
  d.widgets[0]!.query.measures = [{ alias: "m", field: "mrr_usd", ...agg } as never];
  d.widgets[0]!.assumptions = assumptions;
  return { status: "ok", dashboard: d, widgets: [{ status: "ok" }] } as EvalOutcome;
};
const run = async (check: Record<string, unknown>, o: EvalOutcome, ctx = {}) => (await evaluateCheck(check as never, o, ctx)).status;
const LINE = "MRR is the value on the last day of each month, summed over regions, plans and channels.";
const snap = dash({ agg: "sum_last", dateField: "day" }, [LINE]);
const flow = dash({ agg: "sum" }, ["Signups are added up over every day of each month."]);

describe("agg_is", () => {
  it("the kind, and for sum_last the date field", async () => {
    expect(await run({ type: "agg_is", field: "mrr_usd", agg: "sum_last", dateField: "day" }, snap)).toBe("passed");
    expect(await run({ type: "agg_is", alias: "m", agg: "sum_last" }, snap)).toBe("passed");
    expect(await run({ type: "agg_is", field: "mrr_usd", agg: "sum_last", dateField: "other" }, snap)).toBe("failed");
    expect(await run({ type: "agg_is", field: "mrr_usd", agg: "sum" }, snap)).toBe("failed");
    expect(await run({ type: "agg_is", field: "mrr_usd", agg: "sum_last", dateField: "day" }, flow)).toBe("failed");
    expect(await run({ type: "agg_is", field: "nope", agg: "sum" }, flow)).toBe("failed");
  });
});

describe("the assumption checks", () => {
  it("snapshot_choice_line wants the last day and what it was summed over", async () => {
    expect(await run({ type: "snapshot_choice_line" }, snap)).toBe("passed");
    expect(await run({ type: "snapshot_choice_line" }, dash({ agg: "sum_last", dateField: "day" }, ["MRR is summed over regions."]))).toBe("failed");
    expect(await run({ type: "snapshot_choice_line" }, dash({ agg: "sum_last", dateField: "day" }, ["MRR is the value on the last day of each month."]))).toBe("failed");
    expect(await run({ type: "snapshot_choice_line" }, flow)).toBe("failed");
  });
  it("the last day and what it was summed over may stand in two lines of one widget", async () => {
    expect(await run({ type: "snapshot_choice_line" }, dash({ agg: "sum_last", dateField: "day" }, ["Paying accounts is the value on the latest day with data.", "The value is summed across all regions, plans and channels on that day."]))).toBe("passed");
  });
  it("the words may differ, the meaning holds", async () => {
    expect(await run({ type: "snapshot_choice_line" }, dash({ agg: "sum_last", dateField: "day" }, ["MRR is taken on the latest day with data, summed over regions."]))).toBe("passed");
    expect(await run({ type: "snapshot_choice_line" }, dash({ agg: "sum_last", dateField: "day" }, ["MRR is the value on the last day of each month, summed across regions."]))).toBe("passed");
  });
  it("a flow line without day passes no_last_day_line", async () => {
    expect(await run({ type: "no_last_day_line" }, dash({ agg: "sum" }, ["Signups are summed over every month."]))).toBe("passed");
  });
  it("no_last_day_line allows a line that denies the last day, and fails one that asserts it", async () => {
    for (const a of ["Signups happen on a day, so they are summed per month rather than taken from the last day.", "Signups are added up over the month, not the value of the last day.", "Signups are summed per month instead of the latest day."])
      expect(await run({ type: "no_last_day_line" }, dash({ agg: "sum" }, [a])), a).toBe("passed");
    expect(await run({ type: "no_last_day_line" }, dash({ agg: "sum" }, ["Signups are the value on the last day of each month."]))).toBe("failed");
  });
  it("no_last_day_line fails when a flow says last day", async () => {
    expect(await run({ type: "no_last_day_line" }, flow)).toBe("passed");
    expect(await run({ type: "no_last_day_line" }, snap)).toBe("failed");
  });
});

describe("result_series", () => {
  const rows = [{ m: "2026-10-01", v: 38 }, { m: "2026-09-01", v: 32 }, { m: "2026-11-01", v: 44 }];
  const ctx = { execute: async () => ({ columns: [{ alias: "m" }, { alias: "v" }], rows }) };
  const o = (() => {
    const x = dash({ agg: "sum_last", dateField: "day" }, [LINE]);
    x.dashboard!.widgets[0]!.component = "LineChart";
    return x;
  })();
  it("compares the measure column in time order, whatever the order of the rows", async () => {
    expect(await run({ type: "result_series", component: "LineChart", values: [32, 38, 44] }, o, ctx)).toBe("passed");
    expect(await run({ type: "result_series", component: "LineChart", values: [38, 32, 44] }, o, ctx)).toBe("failed");
    expect(await run({ type: "result_series", component: "LineChart", values: [32, 38] }, o, ctx)).toBe("failed");
  });
  it("is skipped without a database", async () => {
    expect(await run({ type: "result_series", component: "LineChart", values: [1] }, o)).toBe("skipped");
  });
});
