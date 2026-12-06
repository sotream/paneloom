import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";

/*
 * Black-box API tests of openspec/changes/ask-ai-panel-answers (dashboards-api "A removal records the version that applied it" and
 * "A bad appliesMessageId is refused"), written by the tester from the delta spec and docs/api.md only. The model is the harness's
 * scripted fake (no billed call).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
const W = D.widgets as Any[];
beforeAll(async () => {
  await createFixtures();
  s = await startService();
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

const newDash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: "Applies" } });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const proposal = async (id: string, version: number, ids = [W[0]!.id]) => {
  s.script([json({ outcome: "propose_remove", widgetIds: ids, text: "These can go." })]);
  const r = await s.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "Remove it", baseVersion: version });
  expect(r.body).toMatchObject({ status: "ok", outcome: "propose_remove" });
  return r.body.assistant.id as string;
};
const cur = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const msg = async (id: string, mid: string) => ((await s.api("GET", `/api/v1/dashboards/${id}/chat`)).body.messages as Any[]).find((m) => m.id === mid)!;
const without = (dash: Any, ids: string[]) => ({ ...dash, widgets: dash.widgets.filter((w: Any) => !ids.includes(w.id)) });
const put = (id: string, body: Any) => s.api("PUT", `/api/v1/dashboards/${id}`, body);

describe("appliesMessageId on PUT /dashboards/:id", () => {
  it("stores the new version on the proposal message; GET chat returns it; no version before", async () => {
    const d = await newDash();
    const mid = await proposal(d.id, d.version);
    expect((await msg(d.id, mid)).version).toBeUndefined();
    const c = await cur(d.id);
    const r = await put(d.id, { baseVersion: c.version, dashboard: without(c.dashboard, [W[0]!.id]), appliesMessageId: mid });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.version).toBe(c.version + 1);
    const m = await msg(d.id, mid);
    expect(m.version).toBe(c.version + 1);
    expect(m.outcome).toBe("propose_remove");
    expect(m.detail.widgets[0].id).toBe(W[0]!.id); // the proposal's detail is kept
  });

  it("a PUT without it is the ordinary save and leaves proposals alone", async () => {
    const d = await newDash();
    const mid = await proposal(d.id, d.version);
    const c = await cur(d.id);
    const r = await put(d.id, { baseVersion: c.version, dashboard: without(c.dashboard, [W[0]!.id]) });
    expect(r.status).toBe(200);
    expect((await msg(d.id, mid)).version).toBeUndefined();
  });

  it("an id that does not exist on the dashboard is 400 invalid_request and stores nothing", async () => {
    const d = await newDash();
    const c = await cur(d.id);
    const r = await put(d.id, { baseVersion: c.version, dashboard: without(c.dashboard, [W[0]!.id]), appliesMessageId: "00000000-0000-4000-8000-000000000000" });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain("invalid_request");
    expect((await cur(d.id)).version).toBe(c.version);
  });

  it("a string that is not an id is 400", async () => {
    const d = await newDash();
    const c = await cur(d.id);
    const r = await put(d.id, { baseVersion: c.version, dashboard: c.dashboard, appliesMessageId: "nope" });
    expect(r.status).toBe(400);
    expect((await cur(d.id)).version).toBe(c.version);
  });

  it("a message of outcome changes or a user message is 400, nothing stored", async () => {
    const d = await newDash();
    s.script([json({ outcome: "changes", text: "Added.", widgets: [...W, { id: "ap-kpi", component: "KpiCard", props: { title: "Ap" }, confidence: 0.9, layout: { col: 0, row: 20, w: 3, h: 2 }, query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 } }] })]);
    const a = await s.api("POST", `/api/v1/dashboards/${d.id}/chat`, { message: "add", baseVersion: d.version });
    expect(a.body.outcome).toBe("changes");
    const c = await cur(d.id);
    for (const mid of [a.body.assistant.id, a.body.user.id]) {
      const r = await put(d.id, { baseVersion: c.version, dashboard: c.dashboard, appliesMessageId: mid });
      expect(r.status).toBe(400);
    }
    expect((await cur(d.id)).version).toBe(c.version);
    expect((await msg(d.id, a.body.assistant.id)).version).toBe(a.body.version); // untouched
  });

  it("a proposal that already has a version is 400 the second time", async () => {
    const d = await newDash();
    const mid = await proposal(d.id, d.version);
    const c = await cur(d.id);
    expect((await put(d.id, { baseVersion: c.version, dashboard: without(c.dashboard, [W[0]!.id]), appliesMessageId: mid })).status).toBe(200);
    const c2 = await cur(d.id);
    const again = await put(d.id, { baseVersion: c2.version, dashboard: without(c2.dashboard, [W[1]!.id]), appliesMessageId: mid });
    expect(again.status).toBe(400);
    expect((await cur(d.id)).version).toBe(c2.version);
    expect((await msg(d.id, mid)).version).toBe(c.version + 1);
  });

  it("a proposal of another dashboard is 400", async () => {
    const d1 = await newDash();
    const d2 = await newDash();
    const mid = await proposal(d1.id, d1.version);
    const c = await cur(d2.id);
    const r = await put(d2.id, { baseVersion: c.version, dashboard: without(c.dashboard, [W[0]!.id]), appliesMessageId: mid });
    expect(r.status).toBe(400);
    expect((await msg(d1.id, mid)).version).toBeUndefined();
  });

  it("409 version_conflict leaves the message without a version, and it can be applied after", async () => {
    const d = await newDash();
    const mid = await proposal(d.id, d.version);
    const c = await cur(d.id);
    const r = await put(d.id, { baseVersion: c.version + 5, dashboard: without(c.dashboard, [W[0]!.id]), appliesMessageId: mid });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain("version_conflict");
    expect((await msg(d.id, mid)).version).toBeUndefined();
    expect((await put(d.id, { baseVersion: c.version, dashboard: without(c.dashboard, [W[0]!.id]), appliesMessageId: mid })).status).toBe(200);
    expect((await msg(d.id, mid)).version).toBe(c.version + 1);
  });

  it("422 (an invalid dashboard) leaves the message without a version", async () => {
    const d = await newDash();
    const mid = await proposal(d.id, d.version);
    const c = await cur(d.id);
    const bad = { ...without(c.dashboard, [W[0]!.id]), widgets: [{ ...W[1], component: "Nope" }] };
    const r = await put(d.id, { baseVersion: c.version, dashboard: bad, appliesMessageId: mid });
    expect(r.status).toBe(422);
    expect((await msg(d.id, mid)).version).toBeUndefined();
    expect((await cur(d.id)).version).toBe(c.version);
  });

  it("the version survives Undo: reverting leaves the proposal's stored version as it was", async () => {
    const d = await newDash();
    const mid = await proposal(d.id, d.version);
    const c = await cur(d.id);
    await put(d.id, { baseVersion: c.version, dashboard: without(c.dashboard, [W[0]!.id]), appliesMessageId: mid });
    const rev = await s.api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: c.version });
    expect(rev.status).toBe(200);
    expect((await msg(d.id, mid)).version).toBe(c.version + 1);
  });
});
