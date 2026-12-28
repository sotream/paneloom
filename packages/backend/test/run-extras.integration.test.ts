import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, crmBody, createFixtures, startService, type Service } from "./api-harness.js";

let svc: Service;
let dashId: string;
const layout = (row: number) => ({ col: 0, row, w: 4, h: 3 });
const q = (over: Record<string, unknown>) => ({ source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 20, ...over });
const widget = (id: string, component: string, props: object, query: object, row: number) => ({ id, component, props, query, layout: layout(row), confidence: 0.9 });
const run = async (id: string) => (await svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/${id}/run`)).body;
const stage = { field: "stage", alias: "stage" };

beforeAll(async () => {
  await createFixtures();
  // twelve leads have no amount; the rest of crm.leads is the harness's (30 rows from 2026-01-24 to 2026-10-12)
  await admin("UPDATE crm.leads SET amount = NULL WHERE id <= 12", "pa_src");
  svc = await startService();
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const widgets = [
    widget("empty-period", "BarChart", { title: "E" }, q({ dimensions: [stage], filters: [{ field: "created_at", op: "between", value: ["2025-02-01", "2025-02-28"] }] }), 0),
    widget("empty-filter", "BarChart", { title: "F" }, q({ dimensions: [stage], filters: [{ field: "stage", op: "eq", value: "none" }] }), 3),
    widget("monthly", "LineChart", { title: "M" }, q({ dimensions: [{ field: "created_at", alias: "month", bucket: "month" }], orderBy: [{ by: "month", dir: "asc" }] }), 6),
    widget("daily", "LineChart", { title: "D" }, q({ dimensions: [{ field: "created_at", alias: "day", bucket: "day" }], orderBy: [{ by: "day", dir: "asc" }] }), 9),
    widget("sum-amount", "KpiCard", { title: "S" }, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], limit: 1 }), 12),
    widget("sum-won", "KpiCard", { title: "W" }, q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], filters: [{ field: "id", op: "gt", value: 20 }], limit: 1 }), 15),
    widget("count-only", "KpiCard", { title: "C" }, q({ limit: 1 }), 18),
    widget("avg-by-stage", "BarChart", { title: "A" }, q({ measures: [{ agg: "avg", field: "amount", alias: "average" }], dimensions: [stage] }), 21),
    widget("last-clean", "KpiCard", { title: "LC" }, q({ measures: [{ agg: "sum_last", field: "amount", dateField: "created_at", alias: "total" }], filters: [{ field: "amount", op: "gte", value: 0 }], limit: 1 }), 27),
    widget("last-amount", "KpiCard", { title: "L" }, q({ measures: [{ agg: "sum_last", field: "amount", dateField: "created_at", alias: "total" }], filters: [{ field: "id", op: "lte", value: 12 }], limit: 1 }), 24),
  ];
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Extras", widgets } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dashId = d.body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("the run result's data facts", () => {
  it("an empty result with a period carries the data bounds of the whole table", async () => {
    const r = await run("empty-period");
    expect(r.rowCount).toBe(0);
    expect(r.dataBounds).toEqual({ column: "created_at", min: "2026-01-24", max: "2026-10-12" });
    expect(r.partialBuckets).toBeUndefined();
    expect(r.missing).toBeUndefined();
  });

  it("an empty result without a period carries none", async () => {
    const r = await run("empty-filter");
    expect(r.rowCount).toBe(0);
    expect(r.dataBounds).toBeUndefined();
  });

  it("a monthly series that starts and ends inside a month is partial at both edges", async () => {
    const r = await run("monthly");
    expect(r.partialBuckets).toEqual({ first: true, last: true, from: "2026-01-24", until: "2026-10-12" });
    expect(r.dataBounds).toBeUndefined();
  });

  it("a daily series is never reported as partial", async () => {
    expect((await run("daily")).partialBuckets).toEqual({ first: false, last: false });
  });

  it("a sum with missing values says how many of how many", async () => {
    expect((await run("sum-amount")).missing).toEqual([{ field: "amount", missing: 12, total: 30 }]);
  });

  it("counts use the widget's own filters, and say nothing when no value is missing", async () => {
    expect((await run("sum-won")).missing).toBeUndefined();
  });

  it("a count measure and a grouped average: the totals are exact whatever the grouping", async () => {
    expect((await run("count-only")).missing).toBeUndefined();
    expect((await run("avg-by-stage")).missing).toEqual([{ field: "amount", missing: 12, total: 30 }]);
  });

  it("a sum_last with a gap on the day it uses says how many rows, and on which day", async () => {
    const [m] = (await run("last-amount")).missing;
    expect(m).toMatchObject({ field: "amount", days: [expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)] });
    expect(m.missing).toBe(m.total);
  });

  it("a sum_last under a cleaning filter reports the day the value uses, not a later one with no value", async () => {
    // the last day has one row with a value and one without; a later day has only a row without
    await admin("INSERT INTO crm.leads (id, created_at, amount, stage) VALUES (101, '2026-11-01', 5, 'won'), (102, '2026-11-01', NULL, 'won'), (103, '2026-11-02', NULL, 'won')", "pa_src");
    try {
      expect((await run("last-clean")).missing).toEqual([{ field: "amount", missing: 1, total: 2, days: ["2026-11-01"] }]);
    } finally {
      await admin("DELETE FROM crm.leads WHERE created_at >= '2026-11-01'", "pa_src");
    }
  });

  it("the SQL of the result is the widget's own query, and the extras take no audit row of their own", async () => {
    const r = await run("sum-amount");
    expect(r.sql).not.toContain("n_total");
    expect(r.sql).toContain('sum("amount")');
    const runs = (await svc.api("GET", "/api/v1/runs?kind=run&limit=200")).body.runs as { widgetId: string }[];
    const mine = runs.filter((x) => x.widgetId === "sum-amount");
    expect(mine).toHaveLength(2); // the run above and the one of the earlier test, one audit row each
  });
});
