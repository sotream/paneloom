import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, SANDBOX_WRITER, SRC_URL, startService, type Service } from "./api-harness.js";
import { DATABASE_URL, waitFor, withClient } from "./helpers.js";

/*
 * Black-box tests written by the tester from openspec/changes/replace-csv-source only (source-replace, sources-api, roles, csv-loader).
 * Not fitted to the implementation. A difference from the spec is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;

const CSV = "text/csv";
const TSV = "text/tab-separated-values";
const upload = (name: string, body: string, headers: Record<string, string> = {}) =>
  s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: { "content-type": CSV, ...headers } });
const put = (id: string, body: string, q = "", headers: Record<string, string> = {}) =>
  s.api("PUT", `/api/v1/sources/${id}/csv${q}`, undefined, { raw: body, headers: { "content-type": CSV, ...headers } });
const preview = (id: string, body: string, headers: Record<string, string> = {}) =>
  s.api("POST", `/api/v1/sources/${id}/csv/preview`, undefined, { raw: body, headers: { "content-type": CSV, ...headers } });

const BASE = "id,region,amount\n1,north,10\n2,south,20\n";

let row = 0;
const layout = () => ({ col: 0, row: (row += 4), w: 6, h: 4 });
const q = (src: Any, o: Record<string, unknown>) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const kpi = (src: Any, id: string, title: string, measures: unknown[]) => ({ id, component: "KpiCard", props: { title }, query: q(src, { measures, limit: 1 }), layout: { col: 0, row: (row += 4), w: 3, h: 2 }, confidence: 0.9 });
const bar = (src: Any, id: string, title: string, field: string, measure: unknown) => ({
  id, component: "BarChart", props: { title }, query: q(src, { measures: [measure], dimensions: [{ field, alias: field }] }), layout: layout(), confidence: 0.9,
});
const filter = (src: Any, id: string, label: string, field: string) => ({ id, component: "Filter", props: { label, control: "select" }, query: q(src, { dimensions: [{ field, alias: field }] }), layout: { col: 0, row: (row += 4), w: 3, h: 1 }, confidence: 0.7 });
const SUM_AMOUNT = { agg: "sum", field: "amount", alias: "total" };
const COUNT = { agg: "count", alias: "n" };

const dash = async (src: Any, title: string, widgets: unknown[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body;
};
const sandbox = async <T>(fn: (c: pg.Client) => Promise<T>) => {
  const c = new pg.Client({ connectionString: SANDBOX_WRITER });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
};
const csvSchemas = () => sandbox(async (c) => (await c.query("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'csv_%' ORDER BY 1")).rows.map((r) => r.nspname as string));
const replaceAudits = () => withClient(async (c) => (await c.query("SELECT * FROM audit WHERE kind = 'replace' ORDER BY 1")).rows);
const sourceRow = (id: string) => withClient(async (c) => (await c.query("SELECT * FROM sources WHERE id = $1", [id])).rows[0] as Any);
const runWidget = (dashId: string, widgetId: string) => s.api("POST", `/api/v1/dashboards/${dashId}/widgets/${widgetId}/run`, {});

beforeAll(async () => {
  await createFixtures();
  s = await startService();
});
afterAll(async () => {
  await s?.stop();
});

describe("upload accepts TSV", () => {
  it("text/tab-separated-values and text/csv with the same tab separated body", async () => {
    for (const [ct, name] of [[TSV, "Tsv a"], [CSV, "Tsv b"], [`${TSV}; charset=utf-8`, "Tsv c"]] as const) {
      const r = await upload(name, "id\tname\n1\ta\n2\tb\n", { "content-type": ct, "x-paneloom-filename": "data.tsv" });
      expect(r.status, ct).toBe(201);
      expect(r.body.dataset.rowCount).toBe(2);
      expect(r.body.dataset.columns.map((c: Any) => c.name)).toEqual(["id", "name"]);
    }
    expect((await upload("Tsv d", "id\n1\n", { "content-type": "text/plain" })).status).toBe(415);
  });
});

describe("preview", () => {
  it("compares by sanitised name, adds and removes; changes nothing", async () => {
    const src = (await upload("Prev one", BASE)).body;
    await dash(src, "Uses region and amount", [bar(src, "w1", "Revenue by region", "region", SUM_AMOUNT)]);
    const schemas = await csvSchemas();
    const audits = (await replaceAudits()).length;
    const r = await preview(src.id, "ID,Region,Amount,Notes\n1,n,1,x\n2,s,2,y\n3,e,3,z\n");
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(["affected", "columns", "dashboards", "previousRows", "rows"]);
    expect(r.body.rows).toBe(3);
    expect(r.body.previousRows).toBe(2);
    expect(r.body.columns.kept).toEqual(["id", "region", "amount"]);
    expect(r.body.columns.added).toEqual(["notes"]);
    expect(r.body.columns.removed).toEqual([]);
    expect(r.body.columns.retyped).toEqual([]);
    expect(r.body.affected).toBe(0);
    expect(r.body.dashboards).toHaveLength(1);
    expect(r.body.dashboards[0]).toMatchObject({ title: "Uses region and amount", widgets: [] });
    expect(await csvSchemas()).toEqual(schemas);
    expect((await replaceAudits()).length).toBe(audits);
    expect((await s.api("GET", `/api/v1/sources/${src.id}`)).body.dataset).toEqual(src.dataset);
  });

  it("the spec's preview: 3 rows, amount removed", async () => {
    const src = (await upload("Prev two", "id,name,amount\n1,a,10\n2,b,20\n")).body;
    const r = await preview(src.id, "id,name\n1,a\n2,b\n3,c\n");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ rows: 3, previousRows: 2, columns: { removed: ["amount"], added: [] } });
  });

  it("a missing used column, a retyped used column, a Filter, and widgets that are not affected", async () => {
    const src = (await upload("Prev three", "id,region,amount,status\n1,n,10,1\n2,s,20,2\n")).body;
    const d1 = await dash(src, "Sales", [
      bar(src, "rbr", "Revenue by region", "region", SUM_AMOUNT),
      kpi(src, "orders", "Orders", [{ agg: "count_distinct", field: "id", alias: "n" }]),
      kpi(src, "rows", "Rows", [COUNT]),
    ]);
    const d2 = await dash(src, "Filters", [filter(src, "region-filter", "Region", "region"), kpi(src, "total", "Total", [SUM_AMOUNT])]);
    const d3 = await dash(src, "Untouched", [kpi(src, "rows2", "Rows", [COUNT])]);
    // amount is now text (one cell n/a), region is gone
    const r = await preview(src.id, "id,amount,status\n1,n/a,1\n2,5,2\n");
    expect(r.status).toBe(200);
    expect(r.body.columns.removed).toEqual(["region"]);
    expect(r.body.columns.retyped).toEqual([{ name: "amount", from: "number", to: "text" }]);
    expect(r.body.columns.kept).toEqual(["id", "status"]);
    const byId = Object.fromEntries(r.body.dashboards.map((d: Any) => [d.id, d]));
    expect(byId[d1.id].widgets).toEqual([{ id: "rbr", title: "Revenue by region", type: "BarChart", columns: [{ name: "amount", problem: "type_changed" }, { name: "region", problem: "missing" }] }]); // measures come before dimensions in a query
    expect(byId[d2.id].widgets).toEqual([
      { id: "region-filter", title: "Region", type: "Filter", columns: [{ name: "region", problem: "missing" }] },
      { id: "total", title: "Total", type: "KpiCard", columns: [{ name: "amount", problem: "type_changed" }] },
    ]);
    expect(byId[d3.id].widgets).toEqual([]);
    expect(r.body.affected).toBe(3);
    // newest change first
    expect(r.body.dashboards.map((d: Any) => d.id)).toEqual([d3.id, d2.id, d1.id]);
    expect(JSON.stringify(r.body)).not.toContain("n/a");
  });

  it("a removed column that nothing uses affects nothing", async () => {
    const src = (await upload("Prev four", BASE)).body;
    await dash(src, "Count only", [kpi(src, "c", "Count", [COUNT])]);
    const r = await preview(src.id, "id,region\n1,a\n");
    expect(r.body.columns.removed).toEqual(["amount"]);
    expect(r.body.affected).toBe(0);
  });

  it("errors of the file, in the spec's order of checks", async () => {
    const src = (await upload("Prev errors", BASE)).body;
    const e = await preview(src.id, "");
    expect(e.status).toBe(422);
    expect(e.body).toMatchObject({ error: "csv_invalid", reason: "csv_empty" });
    const cols = Array.from({ length: 201 }, (_, i) => `c${i}`).join(",");
    expect((await preview(src.id, `${cols}\n`)).body.reason).toBe("csv_too_many_columns");
    const m = await preview(src.id, "a,b\n1,2,3\n");
    expect(m.status).toBe(422);
    expect(m.body).toMatchObject({ reason: "csv_malformed", row: 2 });
    expect(JSON.stringify(m.body)).not.toContain("1,2,3");
    const big = await preview(src.id, "a\n" + "1\n".repeat(26214400));
    expect(big.status).toBe(413);
    expect(big.body.error).toBe("payload_too_large");
    const j = await preview(src.id, BASE, { "content-type": "application/json" });
    expect(j.status).toBe(415);
    expect(j.body.error).toBe("unsupported_media_type");
    expect((await preview(src.id, BASE, { "content-type": "text/csv; charset=utf-8" })).status).toBe(200);
    expect((await preview(src.id, "id\tregion\n1\tn\n", { "content-type": TSV })).status).toBe(200);
    expect((await preview(src.id, BASE, { "x-paneloom-filename": "whatever.tsv" })).status).toBe(200);
  }, 120_000);

  it("unknown id, an id that is not a UUID, a PostgreSQL source; 404 before 415", async () => {
    for (const id of ["00000000-0000-4000-8000-000000000000", "x"]) {
      const r = await preview(id, BASE);
      expect(r.status).toBe(404);
      expect(r.body.error).toBe("source_not_found");
    }
    expect((await preview("00000000-0000-4000-8000-000000000000", BASE, { "content-type": "application/json" })).status).toBe(404);
    const pgSrc = await s.api("POST", "/api/v1/sources", { name: "Pg", key: "pg_prev", type: "postgres", url: SRC_URL, schema: "crm" });
    expect(pgSrc.status).toBe(201);
    const r = await preview(pgSrc.body.id, BASE);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("source_not_csv");
    // the source is checked before the content type
    expect((await preview(pgSrc.body.id, BASE, { "content-type": "application/json" })).body.error).toBe("source_not_csv");
  });

  it("a dashboard whose stored version no longer reads is listed with no widgets", async () => {
    const src = (await upload("Prev broken", BASE)).body;
    const d = await dash(src, "Broken", [bar(src, "b", "B", "region", SUM_AMOUNT)]);
    const ok = await dash(src, "Fine", [bar(src, "f", "F", "region", SUM_AMOUNT)]);
    await withClient(async (c) => {
      const cols = (await c.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'dashboard_versions' AND data_type IN ('jsonb','json')")).rows;
      for (const { column_name } of cols) await c.query(`UPDATE dashboard_versions SET "${column_name}" = '{"version": 99, "nope": true}'::jsonb WHERE dashboard_id = $1`, [d.id]);
    });
    const r = await preview(src.id, "id\n1\n");
    expect(r.status).toBe(200);
    const byId = Object.fromEntries(r.body.dashboards.map((x: Any) => [x.id, x]));
    expect(byId[d.id].widgets).toEqual([]);
    expect(byId[ok.id].widgets).toHaveLength(1);
    expect(r.body.affected).toBe(1);
  });
});

describe("replace", () => {
  it("same columns: 200, counts, the same table, rows through a widget run, the dashboard unchanged", async () => {
    const src = (await upload("Same cols", "id,name,amount\n1,a,10\n2,b,20\n", { "x-paneloom-filename": "shop_orders.csv" })).body;
    const d = await dash(src, "D", [kpi(src, "total", "Total", [SUM_AMOUNT])]);
    const before = await s.api("GET", `/api/v1/dashboards/${d.id}`);
    const r = await put(src.id, "id,name,amount\n1,a,10\n2,b,20\n3,c,30\n");
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(["changes", "dashboards", "source"]);
    expect(r.body.dashboards).toEqual([]); // nothing broke: no dashboard is listed
    expect(r.body.changes).toEqual({ rows: 3, previousRows: 2, columnsKept: 3, columnsRetyped: 0, columnsAdded: 0, columnsRemoved: 0, widgetsAffected: 0 });
    expect(r.body.source.dataset.rowCount).toBe(3);
    expect(r.body.source.dataset.table).toBe(src.dataset.table);
    for (const k of ["id", "key", "name", "currency", "createdAt", "type"]) expect(r.body.source[k], k).toEqual(src[k]);
    const run = await runWidget(d.id, "total");
    expect(run.status).toBe(200);
    expect(Number(run.body.rows[0].total)).toBe(60);
    const after = await s.api("GET", `/api/v1/dashboards/${d.id}`);
    expect(after.body).toEqual(before.body);
  });

  it("the table name is kept whatever the file is called", async () => {
    const src = (await upload("Tn", BASE, { "x-paneloom-filename": "shop_orders.csv" })).body;
    expect(src.dataset.table).toBe("shop_orders");
    const r = await put(src.id, BASE, "", { "x-paneloom-filename": "Q4 export.tsv" });
    expect(r.status).toBe(200);
    const schema = JSON.stringify((await s.api("GET", `/api/v1/sources/${src.id}/schema`)).body);
    expect(schema).toContain("shop_orders");
    expect(schema).not.toContain("q4_export");
  });

  it("columns change when nothing uses the ones that go", async () => {
    const src = (await upload("Cols change", BASE)).body;
    await dash(src, "Count", [kpi(src, "c", "C", [COUNT])]);
    const r = await put(src.id, "id,region,amount,extra\n1,n,x,1\n");
    expect(r.status).toBe(200);
    expect(r.body.changes).toMatchObject({ columnsKept: 2, columnsRetyped: 1, columnsAdded: 1, columnsRemoved: 0, widgetsAffected: 0 });
    const r2 = await put(src.id, "only\n1\n");
    expect(r2.status).toBe(200);
    expect(r2.body.changes).toMatchObject({ columnsKept: 0, columnsAdded: 1, columnsRemoved: 4 });
    expect(r2.body.source.dataset.columns).toEqual([{ name: "only", type: "number" }]);
  });

  it("affected widgets need the exact number; the right number replaces; dashboards untouched", async () => {
    const src = (await upload("Affected", BASE)).body;
    const d = await dash(src, "Two use amount", [kpi(src, "a1", "A1", [SUM_AMOUNT]), bar(src, "a2", "A2", "region", SUM_AMOUNT), kpi(src, "ok", "Ok", [COUNT])]);
    const versions = await s.api("GET", `/api/v1/dashboards/${d.id}/versions`);
    const file = "id,region\n1,n\n2,s\n3,e\n";
    for (const qs of ["", "?affected=1", "?affected=3", "?affected=0"]) {
      const r = await put(src.id, file, qs);
      expect(r.status, qs).toBe(409);
      expect(r.body.error, qs).toBe("widgets_affected");
      expect(r.body.preview.affected, qs).toBe(2);
      expect(r.body.preview.columns.removed, qs).toEqual(["amount"]);
    }
    expect((await sourceRow(src.id)).dataset).toEqual(src.dataset);
    expect((await runWidget(d.id, "a1")).status).toBe(200);
    expect((await replaceAudits()).filter((a: Any) => a.source_id === src.id)).toHaveLength(0);
    const r = await put(src.id, file, "?affected=2");
    expect(r.status).toBe(200);
    expect(r.body.changes.widgetsAffected).toBe(2);
    expect(r.body.source.dataset.rowCount).toBe(3);
    // the answer names where to fix: one dashboard (the third one, which has no broken widget, is not listed), the 2 widgets with type
    expect(r.body.dashboards).toEqual([
      { id: d.id, title: "Two use amount", widgets: [
        { id: "a1", title: "A1", type: "KpiCard", columns: [{ name: "amount", problem: "missing" }] },
        { id: "a2", title: "A2", type: "BarChart", columns: [{ name: "amount", problem: "missing" }] },
      ] },
    ]);
    // nothing is fixed: same versions, the affected widget fails as a rejected query, the other works
    expect((await s.api("GET", `/api/v1/dashboards/${d.id}/versions`)).body).toEqual(versions.body);
    const bad = await runWidget(d.id, "a1");
    expect(bad.status).toBe(422);
    expect(bad.body.error).toBe("query_rejected");
    expect((await runWidget(d.id, "ok")).status).toBe(200);
    // the person can save the dashboard without the broken widgets
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    const kept = cur.dashboard.widgets.filter((w: Any) => w.id === "ok");
    const saved = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: kept } });
    expect(saved.status).toBe(200);
  });

  it("affected is optional and 0 is accepted when nothing is affected; a bad number is 400 at /affected before the file", async () => {
    const src = (await upload("Affected num", BASE)).body;
    expect((await put(src.id, BASE, "?affected=0")).status).toBe(200);
    expect((await put(src.id, BASE, "?affected=000000000")).status).toBe(200);
    for (const qs of ["?affected=x", "?affected=-1", "?affected=1234567890", "?affected=1.5", "?affected=", "?affected=1e3", "?affected=%201"]) {
      const r = await put(src.id, "", qs, { "content-type": "application/json" });
      expect(r.status, qs).toBe(400);
      expect(r.body.error, qs).toBe("invalid_request");
      expect(r.body.issues?.map((i: Any) => i.path), qs).toContain("/affected");
    }
  });

  it("a tab separated file", async () => {
    const src = (await upload("Tsv rep", BASE)).body;
    const r = await put(src.id, "id\tname\n1\ta\n", "", { "content-type": TSV });
    expect(r.status).toBe(200);
    expect(r.body.source.dataset.columns.map((c: Any) => c.name)).toEqual(["id", "name"]);
  });

  it("the same errors as the upload, and the old data stays (no new schema, no audit row)", async () => {
    const src = (await upload("Errors rep", BASE)).body;
    const schemas = await csvSchemas();
    const cols = Array.from({ length: 201 }, (_, i) => `c${i}`).join(",");
    const cases: [string, Record<string, string>, number, string?][] = [
      ["", {}, 422, "csv_empty"],
      [`${cols}\n1\n`, {}, 422, "csv_too_many_columns"],
      ["a,b\n1,2,3\n", {}, 422, "csv_malformed"],
      [BASE, { "content-type": "application/json" }, 415],
      ["a\n" + "1\n".repeat(26214400), {}, 413],
    ];
    for (const [body, headers, status, reason] of cases) {
      const r = await put(src.id, body, "", headers);
      expect(r.status, reason ?? String(status)).toBe(status);
      if (reason) expect(r.body.reason).toBe(reason);
    }
    expect((await sourceRow(src.id)).dataset).toEqual(src.dataset);
    expect(await csvSchemas()).toEqual(schemas);
    expect((await replaceAudits()).filter((a: Any) => a.source_id === src.id)).toHaveLength(0);
    expect((await s.api("GET", `/api/v1/sources/${src.id}/schema`)).status).toBe(200);
  }, 120_000);

  it("not CSV, not found", async () => {
    const pgSrc = await s.api("POST", "/api/v1/sources", { name: "Pg2", key: "pg_rep", type: "postgres", url: SRC_URL, schema: "crm" });
    const r = await put(pgSrc.body.id, BASE);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("source_not_csv");
    for (const id of ["00000000-0000-4000-8000-000000000000", "nope"]) {
      const n = await put(id, BASE);
      expect(n.status).toBe(404);
      expect(n.body.error).toBe("source_not_found");
    }
    // 404 and 409 come before the affected check
    expect((await put("00000000-0000-4000-8000-000000000000", BASE, "?affected=x")).status).toBe(404);
    expect((await put(pgSrc.body.id, BASE, "?affected=x")).status).toBe(409);
  });

  it("the old dataset is dropped after the commit; exactly one schema for the source", async () => {
    const src = (await upload("Drop old", BASE)).body;
    const srcDatasetId = (await sourceRow(src.id)).dataset_id;
    const before = await csvSchemas();
    const r = await put(src.id, BASE);
    expect(r.status).toBe(200);
    const after = await csvSchemas();
    expect(after.length).toBe(before.length);
    expect(after).not.toEqual(before);
    expect((await sourceRow(src.id)).dataset_id).not.toBe(srcDatasetId);
  });

  it("an old dataset that was already dropped by hand: 200 and nothing at error", async () => {
    const src = (await upload("Dropped by hand", BASE)).body;
    const ds = String((await sourceRow(src.id)).dataset_id);
    const schema = (await csvSchemas()).find((x) => x.endsWith(ds));
    expect(schema, `a csv_ schema for dataset ${ds}`).toBeDefined();
    await sandbox((c) => c.query(`DROP SCHEMA "${schema}" CASCADE`));
    const start = s.proc.stdout().length;
    const r = await put(src.id, BASE);
    expect(r.status).toBe(200);
    const errors = s.proc.stdout().slice(start).split("\n").filter((l) => /"level":(50|"error")/.test(l));
    expect(errors).toEqual([]);
  });

  it("audit: one ok row with the spec's text, no cell; refusals write nothing", async () => {
    const src = (await upload("Shop orders", "id,name\n1,a\n2,b\n")).body;
    const r = await put(src.id, "id,name,extra\n1,CANARY-CELL,x\n2,b,y\n3,c,z\n");
    expect(r.status).toBe(200);
    const runs = await s.api("GET", "/api/v1/runs?kind=replace");
    expect(runs.status).toBe(200);
    const list = (runs.body.runs ?? runs.body.items ?? runs.body) as Any[];
    const mine = list.filter((x: Any) => x.sourceId === src.id);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ status: "ok", dashboardId: null, text: "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)" });
    expect(JSON.stringify(mine)).not.toContain("CANARY-CELL");
    expect(JSON.stringify(mine)).not.toContain("extra");
    const bad = await s.api("GET", "/api/v1/runs?kind=nope");
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).toContain("Must be generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access or settings.");
  });

  it("nothing of the file in the log", async () => {
    const src = (await upload("Log canary", "id,canary_col\n1,a\n")).body;
    const start = s.proc.stdout().length + s.proc.stderr().length;
    const r = await put(src.id, "id,canary_col\n1,CANARY-CELL\n", "", { "x-paneloom-filename": "secret-name-canary.csv" });
    expect(r.status).toBe(200);
    await preview(src.id, "id,canary_col\n1,CANARY-CELL\n", { "x-paneloom-filename": "secret-name-canary.csv" });
    const log = (s.proc.stdout() + s.proc.stderr()).slice(start);
    for (const c of ["CANARY-CELL", "canary_col", "secret-name-canary"]) expect(log, c).not.toContain(c);
  });

  it("a failure in the transaction keeps the old data, drops the new dataset and writes an error audit row", async () => {
    const src = (await upload("Txn fail", BASE)).body;
    const d = await dash(src, "Txn", [kpi(src, "t", "T", [SUM_AMOUNT])]);
    const schemas = await csvSchemas();
    await withClient((c) =>
      c.query(`CREATE OR REPLACE FUNCTION tester_refuse_replace() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind = 'replace' AND NEW.status = 'ok' THEN RAISE EXCEPTION 'tester'; END IF; RETURN NEW; END $$;
               CREATE TRIGGER tester_refuse_replace BEFORE INSERT ON audit FOR EACH ROW EXECUTE FUNCTION tester_refuse_replace();`),
    );
    try {
      const r = await put(src.id, "id,region,amount\n1,n,100\n");
      expect(r.status).toBe(500);
      const rowNow = await sourceRow(src.id);
      expect(rowNow.dataset).toEqual(src.dataset);
      expect(await csvSchemas()).toEqual(schemas);
      const run = await runWidget(d.id, "t");
      expect(run.status).toBe(200);
      expect(Number(run.body.rows[0].total)).toBe(30);
      const errs = (await replaceAudits()).filter((a: Any) => a.source_id === src.id);
      expect(errs.map((a: Any) => a.status)).toEqual(["error"]);
      expect(errs[0].text).toBe("Replacing the file of Txn fail failed");
    } finally {
      await withClient((c) => c.query("DROP TRIGGER IF EXISTS tester_refuse_replace ON audit; DROP FUNCTION IF EXISTS tester_refuse_replace();"));
    }
  });
});

describe("races (the test holds the source row lock)", () => {
  /** Locks the source row in a transaction of its own until `release` is called. */
  /** Holds the source row in a transaction of the test. `SHARE` still makes a replacement (FOR UPDATE) wait, and lets a
   *  dashboard create through: since per-resource-access 1e-b a create takes FOR SHARE on the source row (design 18). */
  const holdRow = async (id: string, mode: "NO KEY UPDATE" | "SHARE" = "NO KEY UPDATE") => {
    const c = new pg.Client({ connectionString: DATABASE_URL });
    await c.connect();
    await c.query("BEGIN");
    await c.query(`SELECT 1 FROM sources WHERE id = $1 FOR ${mode}`, [id]);
    return {
      release: async () => {
        await c.query("COMMIT");
        await c.end();
      },
    };
  };
  const waiters = () =>
    withClient(async (c) => (await c.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()")).rows[0].n as number);

  it("two replacements at once: one 200, the other 200 or 409 source_changed; one dataset, one schema", async () => {
    const src = (await upload("Two at once", BASE)).body;
    const before = (await csvSchemas()).length;
    const lock = await holdRow(src.id);
    const a = put(src.id, "id,region,amount\n1,a,1\n");
    const b = put(src.id, "id,region,amount\n1,b,2\n2,b,2\n");
    await waitFor(async () => (await waiters()) >= 1, 20_000).catch(() => undefined);
    await lock.release();
    const [ra, rb] = await Promise.all([a, b]);
    const statuses = [ra.status, rb.status].sort();
    expect(statuses[0]).toBe(200);
    // assumed: csv-upload-bounds' one-load-per-replica slot also covers a replacement, so 429 csv_busy is allowed beside the spec's 200 / 409
    expect([200, 409, 429]).toContain(statuses[1]);
    const loser = [ra, rb].find((r) => r.status !== 200);
    if (loser) expect(loser.body.error).toBe(loser.status === 409 ? "source_changed" : "csv_busy");
    expect((await csvSchemas()).length).toBe(before);
  });

  it("a dashboard created after the load and before the lock: 409 widgets_affected with the new list", async () => {
    const src = (await upload("Created meanwhile", BASE)).body;
    await dash(src, "First", [kpi(src, "f1", "F1", [SUM_AMOUNT])]);
    const file = "id,region\n1,n\n";
    expect((await preview(src.id, file)).body.affected).toBe(1);
    // the replacement waits before it takes its lock; the new dashboard is saved in that window
    const lock = await holdRow(src.id, "SHARE");
    const pending = put(src.id, file, "?affected=1");
    await waitFor(async () => (await waiters()) >= 1, 20_000);
    await dash(src, "Second", [kpi(src, "f2", "F2", [SUM_AMOUNT])]);
    await lock.release();
    const r = await pending;
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("widgets_affected");
    expect(r.body.preview.affected).toBe(2);
    expect((await sourceRow(src.id)).dataset).toEqual(src.dataset);
  });

  it("deleted while waiting: the replacement answers 404", async () => {
    const src = (await upload("Deleted meanwhile", BASE)).body;
    const lock = await holdRow(src.id);
    const pending = put(src.id, BASE);
    await waitFor(async () => (await waiters()) >= 1, 20_000);
    const del = s.api("DELETE", `/api/v1/sources/${src.id}?dashboards=0`);
    await new Promise((r) => setTimeout(r, 300));
    await lock.release();
    const [r, dr] = await Promise.all([pending, del]);
    expect(dr.status).toBe(204);
    expect(r.status).toBe(404);
    expect(r.body.error).toBe("source_not_found");
  });

  it("a source deleted while its replacement waits leaves no new dataset in the sandbox", async () => {
    const schemasBefore = await csvSchemas();
    const src = (await upload("Deleted meanwhile 2", BASE)).body;
    const oldDs = String((await sourceRow(src.id)).dataset_id);
    const lock = await holdRow(src.id);
    const pending = put(src.id, BASE);
    await waitFor(async () => (await waiters()) >= 1, 20_000);
    const del = s.api("DELETE", `/api/v1/sources/${src.id}?dashboards=0`);
    await new Promise((r) => setTimeout(r, 300));
    await lock.release();
    const [r, dr] = await Promise.all([pending, del]);
    expect(dr.status).toBe(204);
    expect(r.status).toBe(404);
    expect(r.body.error).toBe("source_not_found");
    // the source's own dataset went with the delete, and the new one with the refused replacement
    await waitFor(async () => (await csvSchemas()).length === schemasBefore.length, 10_000).catch(async () => {
      const left = (await csvSchemas()).filter((x) => !schemasBefore.includes(x));
      throw new Error(`left in the sandbox: ${left.map((x) => (x.endsWith(oldDs) ? "the old dataset" : "a new dataset")).join(", ")}`);
    });
  });
});

describe("roles", () => {
  it("token-mode admin is admin; no credential is 401 before anything is loaded", async () => {
    const src = (await upload("Roles", BASE)).body;
    const r = await s.api("PUT", `/api/v1/sources/${src.id}/csv`, undefined, { token: null, raw: BASE, headers: { "content-type": CSV } });
    expect(r.status).toBe(401);
    const p = await s.api("POST", `/api/v1/sources/${src.id}/csv/preview`, undefined, { token: null, raw: BASE, headers: { "content-type": CSV } });
    expect(p.status).toBe(401);
  });

  it("an editor and a viewer get 403 on both routes, before the body", async () => {
    const src = (await upload("Roles oidc", BASE)).body;
    const { startFakeIssuer } = await import("./fake-issuer.js");
    const issuer = await startFakeIssuer();
    await s.stop();
    s = await startService(
      { AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" },
      { reset: false },
    );
    try {
      const schemas = await csvSchemas();
      for (const group of ["eng", "analytics"]) {
        const token = issuer.token({ sub: `u-${group}`, groups: [group] });
        const a = await s.api("PUT", `/api/v1/sources/${src.id}/csv`, undefined, { token, raw: "a,b\n1,2,3\n", headers: { "content-type": "application/json" } });
        const b = await s.api("POST", `/api/v1/sources/${src.id}/csv/preview`, undefined, { token, raw: "a,b\n1,2,3\n", headers: { "content-type": "application/json" } });
        expect([a.status, b.status], group).toEqual([403, 403]);
        expect(a.body).toEqual({ error: "forbidden" });
      }
      expect(await csvSchemas()).toEqual(schemas);
      const admin = issuer.token({ sub: "u-admin", groups: ["platform"] });
      expect((await s.api("POST", `/api/v1/sources/${src.id}/csv/preview`, undefined, { token: admin, raw: BASE, headers: { "content-type": CSV } })).status).toBe(200);
    } finally {
      await issuer.close();
    }
  });
});

describe("disabled", () => {
  it("without the sandbox variables both routes are 503 csv_disabled for a CSV source", async () => {
    const src = (await upload("Disabled", BASE)).body;
    await s.stop();
    s = await startService({ SANDBOX_WRITER_URL: undefined, SANDBOX_READER_URL: undefined }, { reset: false });
    const p = await preview(src.id, BASE);
    expect(p.status).toBe(503);
    expect(p.body.error).toBe("csv_disabled");
    const r = await put(src.id, BASE);
    expect(r.status).toBe(503);
    expect(r.body.error).toBe("csv_disabled");
    // and the order: unknown id is still 404
    expect((await put("00000000-0000-4000-8000-000000000000", BASE)).status).toBe(404);
  });
});
