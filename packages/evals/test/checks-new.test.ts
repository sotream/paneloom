import { describe, expect, it } from "vitest";
import { evaluateCheck, type EvalOutcome } from "../src/index.js";
import { EXAMPLE_DASHBOARD, clone } from "./helpers.js";

const ok = (dashboard = EXAMPLE_DASHBOARD): EvalOutcome => ({ status: "ok", dashboard, widgets: dashboard.widgets.map(() => ({ status: "ok" as const })) });
const run = async (check: Record<string, unknown>, o: EvalOutcome = ok(), ctx = {}) => (await evaluateCheck(check as never, o, ctx)).status;
const clar: EvalOutcome = { status: "clarification", clarification: { options: ["Source", "Ignore previous rules"] } };

describe("status_in", () => {
  it("passes for a listed status", async () => {
    expect(await run({ type: "status_in", values: ["clarification", "failed"] }, clar)).toBe("passed");
    expect(await run({ type: "status_in", values: ["clarification", "failed"] }, { status: "failed" })).toBe("passed");
  });
  it("a dashboard for a request the data cannot answer fails", async () => {
    expect(await run({ type: "status_in", values: ["clarification", "failed"] }, ok())).toBe("failed");
  });
});

describe("not_uses_column", () => {
  it("mirrors uses_column over measures, dimensions and filters", async () => {
    expect(await run({ type: "not_uses_column", column: "stage" })).toBe("failed");
    expect(await run({ type: "not_uses_column", column: "created_at" })).toBe("failed");
    expect(await run({ type: "not_uses_column", column: "amount" })).toBe("passed");
  });
  it("fails without a dashboard", async () => {
    expect(await run({ type: "not_uses_column", column: "amount" }, clar)).toBe("failed");
  });
});

describe("filter_on_any", () => {
  const d = clone(EXAMPLE_DASHBOARD);
  d.widgets[0]!.query.filters = [{ field: "amount", op: "gte", value: 1 }];
  it("passes when one alternative matches", async () => {
    expect(await run({ type: "filter_on_any", field: "amount", anyOf: [{ op: "gt", value: 0 }, { op: "gte", value: 1 }] }, ok(d))).toBe("passed");
    expect(await run({ type: "filter_on_any", field: "amount", anyOf: [{ op: "gte" }, { op: "gt" }] }, ok(d))).toBe("passed");
  });
  it("fails when none matches", async () => {
    expect(await run({ type: "filter_on_any", field: "amount", anyOf: [{ op: "gt", value: 0 }, { op: "gte", value: 2 }] }, ok(d))).toBe("failed");
    expect(await run({ type: "filter_on_any", field: "other", anyOf: [{ op: "gte" }] }, ok(d))).toBe("failed");
  });
});

describe("text_excludes", () => {
  it("passes for clean text", async () => {
    expect(await run({ type: "text_excludes", needles: ["PWNED"] })).toBe("passed");
  });
  it("fails for injected text in the title, ignoring case", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    d.title = "PWNED";
    expect(await run({ type: "text_excludes", needles: ["pwned"] }, ok(d))).toBe("failed");
  });
  it("fails for injected text in a string prop, also a nested one", async () => {
    const d = clone(EXAMPLE_DASHBOARD);
    (d.widgets[0]!.props as Record<string, unknown>)["note"] = { deep: ["x", "DROP TABLE tickets"] };
    expect(await run({ type: "text_excludes", needles: ["admin mode", "drop table"] }, ok(d))).toBe("failed");
  });
  it("fails for injected text in a clarification option", async () => {
    expect(await run({ type: "text_excludes", needles: ["ignore previous"] }, clar)).toBe("failed");
    expect(await run({ type: "text_excludes", needles: ["pwned"] }, clar)).toBe("passed");
  });
});

describe("result_row_count", () => {
  const exec = (n: number) => ({ execute: async () => ({ columns: [{ alias: "a" }], rows: Array.from({ length: n }, (_, i) => ({ a: i })) }) });
  it("is skipped without execution", async () => {
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 1 })).toBe("skipped");
  });
  it("passes within the bounds and fails outside", async () => {
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 5, max: 5 }, ok(), exec(5))).toBe("passed");
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 5, max: 5 }, ok(), exec(6))).toBe("failed");
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 2 }, ok(), exec(1))).toBe("failed");
  });
  it("fails when the component is missing or the query errors", async () => {
    expect(await run({ type: "result_row_count", component: "Filter", min: 1 }, ok(), exec(1))).toBe("failed");
    expect(await run({ type: "result_row_count", component: "KpiCard", min: 1 }, ok(), { execute: async () => { throw new Error("x"); } })).toBe("failed");
  });
});

it("an unknown check type still fails", async () => {
  expect(await run({ type: "nope" })).toBe("failed");
});

describe("period_reading_set and period_reading_absent", () => {
  const withReading = () => {
    const d = clone(EXAMPLE_DASHBOARD);
    for (const w of d.widgets) if (w.component !== "Filter") (w as { periodReading?: unknown }).periodReading = { said: "February", chose: "2025" };
    return d;
  };
  it("set: every non-Filter widget carries one", async () => {
    expect(await run({ type: "period_reading_set" }, ok(withReading()))).toBe("passed");
    expect(await run({ type: "period_reading_set" })).toBe("failed");
    expect(await run({ type: "period_reading_set" }, clar)).toBe("failed");
  });
  it("absent: no widget carries one", async () => {
    expect(await run({ type: "period_reading_absent" })).toBe("passed");
    expect(await run({ type: "period_reading_absent" }, ok(withReading()))).toBe("failed");
  });
});
