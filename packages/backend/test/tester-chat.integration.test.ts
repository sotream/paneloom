import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";
import { startFakeIssuer, type FakeIssuer } from "./fake-issuer.js";

/*
 * Black-box tests of the chat routes, written by the tester from the living chat-panel spec, docs/api.md (the chat rows) and
 * docs/model.md ("The chat turn") only. The model is the harness's scripted fake (no billed call). A difference from the spec
 * is `it.fails("BUG: ...")`.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service | undefined;
let issuer: FakeIssuer;
const svc = () => s!;
let sourceId = "";

const KPI = (id: string, title: string, row = 20) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
  query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
const newDash = async (title = "Chat board") => {
  const r = await svc().api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title } });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const chat = (id: string, body: Record<string, unknown>, token?: string) => svc().api("POST", `/api/v1/dashboards/${id}/chat`, body, token ? { token } : {});
const thread = async (id: string) => (await svc().api("GET", `/api/v1/dashboards/${id}/chat`)).body as { version: number; messages: Any[] };
const dashOf = async (id: string) => (await svc().api("GET", `/api/v1/dashboards/${id}`)).body;
const calls = () => svc().fake.requests.length;

async function setup(env: Record<string, string | undefined> = {}) {
  await s?.stop();
  s = await startService(env);
  const src = await svc().api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  expect(src.status).toBe(201);
  sourceId = src.body.id;
}

beforeAll(async () => {
  await createFixtures();
  issuer = await startFakeIssuer();
  await setup();
});
afterAll(async () => {
  await s?.stop();
  await issuer?.close();
});

describe("the four outcomes", () => {
  it("a new dashboard has an empty thread at its version", async () => {
    const d = await newDash();
    const t = await thread(d.id);
    expect(t).toEqual({ version: d.version, messages: [] });
  });

  it("changes: a widget added, a new version with reason edit and the message as its request, both messages stored", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "changes", text: "Added a count.", widgets: [KPI("lead-count", "Lead count")] })]);
    const r = await chat(d.id, { message: "Add a lead count", baseVersion: d.version });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    expect(r.body).toMatchObject({ status: "ok", outcome: "changes", version: d.version + 1 });
    for (const k of ["user", "assistant", "trace", "dashboard", "changes"]) expect(r.body, k).toHaveProperty(k);
    expect(r.body.changes).toEqual([{ id: "lead-count", action: "added", title: "Lead count", type: "KpiCard" }]);
    expect(r.body.user).toMatchObject({ role: "user", text: "Add a lead count" });
    expect(r.body.assistant).toMatchObject({ role: "assistant", outcome: "changes", version: d.version + 1, detail: { changes: [{ id: "lead-count", action: "added", title: "Lead count", type: "KpiCard" }] } });
    const t = await thread(d.id);
    expect(t.version).toBe(d.version + 1);
    expect(t.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(t.messages[0].actor).toBeDefined();
    expect(JSON.stringify(t.messages[0].actor)).not.toMatch(/"id"/);
    const dash = await dashOf(d.id);
    expect(dash.dashboard.widgets.map((w: Any) => w.id)).toContain("lead-count");
    const versions = (await svc().api("GET", `/api/v1/dashboards/${d.id}/versions`)).body;
    const list = (versions.versions ?? versions) as Any[];
    expect(list[0]).toMatchObject({ reason: "edit" });
    expect(String(list[0].request)).toContain("Add a lead count");
  });

  it("changes: a widget with an existing id replaces it", async () => {
    const d = await newDash();
    const old = D.widgets[0]! as Any;
    svc().script([json({ outcome: "changes", text: "Replaced.", widgets: [{ ...old, props: { ...old.props, title: "Leads now" } }] })]);
    const r = await chat(d.id, { message: "Rename the leads card", baseVersion: d.version });
    expect(r.body.changes).toEqual([{ id: old.id, action: "replaced", title: "Leads now", type: old.component }]);
    expect((await dashOf(d.id)).dashboard.widgets.find((w: Any) => w.id === old.id).props.title).toBe("Leads now");
  });

  it("clarify: 2 or 3 options kept (the first 3 of 4), no new version", async () => {
    const d = await newDash();
    svc().script([json({ clarification: { question: "There is no region column. Which one did you mean?", options: ["stage", "name", "amount", "closed"] } })]);
    const r = await chat(d.id, { message: "Sales by region", baseVersion: d.version });
    expect(r.body).toMatchObject({ status: "ok", outcome: "clarify", version: d.version });
    expect(r.body.assistant.detail.options).toEqual(["stage", "name", "amount"]);
    expect((await dashOf(d.id)).version).toBe(d.version);
  });

  it("a third question in a row is refused (repaired, then failed with nothing stored)", async () => {
    const d = await newDash();
    const q = json({ clarification: { question: "Which one?", options: ["stage", "name"] } });
    svc().script([q]);
    expect((await chat(d.id, { message: "one", baseVersion: d.version })).body.outcome).toBe("clarify");
    expect((await chat(d.id, { message: "two", baseVersion: d.version })).body.outcome).toBe("clarify");
    const before = (await thread(d.id)).messages.length;
    const third = await chat(d.id, { message: "three", baseVersion: d.version });
    expect(third.body.status).toBe("failed");
    expect((await thread(d.id)).messages.length).toBe(before);
  });

  it("message: words, no new version", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "Leads are the rows of the leads table." })]);
    const r = await chat(d.id, { message: "What is a lead?", baseVersion: d.version });
    expect(r.body).toMatchObject({ status: "ok", outcome: "message", version: d.version });
    expect(r.body.assistant).toMatchObject({ role: "assistant", outcome: "message", text: "Leads are the rows of the leads table." });
    expect(r.body).not.toHaveProperty("dashboard");
  });

  it("propose_remove: the widgets listed by id and title, nothing removed; applying is a PUT without them", async () => {
    const d = await newDash();
    const [a, b] = D.widgets as Any[];
    svc().script([json({ outcome: "propose_remove", widgetIds: [a.id, b.id], text: "These two." })]);
    const r = await chat(d.id, { message: "Remove the first two", baseVersion: d.version });
    expect(r.body).toMatchObject({ status: "ok", outcome: "propose_remove", version: d.version });
    expect(r.body.assistant.detail.widgets).toEqual([{ id: a.id, title: a.props.title, type: a.component }, { id: b.id, title: b.props.title, type: b.component }]);
    const cur = await dashOf(d.id);
    expect(cur.dashboard.widgets).toHaveLength(D.widgets.length);
    const put = await svc().api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: cur.dashboard.widgets.filter((w: Any) => ![a.id, b.id].includes(w.id)) } });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    expect((await dashOf(d.id)).dashboard.widgets).toHaveLength(D.widgets.length - 2);
  });

  it("an invalid answer, twice: failed with error and trace, nothing stored, no version", async () => {
    const d = await newDash();
    const n0 = calls();
    svc().script([json({ outcome: "propose_remove", widgetIds: ["no-such-widget"], text: "x" })]);
    const r = await chat(d.id, { message: "Remove the ghost", baseVersion: d.version });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "failed" });
    expect(r.body).toHaveProperty("error");
    expect(r.body).toHaveProperty("trace");
    expect(calls() - n0).toBe(2); // one call and its one repair
    expect((await thread(d.id)).messages).toEqual([]);
    expect((await dashOf(d.id)).version).toBe(d.version);
  });

  it("a bad first answer and a good repair: ok", async () => {
    const d = await newDash();
    svc().script([{ content: "not json at all" }, json({ outcome: "message", text: "Fine." })]);
    const r = await chat(d.id, { message: "hello", baseVersion: d.version });
    expect(r.body).toMatchObject({ status: "ok", outcome: "message" });
  });
});

describe("versions, scope and undo", () => {
  it("a stale baseVersion is 409 version_changed with currentVersion, before the model is called, and nothing is stored", async () => {
    const d = await newDash();
    const cur = await dashOf(d.id);
    await svc().api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, title: "Changed by someone" } });
    const n0 = calls();
    const r = await chat(d.id, { message: "Add something", baseVersion: d.version });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: "version_changed", currentVersion: d.version + 1 });
    expect(calls()).toBe(n0);
    expect((await thread(d.id)).messages).toEqual([]);
  });

  it("a scoped turn changes only that widget and puts the pinned fields back, listed in restored", async () => {
    const d = await newDash();
    const cur = await dashOf(d.id);
    const target = cur.dashboard.widgets[0];
    const pinned = { ...target, pinned: ["/props/title"] };
    const put = await svc().api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: [pinned, ...cur.dashboard.widgets.slice(1)] } });
    expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
    const base = (await dashOf(d.id)).version;
    const changed = { ...target, props: { ...target.props, title: "Model's new title" }, query: { ...target.query, limit: 1 } };
    delete (changed as Any).pinned;
    svc().script([json({ outcome: "changes", text: "Done.", widget: changed })]);
    const r = await chat(d.id, { message: "Use the average", baseVersion: base, widgetId: target.id });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 300)).toBe("ok");
    expect(r.body.restored).toEqual([{ widgetId: target.id, paths: ["/props/title"] }]);
    const after = (await dashOf(d.id)).dashboard.widgets;
    expect(after.find((w: Any) => w.id === target.id).props.title).toBe(target.props.title);
    // the fixture is not in rows (a KPI card of h 2 beside a chart of h 4; a bar chart of h 3 beside a table of h 4): the untouched widgets are laid out by the row rules (mergeLayout, widget-rows), everything but the layout is as before
    const rowsOf = (w: Any) => ({ ...w, layout: undefined });
    expect(after.slice(1).map(rowsOf)).toEqual(cur.dashboard.widgets.slice(1).map(rowsOf));
    expect(after.slice(1).map((w: Any) => w.layout)).toEqual([{ col: 3, row: 0, w: 9, h: 4 }, { col: 0, row: 4, w: 6, h: 5 }, { col: 6, row: 4, w: 6, h: 5 }]);
    expect(after[0].layout).toEqual({ col: 0, row: 0, w: 3, h: 4 });
    const t = await thread(d.id);
    expect(t.messages[0].widgetId).toBe(target.id);
  });

  it("a scoped turn that changes another widget or removes is refused (repaired, then failed)", async () => {
    const d = await newDash();
    const [a, b] = D.widgets as Any[];
    svc().script([json({ outcome: "changes", text: "x", widgets: [{ ...b, props: { ...b.props, title: "Other" } }] })]);
    const r = await chat(d.id, { message: "change it", baseVersion: d.version, widgetId: a.id });
    expect(r.body.status).toBe("failed");
    svc().script([json({ outcome: "propose_remove", widgetIds: [a.id], text: "x" })]);
    expect((await chat(d.id, { message: "remove it and add a table", baseVersion: d.version, widgetId: a.id })).body.status).toBe("failed"); // a bare "remove it" is answered by the route (remove-widget) and never reaches the model
    expect((await dashOf(d.id)).version).toBe(d.version);
  });

  it("an unknown widgetId is 404 widget_not_found", async () => {
    const d = await newDash();
    const r = await chat(d.id, { message: "x", baseVersion: d.version, widgetId: "nope" });
    expect([r.status, r.body.error]).toEqual([404, "widget_not_found"]);
  });

  it("Undo is a revert to the version before the turn", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "changes", text: "Added.", widgets: [KPI("undo-me", "Undo me")] })]);
    const r = await chat(d.id, { message: "Add one", baseVersion: d.version });
    expect(r.body.version).toBe(d.version + 1);
    const rev = await svc().api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: d.version });
    expect(rev.status).toBe(200);
    const after = await dashOf(d.id);
    expect(after.dashboard.widgets.map((w: Any) => w.id)).not.toContain("undo-me");
    expect(after.version).toBe(d.version + 2);
  });

  it("one audit entry of kind chat per turn", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "ok" })]);
    const before = ((await svc().api("GET", "/api/v1/runs?kind=chat")).body.runs ?? []).length;
    await chat(d.id, { message: "hi", baseVersion: d.version });
    const after = ((await svc().api("GET", "/api/v1/runs?kind=chat")).body.runs ?? []).length;
    expect(after).toBe(before + 1);
  });
});

describe("the body, the history and the cap", () => {
  it("message length and characters", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "ok" })]);
    expect((await chat(d.id, { message: "a".repeat(2000), baseVersion: d.version })).status).toBe(200);
    expect((await chat(d.id, { message: "line one\nline two", baseVersion: d.version })).status).toBe(200);
    for (const message of ["", "a".repeat(2001), "bell\u0007", "nul\u0000", "esc\u001b[31m", "del\u007f"]) {
      const r = await chat(d.id, { message, baseVersion: d.version });
      expect(r.status, JSON.stringify(message).slice(0, 20)).toBe(400);
    }
    for (const body of [{ baseVersion: d.version }, { message: "x" }, { message: "x", baseVersion: "1" }, { message: "x", baseVersion: d.version, extra: 1 }, { message: 5, baseVersion: d.version }]) {
      expect((await chat(d.id, body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it("a tab is allowed (pasted spreadsheet cells): \"a line break or a tab is allowed, other control characters are not\"", async () => {
    // the lead's decision of 2026-11-17: the code accepts a tab on purpose and docs/api.md is corrected to say so
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "ok" })]);
    const r = await chat(d.id, { message: "a\tb\tc", baseVersion: d.version });
    expect(r.status).toBe(200);
    expect((await thread(d.id)).messages[0].text).toBe("a\tb\tc");
  });

  it("line breaks: CR and CRLF are allowed", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "ok" })]);
    const cr = await chat(d.id, { message: "cr\rin", baseVersion: d.version });
    const crlf = await chat(d.id, { message: "crlf\r\nin", baseVersion: d.version });
    const ls = await chat(d.id, { message: "ls\u2028in", baseVersion: d.version });
    // a CR and CRLF are line breaks; U+2028 is accepted too (recorded, not a finding: the spec names only control characters)
    expect([cr.status, crlf.status]).toEqual([200, 200]);
    expect([200, 400]).toContain(ls.status);
  });

  it("the model sees the last 12 messages of the thread, not older ones", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "noted" })]);
    for (let i = 1; i <= 8; i++) await chat(d.id, { message: `turn-marker-${String(i).padStart(2, "0")}`, baseVersion: d.version });
    const n0 = calls();
    await chat(d.id, { message: "turn-marker-09", baseVersion: d.version });
    const prompt = JSON.stringify(svc().fake.requests.slice(n0).map((r) => r.body));
    // the data block is the last <history> of the prompt (the system text names the tag too)
    const parts = prompt.split("<history>");
    const history = parts.at(-1)?.split("</history>")[0] ?? "";
    // 8 earlier turns = 16 messages; the last 12 are turns 3 to 8 (user and answer each)
    for (let i = 3; i <= 8; i++) expect(history, `turn ${i}`).toContain(`turn-marker-${String(i).padStart(2, "0")}`);
    for (const i of [1, 2]) expect(history, `turn ${i}`).not.toContain(`turn-marker-${String(i).padStart(2, "0")}`);
  });

  it("turns that arrive at the same time still leave exactly 500 messages and drop the oldest pair (251 turns, 10 at a time)", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "ok" })]);
    // the first turn alone, then 250 more in batches (their order among themselves does not matter here)
    expect((await chat(d.id, { message: "m-first", baseVersion: d.version })).status).toBe(200);
    for (let k = 0; k < 25; k++) {
      const rs = await Promise.all(Array.from({ length: 10 }, (_, j) => chat(d.id, { message: `m${k * 10 + j + 2}`, baseVersion: d.version })));
      for (const r of rs) expect(r.status).toBe(200);
    }
    const t = await thread(d.id);
    const texts = t.messages.map((m) => m.text);
    const stored = await withClient(async (c) => {
      const tbl = (await c.query("SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'dashboard_id' AND table_name LIKE '%message%'")).rows[0]?.table_name;
      return tbl ? (await c.query(`SELECT count(*)::int AS n FROM "${tbl}" WHERE dashboard_id = $1`, [d.id])).rows[0].n : -1;
    });
    const sent = Array.from({ length: 250 }, (_, i) => `m${i + 2}`);
    expect(sent.filter((x) => !texts.includes(x))).toEqual([]);
    expect(stored).toBe(500);
    expect(t.messages).toHaveLength(500);
    expect(texts).not.toContain("m-first");
    expect(t.messages[0].role).toBe("user"); // m-first and its answer (the first two) are dropped; each turn stores its pair together, so the oldest left starts a pair
  }, 600_000);
});

describe("chat-change-details: type and repaired", () => {
  const [kpiW, lineW, barW, tableW] = D.widgets as Any[];
  const BAD = { content: "not json at all" };
  const lastDetail = async (id: string) => (await thread(id)).messages.at(-1)!.detail;

  it("a replaced widget carries the type it has after the turn (BarChart replaced by LineChart gives LineChart)", async () => {
    const d = await newDash();
    expect(barW.component).toBe("BarChart");
    svc().script([json({ outcome: "changes", text: "Now a line.", widgets: [{ ...lineW, id: barW.id, layout: barW.layout }] })]);
    const r = await chat(d.id, { message: "Make the stage chart a line", baseVersion: d.version });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 400)).toBe("ok");
    expect(r.body.changes).toEqual([{ id: barW.id, action: "replaced", title: lineW.props.title, type: "LineChart" }]);
    expect(r.body.assistant.detail.changes).toEqual(r.body.changes);
    expect((await lastDetail(d.id)).changes).toEqual(r.body.changes);
  });

  it("each change carries the component of its own widget (a mixed turn)", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "changes", text: "Two.", widgets: [KPI("mix-kpi", "Mix kpi"), { ...tableW, id: "mix-table", props: { ...tableW.props, title: "Mix table" }, layout: { col: 0, row: 40, w: 6, h: 4 } }] })]);
    const r = await chat(d.id, { message: "Add two", baseVersion: d.version });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 400)).toBe("ok");
    expect(r.body.changes.map((c: Any) => [c.id, c.type])).toEqual([["mix-kpi", "KpiCard"], ["mix-table", "DataTable"]]);
  });

  it("kept after Undo: a DataTable added, the turn reverted, the reload still has type DataTable", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "changes", text: "Added.", widgets: [{ ...tableW, id: "orders", props: { ...tableW.props, title: "Orders" }, layout: { col: 0, row: 40, w: 6, h: 4 } }] })]);
    const r = await chat(d.id, { message: "Add orders", baseVersion: d.version });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 400)).toBe("ok");
    expect((await svc().api("POST", `/api/v1/dashboards/${d.id}/revert`, { toVersion: d.version })).status).toBe(200);
    expect((await dashOf(d.id)).dashboard.widgets.map((w: Any) => w.id)).not.toContain("orders");
    expect((await lastDetail(d.id)).changes).toEqual([{ id: "orders", action: "added", title: "Orders", type: "DataTable" }]);
  });

  it("an older message: detail returned as stored, no type filled in, no repaired", async () => {
    const d = await newDash();
    const stored = { changes: [{ id: "gone", action: "added", title: "Old widget" }], extra: "kept" };
    await withClient((c) => c.query("INSERT INTO dashboard_messages (dashboard_id, role, text, outcome, version, detail) VALUES ($1, 'assistant', 'Old.', 'changes', $2, $3)", [d.id, d.version, JSON.stringify(stored)]));
    const m = (await thread(d.id)).messages.at(-1)!;
    expect(m.detail).toEqual(stored);
    expect(m.detail.changes[0]).not.toHaveProperty("type");
    expect(m.detail).not.toHaveProperty("repaired");
  });

  it("valid at once: no repaired anywhere, not even false", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "changes", text: "Added.", widgets: [KPI("fine", "Fine")] })]);
    const r = await chat(d.id, { message: "Add fine", baseVersion: d.version });
    expect(r.body.assistant.detail).not.toHaveProperty("repaired");
    expect(r.body).not.toHaveProperty("repaired");
    expect(await lastDetail(d.id)).not.toHaveProperty("repaired");
    expect(JSON.stringify(await thread(d.id))).not.toContain("repaired");
  });

  it("valid at once, message outcome: no repaired", async () => {
    const d = await newDash();
    svc().script([json({ outcome: "message", text: "Words." })]);
    const r = await chat(d.id, { message: "hi", baseVersion: d.version });
    expect(JSON.stringify(r.body.assistant)).not.toContain("repaired");
    expect(JSON.stringify(await thread(d.id))).not.toContain("repaired");
  });

  it("repaired changes: repaired true next to changes in POST and in GET after a reload", async () => {
    const d = await newDash();
    svc().script([BAD, json({ outcome: "changes", text: "Added.", widgets: [KPI("revenue", "Revenue")] })]);
    const r = await chat(d.id, { message: "Add revenue", baseVersion: d.version });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 400)).toBe("ok");
    expect(r.body.assistant.detail).toEqual({ repaired: true, changes: [{ id: "revenue", action: "added", title: "Revenue", type: "KpiCard" }] });
    expect(await lastDetail(d.id)).toEqual(r.body.assistant.detail);
  });

  it("repaired clarify: repaired true with the options", async () => {
    const d = await newDash();
    svc().script([BAD, json({ clarification: { question: "Which one?", options: ["stage", "name"] } })]);
    const r = await chat(d.id, { message: "by region", baseVersion: d.version });
    expect(r.body).toMatchObject({ status: "ok", outcome: "clarify" });
    expect(r.body.assistant.detail).toMatchObject({ repaired: true, options: ["stage", "name"] });
    expect(await lastDetail(d.id)).toMatchObject({ repaired: true, options: ["stage", "name"] });
  });

  it("repaired message: detail is exactly { repaired: true }", async () => {
    const d = await newDash();
    svc().script([BAD, json({ outcome: "message", text: "Fine." })]);
    const r = await chat(d.id, { message: "hello", baseVersion: d.version });
    expect(r.body).toMatchObject({ status: "ok", outcome: "message" });
    expect(r.body.assistant.detail).toEqual({ repaired: true });
    expect(await lastDetail(d.id)).toEqual({ repaired: true });
  });

  it("repaired propose_remove: repaired true with the widgets", async () => {
    const d = await newDash();
    svc().script([BAD, json({ outcome: "propose_remove", widgetIds: [kpiW.id], text: "This one." })]);
    const r = await chat(d.id, { message: "remove the first", baseVersion: d.version });
    expect(r.body).toMatchObject({ status: "ok", outcome: "propose_remove" });
    const want = { repaired: true, widgets: [{ id: kpiW.id, title: kpiW.props.title, type: "KpiCard" }] };
    expect(r.body.assistant.detail).toEqual(want);
    expect(await lastDetail(d.id)).toEqual(want);
  });

  it("the repair fails too: failed, nothing stored", async () => {
    const d = await newDash();
    svc().script([BAD, BAD]);
    const r = await chat(d.id, { message: "x", baseVersion: d.version });
    expect(r.body.status).toBe("failed");
    expect((await thread(d.id)).messages).toEqual([]);
  });

  it("the model's history has neither type nor repaired", async () => {
    const d = await newDash();
    svc().script([BAD, json({ outcome: "changes", text: "Added.", widgets: [KPI("hist", "Hist")] })]);
    expect((await chat(d.id, { message: "Add hist", baseVersion: d.version })).body.status).toBe("ok");
    const n0 = calls();
    svc().script([json({ outcome: "message", text: "ok" })]);
    await chat(d.id, { message: "and now", baseVersion: (await dashOf(d.id)).version });
    const req = JSON.stringify(svc().fake.requests.slice(n0));
    expect(req).toContain("Add hist");
    expect(req).not.toMatch(/\\?"repaired\\?"/);
    expect(req).not.toMatch(/\\?"type\\?":\\?"KpiCard/);
  });
});

describe("chat-removal-type: a removal proposal carries its widget types", () => {
  const [kpiW, , barW] = D.widgets as Any[];
  const lastDetail = async (id: string) => (await thread(id)).messages.at(-1)!.detail;
  const propose = async (d: { id: string; version: number }, ids: string[]) => {
    svc().script([json({ outcome: "propose_remove", widgetIds: ids, text: "These." })]);
    const r = await chat(d.id, { message: "Remove them", baseVersion: d.version });
    expect(r.body.status, JSON.stringify(r.body).slice(0, 400)).toBe("ok");
    return r;
  };

  it("a proposed BarChart removal: type in POST and in GET", async () => {
    const d = await newDash();
    expect(barW.component).toBe("BarChart");
    const want = [{ id: barW.id, title: barW.props.title, type: "BarChart" }];
    const r = await propose(d, [barW.id]);
    expect(r.body.assistant.detail.widgets).toEqual(want);
    expect((await lastDetail(d.id)).widgets).toEqual(want);
  });

  it("each widget carries its own component (two kinds in one proposal)", async () => {
    const d = await newDash();
    const r = await propose(d, [kpiW.id, barW.id]);
    expect(r.body.assistant.detail.widgets.map((w: Any) => [w.id, w.type])).toEqual([[kpiW.id, "KpiCard"], [barW.id, "BarChart"]]);
  });

  it("kept after the removal is applied and after a reload", async () => {
    const d = await newDash();
    await propose(d, [barW.id]);
    const cur = await dashOf(d.id);
    const put = await svc().api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: cur.dashboard.widgets.filter((w: Any) => w.id !== barW.id) } });
    expect(put.status).toBe(200);
    expect((await dashOf(d.id)).dashboard.widgets.map((w: Any) => w.id)).not.toContain(barW.id);
    expect((await lastDetail(d.id)).widgets).toEqual([{ id: barW.id, title: barW.props.title, type: "BarChart" }]);
  });

  it("an older proposal seeded in the store comes back as stored, no type", async () => {
    const d = await newDash();
    const stored = { widgets: [{ id: "gone", title: "Old widget" }], extra: "kept" };
    await withClient((c) => c.query("INSERT INTO dashboard_messages (dashboard_id, role, text, outcome, version, detail) VALUES ($1, 'assistant', 'Old.', 'propose_remove', $2, $3)", [d.id, d.version, JSON.stringify(stored)]));
    const m = (await thread(d.id)).messages.at(-1)!;
    expect(m.detail).toEqual(stored);
    expect(m.detail.widgets[0]).not.toHaveProperty("type");
  });

  it("repaired stays stored with the typed widgets", async () => {
    const d = await newDash();
    svc().script([{ content: "not json at all" }, json({ outcome: "propose_remove", widgetIds: [barW.id], text: "This." })]);
    const r = await chat(d.id, { message: "Remove the chart", baseVersion: d.version });
    const want = { repaired: true, widgets: [{ id: barW.id, title: barW.props.title, type: "BarChart" }] };
    expect(r.body.assistant.detail).toEqual(want);
    expect(await lastDetail(d.id)).toEqual(want);
  });

  it("the model's history has no type of a removal proposal", async () => {
    const d = await newDash();
    await propose(d, [barW.id]);
    const n0 = calls();
    svc().script([json({ outcome: "message", text: "ok" })]);
    await chat(d.id, { message: "and now", baseVersion: (await dashOf(d.id)).version });
    const req = JSON.stringify(svc().fake.requests.slice(n0));
    expect(req).toContain("Remove them");
    expect(req).not.toMatch(/\\?"type\\?":\\?"BarChart/);
  });
});

describe("roles", () => {
  it("a viewer reads the thread and cannot post; an editor posts; no role and no credential are refused", async () => {
    await setup({ AUTH_MODE: "oidc", OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: issuer.clientId, PUBLIC_URL: "http://127.0.0.1:{port}", OIDC_ROLE_MAP: "viewer=eng,editor=analytics,admin=platform" });
    const d = await newDash();
    const viewer = issuer.token({ sub: "v", groups: ["eng"] });
    const editor = issuer.token({ sub: "e", groups: ["analytics"] });
    svc().script([json({ outcome: "message", text: "ok" })]);
    expect((await chat(d.id, { message: "by editor", baseVersion: d.version }, editor)).status).toBe(200);
    const get = await svc().api("GET", `/api/v1/dashboards/${d.id}/chat`, undefined, { token: viewer });
    expect(get.status).toBe(200);
    expect(get.body.messages[0].text).toBe("by editor");
    expect(get.body.messages[0].actor.you).toBe(false);
    const own = await svc().api("GET", `/api/v1/dashboards/${d.id}/chat`, undefined, { token: editor });
    expect(own.body.messages[0].actor.you).toBe(true);
    const n0 = calls();
    const post = await svc().api("POST", `/api/v1/dashboards/${d.id}/chat`, undefined, { token: viewer, raw: "{not json", headers: { "content-type": "application/json" } });
    expect(post.status).toBe(403);
    expect(calls()).toBe(n0);
    expect((await svc().api("GET", `/api/v1/dashboards/${d.id}/chat`, undefined, { token: null })).status).toBe(401);
    expect((await svc().api("GET", `/api/v1/dashboards/${d.id}/chat`, undefined, { token: issuer.token({ sub: "n", groups: ["other"] }) })).status).toBe(403);
    expect((await svc().api("GET", "/api/v1/dashboards/00000000-0000-4000-8000-000000000000/chat", undefined, { token: viewer })).status).toBe(404);
    await setup();
  });
});
