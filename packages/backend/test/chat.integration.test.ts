/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are loose JSON */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, crmBody, D, json, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

let svc: Service;
let editor: string;
let viewer: string;
let sourceId: string;
const dash = D as unknown as { title: string; widgets: any[] };
const clone = <T>(v: T): T => structuredClone(v);
const EMPTY = { version: 2, title: "New dashboard", widgets: [] };
const chat = (id: string, body: unknown, token?: string) => svc.api("POST", `/api/v1/dashboards/${id}/chat`, body, token ? { token } : {});
const thread = async (id: string) => (await svc.api("GET", `/api/v1/dashboards/${id}/chat`)).body;
const count = (where = "true") => withClient(async (c) => Number((await c.query(`SELECT count(*) AS n FROM dashboard_messages WHERE ${where}`)).rows[0].n));
const modelCalls = () => svc.fake.requests.filter((q) => q.path === "/api/chat").length;
const changes = (widgets: unknown[], more: Record<string, unknown> = {}) => json({ outcome: "changes", text: "Done.", widgets, ...more });
const empty = async (title = "New dashboard") => (await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...EMPTY, title } })).body.id as string;
const full = async () => (await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: dash })).body.id as string;
const total = () => ({ ...clone(dash.widgets[0]), id: "total", props: { title: "Total", format: "number" } });

beforeAll(async () => {
  await createFixtures();
  svc = await startService();
  sourceId = (await svc.api("POST", "/api/v1/sources", crmBody)).body.id;
  editor = (await svc.api("POST", "/api/v1/tokens", { name: "ed", role: "editor" })).body.token;
  viewer = (await svc.api("POST", "/api/v1/tokens", { name: "vi", role: "viewer" })).body.token;
});
afterAll(async () => {
  await svc?.stop();
});

describe("an empty dashboard", () => {
  it("may be saved, is listed with no widget and may be deleted", async () => {
    const r = await svc.api("POST", "/api/v1/dashboards", { sourceId, dashboard: EMPTY });
    expect([r.status, r.body.dashboard.widgets, r.body.version]).toEqual([201, [], 1]);
    const listed = (await svc.api("GET", "/api/v1/dashboards")).body.dashboards.find((d: { id: string }) => d.id === r.body.id);
    expect([listed.widgetCount, listed.layout]).toEqual([0, []]);
    expect((await svc.api("GET", `/api/v1/dashboards/${r.body.id}`)).body.dashboard.widgets).toEqual([]);
    // a hand save may also empty a dashboard
    const id = await full();
    const saved = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: { ...EMPTY, title: "Emptied" } });
    expect([saved.status, saved.body.dashboard.widgets]).toEqual([200, []]);
    for (const x of [r.body.id, id]) expect((await svc.api("DELETE", `/api/v1/dashboards/${x}`)).status).toBe(204);
  });
});

describe("an answer fixed by the repair", () => {
  const wrong = () => changes([{ ...clone(total()), query: { ...clone(dash.widgets[0].query), table: "nope" } }]);
  it("is marked repaired in POST and GET; a valid first answer is not; a failed repair stores nothing", async () => {
    const id = await empty();
    svc.script([wrong(), changes([total()])]);
    const r = await chat(id, { message: "Total", baseVersion: 1 });
    expect(r.body.outcome).toBe("changes");
    expect(r.body.assistant.detail).toEqual({ changes: r.body.changes, repaired: true });
    expect((await thread(id)).messages.at(-1).detail).toEqual({ changes: r.body.changes, repaired: true });
    svc.script([changes([{ ...total(), id: "again", layout: { ...total().layout, row: 20 } }])]);
    const ok = await chat(id, { message: "Again", baseVersion: 2 });
    expect(ok.body.assistant.detail).not.toHaveProperty("repaired");
    const n = await count();
    svc.script([wrong(), wrong()]);
    expect((await chat(id, { message: "Bad", baseVersion: 3 })).body.status).toBe("failed");
    expect(await count()).toBe(n);
  });
  it("a repaired message outcome has detail { repaired: true }", async () => {
    const id = await empty();
    svc.script([wrong(), json({ outcome: "message", text: "Nothing to change." })]);
    const r = await chat(id, { message: "Hm", baseVersion: 1 });
    expect([r.body.outcome, r.body.assistant.detail]).toEqual(["message", { repaired: true }]);
  });
});

describe("what each answer of a question covers (answer-coverage)", () => {
  const ask = async (filters: unknown[][], table = "leads") => {
    const id = await empty();
    svc.script([json({ clarification: { question: "Which leads?", options: ["Only won", "Only not won", "All"], rows: { table, filters } } })]);
    const r = await chat(id, { message: "How many leads?", baseVersion: 1 });
    expect([r.status, r.body.outcome]).toEqual([200, "clarify"]);
    expect((await thread(id)).messages.at(-1).detail).toEqual(r.body.assistant.detail);
    expect(JSON.stringify(r.body)).not.toContain('"filters"');
    return { id, detail: r.body.assistant.detail };
  };
  const won = (op: string) => [{ field: "stage", op, value: "won" }];
  it("is counted in the source, stored and returned; nothing of it goes to the model with the next message", async () => {
    // 30 leads, one every 9 days from 24 January; won are 8 of them, from the 2nd to the 30th
    const { id, detail } = await ask([won("eq"), won("neq"), []]);
    expect(detail.options).toEqual(["Only won", "Only not won", "All"]);
    expect(detail.coverage).toEqual([
      { rows: 8, total: 30, from: "2026-02-02", until: "2026-10-12" },
      { rows: 22, total: 30, from: "2026-01-24", until: "2026-10-03" },
      { rows: 30, total: 30, mixed: true },
    ]);
    svc.script([json({ outcome: "message", text: "Fine." })]);
    await chat(id, { message: "Only won", baseVersion: 1 });
    expect(JSON.stringify(svc.fake.requests.at(-1))).not.toContain("coverage");
  });
  it("is left out, with no repair, for a column or a table that is not there and for equal lists", async () => {
    const before = modelCalls();
    for (const d of [await ask([[{ field: "vat", op: "eq", value: true }], [], []]), await ask([[], [], []]), await ask([won("eq"), [], []], "nope")])
      expect(d.detail).toEqual({ options: ["Only won", "Only not won", "All"] });
    expect(modelCalls()).toBe(before + 3);
  });
});

describe("a repaired question and removal proposal", () => {
  it("keep their detail and add repaired: true", async () => {
    const id = await full();
    svc.script([json({ outcome: "nope" }), json({ clarification: { question: "Which one?", options: ["stage", "name"] } })]);
    const q = await chat(id, { message: "Split it by region", baseVersion: 1 });
    expect([q.body.outcome, q.body.assistant.detail]).toEqual(["clarify", { options: ["stage", "name"], repaired: true }]);
    svc.script([json({ outcome: "nope" }), json({ outcome: "propose_remove", widgetIds: [dash.widgets[2].id], text: "Remove it?" })]);
    const p = await chat(id, { message: "Remove the lower one", baseVersion: 1 });
    expect(p.body.assistant.detail).toMatchObject({ widgets: [{ id: dash.widgets[2].id }], repaired: true });
    expect((await thread(id)).messages.at(-1).detail).toEqual(p.body.assistant.detail);
  });
});

describe("the widget limit", () => {
  const cards = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ ...total(), id: `t${from + i}`, layout: { col: ((from + i) % 4) * 3, row: Math.floor((from + i) / 4) * 2, w: 3, h: 2 } }));
  it("stores the room that is left, and a partial answer is not marked repaired", async () => {
    const id = await empty();
    svc.script([changes(cards(19))]);
    expect((await chat(id, { message: "Many", baseVersion: 1 })).body.assistant.detail).not.toHaveProperty("room");
    const partial = changes([...cards(1, 19), { ...cards(1, 20)[0], component: "Nope" }]);
    svc.script([partial, partial]);
    const r = await chat(id, { message: "Two more", baseVersion: 2 });
    expect(r.body.assistant.text).toBe("Added 1 of 2 widgets. 1 could not be built.");
    expect(r.body.assistant.detail).toEqual({ changes: r.body.changes, room: 4 });
    expect((await thread(id)).messages.at(-1).detail).toEqual({ changes: r.body.changes, room: 4 });
  });
});

describe("a turn that changes the dashboard", () => {
  it("builds an empty dashboard from the first message and keeps both messages with the version", async () => {
    const id = await empty("Untitled dashboard");
    expect(await thread(id)).toEqual({ version: 1, messages: [] });
    svc.script([changes([total()], { title: "Leads" })]);
    const r = await chat(id, { message: "How many leads?", baseVersion: 1 });
    expect([r.status, r.body.status, r.body.outcome, r.body.version]).toEqual([200, "ok", "changes", 2]);
    expect(r.body.dashboard.title).toBe("Leads");
    expect(r.body.dashboard.widgets.map((w: { id: string }) => w.id)).toEqual(["total"]);
    expect(r.body.changes).toEqual([{ id: "total", action: "added", title: "Total", type: "KpiCard" }]);
    expect(r.body.assistant.detail).toEqual({ changes: r.body.changes });
    expect((await thread(id)).messages.at(-1).detail).toEqual({ changes: r.body.changes });
    expect(r.body.user).toMatchObject({ role: "user", text: "How many leads?", actor: { you: true } });
    expect(r.body.assistant).toMatchObject({ role: "assistant", outcome: "changes", text: "Done.", version: 2, detail: { changes: r.body.changes } });
    // the stored dashboard is the new version; the version carries the request
    const stored = (await svc.api("GET", `/api/v1/dashboards/${id}`)).body;
    expect([stored.version, stored.title, stored.dashboard.widgets.length]).toEqual([2, "Leads", 1]);
    const versions = (await svc.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions;
    expect(versions[0]).toMatchObject({ version: 2, reason: "edit", request: "How many leads?" });
    // a reload shows both, in order, and says who wrote the message without an actor id
    const t = await thread(id);
    expect(t.version).toBe(2);
    expect(t.messages.map((m: { role: string }) => m.role)).toEqual(["user", "assistant"]);
    expect(JSON.stringify(t)).not.toMatch(/actor_id|"id":"static"/);
    // another person reads the same thread
    const other = (await svc.api("GET", `/api/v1/dashboards/${id}/chat`, undefined, { token: viewer })).body;
    expect(other.messages[0].actor.you).toBe(false);
    // Undo is a revert to the version before the turn
    const undo = await svc.api("POST", `/api/v1/dashboards/${id}/revert`, { toVersion: 1 });
    expect(undo.body.dashboard.widgets).toEqual([]);
  });

  it("replaces a widget in place, with a pinned field put back and reported", async () => {
    const id = await full();
    const pinned = clone(dash);
    pinned.widgets[0].pinned = ["/props/title"];
    expect((await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: pinned })).status).toBe(200);
    svc.script([changes([{ ...clone(pinned.widgets[0]), props: { title: "CHANGED", format: "percent" } }])]);
    const r = await chat(id, { message: "Show percent", baseVersion: 2, widgetId: dash.widgets[0].id });
    expect([r.status, r.body.outcome, r.body.version]).toEqual([200, "changes", 3]);
    expect(r.body.restored).toEqual([{ widgetId: dash.widgets[0].id, paths: ["/props/title"] }]);
    expect(r.body.dashboard.widgets[0].props.title).toBe(dash.widgets[0].props.title);
    expect(r.body.dashboard.widgets[0].props.format).toBe("percent");
    // the fixture is not in rows: the stored version is laid out by the row rules, the widgets are otherwise the same
    expect(r.body.dashboard.widgets.slice(1).map((w: any) => ({ ...w, layout: null }))).toEqual(dash.widgets.slice(1).map((w: any) => ({ ...w, layout: null })));
    expect(r.body.user.widgetId).toBe(dash.widgets[0].id);
    expect(r.body.assistant.detail.restored).toEqual(r.body.restored);
    // the model got the widget and the ids of the others only
    const sent = JSON.stringify(svc.fake.requests.at(-1)!.body);
    expect(sent).toContain("<widget>");
    expect(sent).not.toContain("<dashboard>");
  });

  it("refuses a change to another widget when one is selected, after one repair", async () => {
    const id = await full();
    const before = modelCalls();
    const bad = changes([{ ...clone(dash.widgets[1]) }]);
    svc.script([bad, bad]);
    const r = await chat(id, { message: "Change the other one", baseVersion: 1, widgetId: dash.widgets[0].id });
    expect([r.status, r.body.status, r.body.error.code]).toEqual([200, "failed", "invalid_answer"]);
    expect(modelCalls() - before).toBe(2);
    expect((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(1);
    expect((await thread(id)).messages).toEqual([]);
  });
});

describe("the other outcomes change nothing", () => {
  it("a question with options, a text answer and a removal proposal are stored and the dashboard stays", async () => {
    const id = await full();
    svc.script([json({ clarification: { question: 'There is no "region" column. Which one did you mean?', options: ["stage", "name"] } })]);
    const q = await chat(id, { message: "Split it by region", baseVersion: 1 });
    expect([q.body.outcome, q.body.version, q.body.assistant.detail]).toEqual(["clarify", 1, { options: ["stage", "name"] }]);
    // the chosen option is a normal message; the first exchange is part of the history the model gets
    svc.script([json({ outcome: "message", text: "I cannot e-mail dashboards." })]);
    const m = await chat(id, { message: "stage", baseVersion: 1 });
    expect([m.body.outcome, m.body.assistant.text]).toEqual(["message", "I cannot e-mail dashboards."]);
    const sent = JSON.stringify(svc.fake.requests.at(-1)!.body);
    expect(sent).toContain("Split it by region");
    svc.script([json({ outcome: "propose_remove", widgetIds: [dash.widgets[2].id, dash.widgets[3].id], text: "Remove the two lower widgets?" })]);
    const p = await chat(id, { message: "Remove the lower two", baseVersion: 1 });
    expect(p.body.outcome).toBe("propose_remove");
    expect(p.body.assistant.detail.widgets.map((w: { id: string }) => w.id)).toEqual([dash.widgets[2].id, dash.widgets[3].id]);
    expect(p.body.assistant.detail.widgets[0].title).toBe(dash.widgets[2].props.title);
    const types = [dash.widgets[2].component, dash.widgets[3].component];
    expect(p.body.assistant.detail.widgets.map((w: { type: string }) => w.type)).toEqual(types);
    expect(p.body.dashboard).toBeUndefined();
    const t = await thread(id);
    expect(t.version).toBe(1);
    expect(t.messages.map((x: { role: string; outcome?: string }) => x.outcome ?? x.role)).toEqual(["user", "clarify", "user", "message", "user", "propose_remove"]);
    // apply is a PUT of the dashboard without those widgets
    const applied = clone(dash);
    applied.widgets = dash.widgets.filter((w: any) => !p.body.assistant.detail.widgets.some((x: any) => x.id === w.id));
    const put = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: applied });
    expect([put.status, put.body.dashboard.widgets.length]).toEqual([200, 2]);
    // the type is stored with the message: it stays once the widgets are gone
    const after = (await thread(id)).messages.at(-1);
    expect(after.detail.widgets.map((w: { type: string }) => w.type)).toEqual(types);
  });

  it("two questions in a row are the last allowed: the model is told not to ask a third", async () => {
    const id = await full();
    const q = json({ clarification: { question: "Which?", options: ["a", "b"] } });
    for (const n of [1, 2]) {
      svc.script([q]);
      expect((await chat(id, { message: `ask ${n}`, baseVersion: 1 })).body.outcome).toBe("clarify");
    }
    svc.script([json({ outcome: "message", text: "ok" })]);
    await chat(id, { message: "again", baseVersion: 1 });
    const system = (svc.fake.requests.at(-1)!.body as { messages: { role: string; content: string }[] }).messages[0]!.content;
    expect(system).toContain("Do not ask the person anything");
  });
});

describe("a stale base and bad input", () => {
  it("answers 409 version_changed with the current version and does not call the model or store anything", async () => {
    const id = await full();
    const before = modelCalls();
    const r = await chat(id, { message: "hello", baseVersion: 7 });
    expect([r.status, r.body.error, r.body.currentVersion]).toEqual([409, "version_changed", 1]);
    expect(modelCalls()).toBe(before);
    expect((await thread(id)).messages).toEqual([]);
  });

  it("answers 409 version_changed when the dashboard changes during the turn, and stores no message", async () => {
    const id = await full();
    // the model answers after 400 ms; another person saves in the meantime
    svc.script([{ content: JSON.stringify({ outcome: "changes", text: "Done.", widgets: [{ ...total(), id: "late", layout: { col: 0, row: 12, w: 3, h: 2 } }] }), delayMs: 400 }]);
    const turn = chat(id, { message: "add", baseVersion: 1 });
    await new Promise((r) => setTimeout(r, 150));
    const edit = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: { ...clone(dash), title: "Other person" } });
    expect(edit.status).toBe(200);
    const r = await turn;
    expect([r.status, r.body.error, r.body.currentVersion]).toEqual([409, "version_changed", 2]);
    expect(await count(`dashboard_id = '${id}'`)).toBe(0);
  });

  it("400 for a bad body, 404 for an unknown dashboard or widget", async () => {
    const id = await full();
    const bad: [unknown, string][] = [
      [{ baseVersion: 1 }, "/message"], [{ message: "", baseVersion: 1 }, "/message"], [{ message: "x".repeat(2001), baseVersion: 1 }, "/message"],
      [{ message: "a\u0000b", baseVersion: 1 }, "/message"], [{ message: "x" }, "/baseVersion"], [{ message: "x", baseVersion: 0 }, "/baseVersion"],
      [{ message: "x", baseVersion: 1, widgetId: "UP" }, "/widgetId"], [{ message: "x", baseVersion: 1, extra: 1 }, "/extra"],
    ];
    for (const [body, path] of bad) {
      const r = await chat(id, body);
      expect([r.status, r.body.issues?.[0]?.path], JSON.stringify(body)).toEqual([400, path]);
    }
    expect((await chat(id, { message: "x", baseVersion: 1, widgetId: "nope" })).body.error).toBe("widget_not_found");
    expect((await chat("00000000-0000-4000-8000-000000000000", { message: "x", baseVersion: 1 })).body.error).toBe("dashboard_not_found");
    expect((await svc.api("GET", "/api/v1/dashboards/not-an-id/chat")).status).toBe(404);
    // a line break is a valid character of a message
    svc.script([json({ outcome: "message", text: "ok" })]);
    expect((await chat(id, { message: "one\ntwo", baseVersion: 1 })).status).toBe(200);
    expect((await thread(id)).messages[0].text).toBe("one\ntwo");
  });
});

describe("roles, audit and the cap", () => {
  it("a viewer reads the conversation and cannot send; an editor sends", async () => {
    const id = await full();
    expect((await svc.api("GET", `/api/v1/dashboards/${id}/chat`, undefined, { token: viewer })).status).toBe(200);
    expect((await chat(id, { message: "hi", baseVersion: 1 }, viewer)).status).toBe(403);
    svc.script([json({ outcome: "message", text: "hello" })]);
    expect((await chat(id, { message: "hi", baseVersion: 1 }, editor)).status).toBe(200);
    expect((await svc.api("GET", "/api/v1/sources/" + sourceId + "/suggestions", undefined, { token: viewer })).status).toBe(200);
  });

  it("writes one audit row of kind chat per turn, with the request text and the prompt ids and no answer", async () => {
    const id = await full();
    svc.script([json({ outcome: "message", text: "CANARY-ANSWER" })]);
    await chat(id, { message: "CANARY-QUESTION", baseVersion: 1, widgetId: dash.widgets[0].id });
    const rows = await withClient(async (c) => (await c.query("SELECT status, text, widget_id, model, prompt_ids, actor_kind FROM audit WHERE kind = 'chat' AND dashboard_id = $1", [id])).rows);
    expect(rows).toEqual([{ status: "ok", text: "CANARY-QUESTION", widget_id: dash.widgets[0].id, model: "m", prompt_ids: ["chat@223"], actor_kind: "static" }]);
    expect(JSON.stringify(rows)).not.toContain("CANARY-ANSWER");
    expect((await svc.api("GET", "/api/v1/runs?kind=chat")).body.runs.length).toBeGreaterThan(0);
    // a failed turn is audited too
    svc.script([json({ outcome: "nope" }), json({ outcome: "nope" })]);
    await chat(id, { message: "fail", baseVersion: 1 });
    expect((await withClient(async (c) => (await c.query("SELECT status FROM audit WHERE kind = 'chat' AND dashboard_id = $1 ORDER BY at", [id])).rows)).map((r: { status: string }) => r.status)).toEqual(["ok", "failed"]);
  });

  it("keeps at most 500 messages, the oldest are dropped, and the model gets the last 12", async () => {
    const id = await full();
    await withClient((c) =>
      c.query(
        `INSERT INTO dashboard_messages (dashboard_id, role, text) SELECT $1, CASE WHEN g % 2 = 1 THEN 'user' ELSE 'assistant' END, 'old ' || g FROM generate_series(1, 499) g`,
        [id],
      ),
    );
    svc.script([json({ outcome: "message", text: "ok" })]);
    expect((await chat(id, { message: "latest", baseVersion: 1 })).status).toBe(200);
    expect(await count(`dashboard_id = '${id}'`)).toBe(500);
    const t = (await thread(id)).messages;
    expect([t[0].text, t.at(-2).text, t.at(-1).text]).toEqual(["old 2", "latest", "ok"]);
    const sent = (svc.fake.requests.at(-1)!.body as { messages: { content: string }[] }).messages[1]!.content;
    const history = JSON.parse(sent.slice(sent.indexOf("<history>\n") + 9, sent.indexOf("\n</history>"))) as { text: string }[];
    expect(history).toHaveLength(12);
    expect(history.at(-1)!.text).toBe("old 499");
  });

  it("deleting a dashboard deletes its conversation", async () => {
    const id = await full();
    svc.script([json({ outcome: "message", text: "hello" })]);
    await chat(id, { message: "hi", baseVersion: 1 });
    expect(await count(`dashboard_id = '${id}'`)).toBe(2);
    expect((await svc.api("DELETE", `/api/v1/dashboards/${id}`)).status).toBe(204);
    expect(await count(`dashboard_id = '${id}'`)).toBe(0);
  });

  it("deleting a source with its dashboards deletes their conversations", async () => {
    const s = (await svc.api("POST", "/api/v1/sources", { ...crmBody, key: "other" })).body.id;
    const doc = JSON.parse(JSON.stringify(dash).replaceAll('"crm"', '"other"'));
    const id = (await svc.api("POST", "/api/v1/dashboards", { sourceId: s, dashboard: doc })).body.id;
    svc.script([json({ outcome: "message", text: "hello" })]);
    await chat(id, { message: "hi", baseVersion: 1 });
    expect((await svc.api("DELETE", `/api/v1/sources/${s}?dashboards=1`)).status).toBe(204);
    expect(await count(`dashboard_id = '${id}'`)).toBe(0);
  });

  it("the old routes are unchanged: generate and edit still work and write their own audit kinds", async () => {
    svc.script([json(D)]);
    const g = await svc.api("POST", "/api/v1/generate", { sourceId, request: "overview" });
    expect([g.body.status, g.body.version]).toEqual(["ok", 1]);
    expect(g.body.trace.promptIds).toEqual(["generate@217"]);
  });
});

describe("suggestions", () => {
  it("are built from the column names of the source, with no model call and no value", async () => {
    const before = modelCalls();
    const r = await svc.api("GET", `/api/v1/sources/${sourceId}/suggestions`);
    expect(r.status).toBe(200);
    expect(r.body.suggestions.length).toBeGreaterThan(0);
    expect(r.body.suggestions.length).toBeLessThanOrEqual(4);
    for (const s of r.body.suggestions) expect([typeof s.text, ["KpiCard", "LineChart", "BarChart", "DataTable"].includes(s.type)]).toEqual(["string", true]);
    expect(JSON.stringify(r.body)).not.toContain("CANARY");
    expect(modelCalls()).toBe(before);
    expect((await svc.api("GET", "/api/v1/sources/00000000-0000-4000-8000-000000000000/suggestions")).status).toBe(404);
    expect((await svc.api("GET", "/api/v1/sources/nope/suggestions")).status).toBe(404);
  });

  it("?all=true gives every idea with no model call, needs the same access, and leaves the default answer alone", async () => {
    const before = modelCalls();
    const dflt = await svc.api("GET", `/api/v1/sources/${sourceId}/suggestions`);
    const all = await svc.api("GET", `/api/v1/sources/${sourceId}/suggestions?all=true`);
    expect(all.status).toBe(200);
    expect(all.body.suggestions.length).toBeGreaterThanOrEqual(dflt.body.suggestions.length);
    for (const d of dflt.body.suggestions) expect(all.body.suggestions.map((x: { text: string }) => x.text.toLowerCase())).toContain(d.text.toLowerCase());
    expect((await svc.api("GET", `/api/v1/sources/${sourceId}/suggestions?all=true`, undefined, { token: viewer })).status).toBe(200);
    expect((await svc.api("GET", `/api/v1/sources/${sourceId}/suggestions?all=yes`)).status).toBe(400);
    expect((await svc.api("GET", "/api/v1/sources/00000000-0000-4000-8000-000000000000/suggestions?all=true")).status).toBe(404);
    expect(modelCalls()).toBe(before);
  });
});

describe("a removal records the version that applied it (appliesMessageId)", () => {
  const rest = () => ({ ...clone(dash), widgets: dash.widgets.slice(0, 2) });
  const propose = async (id: string, base: number) => {
    svc.script([json({ outcome: "propose_remove", widgetIds: [dash.widgets[2].id], text: "Remove it?" })]);
    return (await chat(id, { message: "Remove one", baseVersion: base })).body.assistant.id as string;
  };
  const versionOf = async (id: string, mid: string) => (await thread(id)).messages.find((m: { id: string }) => m.id === mid).version;

  it("stores the new version on the proposal, once", async () => {
    const id = await full();
    const mid = await propose(id, 1);
    expect(await versionOf(id, mid)).toBeUndefined();
    const put = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: rest(), appliesMessageId: mid });
    expect([put.status, put.body.version]).toEqual([200, 2]);
    expect(await versionOf(id, mid)).toBe(2);
    // already applied: refused, nothing stored
    const again = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 2, dashboard: { ...rest(), title: "Again" }, appliesMessageId: mid });
    expect([again.status, again.body.error]).toEqual([400, "invalid_request"]);
    expect((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(2);
  });

  it("refuses a message that is not a proposal of this dashboard, and leaves it unset on a conflict", async () => {
    const id = await full();
    const other = await full();
    const mid = await propose(id, 1);
    const user = (await thread(id)).messages[0].id;
    for (const bad of [user, "00000000-0000-4000-8000-000000000000", "nope"]) {
      const r = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: rest(), appliesMessageId: bad });
      expect([r.status, r.body.error]).toEqual([400, "invalid_request"]);
    }
    expect((await svc.api("PUT", `/api/v1/dashboards/${other}`, { baseVersion: 1, dashboard: rest(), appliesMessageId: mid })).status).toBe(400);
    const stale = await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 9, dashboard: rest(), appliesMessageId: mid });
    expect([stale.status, stale.body.error]).toEqual([409, "version_conflict"]);
    expect(await versionOf(id, mid)).toBeUndefined();
    expect((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(1);
  });
});

describe("a person's message carries its widget", () => {
  it("is derived on read: live, from the sent-on version when removed, by time for an old row, none when not kept", async () => {
    const id = await full();
    const w0 = dash.widgets[0];
    svc.script([json({ outcome: "message", text: "Ok." })]);
    const r = await chat(id, { message: "About this", baseVersion: 1, widgetId: w0.id });
    expect(r.body.user.widget).toEqual({ title: w0.props.title, type: w0.component });
    svc.script([json({ outcome: "message", text: "Ok." })]);
    expect((await chat(id, { message: "No scope", baseVersion: 1 })).body.user).not.toHaveProperty("widget");
    const gone = { ...clone(dash), widgets: dash.widgets.slice(1) };
    expect((await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: 1, dashboard: gone })).status).toBe(200);
    const msgs = (await thread(id)).messages;
    expect(msgs[0].widget).toEqual({ title: w0.props.title, type: w0.component });
    expect(msgs[2]).not.toHaveProperty("widget");
    // a message stored before the column: the newest version at or before its time
    await withClient((c) => c.query("UPDATE dashboard_messages SET base_version = NULL WHERE dashboard_id = $1", [id]));
    expect((await thread(id)).messages[0].widget).toEqual({ title: w0.props.title, type: w0.component });
    // the version is no longer kept
    await withClient((c) => c.query("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version = 1", [id]));
    expect((await thread(id)).messages[0]).not.toHaveProperty("widget");
  });
});

describe("the widget of a message with many versions", () => {
  it("is read from the sent-on version among many, and a malformed stored document gives no widget, not a 500", async () => {
    const id = await full();
    const w0 = dash.widgets[0];
    svc.script([json({ outcome: "message", text: "Ok." })]);
    await chat(id, { message: "About this", baseVersion: 1, widgetId: w0.id });
    for (let v = 1; v <= 30; v++) {
      const doc = { ...clone(dash), title: `T${v}`, widgets: v === 1 ? dash.widgets.slice(1) : dash.widgets.slice(1).map((w) => ({ ...clone(w) })) };
      expect((await svc.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: v, dashboard: doc })).status).toBe(200);
    }
    expect((await thread(id)).messages[0].widget).toEqual({ title: w0.props.title, type: w0.component });
    await withClient((c) => c.query("UPDATE dashboard_versions SET document = '{\"x\":1}' WHERE dashboard_id = $1 AND version = 1", [id]));
    const r = await svc.api("GET", `/api/v1/dashboards/${id}/chat`);
    expect(r.status).toBe(200);
    expect(r.body.messages[0]).not.toHaveProperty("widget");
  });
});

describe("a widget selected: removal and refusal (remove-widget)", () => {
  const scope = () => dash.widgets[0].id as string;
  it("a bare removal request is a proposal with no model call and an audit row without a model", async () => {
    const id = await full();
    const before = modelCalls();
    const r = await chat(id, { message: "delete", baseVersion: 1, widgetId: scope() });
    expect([r.status, r.body.outcome, r.body.assistant.detail.widgets.map((w: any) => w.id)]).toEqual([200, "propose_remove", [scope()]]);
    expect(modelCalls()).toBe(before);
    expect((await svc.api("GET", `/api/v1/dashboards/${id}`)).body.version).toBe(1);
    const rows = await withClient(async (c) => (await c.query("SELECT status, model, prompt_ids FROM audit WHERE kind = 'chat' AND dashboard_id = $1", [id])).rows);
    expect(rows).toEqual([{ status: "ok", model: null, prompt_ids: null }]);
  });
  it("a scoped message that mentions the selection is stored as the fixed sentence", async () => {
    const id = await full();
    svc.script([json({ outcome: "message", text: "Only the selected widget can change; clear it first." })]);
    const r = await chat(id, { message: "Add a chart", baseVersion: 1, widgetId: scope() });
    const sentence = "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit.";
    expect([r.body.outcome, r.body.assistant.text]).toEqual(["message", sentence]);
    expect((await thread(id)).messages.at(-1).text).toBe(sentence);
  });
  it("other answers are not replaced", async () => {
    const id = await full();
    svc.script([json({ outcome: "message", text: "You can select any region." })]);
    expect((await chat(id, { message: "Hello", baseVersion: 1 })).body.assistant.text).toBe("You can select any region.");
    svc.script([json({ outcome: "message", text: "The data has no forecast." })]);
    expect((await chat(id, { message: "Forecast?", baseVersion: 1, widgetId: scope() })).body.assistant.text).toBe("The data has no forecast.");
    svc.script([json({ outcome: "message", text: "You can select any region." })]);
    expect((await chat(id, { message: "Which regions?", baseVersion: 1, widgetId: scope() })).body.assistant.text).toBe("You can select any region.");
  });
});
