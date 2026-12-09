/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, fixture, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of change widget-rows (#922), backend: PUT /dashboards/{id}/layout. Written from the change's dashboards-api
 * ("Save the layout into the current version"), roles ("Saving a layout needs editor") and dashboard-versions deltas, design.md and
 * docs/api.md only. Checks, body, ids and layout rules; the races and the other routes are in the -flows file.
 */
let s: Service;
let sourceId = "";
let n = 0;
const clone = <T>(v: T): T => structuredClone(v);
// four widgets in two rows of the row rules
const A: Record<string, { col: number; row: number; w: number; h: number }> = {
  "leads-total": { col: 0, row: 0, w: 3, h: 4 },
  "leads-per-month": { col: 3, row: 0, w: 9, h: 4 },
  "leads-by-stage": { col: 0, row: 4, w: 6, h: 4 },
  "recent-leads": { col: 6, row: 4, w: 6, h: 4 },
};
const B = { ...A, "leads-total": { col: 9, row: 0, w: 3, h: 4 }, "leads-per-month": { col: 0, row: 0, w: 9, h: 4 } };
const tok: Record<string, { token: string; id: string }> = {};
const as = (who: string) => ({ token: tok[who]!.token });
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as any[]);
const lay = (id: string, body: unknown, init: any = {}) => s.api("PUT", `/api/v1/dashboards/${id}/layout`, body, init);
const view = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const versions = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}/versions`)).body;
const layoutsOf = (d: { widgets: any[] }) => Object.fromEntries(d.widgets.map((w) => [w.id, w.layout]));
const newDash = async (doc: any = D, src = sourceId, init: any = {}) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId: src, dashboard: { ...clone(doc), title: `WR layout ${++n}` } }, init);
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body.id as string;
};
/** Stores versions by saving titles until the dashboard is at `v`. */
const atVersion = async (id: string, v: number) => {
  for (let cur = (await view(id)).version; cur < v; cur++) {
    const c = await view(id);
    const r = await s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: c.version, layoutRevision: c.layoutRevision, dashboard: { ...c.dashboard, title: `WR v${c.version + 1}` } });
    expect(r.status).toBe(200);
  }
};
const counts = async (id: string) => ({
  audit: (await q("SELECT count(*)::int AS n FROM audit"))[0].n,
  messages: (await q("SELECT count(*)::int AS n FROM dashboard_messages WHERE dashboard_id = $1", [id]))[0].n,
  versions: (await versions(id)).versions.length,
  model: s.fake.requests.length,
});

beforeAll(async () => {
  await createFixtures();
  await admin(`CREATE TABLE crm.wr_tmp (id integer PRIMARY KEY, amount integer, label text); INSERT INTO crm.wr_tmp VALUES (1, 5, 'a'); GRANT SELECT ON crm.wr_tmp TO pa_reader`, "pa_src");
  s = await startService();
  sourceId = (await s.api("POST", "/api/v1/sources", crmBody)).body.id;
  for (const [name, role] of [["viewer", "viewer"], ["editor", "editor"], ["outsider", "editor"], ["granted", "editor"]] as const) {
    const t = await s.api("POST", "/api/v1/tokens", { name: `wr-${name}`, role });
    expect(t.status).toBe(201);
    tok[name] = { token: t.body.token, id: t.body.id };
  }
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("A layout save", () => {
  it("at version 4: 200, version 4, layoutRevision 1, the same versions list, version 4 has the new layouts and every other field as before", async () => {
    const id = await newDash();
    await atVersion(id, 4);
    const before = await view(id);
    expect(before).toMatchObject({ version: 4, layoutRevision: 0 });
    const list0 = await versions(id);
    const v4before = (await s.api("GET", `/api/v1/dashboards/${id}/versions/4`)).body;
    const c0 = await counts(id);
    const dl0 = ((await s.api("GET", "/api/v1/dashboards")).body.dashboards as any[]).find((d) => d.id === id);
    await new Promise((r) => setTimeout(r, 30));
    const r = await lay(id, { baseVersion: 4, layoutRevision: 0, layout: A });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body).toMatchObject({ version: 4, layoutRevision: 1 });
    expect(layoutsOf(r.body.dashboard)).toEqual(A);
    // same versions, same actor / reason / time
    expect(await versions(id)).toEqual(list0);
    const v4 = (await s.api("GET", `/api/v1/dashboards/${id}/versions/4`)).body;
    expect(layoutsOf(v4.dashboard)).toEqual(A);
    const strip = (x: any) => ({ ...x, dashboard: { ...x.dashboard, widgets: x.dashboard.widgets.map((w: any) => ({ ...w, layout: null })) } });
    expect(strip(v4)).toEqual(strip(v4before));
    // the view: everything but the layouts, layoutRevision and updatedAt is as before
    const after = await view(id);
    expect(after.layoutRevision).toBe(1);
    expect(layoutsOf(after.dashboard)).toEqual(A);
    const rest = (x: any) => { const { updatedAt, layoutRevision, ...o } = x; void updatedAt; void layoutRevision; return strip(o); };
    expect(rest(after)).toEqual(rest(before));
    // updatedAt changes (the dashboards list shows it)
    const dl1 = ((await s.api("GET", "/api/v1/dashboards")).body.dashboards as any[]).find((d) => d.id === id);
    expect(dl1.version).toBe(4);
    expect(dl1.updatedAt).not.toBe(dl0.updatedAt);
    expect(Date.parse(dl1.updatedAt)).toBeGreaterThan(Date.parse(dl0.updatedAt));
    // no version row, no audit entry, no chat message, no model call
    expect(await counts(id)).toEqual(c0);
  });

  it("every save adds 1 to the revision, the version stays", async () => {
    const id = await newDash();
    for (let i = 0; i < 3; i++) {
      const r = await lay(id, { baseVersion: 1, layoutRevision: i, layout: i % 2 ? A : B });
      expect([r.status, r.body.version, r.body.layoutRevision]).toEqual([200, 1, i + 1]);
    }
    expect((await versions(id)).versions).toHaveLength(1);
  });

  it("a table may be made up to 12 rows high (the validator's bound), a chart not above 8", async () => {
    const id = await newDash();
    const tall = { ...A, "recent-leads": { col: 6, row: 4, w: 6, h: 12 } };
    expect((await lay(id, { baseVersion: 1, layoutRevision: 0, layout: tall })).status).toBe(200);
    const bad = { ...A, "leads-per-month": { col: 3, row: 0, w: 9, h: 9 } };
    const r = await lay(id, { baseVersion: 1, layoutRevision: 1, layout: bad });
    expect([r.status, r.body.error]).toEqual([422, "invalid_dashboard"]);
    expect(JSON.stringify(r.body)).toContain("layout_too_large");
  });
});

describe("Who may save a layout", () => {
  it("a viewer gets 403 forbidden before the body is read, even for a body that is not JSON; nothing is stored", async () => {
    const id = await newDash();
    const bad = await s.api("PUT", `/api/v1/dashboards/${id}/layout`, undefined, { ...as("viewer"), raw: "{not json", headers: { "content-type": "application/json" } });
    expect([bad.status, bad.body.error]).toEqual([403, "forbidden"]);
    const ok = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A }, as("viewer"));
    expect([ok.status, ok.body.error]).toEqual([403, "forbidden"]);
    const none = await lay(id, undefined, as("viewer"));
    expect(none.status).toBe(403);
    expect(await view(id)).toMatchObject({ version: 1, layoutRevision: 0 });
  });

  it("the unknown dashboard is 404 (before the body is checked); an editor saves", async () => {
    const r = await lay("00000000-0000-4000-8000-000000000000", { nonsense: true });
    expect([r.status, r.body.error]).toEqual([404, "dashboard_not_found"]);
    const id = await newDash();
    expect((await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A }, as("editor"))).status).toBe(200);
  });

  it("an editor with only view on a restricted dashboard gets what PUT gives, and nothing is stored; one with no grant gets the same as PUT; one with edit saves", async () => {
    const id = await newDash();
    expect((await s.api("PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" })).status).toBe(200);
    expect((await s.api("POST", `/api/v1/dashboards/${id}/grants`, { principal: { kind: "token", id: tok.granted!.id }, level: "view" })).status).toBe(201);
    const viaPut = await s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: { ...clone(D), title: "x" } }, as("granted"));
    expect(viaPut.status).toBeGreaterThanOrEqual(400);
    const viaLay = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A }, as("granted"));
    expect([viaLay.status, viaLay.body.error]).toEqual([viaPut.status, viaPut.body.error]);
    const noGrantPut = await s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: { ...clone(D), title: "x" } }, as("outsider"));
    const noGrantLay = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A }, as("outsider"));
    expect([noGrantLay.status, noGrantLay.body.error]).toEqual([noGrantPut.status, noGrantPut.body.error]);
    expect(noGrantLay.status).toBe(404);
    expect(await view(id)).toMatchObject({ version: 1, layoutRevision: 0 });
    // edit level
    expect((await s.api("POST", `/api/v1/dashboards/${id}/grants`, { principal: { kind: "token", id: tok.granted!.id }, level: "edit" })).status).toBeLessThan(300);
    const ok = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A }, as("granted"));
    expect([ok.status, ok.body.layoutRevision]).toEqual([200, 1]);
  });

  it("no use on the source is needed: an editor with edit on a restricted dashboard of a restricted source saves a layout", async () => {
    const src = await s.api("POST", "/api/v1/sources", { ...crmBody, key: "crm2", name: "CRM restricted" });
    expect(src.status, JSON.stringify(src.body)).toBe(201);
    const doc = clone(D) as any;
    for (const w of doc.widgets) w.query.source = "crm2";
    const id = await newDash(doc, src.body.id);
    expect((await s.api("PATCH", `/api/v1/dashboards/${id}/access`, { mode: "restricted" })).status).toBe(200);
    expect((await s.api("PATCH", `/api/v1/sources/${src.body.id}/access`, { mode: "restricted" })).status).toBe(200);
    expect((await s.api("POST", `/api/v1/dashboards/${id}/grants`, { principal: { kind: "token", id: tok.granted!.id }, level: "edit" })).status).toBeLessThan(300);
    const r = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A }, as("granted"));
    expect([r.status, r.body.layoutRevision]).toEqual([200, 1]);
  });
});

describe("The body", () => {
  const L = () => clone(A) as Record<string, any>;
  it("a missing id, an extra id, other keys and a non-integer are 400 invalid_request with the path, and nothing is stored", async () => {
    const id = await newDash();
    const missing = L();
    delete missing["recent-leads"];
    const extra = { ...L(), ghost: { col: 0, row: 20, w: 3, h: 2 } };
    const frac = { ...L(), "leads-total": { col: 0, row: 0, w: 3.5, h: 4 } };
    const noH = { ...L(), "leads-total": { col: 0, row: 0, w: 3 } };
    const strW = { ...L(), "leads-total": { col: 0, row: 0, w: "3", h: 4 } };
    const keyInCell = { ...L(), "leads-total": { col: 0, row: 0, w: 3, h: 4, z: 1 } };
    const cases: [string, unknown, string][] = [
      ["missing id", { baseVersion: 1, layoutRevision: 0, layout: missing }, "recent-leads"],
      ["extra id", { baseVersion: 1, layoutRevision: 0, layout: extra }, "ghost"],
      ["extra key", { baseVersion: 1, layoutRevision: 0, layout: L(), dashboard: {} }, "dashboard"],
      ["no layout", { baseVersion: 1, layoutRevision: 0 }, "layout"],
      ["no baseVersion", { layoutRevision: 0, layout: L() }, "baseVersion"],
      ["no layoutRevision", { baseVersion: 1, layout: L() }, "layoutRevision"],
      ["fractional w", { baseVersion: 1, layoutRevision: 0, layout: frac }, "leads-total"],
      ["missing h", { baseVersion: 1, layoutRevision: 0, layout: noH }, "leads-total"],
      ["string w", { baseVersion: 1, layoutRevision: 0, layout: strW }, "leads-total"],
      ["extra key in a cell", { baseVersion: 1, layoutRevision: 0, layout: keyInCell }, "leads-total"],
      ["layout is an array", { baseVersion: 1, layoutRevision: 0, layout: [] }, "layout"],
      ["fractional revision", { baseVersion: 1, layoutRevision: 0.5, layout: L() }, "layoutRevision"],
      ["a string version", { baseVersion: "1", layoutRevision: 0, layout: L() }, "baseVersion"],
    ];
    for (const [what, body, path] of cases) {
      const r = await lay(id, body);
      expect([r.status, r.body.error], what).toEqual([400, "invalid_request"]);
      expect(JSON.stringify(r.body), `${what}: names the path`).toContain(path);
    }
    expect(await view(id)).toMatchObject({ version: 1, layoutRevision: 0 });
    expect(layoutsOf((await view(id)).dashboard)).toEqual(layoutsOf(D as any));
  });

  it("a body that is not JSON, or empty, is 400 for an editor", async () => {
    const id = await newDash();
    const r = await s.api("PUT", `/api/v1/dashboards/${id}/layout`, undefined, { raw: "{nope", headers: { "content-type": "application/json" } });
    expect(r.status).toBe(400);
  });

  it("the order: the body before baseVersion, baseVersion before the ids, the ids before the layout rules", async () => {
    const id = await newDash();
    await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A }); // revision 1
    // bad body + stale version: 400
    expect((await lay(id, { baseVersion: 7, layoutRevision: 0, layout: { nope: 1 } })).status).toBe(400);
    // stale version + a missing id: 409
    const missing = clone(A) as Record<string, any>;
    delete missing["recent-leads"];
    expect((await lay(id, { baseVersion: 7, layoutRevision: 1, layout: missing })).status).toBe(409);
    expect((await lay(id, { baseVersion: 1, layoutRevision: 0, layout: missing })).status).toBe(409);
    // stale + overlap: 409
    const overlap = { ...A, "leads-by-stage": { col: 0, row: 0, w: 6, h: 4 } };
    expect((await lay(id, { baseVersion: 1, layoutRevision: 9, layout: overlap })).status).toBe(409);
    // current + missing id: 400, not 422
    expect((await lay(id, { baseVersion: 1, layoutRevision: 1, layout: missing })).status).toBe(400);
    // current + overlap: 422
    expect((await lay(id, { baseVersion: 1, layoutRevision: 1, layout: overlap })).status).toBe(422);
    expect(await view(id)).toMatchObject({ version: 1, layoutRevision: 1 });
  });
});

describe("Conflicts and rules", () => {
  it("a stale baseVersion or layoutRevision is 409 version_conflict with currentVersion and currentLayoutRevision, and nothing changes", async () => {
    const id = await newDash();
    await atVersion(id, 3);
    await lay(id, { baseVersion: 3, layoutRevision: 0, layout: A });
    for (const [bv, lr] of [[2, 1], [3, 0], [4, 1], [3, 5]] as const) {
      const r = await lay(id, { baseVersion: bv, layoutRevision: lr, layout: B });
      expect([r.status, r.body.error, r.body.currentVersion, r.body.currentLayoutRevision], `${bv}/${lr}`).toEqual([409, "version_conflict", 3, 1]);
      expect(typeof r.body.message).toBe("string");
    }
    expect(layoutsOf((await view(id)).dashboard)).toEqual(A);
  });

  it("two widgets on the same cells: 422 invalid_dashboard with a layout_overlap issue, nothing stored", async () => {
    const id = await newDash();
    const r = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: { ...A, "leads-by-stage": { col: 3, row: 0, w: 6, h: 4 } } });
    expect([r.status, r.body.error]).toEqual([422, "invalid_dashboard"]);
    expect(JSON.stringify(r.body)).toContain("layout_overlap");
    expect(await view(id)).toMatchObject({ version: 1, layoutRevision: 0 });
    expect(layoutsOf((await view(id)).dashboard)).toEqual(layoutsOf(D as any));
  });

  it("the other layout rules: bounds, sizes", async () => {
    const id = await newDash();
    const cases: [string, Record<string, any>, string][] = [
      ["out of the 12 columns", { ...A, "leads-per-month": { col: 6, row: 0, w: 9, h: 4 } }, "layout_out_of_bounds"],
      ["a KPI card too narrow", { ...A, "leads-total": { col: 0, row: 0, w: 1, h: 4 } }, "layout_too_small"],
      ["a KPI card too low", { ...A, "leads-total": { col: 0, row: 0, w: 3, h: 1 } }, "layout_too_small"],
      ["a chart too low", { ...A, "leads-by-stage": { col: 0, row: 4, w: 6, h: 2 } }, "layout_too_small"],
      ["a table too narrow", { ...A, "recent-leads": { col: 10, row: 4, w: 2, h: 4 } }, "layout_too_small"],
      ["a chart 9 rows high", { ...A, "leads-by-stage": { col: 0, row: 4, w: 6, h: 9 } }, "layout_too_large"],
      ["a table 13 rows high", { ...A, "recent-leads": { col: 6, row: 4, w: 6, h: 13 } }, "layout_too_large"],
    ];
    for (const [what, layout, code] of cases) {
      const r = await lay(id, { baseVersion: 1, layoutRevision: 0, layout });
      expect([r.status, r.body.error], what).toEqual([422, "invalid_dashboard"]);
      expect(JSON.stringify(r.body), what).toContain(code);
    }
    expect(await view(id)).toMatchObject({ version: 1, layoutRevision: 0 });
  });

  it("the pairing rule: a Filter below a widget it targets is 422 pairing; above is fine; and a Filter is in the layout object", async () => {
    const all = fixture("v2/all-components.json") as any;
    const id = await newDash(all);
    const lays = layoutsOf((await view(id)).dashboard);
    expect(Object.keys(lays).sort()).toEqual(all.widgets.map((w: any) => w.id).sort());
    const below = { ...lays, "stage-filter": { col: 0, row: 20, w: 3, h: 1 } };
    const r = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: below });
    expect([r.status, r.body.error]).toEqual([422, "invalid_dashboard"]);
    expect(JSON.stringify(r.body)).toContain("pairing");
    // without the Filter's key: 400
    const noFilter = { ...lays } as Record<string, any>;
    delete noFilter["stage-filter"];
    expect((await lay(id, { baseVersion: 1, layoutRevision: 0, layout: noFilter })).status).toBe(400);
    // the Filter moved to another place above its targets: fine
    const ok = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: { ...lays, "stage-filter": { col: 0, row: 0, w: 2, h: 1 } } });
    expect([ok.status, ok.body.layoutRevision]).toEqual([200, 1]);
    expect(ok.body.dashboard.widgets.find((w: any) => w.id === "stage-filter").layout).toEqual({ col: 0, row: 0, w: 2, h: 1 });
  });

  it("a LineChart with several measures needs four rows", async () => {
    const doc = clone(D) as any;
    const line = doc.widgets.find((w: any) => w.id === "leads-per-month");
    line.query.measures.push({ agg: "sum", field: "amount", alias: "amount_sum" });
    const id = await newDash(doc);
    const low = { ...A, "leads-per-month": { col: 3, row: 0, w: 9, h: 3 } };
    const r = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: low });
    expect([r.status, r.body.error]).toEqual([422, "invalid_dashboard"]);
    expect(JSON.stringify(r.body)).toContain("layout_too_small");
    expect((await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A })).status).toBe(200);
    // a single measure may be 3 rows
    const one = await newDash();
    expect((await lay(one, { baseVersion: 1, layoutRevision: 0, layout: low })).status).toBe(200);
  });

  it("no schema checks: a dashboard whose source has changed can still be arranged", async () => {
    const doc = {
      version: 2,
      title: "x",
      widgets: [
        { id: "tmp-sum", component: "KpiCard", props: { title: "Sum", format: "number" }, query: { source: "crm", table: "wr_tmp", measures: [{ agg: "sum", field: "amount", alias: "total" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 },
        { id: "tmp-table", component: "DataTable", props: { title: "Rows", columns: [{ field: "label", label: "Label", type: "text", priority: 1 }], sort: { field: "label", direction: "asc" } }, query: { source: "crm", table: "wr_tmp", measures: [], dimensions: [{ field: "label", alias: "label" }], filters: [], orderBy: [{ by: "label", dir: "asc" }], limit: 10 }, layout: { col: 3, row: 0, w: 9, h: 4 }, confidence: 0.9 },
      ],
    };
    const id = await newDash(doc);
    await admin("ALTER TABLE crm.wr_tmp DROP COLUMN amount", "pa_src");
    const r = await lay(id, { baseVersion: 1, layoutRevision: 0, layout: { "tmp-sum": { col: 9, row: 0, w: 3, h: 2 }, "tmp-table": { col: 0, row: 0, w: 9, h: 4 } } });
    expect([r.status, r.body.layoutRevision], JSON.stringify(r.body).slice(0, 300)).toEqual([200, 1]);
  });
});
