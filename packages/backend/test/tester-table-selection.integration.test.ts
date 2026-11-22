/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
// Black-box tests for table-selection through the HTTP API (generation-api "The tables considered are in the answer",
// chat-panel "The panel says which tables were looked at" (the data side), table-selection "Selection tokens are counted",
// model-provider "Egress"). From the specs only. Assumptions: the fake model's reply fields promptEvalCount / evalCount are the usage;
// a selection request is recognised by the <catalog> block in its body.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createFixtures, crmBody, D, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

let svc: Service;
let bigId: string;
let crmId: string;
const REQUEST = "How many rows in t_097";
const bigDash = {
  version: 2, title: "Big",
  widgets: [{ id: "n", component: "KpiCard", props: { title: "N", format: "number" }, query: { source: "big", table: "t_097", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 }, layout: { col: 0, row: 0, w: 3, h: 2 }, confidence: 0.9 }],
};
const chats = () => svc.fake.requests.filter((q) => q.path === "/api/chat");
const text = (q: { body: unknown }) => JSON.stringify(q.body);
const isSel = (q: { body: unknown }) => text(q).includes("<catalog>");
const selectionRequests = () => chats().filter(isSel);
const reply = (o: unknown, usage?: { in: number; out: number }) => ({ ...json(o), ...(usage && { promptEvalCount: usage.in, evalCount: usage.out }) }) as ReturnType<typeof json>;
const SEL = (...t: string[]) => reply({ tables: t });
const ASK = reply({ clarification: { question: "Which?", options: ["a", "b"] } });

beforeAll(async () => {
  await createFixtures();
  const tables = Array.from({ length: 120 }, (_, i) => `CREATE TABLE big.t_${String(i).padStart(3, "0")} (id integer PRIMARY KEY, a text, b text, c text, d text, e text, f text, g text, h text, i text, j text, k text, l text, m text, n text);`).join("\n");
  await admin(`CREATE SCHEMA big; ${tables} INSERT INTO big.t_097 SELECT g FROM generate_series(1, 5) g; GRANT USAGE ON SCHEMA big TO pa_reader; GRANT SELECT ON ALL TABLES IN SCHEMA big TO pa_reader;`, "pa_src");
  svc = await startService({ MODEL_TOKEN_BUDGET: "1000000" });
  crmId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
  bigId = (await svc.api("POST", "/api/v1/sources", { key: "big", name: "Big", type: "postgres", url: SRC_URL, schema: "big" })).body.id;
});
afterAll(async () => { await svc?.stop(); });

describe("generate", () => {
  it("a large source: selection in the body, two model requests, the first the selection", async () => {
    svc.fake.requests.length = 0;
    svc.script([SEL("t_097"), reply(bigDash)]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: REQUEST });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("ok");
    expect(r.body.selection).toMatchObject({ via: "model", total: 120 });
    expect(r.body.selection.tables[0]).toBe("t_097");
    expect(chats()).toHaveLength(2);
    expect(isSel(chats()[0]!)).toBe(true);
    expect(isSel(chats()[1]!)).toBe(false);
  });
  it("the selection request carries names only; the step-2 request is the usual prompt", async () => {
    svc.fake.requests.length = 0;
    svc.script([SEL("t_097"), reply(bigDash)]);
    await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: REQUEST });
    const t = text(selectionRequests()[0]!);
    for (const bad of ["nullable", "nativeType", "samples", "distinct", "CANARY"]) expect(t, bad).not.toContain(bad);
  });
  it("an invalid selection answer uses the filter and still answers", async () => {
    svc.fake.requests.length = 0;
    svc.script([reply({ nope: 1 }), reply(bigDash)]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: "Count t_097 rows" });
    expect(r.status).toBe(200);
    expect(r.body.selection.via).toBe("filter");
    expect(r.body.selection.total).toBe(120);
    expect(chats()).toHaveLength(2);
  });
  it("a question from the selection step is a clarification with the selection key", async () => {
    svc.fake.requests.length = 0;
    svc.script([ASK]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: REQUEST });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("clarification");
    expect(r.body.selection).toEqual({ via: "model", tables: [], total: 120 });
    expect(chats()).toHaveLength(1);
  });
  it("a small source: no selection key, one request", async () => {
    svc.fake.requests.length = 0;
    svc.script([reply(D)]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: crmId, request: "Show leads per stage" });
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty("selection");
    expect(chats()).toHaveLength(1);
  });
});

describe("point edit", () => {
  it("carries selection, and the step-2 schema starts with the widget's table", async () => {
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId: bigId, dashboard: bigDash })).body.id as string;
    svc.fake.requests.length = 0;
    svc.script([SEL("t_001"), ASK]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/widgets/n/edit`, { instruction: "Count t_001 instead" });
    expect(r.status).toBe(200);
    expect(r.body.selection).toMatchObject({ via: "model", total: 120 });
    expect(r.body.selection.tables.slice(0, 2)).toEqual(["t_097", "t_001"]);
    expect(chats()).toHaveLength(2);
  });
  it("a small source edit has no selection key", async () => {
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId: crmId, dashboard: D })).body.id as string;
    svc.script([reply(D.widgets[0])]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/widgets/${D.widgets[0]!.id}/edit`, { instruction: "rename it" });
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty("selection");
  });
});

describe("chat", () => {
  it("returns selection, stores it in the assistant message detail, keeps it after a reload, and keeps the line out of the history", async () => {
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId: bigId, dashboard: { version: 2, title: "Empty", widgets: [] } })).body.id as string;
    svc.fake.requests.length = 0;
    svc.script([SEL("t_097", "t_001"), reply({ outcome: "message", text: "Nothing to change." })]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "Tell me about t_097", baseVersion: 1 });
    expect(r.status).toBe(200);
    expect(r.body.selection).toMatchObject({ via: "model", total: 120 });
    expect(r.body.selection.tables.slice(0, 2)).toEqual(["t_097", "t_001"]);
    expect(r.body.assistant.detail.selection).toEqual(r.body.selection);
    const thread = (await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body;
    const a = thread.messages.find((m: any) => m.role === "assistant");
    expect(a.detail.selection).toEqual(r.body.selection);
    // the next turn: the model's history is text only
    svc.fake.requests.length = 0;
    svc.script([SEL("t_097"), reply({ outcome: "message", text: "Again." })]);
    await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "And again", baseVersion: r.body.version ?? 1 });
    for (const q of chats()) { expect(text(q)).not.toContain("Looked at"); expect(text(q)).not.toContain("selection"); }
  });
  it("a question from the selection step is clarify, with the selection in the body", async () => {
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId: bigId, dashboard: { version: 2, title: "Empty2", widgets: [] } })).body.id as string;
    svc.script([ASK]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "Something odd", baseVersion: 1 });
    expect(r.body.outcome).toBe("clarify");
    expect(r.body.selection).toEqual({ via: "model", tables: [], total: 120 });
  });
  it("a small source: no selection in the body or the detail", async () => {
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId: crmId, dashboard: { version: 2, title: "E3", widgets: [] } })).body.id as string;
    svc.script([reply({ outcome: "message", text: "Hi." })]);
    const r = await svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message: "Hello", baseVersion: 1 });
    expect(r.body).not.toHaveProperty("selection");
    expect(r.body.assistant.detail?.selection).toBeUndefined();
  });
});

describe("tokens", () => {
  it("the selection call's usage is counted with the attempts (5000+4000 in, 20+800 out)", async () => {
    const sum = () => withClient(async (c) => Number((await c.query("SELECT COALESCE(sum(amount), 0)::int AS n FROM usage WHERE kind = 'model_tokens'")).rows[0].n));
    const before = await sum();
    svc.script([reply({ tables: ["t_097"] }, { in: 5000, out: 20 }), reply(bigDash, { in: 4000, out: 800 })]);
    const r = await svc.api("POST", "/api/v1/generate", { sourceId: bigId, request: REQUEST });
    expect(r.status).toBe(200);
    expect(await sum() - before).toBe(9820);
  });
});
