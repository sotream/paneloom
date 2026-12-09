import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

// change-source-in-chat (#930): POST /dashboards/{id}/source keeps the chat and cuts the model's history.
let svc: Service;
const sql = (q: string, p: unknown[] = []) => withClient((c) => c.query(q, p));
const empty = (title: string) => ({ ...JSON.parse(JSON.stringify(D)), title, widgets: [] });
const newSource = async (key: string, access?: "restricted") => {
  const id = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key, name: key })).body.id as string;
  if (access) await svc.api("PATCH", `/api/v1/sources/${id}/access`, { mode: access });
  return id;
};
const newDash = async (source: string, title: string) => (await svc.api("POST", "/api/v1/dashboards", { sourceId: source, dashboard: empty(title) })).body.id as string;
const post = (id: string, body: unknown, token?: string) => svc.api("POST", `/api/v1/dashboards/${id}/source`, body, token ? { token } : {});
const chat = (id: string, message: string) => svc.api("POST", `/api/v1/dashboards/${id}/chat`, { message, baseVersion: 1 });
const messages = async (id: string) => Number((await sql("SELECT count(*) AS n FROM dashboard_messages WHERE dashboard_id = $1", [id])).rows[0].n);
const audits = async (id: string) => (await sql("SELECT kind, text, source_id FROM audit WHERE dashboard_id = $1 AND kind = 'access' ORDER BY at", [id])).rows;
const historyOfLast = () => {
  const sent = (svc.fake.requests.at(-1)!.body as { messages: { content: string }[] }).messages[1]!.content;
  return JSON.parse(sent.slice(sent.indexOf("<history>\n") + 9, sent.indexOf("\n</history>"))) as { text: string }[];
};

let a: string;
let b: string;
beforeAll(async () => {
  await createFixtures();
  svc = await startService({ RATE_LIMIT_JOB_ACTIONS: "0" });
  [a, b] = [await newSource("shop"), await newSource("crm2")];
}, 120_000);
afterAll(async () => {
  await svc?.stop();
});

describe("POST /dashboards/{id}/source", () => {
  it("keeps the chat, adds no version, and cuts the model's history", async () => {
    const id = await newDash(a, "Cut");
    svc.script([json({ clarification: { question: "Which column?", options: ["x", "y"] } })]);
    expect((await chat(id, "Old idea")).status).toBe(200);
    expect(await messages(id)).toBe(2);
    const before = (await svc.api("GET", `/api/v1/dashboards/${id}`)).body;
    const r = await post(id, { baseVersion: 1, sourceId: b });
    expect([r.status, r.body.sourceId, r.body.version, r.body.chatCleared]).toEqual([200, b, 1, false]);
    expect(r.body.updatedAt).toBe(before.updatedAt);
    expect((await svc.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions).toHaveLength(1);
    expect(await messages(id)).toBe(2);
    expect((await sql("SELECT chat_from_seq FROM dashboards WHERE id = $1", [id])).rows[0].chat_from_seq).not.toBeNull();
    expect(await audits(id)).toEqual([{ kind: "access", text: "Changed the source of dashboard Cut", source_id: b }]);

    svc.script([json({ outcome: "message", text: "ok" })]);
    expect((await chat(id, "New request")).status).toBe(200);
    expect(historyOfLast()).toEqual([]);
    // the panel still reads the whole thread
    expect((await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body.messages).toHaveLength(4);
    svc.script([json({ outcome: "message", text: "ok2" })]);
    expect((await chat(id, "Second")).status).toBe(200);
    expect(historyOfLast().map((h) => h.text)).toEqual(["New request", "ok"]);
  });

  it("the same source changes nothing; a dashboard that never changed has no cut", async () => {
    const id = await newDash(a, "Same");
    const r = await post(id, { baseVersion: 1, sourceId: a });
    expect([r.status, r.body.chatCleared]).toEqual([200, false]);
    expect((await sql("SELECT chat_from_seq FROM dashboards WHERE id = $1", [id])).rows[0].chat_from_seq).toBeNull();
    expect(await audits(id)).toEqual([]);
  });

  it("a restricted old source clears the chat", async () => {
    const ra = await newSource("secret", "restricted");
    const id = await newDash(ra, "Restricted old");
    await sql("INSERT INTO dashboard_messages (dashboard_id, role, text) VALUES ($1, 'user', 'SECRET')", [id]);
    const r = await post(id, { baseVersion: 1, sourceId: b });
    expect([r.status, r.body.chatCleared]).toEqual([200, true]);
    expect(await messages(id)).toBe(0);
    expect((await sql("SELECT chat_from_seq FROM dashboards WHERE id = $1", [id])).rows[0].chat_from_seq).toBeNull();
    expect((await audits(id)).map((x) => x.text)).toEqual(["Cleared the chat of dashboard Restricted old (source changed)"]);
  });

  it("a restricted new source restricts the dashboard", async () => {
    const rb = await newSource("secret2", "restricted");
    const id = await newDash(a, "To restricted");
    expect((await post(id, { baseVersion: 1, sourceId: rb })).body.access.mode).toBe("restricted");
  });

  it("refuses: bad body, unknown ids, stale version, a dashboard that had a widget, a viewer", async () => {
    const id = await newDash(a, "Refused");
    expect((await post(id, { baseVersion: 0, sourceId: b })).status).toBe(400);
    expect((await post(id, { baseVersion: 1, sourceId: "x" })).status).toBe(400);
    expect((await post(id, { baseVersion: 1, sourceId: b, extra: 1 })).status).toBe(400);
    expect((await post(id, { baseVersion: 1, sourceId: "00000000-0000-4000-8000-000000000000" })).body.error).toBe("source_not_found");
    expect((await post("00000000-0000-4000-8000-000000000000", { baseVersion: 1, sourceId: b })).body.error).toBe("dashboard_not_found");
    const stale = await post(id, { baseVersion: 7, sourceId: b });
    expect([stale.status, stale.body.error]).toEqual([409, "version_conflict"]);
    const viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vi-src", role: "viewer" })).body.token;
    expect((await post(id, { baseVersion: 1, sourceId: b }, viewer)).status).toBe(403);
    const crm = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id as string;
    const held = (await svc.api("POST", "/api/v1/dashboards", { sourceId: crm, dashboard: { ...D, title: "Held" } })).body.id as string;
    const locked = await post(held, { baseVersion: 1, sourceId: b });
    expect([locked.status, locked.body.error]).toEqual([409, "source_locked"]);
    expect((await sql("SELECT source_id FROM dashboards WHERE id = $1", [id])).rows[0].source_id).toBe(a);
    expect(await audits(id)).toEqual([]);
  });
});
