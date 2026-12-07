import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box tests of change ask-ai-panel-scope (#867, part 3), backend half: `widget { title, type }` on a person's message in
 * GET /chat and in the POST `user`. Written from the change's chat-panel delta, docs/api.md and the HTTP API only; the model is
 * the harness's scripted fake (no billed call). The stored column is touched only to build the cases the spec names ("a message
 * stored before", "the version is no longer kept").
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
let n = 0;

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  const src = await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" });
  sourceId = src.body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

const newDash = async () => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title: `Scope ${++n}` } });
  expect(r.status).toBe(201);
  return r.body as { id: string; version: number };
};
const say = (id: string, body: Record<string, unknown>, token?: string) => s.api("POST", `/api/v1/dashboards/${id}/chat`, body, token ? { token } : {});
const thread = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}/chat`)).body as { version: number; messages: Any[] };
const dashOf = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body;
const W = D.widgets as Any[];
const ok = () => s.script([json({ outcome: "message", text: "ok" })]);
const title = (w: Any) => w.props.title as string;

/** Sends a scoped message on the current version; returns the POST body. */
async function scoped(id: string, w: Any, text = "Use the average") {
  ok();
  const cur = await dashOf(id);
  const r = await say(id, { message: text, baseVersion: cur.version, widgetId: w.id });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  return r.body;
}
/** Removes one widget with a save; returns the new version. */
async function removeWidget(id: string, wid: string) {
  const cur = await dashOf(id);
  const put = await s.api("PUT", `/api/v1/dashboards/${id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: cur.dashboard.widgets.filter((w: Any) => w.id !== wid) } });
  expect(put.status, JSON.stringify(put.body).slice(0, 300)).toBe(200);
  return (await dashOf(id)).version as number;
}

describe("a person's message carries its widget", () => {
  it("a live widget: GET and the POST user message have widget { title, type }", async () => {
    const d = await newDash();
    const w = W[0]!;
    const post = await scoped(d.id, w);
    expect(post.user.widgetId).toBe(w.id);
    expect(post.user.widget).toEqual({ title: title(w), type: w.component });
    const got = (await thread(d.id)).messages[0];
    expect(got.widget).toEqual({ title: title(w), type: w.component });
    // the assistant message has none
    expect((await thread(d.id)).messages[1]).not.toHaveProperty("widget");
  });

  it("each widget type gives its catalog component name", async () => {
    const d = await newDash();
    const seen = new Set<string>();
    for (const w of W.filter((x) => x.props?.title)) {
      const r = await scoped(d.id, w, `about ${w.id}`);
      expect(r.user.widget, w.id).toEqual({ title: title(w), type: w.component });
      seen.add(w.component);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("no widgetId: no widget key, in POST and GET", async () => {
    const d = await newDash();
    ok();
    const r = await say(d.id, { message: "hello", baseVersion: d.version });
    expect(r.body.user).not.toHaveProperty("widgetId");
    expect(r.body.user).not.toHaveProperty("widget");
    expect((await thread(d.id)).messages[0]).not.toHaveProperty("widget");
  });

  it("a removed widget: widget is read from the version the message was sent on, on every read", async () => {
    const d = await newDash();
    const w = W[0]!;
    await scoped(d.id, w);
    await removeWidget(d.id, w.id);
    expect((await dashOf(d.id)).dashboard.widgets.some((x: Any) => x.id === w.id)).toBe(false);
    for (let i = 0; i < 2; i++) expect((await thread(d.id)).messages[0].widget).toEqual({ title: title(w), type: w.component });
  });

  it("a widget renamed later: the live title wins (read from the current version)", async () => {
    const d = await newDash();
    const w = W[0]!;
    await scoped(d.id, w);
    const cur = await dashOf(d.id);
    const put = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: cur.version, dashboard: { ...cur.dashboard, widgets: cur.dashboard.widgets.map((x: Any) => (x.id === w.id ? { ...x, props: { ...x.props, title: "Renamed later" } } : x)) } });
    expect(put.status).toBe(200);
    expect((await thread(d.id)).messages[0].widget).toEqual({ title: "Renamed later", type: w.component });
  });

  it("the widget is gone and the version it was sent on is no longer kept: no widget", async () => {
    const d = await newDash();
    const w = W[0]!;
    await scoped(d.id, w);
    await removeWidget(d.id, w.id);
    await withClient((c) => c.query("DELETE FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [d.id, d.version]));
    const m = (await thread(d.id)).messages[0];
    expect(m.widgetId).toBe(w.id);
    expect(m).not.toHaveProperty("widget");
  });

  it("a message stored before the change (no base version): live widget is read; a gone one from the newest version at or before its time", async () => {
    const d = await newDash();
    const w = W[0]!;
    const v1 = d.version;
    const v2 = await removeWidget(d.id, w.id);
    await withClient(async (c) => {
      await c.query("UPDATE dashboard_versions SET created_at = '2026-01-01T10:00:00Z' WHERE dashboard_id = $1 AND version = $2", [d.id, v1]);
      await c.query("UPDATE dashboard_versions SET created_at = '2026-01-01T12:00:00Z' WHERE dashboard_id = $1 AND version = $2", [d.id, v2]);
      // sent between the two versions, no base_version; and one sent after v2, for a widget that was never there
      await c.query("INSERT INTO dashboard_messages (dashboard_id, role, text, widget_id, at) VALUES ($1, 'user', 'old gone', $2, '2026-01-01T11:00:00Z')", [d.id, w.id]);
      await c.query("INSERT INTO dashboard_messages (dashboard_id, role, text, widget_id, at) VALUES ($1, 'user', 'old after', $2, '2026-01-01T13:00:00Z')", [d.id, w.id]);
      await c.query("INSERT INTO dashboard_messages (dashboard_id, role, text, widget_id, at) VALUES ($1, 'user', 'old ghost', 'no-such-widget', '2026-01-01T11:00:00Z')", [d.id]);
      await c.query("INSERT INTO dashboard_messages (dashboard_id, role, text, widget_id, at) VALUES ($1, 'user', 'old live', $2, '2026-01-01T11:00:00Z')", [d.id, W[1]!.id]);
    });
    const by = Object.fromEntries((await thread(d.id)).messages.map((m) => [m.text, m]));
    expect(by["old gone"].widget).toEqual({ title: title(w), type: w.component });
    expect(by["old after"]).not.toHaveProperty("widget"); // newest version at or before 13:00 is v2, which lacks it
    expect(by["old ghost"]).not.toHaveProperty("widget");
    expect(by["old live"].widget).toEqual({ title: title(W[1]), type: W[1]!.component });
  });

  it("widget is not in the model's history", async () => {
    const d = await newDash();
    const w = W[0]!;
    await scoped(d.id, w, "scoped first");
    const n0 = s.fake.requests.length;
    ok();
    await say(d.id, { message: "second", baseVersion: (await dashOf(d.id)).version });
    const req = JSON.stringify(s.fake.requests.slice(n0));
    expect(req).toContain("scoped first");
    expect(req).not.toContain(JSON.stringify({ title: title(w), type: w.component }).slice(1, -1));
    expect(req).not.toMatch(/\\"widget\\":\{\\"title/);
  });

  it("a message sent with an access token has the token's name as actor.label and the widget too", async () => {
    const d = await newDash();
    const t = await s.api("POST", "/api/v1/tokens", { name: "Grafana sync", role: "editor" });
    expect(t.status).toBe(201);
    ok();
    const w = W[0]!;
    const r = await say(d.id, { message: "by token", baseVersion: d.version, widgetId: w.id }, t.body.token);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const m = (await thread(d.id)).messages[0];
    expect(m.actor).toMatchObject({ you: false, label: "Grafana sync" });
    expect(m.widget).toEqual({ title: title(w), type: w.component });
  });
});
