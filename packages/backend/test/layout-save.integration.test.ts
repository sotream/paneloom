/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// widget-rows: PUT /dashboards/:id/layout saves a move or a resize into the current version; layoutRevision guards every save
let svc: Service;
let viewer: string;
let sourceId: string;
const dash = D as unknown as { version: number; title: string; widgets: any[] };
const clone = <T>(v: T): T => structuredClone(v);
// the four widgets of the fixture in two rows of the row rules
const ROWS: Record<string, { col: number; row: number; w: number; h: number }> = {
  "leads-total": { col: 0, row: 0, w: 3, h: 4 },
  "leads-per-month": { col: 3, row: 0, w: 9, h: 4 },
  "leads-by-stage": { col: 0, row: 4, w: 6, h: 5 },
  "recent-leads": { col: 6, row: 4, w: 6, h: 5 },
};
const swapped = () => ({ ...ROWS, "leads-total": { col: 9, row: 0, w: 3, h: 4 }, "leads-per-month": { col: 0, row: 0, w: 9, h: 4 } });
const create = async () => (await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: dash })).body.id as string;
const put = (id: string, body: unknown, token?: string) => svc.api("PUT", `/api/v1/dashboards/${id}/layout`, body, token ? { token } : {});
const versions = async (id: string) => (await svc.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions.map((v: any) => v.version);
const layoutsOf = (d: { widgets: any[] }) => Object.fromEntries(d.widgets.map((w) => [w.id, w.layout]));
const chat = (id: string, body: unknown) => svc.api("POST", `/api/v1/dashboards/${id}/chat`, body);

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  sourceId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vi", role: "viewer" })).body.token;
});
afterAll(async () => {
  await svc?.stop();
});

describe("save the layout into the current version", () => {
  it("adds no version, answers the view with the next revision and changes only the layouts", async () => {
    const id = await create();
    const before = (await svc.api("GET", `/api/v1/dashboards/${id}`)).body;
    expect(before.layoutRevision).toBe(0);
    const r = await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS });
    expect([r.status, r.body.version, r.body.layoutRevision]).toEqual([200, 1, 1]);
    expect(await versions(id)).toEqual([1]);
    const v1 = (await svc.api("GET", `/api/v1/dashboards/${id}/versions/1`)).body.dashboard;
    expect(layoutsOf(v1)).toEqual(ROWS);
    expect(v1.widgets.map((w: any) => ({ ...w, layout: null }))).toEqual(before.dashboard.widgets.map((w: any) => ({ ...w, layout: null })));
    // no audit entry, no message
    expect(await withClient(async (c) => Number((await c.query("SELECT count(*) AS n FROM audit WHERE dashboard_id = $1", [id])).rows[0].n))).toBe(0);
  });

  it("two saves with the same revision: one 200, one 409 with the current version and revision", async () => {
    const id = await create();
    await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS });
    const [a, b] = await Promise.all([put(id, { baseVersion: 1, layoutRevision: 1, layout: swapped() }), put(id, { baseVersion: 1, layoutRevision: 1, layout: ROWS })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const lost = a.status === 409 ? a : b;
    expect([lost.body.error, lost.body.currentVersion, lost.body.currentLayoutRevision]).toEqual(["version_conflict", 1, 2]);
  });

  it("a save after a new version is 409 and the old version is unchanged", async () => {
    const id = await create();
    const saved = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, layoutRevision: 0, dashboard: { ...clone(dash), title: "Other" } });
    expect([saved.status, saved.body.version, saved.body.layoutRevision]).toEqual([200, 2, 0]);
    const r = await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS });
    expect([r.status, r.body.currentVersion, r.body.currentLayoutRevision]).toEqual([409, 2, 0]);
    expect(layoutsOf((await svc.api("GET", `/api/v1/dashboards/${id}/versions/1`)).body.dashboard)).toEqual(layoutsOf(dash));
  });

  it("a document save with an old revision is 409 and the layout stays; without layoutRevision it is not checked", async () => {
    const id = await create();
    await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS });
    const stale = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, layoutRevision: 0, dashboard: { ...clone(dash), title: "Stale" } });
    expect([stale.status, stale.body.error, stale.body.currentVersion, stale.body.currentLayoutRevision]).toEqual([409, "version_conflict", 1, 1]);
    expect(layoutsOf((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard)).toEqual(ROWS);
    const old = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: { ...clone(dash), title: "Old client" } });
    expect([old.status, old.body.layoutRevision]).toEqual([200, 0]);
  });

  it("ids and rules: a missing or an unknown id is 400, an overlap 422, nothing stored", async () => {
    const id = await create();
    const missing = Object.fromEntries(Object.entries(ROWS).filter(([k]) => k !== "recent-leads"));
    const r1 = await put(id, { baseVersion: 1, layoutRevision: 0, layout: missing });
    expect([r1.status, r1.body.error]).toEqual([400, "invalid_request"]);
    const r2 = await put(id, { baseVersion: 1, layoutRevision: 0, layout: { ...ROWS, nope: { col: 0, row: 20, w: 3, h: 2 } } });
    expect([r2.status, r2.body.error]).toEqual([400, "invalid_request"]);
    const r3 = await put(id, { baseVersion: 1, layoutRevision: 0, layout: { ...ROWS, "recent-leads": { col: 0, row: 4, w: 6, h: 5 } } });
    expect([r3.status, r3.body.error, r3.body.issues.map((i: any) => i.code)]).toEqual([422, "invalid_dashboard", ["layout_overlap"]]);
    const r4 = await put(id, { baseVersion: 1, layoutRevision: 0, layout: { ...ROWS, "leads-total": { col: 0, row: 0, w: 3 } } });
    expect([r4.status, r4.body.error]).toEqual([400, "invalid_request"]);
    const r5 = await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS, extra: 1 });
    expect(r5.status).toBe(400);
    expect((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.layoutRevision).toBe(0);
  });

  it("a viewer is 403 before the body is read", async () => {
    const id = await create();
    const r = await svc.api("PUT", `/api/v1/dashboards/${id}/layout`, undefined, { token: viewer, raw: "{not json", headers: { "content-type": "application/json" } });
    expect([r.status, r.body.error]).toEqual([403, "forbidden"]);
  });

  it("revert brings back the last saved layout with revision 0", async () => {
    const id = await create();
    await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS });
    await put(id, { baseVersion: 1, layoutRevision: 1, layout: swapped() });
    await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, layoutRevision: 2, dashboard: { ...clone(dash), title: "Two" } });
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect([r.status, r.body.version, r.body.layoutRevision]).toEqual([200, 3, 0]);
    expect(layoutsOf(r.body.dashboard)).toEqual(swapped());
  });

  it("a layout saved while a chat turn waits for the model: the turn is version_changed and the layout stays", async () => {
    const id = await create();
    const total = { ...clone(dash.widgets[0]), id: "late", props: { title: "Late", format: "number" }, layout: { col: 0, row: 12, w: 3, h: 2 } };
    svc.script([{ content: JSON.stringify({ outcome: "changes", text: "Done.", widgets: [total] }), delayMs: 400 }]);
    const turn = chat(id, { message: "add", baseVersion: 1 });
    await new Promise((r) => setTimeout(r, 150));
    expect((await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS })).status).toBe(200);
    const r = await turn;
    expect([r.status, r.body.error, r.body.currentVersion]).toEqual([409, "version_changed", 1]);
    expect(layoutsOf((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.dashboard)).toEqual(ROWS);
    expect(await versions(id)).toEqual([1]);
  });

  it("a chat change is stored in rows and resets the revision; an untouched row keeps its sizes", async () => {
    const id = await create();
    await put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS });
    const table = { ...clone(dash.widgets[3]), id: "more-leads", props: { ...clone(dash.widgets[3].props), title: "More leads" }, layout: { col: 0, row: 30, w: 12, h: 5 } };
    svc.script([json({ outcome: "changes", text: "Done.", widgets: [table] })]);
    const r = await chat(id, { message: "add a table", baseVersion: 1 });
    expect([r.status, r.body.outcome, r.body.version]).toEqual([200, "changes", 2]);
    const now = (await svc.api("GET", `/api/v1/dashboards/${id}`)).body;
    expect(now.layoutRevision).toBe(0);
    expect(layoutsOf(now.dashboard)).toEqual({ ...ROWS, "more-leads": { col: 0, row: 9, w: 12, h: 5 } });
  });

  it("after a restore, a layout saved into it makes restoredUnchanged false and a repeat restore adds a new row", async () => {
    const id = await create();
    await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, layoutRevision: 0, dashboard: { ...clone(dash), title: "Two" } });
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect(r.body.version).toBe(3);
    const top = async () => (await svc.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions[0];
    expect((await top()).restoredUnchanged).toBe(true);
    expect((await put(id, { baseVersion: 3, layoutRevision: 0, layout: ROWS })).status).toBe(200);
    expect((await top()).restoredUnchanged).toBe(false);
    const again = await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect([again.status, again.body.version]).toEqual([200, 4]);
    expect(await versions(id)).toEqual([4, 3, 2, 1]);
  });

  it("a layout save racing a revert of the same version is never lost: the revert copies it, or the save is refused", async () => {
    for (let i = 0; i < 5; i++) {
      const id = await create();
      // revert to the current version while a layout is saved into it
      const [l, r] = await Promise.all([put(id, { baseVersion: 1, layoutRevision: 0, layout: ROWS }), svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 })]);
      expect(r.status).toBe(200);
      const now = (await svc.api("GET", `/api/v1/dashboards/${id}`)).body;
      if (l.status === 200) expect(layoutsOf(now.dashboard), `run ${i}: the saved layout is kept`).toEqual(ROWS);
      else expect([l.status, layoutsOf(now.dashboard)]).toEqual([409, layoutsOf(dash)]);
    }
  });
});
