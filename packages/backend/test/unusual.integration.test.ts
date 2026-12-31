import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, crmBody, createFixtures, startService, type Service } from "./api-harness.js";

let svc: Service;
let dashId: string;
const run = async (id: string) => (await svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/${id}/run`)).body;
const q = (over: Record<string, unknown>) => ({ source: "crm", table: "desk", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 20, ...over });
const widget = (id: string, query: object, row: number) => ({ id, component: "KpiCard", props: { title: id }, query, layout: { col: 0, row, w: 4, h: 3 }, confidence: 0.9 });

beforeAll(async () => {
  await createFixtures();
  // 100 rows: 3 opened after today, 4 waited 99999 minutes, 2 cost 9999 in a 16-bit column
  await admin(
    `CREATE TABLE crm.desk (opened timestamp, waited integer, cost smallint);
     INSERT INTO crm.desk SELECT timestamp '2026-01-01' + i * interval '1 day', 2880, 5 FROM generate_series(1, 91) i;
     INSERT INTO crm.desk SELECT current_date + i + time '10:00', 10, 5 FROM generate_series(1, 3) i;
     INSERT INTO crm.desk SELECT timestamp '2026-01-01', 99999, 9999 FROM generate_series(1, 2);
     INSERT INTO crm.desk SELECT timestamp '2026-01-01', 99999, 5 FROM generate_series(1, 2);
     INSERT INTO crm.desk VALUES (current_date + time '23:59', 1, 5), (NULL, NULL, NULL);
     GRANT SELECT ON crm.desk TO pa_reader`,
    "pa_src",
  );
  svc = await startService();
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const widgets = [
    widget("avg-wait", q({ measures: [{ agg: "avg", field: "waited", alias: "a" }], dimensions: [{ field: "opened", alias: "m", bucket: "month" }] }), 0),
    widget("sum-cost", q({ measures: [{ agg: "sum", field: "cost", alias: "t" }] }), 3),
    widget("past-only", q({ filters: [{ field: "opened", op: "lte", value: "2026-04-30" }] }), 6),
  ];
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Desk", widgets } });
  expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
  dashId = d.body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("unusual rows in the run result", () => {
  it("a KPI that reads no date says the future rows when another widget reads the date, under its own filters", async () => {
    // "sum-cost" reads no date; "avg-wait" reads `opened`
    const d = await svc.api("GET", `/api/v1/dashboards/${dashId}`);
    const count = widget("count", q({ filters: [{ field: "waited", op: "eq", value: 10 }] }), 9);
    const month = widget("by-month", q({ dimensions: [{ field: "opened", alias: "m", bucket: "month" }] }), 12);
    for (const [others, found] of [[[month], [expect.objectContaining({ kind: "after_today", column: "opened", count: 3 })]], [[], undefined]] as const) {
      const made = await svc.api("POST", "/api/v1/dashboards", { sourceId: d.body.sourceId, dashboard: { version: 2, title: "Count", widgets: [count, ...others] } });
      expect((await svc.api("POST", `/api/v1/dashboards/${made.body.id}/widgets/count/run`)).body.unusual).toEqual(found);
    }
  });
  it("rows after today (not the one later today) and the nines under the average", async () => {
    const r = await run("avg-wait");
    expect(r.unusual).toEqual([
      { kind: "after_today", column: "opened", count: 3, from: expect.any(String), to: expect.any(String) },
      { kind: "nines", column: "waited", value: 99999, count: 4, agg: "avg" },
    ]);
    expect(r.sql).not.toContain("99999");
  });
  it("9999 in a 16-bit column is found", async () => {
    // a KpiCard with no date also says the future rows of `opened`, which "avg-wait" reads
    expect((await run("sum-cost")).unusual).toEqual([expect.objectContaining({ kind: "after_today", column: "opened", count: 3 }), { kind: "nines", column: "cost", value: 9999, count: 2, agg: "sum" }]);
  });
  it("a filter that leaves the rows out, and clean data, give no field", async () => {
    expect((await run("past-only")).unusual).toBeUndefined();
  });
});
