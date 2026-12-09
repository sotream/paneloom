/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";

/*
 * Black-box tests of change widget-rows (#922), backend: the layout revision across the other routes. Written from the change's
 * dashboards-api ("Save a new version" modified scenarios, "Save the layout into the current version" races), dashboard-versions,
 * roles (OpenAPI and docs) deltas, design.md and docs/api.md only. The model is the harness's scripted fake (delayMs holds a turn
 * while the layout is saved); no billed call.
 */
let s: Service;
let sourceId = "";
let n = 0;
const clone = <T>(v: T): T => structuredClone(v);
const A: Record<string, { col: number; row: number; w: number; h: number }> = {
  "leads-total": { col: 0, row: 0, w: 3, h: 4 },
  "leads-per-month": { col: 3, row: 0, w: 9, h: 4 },
  "leads-by-stage": { col: 0, row: 4, w: 6, h: 4 },
  "recent-leads": { col: 6, row: 4, w: 6, h: 4 },
};
const B = { ...A, "leads-total": { col: 9, row: 0, w: 3, h: 4 }, "leads-per-month": { col: 0, row: 0, w: 9, h: 4 } };
const base = D as any;
const lay = (id: string, body: unknown) => s.api("PUT", `/api/v1/dashboards/${id}/layout`, body);
const view = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const versions = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions as any[];
const layoutsOf = (d: { widgets: any[] }) => Object.fromEntries(d.widgets.map((w) => [w.id, w.layout]));
const put = (id: string, baseVersion: number, layoutRevision: number | undefined, dashboard: any) =>
  s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion, ...(layoutRevision === undefined ? {} : { layoutRevision }), dashboard });
const newDash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...clone(base), title: `WR flow ${++n}` } });
  expect(r.status).toBe(201);
  return r.body.id as string;
};
/** Saves `layout` into the current version of `id`. */
const arrange = async (id: string, layout = A) => {
  const c = await view(id);
  const r = await lay(id, { baseVersion: c.version, layoutRevision: c.layoutRevision, layout });
  expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
  return r.body;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  sourceId = (await s.api("POST", "/api/v1/sources", crmBody)).body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("layoutRevision is on every dashboard view and reset to 0 by every new version", () => {
  it("create, GET, PUT (save), revert answers carry it; a save, a revert and a create give 0", async () => {
    const c = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: clone(base) });
    expect([c.status, c.body.layoutRevision]).toEqual([201, 0]);
    const id = c.body.id as string;
    expect((await view(id)).layoutRevision).toBe(0);
    await arrange(id);
    await arrange(id, B);
    expect((await view(id)).layoutRevision).toBe(2);
    const sv = await put(id, 1, 2, { ...(await view(id)).dashboard, title: "Saved" });
    expect([sv.status, sv.body.version, sv.body.layoutRevision]).toEqual([200, 2, 0]);
    await arrange(id, A);
    const rv = await s.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect([rv.status, rv.body.version, rv.body.layoutRevision]).toEqual([200, 3, 0]);
    expect((await view(id)).layoutRevision).toBe(0);
  });

  it("generate, a chat turn and a widget edit answer with it, and reset it", async () => {
    s.script([json(base)]);
    const g = await s.api("POST", "/api/v1/generate", { sourceId, request: "A CRM overview" });
    expect([g.status, g.body.status]).toEqual([200, "ok"]); // the answer is not the dashboard view: the revision is read from GET
    const id = g.body.dashboardId as string;
    expect((await view(id)).layoutRevision).toBe(0);
    await arrange(id);
    expect((await view(id)).layoutRevision).toBe(1);
    const w0 = clone(base.widgets[0]);
    s.script([json({ outcome: "changes", text: "Renamed.", widgets: [{ ...w0, props: { ...w0.props, title: "Leads (chat)" } }] })]);
    const ch = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "rename", baseVersion: 1 });
    expect([ch.status, ch.body.outcome, ch.body.version], JSON.stringify(ch.body).slice(0, 300)).toEqual([200, "changes", 2]);
    expect((await view(id)).layoutRevision).toBe(0);
    await arrange(id, layoutsOf((await view(id)).dashboard));
    expect((await view(id)).layoutRevision).toBe(1);
    const cur = (await view(id)).dashboard.widgets[0];
    s.script([json({ ...cur, props: { ...cur.props, title: "Leads (edit)" } })]);
    const e = await s.api("POST", `/api/v1/dashboards/${id}/widgets/leads-total/edit`, { instruction: "rename" });
    expect([e.status, e.body.status, e.body.version], JSON.stringify(e.body).slice(0, 300)).toEqual([200, "ok", 3]);
    expect((await view(id)).layoutRevision).toBe(0);
  });
});

describe("Save a new version", () => {
  it("Save: the view has layoutRevision 0 and the new title; Conflict: a stale baseVersion and a stale layoutRevision are 409 with currentVersion and currentLayoutRevision", async () => {
    const id = await newDash();
    const r = await put(id, 1, 0, { ...clone(base), title: "Other" });
    expect([r.status, r.body.version, r.body.layoutRevision, r.body.dashboard.title]).toEqual([200, 2, 0, "Other"]);
    expect(((await s.api("GET", "/api/v1/dashboards")).body.dashboards as any[]).find((d) => d.id === id).title).toBe("Other");
    const a = await put(id, 1, 0, { ...clone(base), title: "Again" });
    const b = await put(id, 2, 3, { ...clone(base), title: "Again" });
    for (const x of [a, b]) expect([x.status, x.body.error, x.body.currentVersion, x.body.currentLayoutRevision]).toEqual([409, "version_conflict", 2, 0]);
    expect((await view(id)).dashboard.title).toBe("Other");
    expect(await versions(id)).toHaveLength(2);
  });

  it("the check of baseVersion and layoutRevision comes before the document: a stale save with an invalid document is 409", async () => {
    const id = await newDash();
    const r = await put(id, 5, 0, { nonsense: true });
    expect(r.status).toBe(409);
    const ok = await put(id, 1, 0, { nonsense: true });
    expect(ok.status).toBe(422);
  });

  it("Concurrent saves: two PUT with baseVersion 2 are one 200 and one 409, the current version is 3", async () => {
    const id = await newDash();
    await put(id, 1, 0, { ...clone(base), title: "Two" });
    const [a, b] = await Promise.all([put(id, 2, 0, { ...clone(base), title: "X" }), put(id, 2, 0, { ...clone(base), title: "Y" })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await view(id)).version).toBe(3);
  });

  it("without layoutRevision the revision is not checked, and the save resets it to 0", async () => {
    const id = await newDash();
    await arrange(id);
    await arrange(id, B);
    const r = await put(id, 1, undefined, { ...clone(base), title: "Old client" });
    expect([r.status, r.body.version, r.body.layoutRevision]).toEqual([200, 2, 0]);
  });

  it("A save of the document after a layout save: an editor who still shows revision 0 gets 409, the other editor's layout stays", async () => {
    const id = await newDash();
    await arrange(id);
    const r = await put(id, 1, 0, { ...clone(base), title: "Stale title" });
    expect([r.status, r.body.error, r.body.currentVersion, r.body.currentLayoutRevision]).toEqual([409, "version_conflict", 1, 1]);
    const now = await view(id);
    expect(layoutsOf(now.dashboard)).toEqual(A);
    expect(now.dashboard.title).not.toBe("Stale title");
    expect(await versions(id)).toHaveLength(1);
  });
});

describe("Save the layout into the current version: races", () => {
  it("Two editors: two saves with baseVersion 4 and layoutRevision 1 at the same time are one 200 (revision 2) and one 409 (currentVersion 4, currentLayoutRevision 2)", async () => {
    const id = await newDash();
    for (let v = 1; v < 4; v++) expect((await put(id, v, 0, { ...clone(base), title: `v${v + 1}` })).status).toBe(200);
    await arrange(id);
    expect(await view(id)).toMatchObject({ version: 4, layoutRevision: 1 });
    const [a, b] = await Promise.all([lay(id, { baseVersion: 4, layoutRevision: 1, layout: B }), lay(id, { baseVersion: 4, layoutRevision: 1, layout: A })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const ok = a.status === 200 ? a : b;
    const lost = a.status === 200 ? b : a;
    expect([ok.body.version, ok.body.layoutRevision]).toEqual([4, 2]);
    expect([lost.body.error, lost.body.currentVersion, lost.body.currentLayoutRevision]).toEqual(["version_conflict", 4, 2]);
    // the layout that stays is the winner's
    expect(layoutsOf((await view(id)).dashboard)).toEqual(layoutsOf(ok.body.dashboard));
    // many at once: exactly one wins
    const many = await Promise.all([0, 1, 2, 3, 4].map((i) => lay(id, { baseVersion: 4, layoutRevision: 2, layout: i % 2 ? A : B })));
    expect(many.filter((x) => x.status === 200)).toHaveLength(1);
    expect(many.filter((x) => x.status === 409)).toHaveLength(4);
    expect((await view(id)).layoutRevision).toBe(3);
  });

  it("A layout save after a new version: baseVersion 4 after a chat turn stored version 5 is 409 (currentVersion 5, currentLayoutRevision 0) and version 4 is unchanged", async () => {
    const id = await newDash();
    for (let v = 1; v < 4; v++) await put(id, v, 0, { ...clone(base), title: `v${v + 1}` });
    const v4 = (await s.api("GET", `/api/v1/dashboards/${id}/versions/4`)).body;
    const w0 = clone((await view(id)).dashboard.widgets[0]);
    s.script([json({ outcome: "changes", text: "Renamed.", widgets: [{ ...w0, props: { ...w0.props, title: "Chat title" } }] })]);
    const ch = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "rename", baseVersion: 4 });
    expect([ch.status, ch.body.version]).toEqual([200, 5]);
    const r = await lay(id, { baseVersion: 4, layoutRevision: 0, layout: B });
    expect([r.status, r.body.error, r.body.currentVersion, r.body.currentLayoutRevision]).toEqual([409, "version_conflict", 5, 0]);
    expect((await s.api("GET", `/api/v1/dashboards/${id}/versions/4`)).body).toEqual(v4);
  });

  it("A layout saved while the model works: the chat turn stores no version and answers 409 version_changed, the saved layout stays", async () => {
    const id = await newDash();
    const w0 = clone(base.widgets[0]);
    s.script([{ content: JSON.stringify({ outcome: "changes", text: "Renamed.", widgets: [{ ...w0, props: { ...w0.props, title: "Late" } }] }), delayMs: 500 }]);
    const turn = s.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "rename", baseVersion: 1 });
    await sleep(200);
    expect((await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A })).status).toBe(200);
    const r = await turn;
    expect([r.status, r.body.error], JSON.stringify(r.body).slice(0, 300)).toEqual([409, "version_changed"]);
    const now = await view(id);
    expect([now.version, now.layoutRevision]).toEqual([1, 1]);
    expect(layoutsOf(now.dashboard)).toEqual(A);
    expect(now.dashboard.widgets[0].props.title).toBe(base.widgets[0].props.title);
    expect(await versions(id)).toHaveLength(1);
  });

  it("A layout saved while a widget edit waits for the model: the edit answers 409 version_conflict and stores no version", async () => {
    const id = await newDash();
    const w0 = clone(base.widgets[0]);
    s.script([{ content: JSON.stringify({ ...w0, props: { ...w0.props, title: "Late edit" } }), delayMs: 500 }]);
    const edit = s.api("POST", `/api/v1/dashboards/${id}/widgets/leads-total/edit`, { instruction: "rename it" });
    await sleep(200);
    expect((await lay(id, { baseVersion: 1, layoutRevision: 0, layout: A })).status).toBe(200);
    const r = await edit;
    expect([r.status, r.body.error], JSON.stringify(r.body).slice(0, 300)).toEqual([409, "version_conflict"]);
    const now = await view(id);
    expect([now.version, now.layoutRevision]).toEqual([1, 1]);
    expect(layoutsOf(now.dashboard)).toEqual(A);
    expect(await versions(id)).toHaveLength(1);
  });

  it("a turn that began after the layout save stores its version (revision back to 0)", async () => {
    const id = await newDash();
    await arrange(id);
    const w0 = clone(base.widgets[0]);
    s.script([json({ outcome: "changes", text: "Renamed.", widgets: [{ ...w0, props: { ...w0.props, title: "After" } }] })]);
    const r = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "rename", baseVersion: 1 });
    expect([r.status, r.body.version]).toEqual([200, 2]);
    expect((await view(id)).layoutRevision).toBe(0);
  });
});

describe("dashboard-versions", () => {
  it("Moves leave the history alone: three layout saves leave the same rows (actor, reason, time) and the current version shows the new layout", async () => {
    const id = await newDash();
    await put(id, 1, 0, { ...clone(base), title: "Second" });
    const before = await versions(id);
    await arrange(id);
    await arrange(id, B);
    await arrange(id, { ...A, "recent-leads": { col: 6, row: 4, w: 6, h: 6 } });
    expect(await versions(id)).toEqual(before);
    expect(layoutsOf((await s.api("GET", `/api/v1/dashboards/${id}/versions/2`)).body.dashboard)["recent-leads"]).toEqual({ col: 6, row: 4, w: 6, h: 6 });
    // version 1 is no longer current and never changes
    expect(layoutsOf((await s.api("GET", `/api/v1/dashboards/${id}/versions/1`)).body.dashboard)).toEqual(layoutsOf(base));
  });

  it("Revert brings back a layout: version 3 whose layout was saved twice, version 4 stored, revert to 3 is version 5 with that layout and revision 0", async () => {
    const id = await newDash();
    await put(id, 1, 0, { ...clone(base), title: "v2" });
    await put(id, 2, 0, { ...clone(base), title: "v3" });
    await arrange(id, A);
    await arrange(id, B);
    const v3 = (await s.api("GET", `/api/v1/dashboards/${id}/versions/3`)).body;
    expect(layoutsOf(v3.dashboard)).toEqual(B);
    expect((await put(id, 3, 2, { ...clone(base), title: "v4" })).status).toBe(200);
    const r = await s.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 3 });
    expect([r.status, r.body.version, r.body.layoutRevision]).toEqual([200, 5, 0]);
    expect(r.body.dashboard).toEqual({ ...v3.dashboard, title: "v4" });
    expect(layoutsOf((await s.api("GET", `/api/v1/dashboards/${id}/versions/5`)).body.dashboard)).toEqual(B);
    expect((await versions(id))[0]).toMatchObject({ version: 5, restoredFrom: { version: 3 } });
  });

  it("A removal still adds a version (and starts at revision 0)", async () => {
    const id = await newDash();
    await arrange(id);
    const c = await view(id);
    const n0 = (await versions(id)).length;
    const r = await put(id, c.version, c.layoutRevision, { ...c.dashboard, widgets: c.dashboard.widgets.filter((w: any) => w.id !== "recent-leads") });
    expect([r.status, r.body.layoutRevision]).toEqual([200, 0]);
    expect(await versions(id)).toHaveLength(n0 + 1);
  });
});

describe("roles and the interface description", () => {
  it("the OpenAPI document has PUT /dashboards/{id}/layout with layoutRevision and currentLayoutRevision", async () => {
    const doc = (await s.api("GET", "/api/v1/openapi.json", undefined, { token: null })).body;
    const op = doc.paths["/api/v1/dashboards/{id}/layout"]?.put;
    expect(op, "PUT /api/v1/dashboards/{id}/layout").toBeDefined();
    const text = JSON.stringify(doc);
    expect(text).toContain("currentLayoutRevision");
    expect(JSON.stringify(op)).toContain("layoutRevision");
    expect(JSON.stringify(op)).toContain("baseVersion");
    for (const code of ["200", "400", "403", "404", "409", "422"]) expect(Object.keys(op.responses), code).toContain(code);
    // the dashboard view and the save carry layoutRevision
    expect(JSON.stringify(doc.paths["/api/v1/dashboards/{id}"].put)).toContain("layoutRevision");
    expect(JSON.stringify(doc.paths["/api/v1/dashboards/{id}"].get) + JSON.stringify(doc.components ?? {})).toContain("layoutRevision");
  });

  it("docs/api.md lists the route and the revision", () => {
    const md = readFileSync(resolve(import.meta.dirname, "../../../docs/api.md"), "utf8");
    expect(md).toContain("PUT /api/v1/dashboards/{id}/layout");
    expect(md).toContain("layoutRevision");
    expect(md).toContain("currentLayoutRevision");
  });

  it("a viewer's save of a layout is 403 (the table has the row editor), an editor's is not", async () => {
    const v = (await s.api("POST", "/api/v1/tokens", { name: "wr-flow-viewer", role: "viewer" })).body.token;
    const e = (await s.api("POST", "/api/v1/tokens", { name: "wr-flow-editor", role: "editor" })).body.token;
    const id = await newDash();
    const body = { baseVersion: 1, layoutRevision: 0, layout: A };
    expect((await s.api("PUT", `/api/v1/dashboards/${id}/layout`, body, { token: v })).status).toBe(403);
    expect((await s.api("PUT", `/api/v1/dashboards/${id}/layout`, body, { token: e })).status).toBe(200);
  });
});
