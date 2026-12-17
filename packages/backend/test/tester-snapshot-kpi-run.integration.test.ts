import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { crmBody, createFixtures, startService, SUPER_SRC_URL, type Service } from "./api-harness.js";

/*
 * Black-box tests of snapshot-measures widget-run "A KpiCard run reports a partial last bucket" and the run of a sum_last widget through the service,
 * from the spec only. The harness table crm.leads has one lead every 9 days from 2026-01-24 to 2026-10-12 (30 rows, amount = id * 10).
 */
let svc: Service;
let dashId: string;
const layout = (row: number) => ({ col: 0, row, w: 4, h: 3 });
const widget = (id: string, component: string, props: object, query: object, row: number) => ({ id, component, props, query, layout: layout(row), confidence: 0.9 });
const q = (over: Record<string, unknown>) => ({ source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 120, ...over });
const bucketed = (bucket: string, measures: object[] = [{ agg: "count", alias: "n" }]) =>
  q({ measures, dimensions: [{ field: "created_at", alias: "period", bucket }], orderBy: [{ by: "period", dir: "asc" }], limit: 120 });
const SNAP = { agg: "sum_last", field: "amount", dateField: "created_at", alias: "mrr" };
const run = async (id: string) => (await svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/${id}/run`)).body;
const kpi = { title: "K", polarity: "higher_is_better" };

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const widgets = [
    widget("kpi-month", "KpiCard", kpi, bucketed("month"), 0),
    widget("kpi-week", "KpiCard", kpi, bucketed("week"), 3),
    widget("kpi-quarter", "KpiCard", kpi, bucketed("quarter"), 6),
    widget("kpi-year", "KpiCard", kpi, bucketed("year"), 9),
    widget("kpi-day", "KpiCard", kpi, bucketed("day"), 12),
    widget("kpi-snap", "KpiCard", kpi, bucketed("month", [SNAP]), 15),
    widget("kpi-none", "KpiCard", kpi, q({ limit: 1 }), 18),
    widget("line-snap", "LineChart", { title: "L" }, bucketed("month", [SNAP]), 21),
    widget("kpi-snap-total", "KpiCard", kpi, q({ measures: [SNAP], limit: 1 }), 24),
  ];
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Snap", widgets } });
  expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
  dashId = d.body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("partialBuckets of a KpiCard run", () => {
  it("a KPI by month on data until 12 Oct: the last bucket is partial, until 2026-10-12", async () => {
    const r = await run("kpi-month");
    expect(r.partialBuckets).toMatchObject({ last: true, until: "2026-10-12" });
  });
  it("week, quarter and year buckets report it too", async () => {
    for (const id of ["kpi-quarter", "kpi-year"]) expect((await run(id)).partialBuckets, id).toMatchObject({ last: true, until: "2026-10-12" });
    expect((await run("kpi-week")).partialBuckets).toBeDefined(); // 12 Oct is a Monday: the week of the 12th is cut
    expect((await run("kpi-week")).partialBuckets.last).toBe(true);
  });
  it("a day bucket: nothing is partial", async () => {
    const p = (await run("kpi-day")).partialBuckets;
    expect(p === undefined || (p.first === false && p.last === false)).toBe(true);
  });
  it("a KPI with no bucket reports nothing partial", async () => {
    const p = (await run("kpi-none")).partialBuckets;
    expect(p === undefined || p.last !== true).toBe(true);
  });
  it("a LineChart reports it as before", async () => {
    expect((await run("line-snap")).partialBuckets).toMatchObject({ last: true, until: "2026-10-12" });
  });
});

describe("a sum_last widget through the service", () => {
  const truth = async (): Promise<number[]> => {
    const c = new pg.Client({ connectionString: SUPER_SRC_URL });
    await c.connect();
    try {
      // own SQL: the sum of amount on the last day with data of each month
      const r = await c.query(
        `SELECT sum(amount)::float AS v FROM crm.leads p WHERE date_trunc('day', created_at) = (SELECT max(date_trunc('day', x.created_at)) FROM crm.leads x WHERE date_trunc('month', x.created_at) = date_trunc('month', p.created_at)) GROUP BY date_trunc('month', created_at) ORDER BY date_trunc('month', created_at)`,
      );
      return r.rows.map((x) => Number(x.v));
    } finally {
      await c.end();
    }
  };
  it("the monthly values are the sum on each month's last day with data", async () => {
    const want = await truth();
    expect(want.length).toBe(10);
    const r = await run("line-snap");
    expect(r.rowCount).toBe(10);
    expect(r.rows.map((x: Record<string, unknown>) => Number(x["mrr"]))).toEqual(want);
  });
  it("the value of a month is far from the sum of the month (a level is not summed over days)", async () => {
    const r = await run("line-snap");
    expect(Math.max(...r.rows.map((x: Record<string, unknown>) => Number(x["mrr"])))).toBeLessThanOrEqual(300);
  });
  it("with no dimension the one value is the last day of the whole data (lead 30, amount 300)", async () => {
    const r = await run("kpi-snap-total");
    expect(r.rowCount).toBe(1);
    expect(Number(r.rows[0]["mrr"])).toBe(300);
  });
  it("the SQL tab is the query that made the number, one SELECT", async () => {
    const r = await run("line-snap");
    expect(r.sql).toMatch(/^\s*SELECT/i);
    expect(r.sql).not.toContain(";");
  });
});
