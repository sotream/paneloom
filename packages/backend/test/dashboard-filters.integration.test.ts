import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, startService, type Service } from "./api-harness.js";

let svc: Service;
let dashId: string;
const L = (row: number, w = 3, h = 2) => ({ col: 0, row, w, h });
const q = (over: Record<string, unknown> = {}) => ({ source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 20, ...over });
const kpi = (id: string, query: object, row: number) => ({ id, component: "KpiCard", props: { title: id }, query, layout: L(row), confidence: 0.9 });
const filter = (id: string, control: string, field: string, label: string, col: number, extra: object = {}) => ({
  id, component: "Filter", props: { label, control, ...extra }, query: q({ measures: [], dimensions: [{ field, alias: field }], limit: 50 }), layout: { col, row: 0, w: 2, h: 1 }, confidence: 0.9,
});
const run = async (id: string, filters?: unknown[]) => svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/${id}/run`, filters ? { filters } : undefined);
const stage = (value: unknown) => [{ filterId: "stage-f", value }];

beforeAll(async () => {
  await createFixtures();
  // leads: ids 1..30, stage new/qualified/won/lost by id % 4 (won 8: ids 2,6,...,30), amount id*10, created 2026-01-15 + id * 9 days
  await admin("UPDATE crm.leads SET amount = NULL WHERE id <= 12; CREATE TABLE crm.notes (id integer, body text); INSERT INTO crm.notes VALUES (1, 'a'); GRANT SELECT ON crm.notes TO pa_reader; CREATE TABLE crm.tags (tag text); INSERT INTO crm.tags SELECT 'a' FROM generate_series(1, 20); INSERT INTO crm.tags VALUES ('b'), ('c'), (NULL); GRANT SELECT ON crm.tags TO pa_reader", "pa_src");
  svc = await startService();
  const src = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
  const widgets = [
    filter("stage-f", "select", "stage", "Stage", 0),
    filter("stage-m", "multiselect", "stage", "Stages", 2),
    filter("when", "date_range", "created_at", "Created", 4),
    filter("amount-f", "select", "amount", "Amount", 6),
    filter("only-other", "select", "stage", "Other stage", 8, { targets: ["leads-by-stage"] }),
    kpi("count-all", q(), 2),
    kpi("count-won", q({ filters: [{ field: "stage", op: "eq", value: "won" }] }), 4),
    kpi("sum-amount", q({ measures: [{ agg: "sum", field: "amount", alias: "total" }], limit: 1 }), 6),
    kpi("notes-count", q({ table: "notes" }), 8),
    { id: "leads-by-stage", component: "BarChart", props: { title: "By stage" }, query: q({ dimensions: [{ field: "stage", alias: "stage" }] }), layout: L(10, 4, 3), confidence: 0.9 },
  ];
  const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Filters", widgets } });
  expect(d.status, JSON.stringify(d.body).slice(0, 400)).toBe(201);
  dashId = d.body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("dashboard filters on a run", () => {
  it("a KPI whose result has no stage column follows a select filter", async () => {
    const r = await run("count-all", stage("won"));
    expect(r.status).toBe(200);
    expect(r.body.rows[0].n).toBe(8);
    expect(r.body.columns.map((c: { alias: string }) => c.alias)).toEqual(["n"]);
    expect(r.body.dashboardFilters).toEqual({ applied: [{ filterId: "stage-f", field: "stage", text: "Stage is won" }], skipped: [] });
  });

  it("no body, and an empty value, are the widget's own query with no dashboardFilters", async () => {
    const a = await run("count-all");
    expect(a.body.rows[0].n).toBe(30);
    expect(a.body.dashboardFilters).toBeUndefined();
    const b = await run("count-all", stage(""));
    expect(b.body.rows[0].n).toBe(30);
    expect(b.body.dashboardFilters).toBeUndefined();
  });

  it("multiselect, no value, and a date range on a timestamp column", async () => {
    expect((await run("count-all", [{ filterId: "stage-m", value: ["new", "lost"] }])).body.rows[0].n).toBe(14);
    expect((await run("count-all", [{ filterId: "stage-f", value: null }])).body.rows[0].n).toBe(0);
    // ids 2..8 are created from 2026-02-02 to 2026-03-28
    const r = await run("count-all", [{ filterId: "when", value: { from: "2026-02-01", to: "2026-03-28" } }]);
    expect(r.body.rows[0].n).toBe(7);
    expect(r.body.dashboardFilters.applied[0].text).toBe("Created is from 1 Feb 2026 to 28 Mar 2026");
    expect((await run("count-all", [{ filterId: "when", value: { from: "2026-02-01", to: "2026-03-27" } }])).body.rows[0].n).toBe(6);
  });

  it("the widget's own filters stay and are ANDed", async () => {
    const r = await run("count-won", [{ filterId: "stage-m", value: ["new", "lost"] }]);
    expect(r.body.rows[0].n).toBe(0);
  });

  it("a number column converts the value; a bad number is a type mismatch and runs the widget as before", async () => {
    expect((await run("count-all", [{ filterId: "amount-f", value: "200" }])).body.rows[0].n).toBe(1);
    const r = await run("count-all", [{ filterId: "amount-f", value: "abc" }]);
    expect(r.body.rows[0].n).toBe(30);
    expect(r.body.dashboardFilters).toEqual({ applied: [], skipped: [{ filterId: "amount-f", reason: "type_mismatch", columnType: "number" }] });
  });

  it("skipped: not a target, and a table without the column", async () => {
    const a = await run("count-all", [{ filterId: "only-other", value: "won" }]);
    expect(a.body.rows[0].n).toBe(30);
    expect(a.body.dashboardFilters.skipped).toEqual([{ filterId: "only-other", reason: "not_a_target" }]);
    const b = await run("notes-count", stage("won"));
    expect(b.body.rows[0].n).toBe(1);
    expect(b.body.dashboardFilters.skipped).toEqual([{ filterId: "stage-f", reason: "column_not_in_table" }]);
  });

  it("a column hidden by Settings is never filtered on", async () => {
    expect((await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["stage"] })).status).toBe(200);
    const r = await run("count-all", stage("won"));
    expect(r.body.rows[0].n).toBe(30);
    expect(r.body.dashboardFilters.skipped).toEqual([{ filterId: "stage-f", reason: "column_hidden" }]);
    expect(r.body.sql).not.toContain("stage");
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });

  it("the extras follow the filter: missing values are counted among the filtered rows", async () => {
    // won ids 2,6,10,14,...,30 (8 rows); ids 2, 6 and 10 have no amount
    const r = await run("sum-amount", stage("won"));
    expect(r.body.missing).toEqual([{ field: "amount", missing: 3, total: 8 }]);
    expect(r.body.rows[0].total).toBe(14 * 10 + 18 * 10 + 22 * 10 + 26 * 10 + 30 * 10);
  });

  it("the SQL is the SQL that ran; the stored widget and its version do not change; one audit row per run", async () => {
    const before = (await svc.api("GET", `/api/v1/dashboards/${dashId}`)).body;
    const r = await run("count-all", stage("won"));
    expect(r.body.sql).toContain('"stage" = $1');
    expect(r.body.params).toEqual(["won", 20]);
    const after = (await svc.api("GET", `/api/v1/dashboards/${dashId}`)).body;
    expect(after.version).toBe(before.version);
    expect(JSON.stringify(after.dashboard)).toBe(JSON.stringify(before.dashboard));
    const runs = (await svc.api("GET", `/api/v1/runs?kind=run&limit=200`)).body.runs as { widgetId: string; sql?: string }[];
    const mine = runs.filter((x) => x.widgetId === "count-all" && x.sql?.includes('"stage" = $1'));
    expect(mine.length).toBeGreaterThanOrEqual(1);
  });

  it("a Filter widget's own run takes no dashboard filter and reports none", async () => {
    const r = await run("stage-m", stage("won"));
    expect(r.status).toBe(200);
    expect(r.body.dashboardFilters).toBeUndefined();
    expect(r.body.rowCount).toBe(4); // the options are never narrowed by a dashboard filter: all 4 distinct stages (30 rows before the Filter ran as SELECT DISTINCT)
  });

  it("bad filters are a 400 before anything runs or a budget unit is taken", async () => {
    const before = ((await svc.api("GET", `/api/v1/runs?kind=run&limit=200`)).body.runs as unknown[]).length;
    const a = await run("count-all", [{ filterId: "nope", value: "x" }]);
    expect(a.status).toBe(400);
    expect(a.body.error).toBe("invalid_filters");
    expect(a.body.issues[0].path).toBe("/filters/0/filterId");
    expect((await run("count-all", [{ filterId: "when", value: { from: "2026-03-01", to: "2026-02-01" } }])).status).toBe(400);
    const after = ((await svc.api("GET", `/api/v1/runs?kind=run&limit=200`)).body.runs as unknown[]).length;
    expect(after).toBe(before);
  });
});

describe("Copy for AI with dashboard filters", () => {
  const copy = (filters?: unknown[]) => svc.api("POST", `/api/v1/dashboards/${dashId}/widgets/count-all/copy`, filters ? { filters } : undefined);
  it("adds the line and the SQL with the condition; nothing without filters; a skipped filter adds nothing", async () => {
    const a = await copy(stage("won"));
    expect(a.status).toBe(200);
    expect(a.body.forAi).toContain("Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): Stage is won");
    expect(a.body.sql).toContain("'won'");
    expect(a.body.parts.filters).toEqual(["Stage is won"]);
    const b = await copy();
    expect(b.body.parts.filters).toEqual([]);
    expect(b.body.forAi).not.toContain("Dashboard filter");
    const c = await copy([{ filterId: "only-other", value: "won" }]);
    expect(c.body.forAi).not.toContain("Dashboard filter");
  });
  it("a hidden column is never in the text", async () => {
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["stage"] });
    const a = await copy(stage("won"));
    expect(a.body.forAi).not.toContain("Dashboard filter");
    expect(a.body.parts.filters).toEqual([]);
    await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
  });
});

describe("the values of a Filter", () => {
  it("are distinct: limit counts values, not rows, and Copy SQL says SELECT DISTINCT; another widget is not made distinct", async () => {
    const src = (await svc.api("GET", `/api/v1/dashboards/${dashId}`)).body.sourceId as string;
    const tag = { ...filter("tag-f", "select", "tag", "Tag", 0), query: q({ table: "tags", measures: [], dimensions: [{ field: "tag", alias: "tag" }], limit: 5 }) };
    const rows = { id: "tag-rows", component: "DataTable", props: { title: "Tag rows", columns: [{ field: "tag", label: "Tag", type: "text", priority: 1 }] }, query: q({ table: "tags", measures: [], dimensions: [{ field: "tag", alias: "tag" }], limit: 100 }), layout: L(2, 4, 3), confidence: 0.9 };
    const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Tags", widgets: [tag, rows] } });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    const r = await svc.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/tag-f/run`);
    const values = (r.body.rows as { tag: string | null }[]).map((x) => x.tag);
    expect(values).toEqual(["a", "b", "c", null]); // 20 rows of "a" come first; limit 5 would have shown only "a"; A to Z, the empty value last
    expect(r.body.truncated).toBe(false);
    expect(r.body.sql).toMatch(/^SELECT DISTINCT /);
    expect(r.body.displaySql).toMatch(/^SELECT DISTINCT\n\s+"tag"/);
    const copy = await svc.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/tag-f/copy`);
    expect(copy.body.sql).toMatch(/^SELECT DISTINCT\n/);
    const t = await svc.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/tag-rows/run`);
    expect(t.body.sql).not.toMatch(/DISTINCT/);
    expect(t.body.rowCount).toBe(23); // records stay records
  });

  it("a Filter is ordered A to Z whatever it stores, asks for one row more than its limit, and says truncated only when the extra row came", async () => {
    const src = (await svc.api("GET", `/api/v1/dashboards/${dashId}`)).body.sourceId as string;
    const f = (id: string, field: string, limit: number, extra: object = {}) => ({ ...filter(id, "select", field, id, 0), query: q({ measures: [], dimensions: [{ field, alias: field }], limit, ...extra }) });
    const widgets = [
      f("ids-cut", "id", 5), f("ids-exact", "id", 30), f("ids-desc", "id", 3, { orderBy: [{ by: "id", dir: "desc" }] }),
      f("ids-won", "id", 3, { filters: [{ field: "stage", op: "eq", value: "won" }] }), f("stage-all", "stage", 50), f("ids-max", "id", 10000),
    ].map((w, i) => ({ ...w, layout: { col: i % 4 * 2, row: Math.floor(i / 4), w: 2, h: 1 } }));
    const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Cut", widgets } });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    const r = async (id: string) => (await svc.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/${id}/run`)).body;
    const ids = (b: { rows: { id: number }[] }) => b.rows.map((x) => x.id);
    const cut = await r("ids-cut");
    expect(ids(cut)).toEqual([1, 2, 3, 4, 5]);
    expect([cut.rowCount, cut.truncated, cut.params]).toEqual([5, true, [6]]); // the database was asked for 6
    expect(cut.sql).toMatch(/ORDER BY "id" ASC NULLS LAST LIMIT \$1$/);
    const exact = await r("ids-exact");
    expect([exact.rowCount, exact.truncated, exact.params]).toEqual([30, false, [31]]); // exactly the limit: not cut
    const desc = await r("ids-desc");
    expect(ids(desc)).toEqual([1, 2, 3]); // the stored descending order is not used: the first values, A to Z
    expect(desc.sql).toMatch(/ASC/);
    const stored = (await svc.api("GET", `/api/v1/dashboards/${d.body.id}`)).body.dashboard.widgets.find((w: { id: string }) => w.id === "ids-desc");
    expect(stored.query.orderBy).toEqual([{ by: "id", dir: "desc" }]); // the stored query is unchanged
    const won = await r("ids-won");
    expect([ids(won), won.truncated]).toEqual([[2, 6, 10], true]); // under the Filter's own condition: 8 won leads, 3 listed
    expect((await r("stage-all")).truncated).toBe(false);
    const max = await r("ids-max");
    expect([max.rowCount, max.truncated, max.params]).toEqual([30, false, [10001]]); // the largest limit a query may name still gets its extra row
    const copy = await svc.api("POST", `/api/v1/dashboards/${d.body.id}/widgets/ids-cut/copy`);
    expect(copy.body.sql).toMatch(/SELECT DISTINCT[\s\S]*ORDER BY "id" ASC/);
  });

describe("a date range replaces the period", () => {
  const day = (id: number) => new Date(Date.UTC(2026, 0, 15) + id * 9 * 86_400_000).toISOString().slice(0, 10); // created_at of lead `id` (30 leads)
  const inRange = (from: string, to: string) => Array.from({ length: 30 }, (_, k) => k + 1).filter((id) => day(id) >= from && day(id) <= to).length;
  let dash: string;
  const period = (from: string, to: string) => ({ field: "created_at", op: "between", value: [from, to] });
  const card = (id: string, over: Record<string, unknown>, row: number) => kpi(id, q({ filters: [period("2026-01-01", "2026-01-31")], ...over }), row);
  const dateFilter = (id: string, field: string, col: number) => ({ ...filter(id, "date_range", field, "When", col), query: q({ measures: [], dimensions: [{ field, alias: field }], limit: 50 }) });
  const runDash = async (id: string, from?: string, to?: string) => (await svc.api("POST", `/api/v1/dashboards/${dash}/widgets/${id}/run`, from ? { filters: [{ filterId: "when", value: { from, ...(to && { to }) } }] } : undefined)).body;

  beforeAll(async () => {
    const src = (await svc.api("GET", `/api/v1/dashboards/${dashId}`)).body.sourceId as string;
    const widgets = [
      dateFilter("when", "created_at", 0),
      card("count-period", {}, 2),
      card("count-bucketed", { dimensions: [{ field: "created_at", alias: "m", bucket: "month" }], orderBy: [{ by: "m", dir: "asc" }], limit: 12 }, 4),
      card("sum-period", { measures: [{ agg: "sum", field: "amount", alias: "total" }], limit: 1 }, 6),
      kpi("count-all", q(), 8),
      kpi("notes-count", q({ table: "notes" }), 10),
    ];
    const d = await svc.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { version: 2, title: "Dates", widgets } });
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(201);
    dash = d.body.id;
  });

  it("the date Filter's own run is one min/max aggregate: no rows, the bounds of its column", async () => {
    const r = await runDash("when");
    expect([r.rows, r.rowCount, r.truncated]).toEqual([[], 0, false]);
    expect(r.dataBounds).toEqual({ column: "created_at", min: day(1), max: day(30) });
    expect(r.sql).toMatch(/min\("created_at"\)/);
    expect(r.sql).not.toMatch(/DISTINCT/);
  });

  it("a widget with a period: the range replaces it, on the widget's own column; the run says which period ran", async () => {
    const own = await runDash("count-period");
    expect(own.rows[0].n).toBe(inRange("2026-01-01", "2026-01-31")); // the AI's period, no date filter
    expect(own.dashboardFilters).toBeUndefined();
    const r = await runDash("count-period", "2026-02-01", "2026-04-30");
    expect(r.rows[0].n).toBe(inRange("2026-02-01", "2026-04-30"));
    expect(r.rows[0].n).toBeGreaterThan(0); // an AND with January would have been empty
    expect(r.dashboardFilters.applied[0]).toMatchObject({ filterId: "when", field: "created_at", period: { field: "created_at", from: "2026-02-01", to: "2026-04-30" } });
    expect(r.params).toContain("2026-02-01");
    expect(r.params).not.toContain("2026-01-01"); // the old period is gone from the SQL that ran
    expect(JSON.stringify((await svc.api("GET", `/api/v1/dashboards/${dash}`)).body.dashboard.widgets.find((w: { id: string }) => w.id === "count-period").query.filters)).toContain("2026-01-01"); // the stored widget is not changed
  });

  it("a widget under a range carries the table's bounds, also when the range is wholly outside the data (a count of 0 is still a row)", async () => {
    const outside = await runDash("count-period", "2027-01-01", "2027-01-31");
    expect(outside.rows[0].n).toBe(0);
    expect(outside.dataBounds).toEqual({ column: "created_at", min: day(1), max: day(30) });
    expect(outside.dashboardFilters.applied[0].period).toEqual({ field: "created_at", from: "2027-01-01", to: "2027-01-31" });
    expect(outside.comparison.previous.value).toBe(0); // the 31 days before are empty too
    expect((await runDash("count-period", "2026-02-01", "2026-04-30")).dataBounds).toEqual({ column: "created_at", min: day(1), max: day(30) }); // inside the data too
    expect((await runDash("count-period")).dataBounds).toBeUndefined(); // no range: only an empty result with a period has them
  });

  it("a widget without a period but with the Filter's column is filtered on it; one without either is skipped", async () => {
    const all = await runDash("count-all", "2026-02-01", "2026-04-30");
    expect(all.rows[0].n).toBe(inRange("2026-02-01", "2026-04-30"));
    expect(all.dashboardFilters.applied[0]).not.toHaveProperty("period");
    const notes = await runDash("notes-count", "2026-02-01", "2026-04-30");
    expect(notes.rows[0].n).toBe(1);
    expect(notes.dashboardFilters.skipped).toEqual([{ filterId: "when", reason: "column_not_in_table" }]);
  });

  it("a KPI under a range compares with the previous period of the same length (a card with no bucket: one query; a bucketed card: also the range total)", async () => {
    // 1 Mar to 31 Mar (31 days): the previous period is 29 Jan to 28 Feb
    const r = await runDash("count-period", "2026-03-01", "2026-03-31");
    expect(r.comparison).toEqual({ previous: { from: "2026-01-29", to: "2026-02-28", value: inRange("2026-01-29", "2026-02-28") } });
    const b = await runDash("count-bucketed", "2026-03-01", "2026-03-31");
    expect(b.comparison.total).toBe(inRange("2026-03-01", "2026-03-31")); // the total over the range, not a bucket
    expect(b.comparison.previous.value).toBe(inRange("2026-01-29", "2026-02-28"));
    expect(b.sql).toMatch(/date_trunc/); // the main query is still the buckets
    expect((await runDash("count-period", "2026-03-01")).comparison).toBeUndefined(); // a range with one end has no length
    expect((await runDash("count-period")).comparison).toBeUndefined(); // no range
    expect((await runDash("notes-count", "2026-03-01", "2026-03-31")).comparison).toBeUndefined(); // skipped: no comparison
  });
});
});
