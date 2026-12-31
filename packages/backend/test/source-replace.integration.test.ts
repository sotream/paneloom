import http from "node:http";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, crmBody, createFixtures, SANDBOX_WRITER, startService, TOKEN, type Service } from "./api-harness.js";
import { DATABASE_URL, waitFor, withClient } from "./helpers.js";

// Replacing the file of a CSV source: the preview, the PUT, the swap and what is left after a failure.
let svc: Service;
let editor: string;
const CSV = "id,region,amount\n1,north,10\n2,south,20\n";
const NIL = "00000000-0000-4000-8000-000000000000";
const MEDIA = { "content-type": "text/csv" };

type Res = { status: number; body: any; text: string }; // eslint-disable-line @typescript-eslint/no-explicit-any
async function send(method: string, path: string, body: string | Uint8Array, init: { token?: string; type?: string; filename?: string; port?: number } = {}): Promise<Res> {
  const headers: Record<string, string> = { authorization: `Bearer ${init.token ?? TOKEN}`, "content-type": init.type ?? "text/csv" };
  if (init.filename) headers["x-paneloom-filename"] = init.filename;
  const res = await fetch(`http://127.0.0.1:${init.port ?? svc.port}${path}`, { method, headers, body: body as BodyInit });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text === "" ? null : JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, body: parsed, text };
}
const put = (id: string, body: string, q = "", init: Parameters<typeof send>[3] = {}) => send("PUT", `/api/v1/sources/${id}/csv${q}`, body, init);
const preview = (id: string, body: string, init: Parameters<typeof send>[3] = {}) => send("POST", `/api/v1/sources/${id}/csv/preview`, body, init);

async function csvSource(key: string, body = CSV): Promise<{ id: string; table: string; datasetId: string }> {
  const r = await send("POST", `/api/v1/sources/csv?key=${key}&name=${encodeURIComponent(`Shop ${key}`)}`, body, { filename: "shop_orders.csv" });
  expect(r.status, r.text).toBe(201);
  return { id: r.body.id, table: r.body.dataset.table, datasetId: await datasetIdOf(r.body.id) };
}
const datasetIdOf = async (id: string): Promise<string> => withClient(async (c) => (await c.query("SELECT dataset_id FROM sources WHERE id = $1", [id])).rows[0]?.dataset_id);
const storedSource = async (id: string) => withClient(async (c) => (await c.query("SELECT dataset_id, dataset FROM sources WHERE id = $1", [id])).rows[0]);

const sandbox = async <T = Record<string, unknown>>(sql: string): Promise<T[]> => {
  const c = new pg.Client({ connectionString: SANDBOX_WRITER });
  await c.connect();
  try {
    return (await c.query(sql)).rows as T[];
  } finally {
    await c.end();
  }
};
const schemas = async (): Promise<string[]> => (await sandbox<{ nspname: string }>("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'csv\\_%' ORDER BY 1")).map((r) => r.nspname);
const schemaOf = (datasetId: string) => `csv_${datasetId}`;

const widget = (id: string, title: string, key: string, table: string, over: object, row: number) => ({
  id, ...over, props: { title, ...(over as { props?: object }).props }, layout: (over as { component: string }).component === "KpiCard" ? { col: 0, row, w: 3, h: 2 } : { col: 0, row, w: 6, h: 3 }, confidence: 0.9,
  query: { source: key, table, filters: [], orderBy: [], limit: 20, ...(over as { query?: object }).query },
});
const revenue = (key: string, table: string, row = 0) =>
  widget("rev", "Revenue by region", key, table, {
    component: "BarChart",
    query: { measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [{ field: "region", alias: "region" }], orderBy: [{ by: "total", dir: "desc" }] },
  }, row);
const orders = (key: string, table: string, row = 4) =>
  widget("orders", "Orders", key, table, { component: "KpiCard", props: { format: "number" }, query: { measures: [{ agg: "count", alias: "n" }], dimensions: [], limit: 1 } }, row);
async function dashboard(sourceId: string, key: string, table: string, title: string, widgets = [revenue(key, table), orders(key, table)]): Promise<string> {
  const r = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { version: 2, title, widgets } });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id;
}
const runWidget = (dashboardId: string, widgetId: string) => svc.api("POST", `/api/v1/dashboards/${dashboardId}/widgets/${widgetId}/run`);
const replaceRows = () => withClient(async (c) => (await c.query("SELECT status, text, source_id, dashboard_id, actor_kind FROM audit WHERE kind = 'replace' ORDER BY at, id")).rows);
const logFrom = (s: Service, at: number) => s.proc.stdout().slice(at);

/** Holds a row lock on the source in a transaction of its own: a replacement waits at its `FOR UPDATE` until `release()`. */
async function holdSource(id: string, mode: "FOR KEY SHARE" | "FOR UPDATE") {
  const c = new pg.Client({ connectionString: DATABASE_URL });
  await c.connect();
  await c.query("BEGIN");
  await c.query(`SELECT 1 FROM sources WHERE id = $1 ${mode}`, [id]);
  return {
    client: c,
    release: async () => {
      await c.query("COMMIT");
      await c.end();
    },
  };
}
const waitingForLock = async (n: number) =>
  waitFor(async () => (await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%FROM sources%FOR UPDATE%'")).rows[0].n))) >= n);

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
});
afterAll(async () => {
  await svc?.stop();
});

describe("the preview", () => {
  it("compares a file with the source and changes nothing", async () => {
    const s = await csvSource("pv", "id,name,amount\n1,a,10\n2,b,20\n");
    const before = { stored: await storedSource(s.id), schemas: await schemas(), audit: await replaceRows() };
    const r = await preview(s.id, "id,name\n1,a\n2,b\n3,c\n");
    expect(r.status, r.text).toBe(200);
    expect(r.body).toEqual({ rows: 3, previousRows: 2, columns: { kept: ["id", "name"], retyped: [], added: [], removed: ["amount"] }, dashboards: [], affected: 0 });
    expect(await storedSource(s.id)).toEqual(before.stored);
    expect(await schemas()).toEqual(before.schemas);
    expect(await replaceRows()).toEqual(before.audit);
  });

  it("lists every dashboard of the source and the affected widgets by title", async () => {
    const s = await csvSource("pv2");
    const sales = await dashboard(s.id, "pv2", s.table, "Sales");
    await dashboard(s.id, "pv2", s.table, "Counts", [orders("pv2", s.table, 0)]);
    const r = await preview(s.id, "id,region\n1,north\n");
    expect(r.status, r.text).toBe(200);
    expect(r.body.columns).toEqual({ kept: ["id", "region"], retyped: [], added: [], removed: ["amount"] });
    expect(r.body.affected).toBe(1);
    expect(r.body.dashboards.map((d: { title: string; widgets: unknown[] }) => [d.title, d.widgets.length]).sort()).toEqual([["Counts", 0], ["Sales", 1]]);
    expect(r.body.dashboards.find((d: { id: string }) => d.id === sales).widgets).toEqual([{ id: "rev", title: "Revenue by region", type: "BarChart", columns: [{ name: "amount", problem: "missing" }] }]);
  });

  it("answers the checks in order: 404, 409, 403 before the body, 415, 422, 413", async () => {
    const pg = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "pgpv" })).body.id;
    const s = await csvSource("pv3");
    expect((await preview(NIL, CSV)).body.error).toBe("source_not_found");
    expect((await preview("not-a-uuid", CSV)).body.error).toBe("source_not_found");
    expect([(await preview(pg, CSV)).status, (await preview(pg, CSV)).body.error]).toEqual([409, "source_not_csv"]);
    expect((await preview(s.id, CSV, { token: editor })).status).toBe(403);
    expect((await preview(s.id, "{}", { type: "application/json" })).body.error).toBe("unsupported_media_type");
    for (const [body, reason, row] of [["", "csv_empty", undefined], [`${Array.from({ length: 201 }, (_, i) => `c${i}`).join(",")}\n1\n`, "csv_too_many_columns", undefined], ["a,b\n1,2,3\n", "csv_malformed", 2]] as const) {
      const r = await preview(s.id, body);
      expect([r.status, r.body.error, r.body.reason, r.body.row], reason).toEqual([422, "csv_invalid", reason, row]);
    }
    const big = await preview(s.id, `id\n${"1\n".repeat(26_214_401)}`);
    expect([big.status, big.body.error]).toEqual([413, "payload_too_large"]);
  });

  it("reads a tab separated file with either content type, and ignores the file name", async () => {
    const s = await csvSource("pv4");
    for (const type of ["text/tab-separated-values", "text/csv; charset=utf-8", "text/tab-separated-values; charset=utf-8"]) {
      const r = await preview(s.id, "id\tregion\tamount\n1\tnorth\t10\n", { type, filename: "anything.tsv" });
      expect([r.status, r.body.columns.kept], type).toEqual([200, ["id", "region", "amount"]]);
    }
  });

  it("a tab separated upload is accepted with both types", async () => {
    for (const [key, type] of [["tsv1", "text/tab-separated-values"], ["tsv2", "text/csv"]] as const) {
      const r = await send("POST", `/api/v1/sources/csv?key=${key}&name=Tsv`, "id\tname\n1\ta\n2\tb\n", { type, filename: "data.tsv" });
      expect([r.status, r.body.dataset?.rowCount, r.body.dataset?.columns.map((c: { name: string }) => c.name)], type).toEqual([201, 2, ["id", "name"]]);
    }
  });
});

describe("replacing the file", () => {
  it("replaces with the same names: rows, table name, the dashboard untouched, the audit row", async () => {
    const s = await csvSource("same");
    const d = await dashboard(s.id, "same", s.table, "Sales");
    const dashBefore = (await svc.api("GET", `/api/v1/dashboards/${d}`)).body;
    // a run first, so that the source has a pool on the old dataset
    expect((await runWidget(d, "orders")).body.rows).toEqual([{ n: 2 }]);
    const r = await put(s.id, "ID,Region,Amount,Notes\n1,north,10,x\n2,south,20,y\n3,north,30,z\n", "", { filename: "Q4 export.tsv" });
    expect(r.status, r.text).toBe(200);
    expect(r.body.changes).toEqual({ rows: 3, previousRows: 2, columnsKept: 3, columnsRetyped: 0, columnsAdded: 1, columnsRemoved: 0, widgetsAffected: 0 });
    expect(r.body.source).toMatchObject({ id: s.id, key: "same", name: "Shop same", dataset: { table: "shop_orders", rowCount: 3 } });
    const listed = (await svc.api("GET", "/api/v1/sources")).body.sources.find((x: { id: string }) => x.id === s.id);
    expect(listed.replacedAt).toBe(r.body.source.replacedAt);
    expect(Date.parse(listed.replacedAt)).toBeGreaterThanOrEqual(Date.parse(listed.createdAt));
    expect(listed.createdAt).toBe(r.body.source.createdAt);
    const schema = (await svc.api("GET", `/api/v1/sources/${s.id}/schema`)).body;
    expect(schema.tables.map((t: { name: string }) => t.name)).toEqual(["shop_orders"]);
    expect((await runWidget(d, "orders")).body.rows).toEqual([{ n: 3 }]);
    expect((await svc.api("GET", `/api/v1/dashboards/${d}`)).body).toEqual(dashBefore);
    expect((await svc.api("GET", `/api/v1/dashboards/${d}/versions`)).body.versions).toHaveLength(1);
    const rows = (await replaceRows()).filter((x) => x.source_id === s.id);
    expect(rows).toEqual([{ status: "ok", source_id: s.id, dashboard_id: null, actor_kind: "static", text: "Replaced the file of Shop same (3 rows, 4 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)" }]);
    const log = (await svc.api("GET", "/api/v1/runs?kind=replace")).body;
    expect(JSON.stringify(log)).toContain("Replaced the file of Shop same");
    expect(JSON.stringify(log)).not.toMatch(/north|south|amount|region/);
    // the old dataset is gone and only the new one remains for this source
    const now = await datasetIdOf(s.id);
    expect(now).not.toBe(s.datasetId);
    const all = await schemas();
    expect(all).toContain(schemaOf(now));
    expect(all).not.toContain(schemaOf(s.datasetId));
  });

  it("keeps the table name of a source that was uploaded under another name", async () => {
    const s = await send("POST", "/api/v1/sources/csv?key=named&name=Named", CSV, { filename: "Sales Q1!.csv" });
    expect(s.body.dataset.table).toBe("sales_q1");
    const r = await put(s.body.id, CSV, "", { filename: "other.csv" });
    expect([r.status, r.body.source.dataset.table]).toEqual([200, "sales_q1"]);
  });

  it("replaces with a tab separated file, with both content types", async () => {
    const s = await csvSource("tabs");
    for (const type of ["text/tab-separated-values", "text/csv"]) {
      const r = await put(s.id, "id\tname\n1\ta\n", "", { type });
      expect([r.status, r.body.source?.dataset.columns.map((c: { name: string }) => c.name)], type).toEqual([200, ["id", "name"]]);
    }
  });

  it("lists affected widgets, refuses without the number, and replaces with it; the dashboard is not fixed", async () => {
    const s = await csvSource("brk");
    const d = await dashboard(s.id, "brk", s.table, "Sales");
    const d2 = await dashboard(s.id, "brk", s.table, "More", [revenue("brk", s.table), orders("brk", s.table)]);
    const file = "id,region\n1,north\n2,south\n";
    const p = await preview(s.id, file);
    expect(p.body.affected).toBe(2);
    for (const q of ["", "?affected=1", "?affected=3", "?affected=0"]) {
      const r = await put(s.id, file, q);
      expect([r.status, r.body.error, r.body.preview?.affected], q).toEqual([409, "widgets_affected", 2]);
      expect(r.body.preview.dashboards.flatMap((x: { widgets: { title: string }[] }) => x.widgets.map((w) => w.title))).toEqual(["Revenue by region", "Revenue by region"]);
      expect((await storedSource(s.id)).dataset_id).toBe(s.datasetId);
    }
    const ok = await put(s.id, file, "?affected=2");
    expect([ok.status, ok.body.changes.widgetsAffected, ok.body.changes.columnsRemoved]).toEqual([200, 2, 1]);
    expect((await svc.api("GET", `/api/v1/dashboards/${d}`)).body.version).toBe(1);
    expect((await svc.api("GET", `/api/v1/dashboards/${d2}`)).body.version).toBe(1);
    const run = await runWidget(d, "rev");
    expect([run.status, run.body.error]).toEqual([422, "query_rejected"]);
    expect((await runWidget(d, "orders")).body.rows).toEqual([{ n: 2 }]);
    // the answer names where to fix: both dashboards, the widgets with their type, and exactly widgetsAffected of them
    expect(ok.body.dashboards.map((x: { id: string }) => x.id).sort()).toEqual([d, d2].sort());
    expect(ok.body.dashboards[0].widgets).toEqual([{ id: "rev", title: "Revenue by region", type: "BarChart", columns: [{ name: "amount", problem: "missing" }] }]);
    expect(ok.body.dashboards.flatMap((x: { widgets: unknown[] }) => x.widgets).length).toBe(ok.body.changes.widgetsAffected);
    // the run says which column: a name, no cell
    expect(run.body).toMatchObject({ error: "query_rejected", problem: "column_missing", column: "amount" });
    expect(run.body.received).toBeUndefined();
    expect((await replaceRows()).find((x) => x.source_id === s.id)?.text).toBe("Replaced the file of Shop brk (2 rows, 2 columns; 0 added, 1 removed, 0 retyped, 2 affected widgets)");
  });

  it("answers dashboards: [] when nothing breaks, and names a retyped column in the run", async () => {
    const s = await csvSource("fine");
    const d = await dashboard(s.id, "fine", s.table, "Sales");
    const same = await put(s.id, "id,region,amount\n1,north,10\n");
    expect([same.status, same.body.dashboards]).toEqual([200, []]);
    expect((await svc.api("GET", "/api/v1/dashboards")).body.dashboards.find((x: { id: string }) => x.id === d).brokenWidgets).toBe(0);
    expect((await put(s.id, "id,region,amount\n1,north,n/a\n", "?affected=1")).status).toBe(200);
    const run = await runWidget(d, "rev");
    expect(run.body).toMatchObject({ error: "query_rejected", problem: "column_type_changed", column: "amount", received: "text", allowed: ["number"] });
    expect(JSON.stringify(run.body)).not.toContain("n/a");
    expect((await runWidget(d, "orders")).body.problem).toBeUndefined();
    const list = (await svc.api("GET", "/api/v1/dashboards")).body.dashboards.find((x: { id: string }) => x.id === d);
    expect(list.brokenWidgets).toBe(1);
    // a fix (the widget removed) brings it back to 0
    const doc = (await svc.api("GET", `/api/v1/dashboards/${d}`)).body;
    const fixed = await svc.api("PUT", `/api/v1/dashboards/${d}`, { baseVersion: doc.version, dashboard: { ...doc.dashboard, widgets: doc.dashboard.widgets.filter((w: { id: string }) => w.id !== "rev") } });
    expect(fixed.status, JSON.stringify(fixed.body)).toBe(200);
    expect((await svc.api("GET", "/api/v1/dashboards")).body.dashboards.find((x: { id: string }) => x.id === d).brokenWidgets).toBe(0);
  });

  it("names a widget that sums a column that became text, and leaves one that counts rows", async () => {
    const s = await csvSource("typed");
    await dashboard(s.id, "typed", s.table, "Sales");
    const file = "id,region,amount\n1,north,n/a\n";
    const p = await preview(s.id, file);
    expect(p.body.columns.retyped).toEqual([{ name: "amount", from: "number", to: "text" }]);
    expect(p.body.dashboards[0].widgets).toEqual([{ id: "rev", title: "Revenue by region", type: "BarChart", columns: [{ name: "amount", problem: "type_changed" }] }]);
    expect((await put(s.id, file)).body.error).toBe("widgets_affected");
  });

  it("does not list a widget on a hidden column that the new file still has", async () => {
    const s = await csvSource("hid");
    await dashboard(s.id, "hid", s.table, "Sales");
    // hidden after the dashboard was saved: the widget is already rejected on run (audit M2), and the file did not take the column away
    expect((await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["amount"] })).status).toBe(200);
    try {
      const p = await preview(s.id, "id,region,amount\n1,north,5\n");
      expect([p.body.affected, p.body.columns.kept]).toEqual([0, ["id", "region", "amount"]]);
      expect((await put(s.id, "id,region,amount\n1,north,5\n")).status).toBe(200);
      // a hidden column the file no longer has is missing like any other
      expect((await preview(s.id, "id,region\n1,north\n")).body.affected).toBe(1);
    } finally {
      await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    }
  });

  it("never names a hidden column in a rejected run, whether the compile or the missing column refused it", async () => {
    const s = await csvSource("hidrun");
    const d = await dashboard(s.id, "hidrun", s.table, "Sales");
    expect((await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: ["amount"] })).status).toBe(200);
    try {
      // the column exists but is hidden: refused as column_hidden, which says nothing about columns
      const hidden = await runWidget(d, "rev");
      expect([hidden.status, hidden.body.error, hidden.body.problem, hidden.body.column]).toEqual([422, "query_rejected", undefined, undefined]);
      expect(JSON.stringify(hidden.body)).not.toContain("amount");
      // hidden and gone from the new file: still not named
      expect((await put(s.id, "id,region\n1,north\n", "?affected=1")).status).toBe(200);
      const gone = await runWidget(d, "rev");
      expect(gone.status).toBe(422);
      expect(JSON.stringify(gone.body)).not.toContain("amount");
    } finally {
      await svc.api("PUT", "/api/v1/settings", { includeSamples: false, redactColumns: [] });
    }
  });

  it("answers a bad affected number with 400 before the file is read", async () => {
    const s = await csvSource("badn");
    for (const q of ["?affected=x", "?affected=-1", "?affected=1234567890", "?affected=1.5", "?affected="]) {
      const r = await put(s.id, CSV, q);
      expect([r.status, r.body.issues?.[0]?.path], q).toEqual([400, "/affected"]);
    }
    expect((await put(s.id, CSV, "?affected=0")).status).toBe(200);
  });

  it("keeps the old data when the file is refused, and leaves no extra schema", async () => {
    const s = await csvSource("fail");
    const d = await dashboard(s.id, "fail", s.table, "Sales");
    const before = { stored: await storedSource(s.id), schemas: await schemas() };
    const wide = `${Array.from({ length: 201 }, (_, i) => `c${i}`).join(",")}\n1\n`;
    const cases: [string, string, string, number, string][] = [
      ["201 columns", wide, "text/csv", 422, "csv_invalid"],
      ["malformed", "a,b\n1,2,3\n", "text/csv", 422, "csv_invalid"],
      ["empty", "", "text/csv", 422, "csv_invalid"],
      ["over the limit", `id\n${"1\n".repeat(26_214_401)}`, "text/csv", 413, "payload_too_large"],
      ["json", "{}", "application/json", 415, "unsupported_media_type"],
    ];
    for (const [name, body, type, status, error] of cases) {
      const r = await put(s.id, body, "", { type });
      expect([r.status, r.body.error], name).toEqual([status, error]);
    }
    expect(await storedSource(s.id)).toEqual(before.stored);
    expect(await schemas()).toEqual(before.schemas);
    expect((await replaceRows()).filter((x) => x.source_id === s.id)).toEqual([]);
    expect((await runWidget(d, "orders")).body.rows).toEqual([{ n: 2 }]);
  });

  it("refuses a PostgreSQL source, an editor and an unknown source, and writes nothing", async () => {
    const pgId = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "pgput" })).body.id;
    const s = await csvSource("auth");
    const before = await replaceRows();
    expect([(await put(pgId, CSV)).status, (await put(pgId, CSV)).body.error]).toEqual([409, "source_not_csv"]);
    expect((await put(s.id, CSV, "", { token: editor })).status).toBe(403);
    expect((await put(s.id, "{ not csv", "", { token: editor, type: "application/json" })).status).toBe(403);
    expect([(await put(NIL, CSV)).status, (await put(NIL, CSV)).body.error]).toEqual([404, "source_not_found"]);
    expect(await replaceRows()).toEqual(before);
    expect((await storedSource(s.id)).dataset_id).toBe(s.datasetId);
  });

  it("answers 503 without the sandbox, after 404 and 409", async () => {
    const s = await csvSource("nosb");
    const off = await startService({ SANDBOX_WRITER_URL: undefined, SANDBOX_READER_URL: undefined }, { reset: false });
    try {
      for (const r of [await put(s.id, CSV, "", { port: off.port }), await preview(s.id, CSV, { port: off.port })]) expect([r.status, r.body.error]).toEqual([503, "csv_disabled"]);
      expect((await put(NIL, CSV, "", { port: off.port })).status).toBe(404);
    } finally {
      await off.stop();
    }
  });

  it("answers 429 csv_busy while another file is being read, and works after", async () => {
    const s = await csvSource("busy");
    const slow = http.request({ host: "127.0.0.1", port: svc.port, method: "PUT", path: `/api/v1/sources/${s.id}/csv`, headers: { authorization: `Bearer ${TOKEN}`, ...MEDIA, "transfer-encoding": "chunked" } });
    const done = new Promise<number>((resolve, reject) => {
      slow.on("response", (res) => { res.resume(); resolve(res.statusCode ?? 0); });
      slow.on("error", reject);
    });
    slow.write("id,region,amount\n1,north,1\n");
    await new Promise((r) => setTimeout(r, 500));
    for (const r of [await preview(s.id, CSV), await put(s.id, CSV)]) expect([r.status, r.body.error]).toEqual([429, "csv_busy"]);
    slow.end("2,south,2\n");
    expect(await done).toBe(200);
    expect((await put(s.id, CSV)).status).toBe(200);
  });
});

describe("the swap", () => {
  it("keeps the old data and drops the new dataset when the transaction fails", async () => {
    const s = await csvSource("trg");
    const d = await dashboard(s.id, "trg", s.table, "Sales");
    const before = { stored: await storedSource(s.id), schemas: await schemas() };
    await withClient((c) => c.query("CREATE FUNCTION no_replace() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status = 'ok' THEN RAISE EXCEPTION 'test: no replace'; END IF; RETURN NEW; END $$"));
    await withClient((c) => c.query("CREATE TRIGGER no_replace BEFORE INSERT ON audit FOR EACH ROW WHEN (NEW.kind = 'replace') EXECUTE FUNCTION no_replace()"));
    try {
      const r = await put(s.id, "id,region,amount\n1,north,1\n2,south,2\n3,east,3\n");
      expect([r.status, r.body.error]).toEqual([500, "internal_error"]);
    } finally {
      await withClient((c) => c.query("DROP TRIGGER no_replace ON audit; DROP FUNCTION no_replace()"));
    }
    expect(await storedSource(s.id)).toEqual(before.stored);
    expect(await schemas()).toEqual(before.schemas);
    expect((await runWidget(d, "orders")).body.rows).toEqual([{ n: 2 }]);
    // an unexpected failure is recorded as an error row, a refusal is not
    expect((await replaceRows()).filter((x) => x.source_id === s.id)).toEqual([{ status: "error", source_id: s.id, dashboard_id: null, actor_kind: "static", text: "Replacing the file of Shop trg failed" }]);
  });

  it("is not an error when the old dataset is already gone, and logs one that cannot be dropped", async () => {
    const gone = await csvSource("gone");
    await sandbox(`DROP SCHEMA ${JSON.stringify(schemaOf(gone.datasetId))} CASCADE`);
    const at = svc.proc.stdout().length;
    expect((await put(gone.id, CSV)).status).toBe(200);
    expect(logFrom(svc, at)).not.toContain('"level":"error"');

    // a schema owned by another role cannot be dropped by the writer (permission denied): the test makes the role and removes it
    const stuck = await csvSource("stuck");
    const stuckSchema = JSON.stringify(schemaOf(stuck.datasetId));
    await admin("DROP ROLE IF EXISTS pa_stuck_owner");
    await admin("CREATE ROLE pa_stuck_owner");
    try {
      await admin(`ALTER SCHEMA ${stuckSchema} OWNER TO pa_stuck_owner`, "pa_sandbox");
      const mark = svc.proc.stdout().length;
      const r = await put(stuck.id, CSV);
      expect(r.status).toBe(200);
      const errors = logFrom(svc, mark).split("\n").filter((l) => l.includes('"level":"error"'));
      expect(errors).toHaveLength(1);
      expect(JSON.parse(errors[0]!)).toMatchObject({ sourceId: stuck.id, datasetId: stuck.datasetId });
    } finally {
      await admin(`DROP SCHEMA IF EXISTS ${stuckSchema} CASCADE`, "pa_sandbox");
      await admin("DROP ROLE IF EXISTS pa_stuck_owner");
    }
  });

  it("answers source_changed to the second of two replacements (two replicas), and ends with one dataset", async () => {
    const s = await csvSource("two");
    const other = await startService({}, { reset: false });
    try {
      const lock = await holdSource(s.id, "FOR KEY SHARE");
      const a = put(s.id, "id,region,amount\n1,north,1\n");
      const b = put(s.id, "id,region,amount\n1,north,1\n2,south,2\n", "", { port: other.port });
      await waitingForLock(2);
      await lock.release();
      const results = await Promise.all([a, b]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses, JSON.stringify(results.map((r) => r.body))).toEqual([200, 409]);
      expect(results.find((r) => r.status === 409)?.body.error).toBe("source_changed");
      const now = await datasetIdOf(s.id);
      const mine = (await schemas()).filter((x) => x === schemaOf(now) || x === schemaOf(s.datasetId));
      expect(mine).toEqual([schemaOf(now)]);
    } finally {
      await other.stop();
    }
  });

  it("answers 404 and drops the new dataset when the source is deleted meanwhile", async () => {
    const s = await csvSource("del");
    const lock = await holdSource(s.id, "FOR UPDATE");
    const r = put(s.id, CSV);
    await waitingForLock(1);
    await lock.client.query("DELETE FROM sources WHERE id = $1", [s.id]);
    await lock.release();
    const res = await r;
    expect([res.status, res.body.error]).toEqual([404, "source_not_found"]);
    // the test deleted the row, not the dataset: its old schema is the only one that has no source, and the new one was dropped
    await sandbox(`DROP SCHEMA ${JSON.stringify(schemaOf(s.datasetId))} CASCADE`);
    const all = await schemas();
    const known = await withClient(async (c) => (await c.query("SELECT dataset_id FROM sources WHERE type = 'csv'")).rows.map((x) => schemaOf(x.dataset_id)));
    expect(all.sort()).toEqual(known.sort());
  });

  it("recounts the affected widgets inside the transaction: a dashboard saved meanwhile gives 409 widgets_affected with the new list", async () => {
    const s = await csvSource("late");
    await dashboard(s.id, "late", s.table, "First");
    const file = "id,region\n1,north\n";
    expect((await preview(s.id, file)).body.affected).toBe(1);
    const lock = await holdSource(s.id, "FOR KEY SHARE");
    const r = put(s.id, file, "?affected=1");
    await waitingForLock(1);
    await dashboard(s.id, "late", s.table, "Second");
    await lock.release();
    const res = await r;
    expect([res.status, res.body.error, res.body.preview?.affected]).toEqual([409, "widgets_affected", 2]);
    expect((await storedSource(s.id)).dataset_id).toBe(s.datasetId);
    expect((await put(s.id, file, "?affected=2")).status).toBe(200);
  });

  it("lets a query that is running on the old dataset finish, and the next run reads the new file", async () => {
    const s = await csvSource("flight");
    const d = await dashboard(s.id, "flight", s.table, "Sales");
    // a reader holds the old table (ACCESS SHARE) in a transaction: DROP SCHEMA waits for it
    const reader = new pg.Client({ connectionString: SANDBOX_WRITER });
    await reader.connect();
    await reader.query("BEGIN");
    expect((await reader.query(`SELECT count(*)::int AS n FROM ${JSON.stringify(schemaOf(s.datasetId))}.shop_orders`)).rows[0].n).toBe(2);
    const r = put(s.id, "id,region,amount\n1,north,1\n2,south,2\n3,east,3\n4,west,4\n");
    await waitFor(async () => (await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE 'DROP SCHEMA%'")).rows[0].n))) >= 1);
    // the source row already points at the new dataset
    expect((await runWidget(d, "orders")).body.rows).toEqual([{ n: 4 }]);
    // the running query was not cut short
    expect((await reader.query(`SELECT count(*)::int AS n FROM ${JSON.stringify(schemaOf(s.datasetId))}.shop_orders`)).rows[0].n).toBe(2);
    await reader.query("COMMIT");
    await reader.end();
    expect((await r).status).toBe(200);
    expect(await schemas()).not.toContain(schemaOf(s.datasetId));
  });
});

describe("what a replacement does not do", () => {
  it("sets replacedAt only when the file is replaced: absent before, unchanged by a refusal and by a currency change", async () => {
    const s = await csvSource("when");
    await dashboard(s.id, "when", s.table, "Sales");
    const get = async () => (await svc.api("GET", `/api/v1/sources/${s.id}`)).body;
    const first = await get();
    expect(first).not.toHaveProperty("replacedAt");
    expect((await put(s.id, "id,region\n1,north\n")).body.error).toBe("widgets_affected");
    expect((await put(s.id, "")).status).toBe(422);
    expect(await get()).not.toHaveProperty("replacedAt");
    const done = (await put(s.id, CSV)).body.source;
    expect(done.createdAt).toBe(first.createdAt);
    expect((await put(s.id, "id,region\n1,north\n")).status).toBe(409);
    expect((await svc.api("PATCH", `/api/v1/sources/${s.id}`, { currency: "EUR" })).body.replacedAt).toBe(done.replacedAt);
    expect((await get()).replacedAt).toBe(done.replacedAt);
  });

  it("sends nothing to the model, logs no cell, column or file name, and works when the model fails", async () => {
    const s = await csvSource("canary");
    const requests = svc.fake.requests.length;
    const at = svc.proc.stdout().length;
    const bad = await startService({ OLLAMA_HOST: "http://127.0.0.1:9" }, { reset: false });
    try {
      for (const [port, file] of [[svc.port, "canary_col,id\nCANARY-CELL,1\n"], [bad.port, "canary_col,id\nCANARY-CELL,2\n"]] as const) {
        const r = await put(s.id, file, "", { filename: "canary-file.csv", port });
        expect(r.status, r.text).toBe(200);
      }
      const p = await preview(s.id, "canary_col,id\nCANARY-CELL,3\n", { filename: "canary-file.csv" });
      expect(JSON.stringify(p.body)).not.toContain("CANARY-CELL");
      for (const out of [logFrom(svc, at), bad.proc.stdout(), bad.proc.stderr(), svc.proc.stderr()]) expect(out).not.toMatch(/CANARY-CELL|canary_col|canary-file/);
      expect(JSON.stringify(await replaceRows())).not.toMatch(/CANARY-CELL|canary_col|canary-file/);
      expect(svc.fake.requests.length).toBe(requests);
      expect(bad.fake.requests.length).toBe(0);
    } finally {
      await bad.stop();
    }
  });
});
