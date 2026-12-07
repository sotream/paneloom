import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, startService, type Service } from "./api-harness.js";

/*
 * Black-box API tests of openspec/changes/replace-file-clarity (#883): the run's 422 with problem/column/received/allowed, `brokenWidgets` on
 * GET /dashboards, and that no hidden (redacted) column name leaks through the preview, the replacement, a run or the list, for any role.
 * Written from the spec and docs/api.md only. The replaced CSV is Paneloom's own store; no external source is written.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
const CSV = { "content-type": "text/csv" };
const put = (id: string, body: string, q = "", auth: Any = {}) => s.api("PUT", `/api/v1/sources/${id}/csv${q}`, undefined, { raw: body, headers: CSV, ...auth });
const preview = (id: string, body: string, auth: Any = {}) => s.api("POST", `/api/v1/sources/${id}/csv/preview`, undefined, { raw: body, headers: CSV, ...auth });
const upload = async (name: string, body: string) => {
  const r = await s.api("POST", `/api/v1/sources/csv?name=${encodeURIComponent(name)}`, undefined, { raw: body, headers: CSV });
  expect(r.status).toBe(201);
  return r.body as Any;
};
let row = 0;
const q = (src: Any, o: Record<string, unknown>) => ({ source: src.key, table: src.dataset.table, measures: [], dimensions: [], filters: [], orderBy: [], limit: 50, ...o });
const kpi = (src: Any, id: string, title: string, measures: unknown[]) => ({ id, component: "KpiCard", props: { title }, query: q(src, { measures, limit: 1 }), layout: { col: 0, row: (row += 4), w: 3, h: 2 }, confidence: 0.9 });
const bar = (src: Any, id: string, title: string, field: string, measure: unknown) => ({
  id, component: "BarChart", props: { title }, query: q(src, { measures: [measure], dimensions: [{ field, alias: field }] }), layout: { col: 0, row: (row += 4), w: 6, h: 4 }, confidence: 0.9,
});
const SUM = (field: string) => ({ agg: "sum", field, alias: "total" });
const COUNT = { agg: "count", alias: "n" };
const dash = async (src: Any, title: string, widgets: unknown[]) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src.id, dashboard: { version: 2, title, widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body as Any;
};
const run = (d: string, w: string, auth: Any = {}) => s.api("POST", `/api/v1/dashboards/${d}/widgets/${w}/run`, {}, auth);
const tok: Record<string, { token: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
const listRow = async (id: string, auth: Any = {}) => ((await s.api("GET", "/api/v1/dashboards", undefined, auth)).body.dashboards as Any[]).find((d) => d.id === id) as Any;

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  for (const role of ["editor", "viewer"]) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `pt-clarity-${role}`, role, expiresInDays: 1 });
    expect(t.status).toBe(201);
    tok[role] = { token: t.body.token };
  }
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("a rejected run names the column (widget-run)", () => {
  it("a missing column: problem column_missing and column, no received/allowed, no cell", async () => {
    const src = await upload("Run missing", "id,region,delivery_days\n1,north,3\n2,south,4\n");
    const d = await dash(src, "D", [bar(src, "b1", "By delivery", "delivery_days", COUNT), kpi(src, "k1", "Rows", [COUNT])]);
    expect((await run(d.id, "b1")).status).toBe(200);
    const pv = await preview(src.id, "id,region\n1,north\n");
    expect(pv.body.affected).toBe(1);
    expect((await put(src.id, "id,region\n1,north\n", "?affected=1")).status).toBe(200);
    const r = await run(d.id, "b1");
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: "query_rejected", problem: "column_missing", column: "delivery_days" });
    expect(r.body).not.toHaveProperty("received");
    expect(r.body).not.toHaveProperty("allowed");
    expect(typeof r.body.message).toBe("string");
    expect(JSON.stringify(r.body)).not.toMatch(/north|south/);
    expect((await run(d.id, "k1")).status).toBe(200); // the other widgets run
  });

  it("a changed type: column_type_changed with received text and allowed [number]; every role gets the same fields", async () => {
    const src = await upload("Run retyped", "id,region,amount\n1,north,10\n2,south,20\n");
    const d = await dash(src, "D", [kpi(src, "k1", "Revenue", [SUM("amount")])]);
    const file = "id,region,amount\n1,north,n/a\n2,south,x\n";
    expect((await preview(src.id, file)).body.affected).toBe(1);
    expect((await put(src.id, file, "?affected=1")).status).toBe(200);
    for (const [who, auth] of [["admin", {}], ["editor", as("editor")], ["viewer", as("viewer")]] as const) {
      const r = await run(d.id, "k1", auth);
      expect(r.status, who).toBe(422);
      expect(r.body, who).toMatchObject({ error: "query_rejected", problem: "column_type_changed", column: "amount", received: "text", allowed: ["number"] });
      expect(JSON.stringify(r.body), who).not.toMatch(/n\/a|north|south/);
    }
  });

  it("another rejection has none of the four fields", async () => {
    const src = await upload("Run other", "id,region,amount\n1,north,10\n");
    const d = await dash(src, "D", [kpi(src, "k1", "Revenue", [SUM("amount")])]);
    // the widget over a column hidden since the save is refused with column_hidden: not a missing or changed column
    const cur = (await s.api("GET", "/api/v1/settings")).body;
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns: ["amount"] })).status).toBe(200);
    try {
      const r = await run(d.id, "k1");
      expect(r.status).toBe(422);
      expect(r.body.error).toBe("query_rejected");
      for (const k of ["problem", "column", "received", "allowed"]) expect(r.body, k).not.toHaveProperty(k);
    } finally {
      await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns: [] });
    }
  });
});

describe("brokenWidgets on GET /dashboards", () => {
  it("only for edit/manage rows; counts the widgets that no longer fit; 0 when fixed; 0 for a non-CSV source", async () => {
    const src = await upload("Broken list", "id,region,delivery_days,amount\n1,n,3,10\n");
    const d = await dash(src, "Shop sales", [
      bar(src, "b1", "By delivery", "delivery_days", COUNT), kpi(src, "k1", "Days", [SUM("delivery_days")]),
      kpi(src, "k2", "Rows", [COUNT]), kpi(src, "k3", "Revenue", [SUM("amount")]), bar(src, "b2", "By region", "region", COUNT),
    ]);
    expect((await listRow(d.id)).brokenWidgets).toBe(0);
    const file = "id,region,amount\n1,n,10\n";
    expect((await put(src.id, file, "?affected=2")).status).toBe(200);
    expect(Object.keys(await listRow(d.id)).sort()).toContain("brokenWidgets");
    expect((await listRow(d.id)).brokenWidgets).toBe(2);
    expect((await listRow(d.id, as("editor"))).brokenWidgets).toBe(2);
    expect(await listRow(d.id, as("viewer"))).not.toHaveProperty("brokenWidgets");
    // a count only: no column name and no widget title next to it
    expect(JSON.stringify(await listRow(d.id, as("editor")))).not.toContain("delivery_days");
    // fixed: remove one, retarget the other
    const cur = (await s.api("GET", `/api/v1/dashboards/${d.id}`)).body;
    const widgets = cur.dashboard.widgets.filter((w: Any) => w.id !== "k1").map((w: Any) => (w.id === "b1" ? { ...w, query: { ...w.query, dimensions: [{ field: "region", alias: "region" }] } } : w));
    const saved = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets } });
    expect(saved.status, JSON.stringify(saved.body).slice(0, 300)).toBe(200);
    expect((await listRow(d.id)).brokenWidgets).toBe(0);
  });

  it("a dashboard on a PostgreSQL source has brokenWidgets 0 for an editor and none for a viewer", async () => {
    const pg = await s.api("POST", "/api/v1/sources", crmBody);
    expect(pg.status).toBe(201);
    const r = await s.api("POST", "/api/v1/dashboards", { sourceId: pg.body.id, dashboard: { ...D, title: "Pg board" } });
    expect(r.status).toBe(201);
    expect((await listRow(r.body.id)).brokenWidgets).toBe(0);
    expect((await listRow(r.body.id, as("editor"))).brokenWidgets).toBe(0);
    expect(await listRow(r.body.id, as("viewer"))).not.toHaveProperty("brokenWidgets");
  });
});

describe("a hidden column is never named", () => {
  const HID = "zz_hidden_col";
  const names = (o: unknown) => JSON.stringify(o);
  const setHidden = async (cols: string[]) => {
    const cur = (await s.api("GET", "/api/v1/settings")).body;
    expect((await s.api("PUT", "/api/v1/settings", { includeSamples: cur.includeSamples, redactColumns: cols })).status).toBe(200);
  };
  afterAll(async () => {
    await setHidden([]);
  });

  async function setup(name: string) {
    await setHidden([]);
    const src = await upload(name, `id,region,amount,${HID}\n1,n,10,5\n2,s,20,6\n`);
    // built while the column is visible (a widget over a hidden column is refused at save), then hidden
    const d = await dash(src, "Uses it", [bar(src, "bh", "Hidden user", HID, COUNT), kpi(src, "kv", "Visible", [SUM("amount")])]);
    await setHidden([HID]);
    return { src, d };
  }

  it.fails("BUG: runs and lists after a replacement that drops the column: no response names it, for admin, editor and viewer", async () => {
    const { src, d } = await setup("Hidden runs");
    expect((await put(src.id, "id,region,amount\n1,n,10\n", "?affected=1")).status).toBe(200);
    for (const [who, auth] of [["admin", {}], ["editor", as("editor")], ["viewer", as("viewer")]] as const) {
      for (const w of ["bh", "kv"]) {
        const rr = await run(d.id, w, auth);
        expect(names(rr.body), `${who} run ${w}`).not.toContain(HID);
        if (w === "bh") for (const k of ["column", "received", "allowed"]) expect(rr.body, `${who} ${k}`).not.toHaveProperty(k);
      }
      expect(names((await s.api("GET", "/api/v1/dashboards", undefined, auth)).body), `${who} list`).not.toContain(HID);
    }
  });

  it("runs after a replacement that retypes it: no response names it", async () => {
    const { src, d } = await setup("Hidden retyped");
    expect((await put(src.id, `id,region,amount,${HID}\n1,n,10,abc\n`, "?affected=1")).status).toBe(200);
    for (const [who, auth] of [["admin", {}], ["editor", as("editor")], ["viewer", as("viewer")]] as const) {
      const rr = await run(d.id, "bh", auth);
      expect(rr.status, who).toBe(422);
      expect(names(rr.body), who).not.toContain(HID);
    }
  });

  // The lead's rule is "no hidden column name in any response"; the spec text of the preview and the PUT (admin only) is silent about hidden columns.
  it.fails("BUG (the lead's rule, spec silent): the preview names no hidden column that is dropped, retyped or used by a widget", async () => {
    const { src } = await setup("Hidden preview");
    const p1 = await preview(src.id, "id,region,amount\n1,n,10\n");
    const p2 = await preview(src.id, `id,region,amount,${HID}\n1,n,10,abc\n`);
    expect(names(p1.body), "dropped").not.toContain(HID);
    expect(names(p2.body), "retyped").not.toContain(HID);
  });

  it.fails("BUG (the lead's rule, spec silent): the PUT (200 and 409) names no hidden column", async () => {
    const { src } = await setup("Hidden put");
    const c409 = await put(src.id, "id,region,amount\n1,n,10\n");
    expect(c409.status).toBe(409);
    expect(names(c409.body), "409 preview").not.toContain(HID);
    const ok = await put(src.id, "id,region,amount\n1,n,10\n", "?affected=1");
    expect(ok.status).toBe(200);
    expect(names({ changes: ok.body.changes, dashboards: ok.body.dashboards }), "200").not.toContain(HID);
  });
});
