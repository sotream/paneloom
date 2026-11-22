import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, json, SRC_URL, startService, type Service } from "./api-harness.js";

let svc: Service;
let bigId: string;
let crmId: string;
const cols = Array.from({ length: 15 }, (_, c) => `col_${c} text`).join(", ");
const tables = Array.from({ length: 120 }, (_, i) => `t_${String(i).padStart(3, "0")}`);
const kpi = (table: string, source = "big") => ({
  version: 2, title: "Count",
  widgets: [{ id: "n", component: "KpiCard", props: { title: "Rows", format: "number" }, query: { source, table, measures: [{ agg: "count", alias: "c" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 }],
});
const empty = async () => (await svc.api("POST", "/api/v1/dashboards", { sourceId: bigId, dashboard: { version: 2, title: "New dashboard", widgets: [] } })).body.id as string;
const modelCalls = () => svc.fake.requests.filter((q) => q.path === "/api/chat").length;

beforeAll(async () => {
  await createFixtures();
  await admin(
    `CREATE SCHEMA big; ${tables.map((t) => `CREATE TABLE big.${t} (${cols});`).join(" ")} GRANT USAGE ON SCHEMA big TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA big TO pa_reader;`,
    "pa_src",
  );
  svc = await startService();
  bigId = (await svc.api("POST", "/api/v1/sources", { key: "big", name: "Big", type: "postgres", url: SRC_URL, schema: "big" })).body.id;
  crmId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
});
afterAll(async () => {
  await svc?.stop();
});

describe("the tables considered are in the answer", () => {
  it("generate on 120 tables: selection in the body, two model calls", async () => {
    svc.script([json({ tables: ["t_097"] }), json(kpi("t_097"))]);
    const before = modelCalls();
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: "How many rows in t_097?" });
    expect([r.status, r.body.status]).toEqual([200, "ok"]);
    expect(r.body.selection).toMatchObject({ via: "model", total: 120 });
    expect(r.body.selection.tables[0]).toBe("t_097");
    expect(modelCalls() - before).toBe(2);
    expect(r.body.trace.selection).toMatchObject({ promptId: "select@2", outcome: "tables" });
  });

  it("generate on a small source: no selection key and one call", async () => {
    svc.script([json(kpi("leads", "crm"))]);
    const before = modelCalls();
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: crmId, request: "How many leads?" });
    expect(r.body).not.toHaveProperty("selection");
    expect(modelCalls() - before).toBe(1);
  });

  it("a chat turn returns the selection and a reload still has it in the assistant's detail", async () => {
    const id = await empty();
    svc.script([json({ tables: ["t_097"] }), json({ outcome: "message", text: "Ready." })]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "What is in t_097?", baseVersion: 1 });
    expect([r.status, r.body.status]).toEqual([200, "ok"]);
    expect(r.body.selection).toMatchObject({ via: "model", total: 120 });
    expect(r.body.assistant.detail.selection).toEqual(r.body.selection);
    const t = (await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body;
    expect(t.messages[1].detail.selection).toEqual(r.body.selection);
    // the history sent to the model stays text only
    svc.script([json({ tables: ["t_097"] }), json({ outcome: "message", text: "Again." })]);
    svc.fake.requests.length = 0;
    await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "And again?", baseVersion: 1 });
    const sent = JSON.stringify(svc.fake.requests);
    expect(sent).toContain("Ready.");
    expect(sent).not.toContain("Looked at");
    expect(sent).not.toContain('\\"via\\"');
  });
});

const ask = { clarification: { question: "Which data?", options: ["Orders", "Tickets"] } };

describe("selection on every status and route", () => {
  it("generate: a question from the selection step carries selection with no table", async () => {
    svc.script([json(ask)]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: "Show me the numbers" });
    expect([r.status, r.body.status]).toEqual([200, "clarification"]);
    expect(r.body.selection).toEqual({ via: "model", tables: [], total: 120 });
  });

  it("generate: a failed selection call is failed and carries selection with no table", async () => {
    svc.script([{ status: 500, body: {} }]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: "Rows of t_001" });
    expect([r.status, r.body.status]).toEqual([200, "failed"]);
    expect(r.body.selection).toEqual({ via: "model", tables: [], total: 120 });
  });

  it("point edit returns selection", async () => {
    svc.script([json({ tables: ["t_097"] }), json(kpi("t_097"))]);
    const g = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: "Rows of t_097" });
    expect(g.body.selection).toBeDefined();
    const w = g.body.dashboard.widgets[0];
    svc.script([json({ tables: ["t_097"] }), json({ ...w, props: { title: "Row count", format: "number" } })]);
    const e = await svc.api("POST", `/api/v1/dashboards/${g.body.dashboardId}/widgets/n/edit`, { instruction: "Rename it to Row count" });
    expect([e.status, e.body.status]).toEqual([200, "ok"]);
    expect(e.body.selection).toMatchObject({ via: "model", total: 120 });
  });

  it("chat: a question from the selection step is stored with a selection of no table", async () => {
    const id = await empty();
    svc.script([json(ask)]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "Show me the numbers", baseVersion: 1 });
    expect([r.status, r.body.outcome]).toEqual([200, "clarify"]);
    expect(r.body.selection).toEqual({ via: "model", tables: [], total: 120 });
    const t = (await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body;
    expect(t.messages[1].detail).toMatchObject({ options: ["Orders", "Tickets"], selection: { tables: [], total: 120 } });
  });

  it("chat: a failed selection call stores nothing", async () => {
    const id = await empty();
    svc.script([{ status: 500, body: {} }]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "What is in t_097?", baseVersion: 1 });
    expect(r.body.status).toBe("failed");
    expect(r.body.selection).toEqual({ via: "model", tables: [], total: 120 });
    expect((await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body.messages).toEqual([]);
  });
});
