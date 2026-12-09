import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixtures, D, json, SRC_URL, startService, type Service } from "./api-harness.js";
import { withClient } from "./helpers.js";

/*
 * Black-box API tests of dashboard-name-once (#943), written by the tester from the deltas of chat-panel ("The dashboard's name is set once by AI"),
 * dashboards-api ("A restore keeps the dashboard's name") and docs/api.md only. The model is the harness's scripted fake (no billed call).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let s: Service;
let sourceId = "";
const UNTITLED = "Untitled dashboard";
const HINT = "To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil.";
/** The answer of a model must list 1 to 24 widgets: a turn that only renames restates a widget exactly as it is (no change to any widget). */
const SAME = D.widgets[0] as Any;
const q = (sql: string, args: unknown[] = []) => withClient(async (c) => (await c.query(sql, args)).rows as Any[]);

const KPI = (id: string, title: string, row = 20) => ({
  id, component: "KpiCard", props: { title }, confidence: 0.9, layout: { col: 0, row, w: 3, h: 2 },
  query: { source: "crm", table: "leads", measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: [], orderBy: [], limit: 1 },
});
/** A dashboard: with the widgets of the fixture, or with none (`empty`). */
const mk = async (title: string, empty = false) => {
  const r = await s.api("POST", "/api/v1/dashboards", { sourceId, dashboard: { ...D, title, widgets: empty ? [] : D.widgets } });
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  return r.body as { id: string; version: number };
};
const chat = (id: string, body: Record<string, unknown>) => s.api("POST", `/api/v1/dashboards/${id}/chat`, body);
const view = async (id: string) => (await s.api("GET", `/api/v1/dashboards/${id}`)).body as Any;
const titleOf = async (id: string) => (await view(id)).dashboard.title as string;
const versions = async (id: string) => ((await s.api("GET", `/api/v1/dashboards/${id}/versions`)).body.versions as Any[]).map((v) => v.version as number);
const docOf = async (id: string, n: number) => (await s.api("GET", `/api/v1/dashboards/${id}/versions/${n}`)).body.dashboard as Any;
const turn = async (id: string, message: string, reply: unknown, base?: number) => {
  s.script([json(reply)]);
  const r = await chat(id, { message, baseVersion: base ?? (await view(id)).version });
  if (process.env.DBG) console.log("TURN", JSON.stringify(r.body).slice(0, 500));
  expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
  return r.body as Any;
};
const rev = (id: string, body: Any) => s.api("POST", `/api/v1/dashboards/${id}/revert`, body);

beforeAll(async () => {
  await createFixtures();
  s = await startService();
  sourceId = (await s.api("POST", "/api/v1/sources", { name: "CRM", key: "crm", type: "postgres", url: SRC_URL, schema: "crm" })).body.id;
}, 120_000);
afterAll(async () => {
  await s?.stop();
});

describe("The dashboard's name is set once by AI (chat-panel)", () => {
  it("a named draft keeps its name: the version, the answer's dashboard and the dashboard", async () => {
    const d = await mk("Nina test", true);
    const r = await turn(d.id, "Revenue per month", { outcome: "changes", text: "Added a chart.", title: "Revenue overview", widgets: [KPI("rev", "Revenue")] });
    expect(r.outcome).toBe("changes");
    expect(r.dashboard.title).toBe("Nina test");
    expect(r.dashboard.widgets.map((w: Any) => w.id)).toEqual(["rev"]);
    expect(await titleOf(d.id)).toBe("Nina test");
    expect((await docOf(d.id, r.version)).title).toBe("Nina test");
    expect(((await s.api("GET", "/api/v1/dashboards")).body.dashboards as Any[]).find((x) => x.id === d.id).title).toBe("Nina test");
  });

  it("AI names an unnamed dashboard once, with its first widget; a later title is dropped", async () => {
    const d = await mk(UNTITLED, true);
    const a = await turn(d.id, "Revenue per month", { outcome: "changes", text: "Added a chart.", title: "Revenue overview", widgets: [KPI("rev", "Revenue")] });
    expect(a.dashboard.title).toBe("Revenue overview");
    expect(await titleOf(d.id)).toBe("Revenue overview");
    expect((await docOf(d.id, a.version)).title).toBe("Revenue overview");
    const b = await turn(d.id, "Make the chart blue", { outcome: "changes", text: "Changed the chart.", title: "Monthly revenue", widgets: [KPI("rev", "Revenue (blue)")] });
    expect(b.dashboard.title).toBe("Revenue overview");
    expect(b.dashboard.widgets[0].props.title).toBe("Revenue (blue)");
    expect(await titleOf(d.id)).toBe("Revenue overview");
  });

  it("rename by asking in the chat: the message and the answer's text both name the title", async () => {
    const d = await mk("Revenue overview");
    const r = await turn(d.id, "Rename this to Sales", { outcome: "changes", text: "Renamed the dashboard to Sales.", title: "Sales", widgets: [SAME] });
    expect(r.outcome).toBe("changes");
    expect(r.assistant.text).toBe("Renamed the dashboard to Sales.");
    expect(await titleOf(d.id)).toBe("Sales");
    expect(r.version).toBe(d.version + 1);
    expect((await docOf(d.id, r.version)).title).toBe("Sales");
  });

  it("the comparison ignores letter case and quotation marks", async () => {
    const d = await mk("Revenue overview");
    const r = await turn(d.id, 'rename this to "SALES"', { outcome: "changes", text: "Renamed the dashboard to 'sales'.", title: "Sales", widgets: [SAME] });
    expect(r.outcome).toBe("changes");
    expect(await titleOf(d.id)).toBe("Sales");
  });

  it("a title the person did not ask for is dropped; the widget is still added", async () => {
    const d = await mk("Sales");
    const r = await turn(d.id, "Add a bar chart of orders per area", { outcome: "changes", text: "Added a bar chart of orders per area.", title: "Orders by region", widgets: [KPI("orders", "Orders by region")] });
    expect(r.dashboard.title).toBe("Sales");
    expect(r.dashboard.widgets.map((w: Any) => w.id)).toContain("orders");
    expect(await titleOf(d.id)).toBe("Sales");
    expect((await docOf(d.id, r.version)).title).toBe("Sales");
  });

  // SPEC CONFLICT: the scenario "A title the person did not ask for" (message "Add a bar chart of orders by region", answer title "Orders by region",
  // text "Added a bar chart of orders by region.") expects the title to stay "Sales". But rule 2 of the same requirement keeps a title when the person's
  // message contains it and the answer's text contains it: both do here (compared without case). The implementation follows the rule, so the scenario as
  // written fails. Kept as the spec's own words until the owner picks one.
  it.fails("BUG (spec scenario vs rule 2): the scenario's own message contains the title, and the title is still expected to be dropped", async () => {
    const d = await mk("Sales");
    const r = await turn(d.id, "Add a bar chart of orders by region", { outcome: "changes", text: "Added a bar chart of orders by region.", title: "Orders by region", widgets: [KPI("orders", "Orders by region")] });
    expect(r.dashboard.title).toBe("Sales");
    expect(await titleOf(d.id)).toBe("Sales");
  });

  it("the message names the title but the answer's text does not: dropped", async () => {
    const d = await mk("Revenue overview");
    const r = await turn(d.id, "Rename this to Sales", { outcome: "changes", text: "Done.", title: "Sales", widgets: [SAME] });
    expect(await titleOf(d.id)).toBe("Revenue overview");
    expect(r.outcome).toBe("message");
  });

  it("the answer's text names the title but the message does not (\"Call it something shorter\"): no version, the fixed hint", async () => {
    const d = await mk("Revenue overview");
    const r = await turn(d.id, "Call it something shorter", { outcome: "changes", text: "Renamed the dashboard to Sales.", title: "Sales", widgets: [SAME] });
    expect(r.outcome).toBe("message");
    expect(r.assistant.text).toBe(HINT);
    expect(r.assistant.text).not.toContain("Renamed the dashboard to Sales");
    expect(r.version).toBe(d.version);
    expect(r.dashboard?.title ?? "Revenue overview").toBe("Revenue overview");
    expect(await titleOf(d.id)).toBe("Revenue overview");
    expect(await versions(d.id)).toEqual([d.version]);
    const t = (await s.api("GET", `/api/v1/dashboards/${d.id}/chat`)).body.messages as Any[];
    expect(t.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(t[1]).toMatchObject({ outcome: "message", text: HINT });
  });

  it("a dashboard called \"Untitled dashboard\" that already has a widget is named, not unnamed", async () => {
    const d = await mk(UNTITLED);
    const r = await turn(d.id, "Add a count", { outcome: "changes", text: "Added a count.", title: "Lead overview", widgets: [KPI("n", "Leads")] });
    expect(r.dashboard.title).toBe(UNTITLED);
    expect(await titleOf(d.id)).toBe(UNTITLED);
    expect(r.dashboard.widgets.map((w: Any) => w.id)).toContain("n");
  });

  it("a named empty dashboard is not renamed by its first widget", async () => {
    const d = await mk("My own", true);
    const r = await turn(d.id, "Add a count", { outcome: "changes", text: "Added a count.", title: "Lead overview", widgets: [KPI("n", "Leads")] });
    expect(r.dashboard.title).toBe("My own");
  });

  it("a dropped name with widgets: the widget is stored, the title is unchanged, the text is the model's", async () => {
    const d = await mk("Revenue overview");
    const text = "Changed the chart and renamed the dashboard to Sales.";
    const w0 = D.widgets[0] as Any;
    const r = await turn(d.id, "Make the first chart bigger", { outcome: "changes", text, title: "Sales", widgets: [{ ...w0, props: { ...w0.props, title: "Bigger" } }] });
    expect(r.outcome).toBe("changes");
    expect(r.assistant.text).toBe(text);
    expect(r.version).toBe(d.version + 1);
    expect(r.dashboard.title).toBe("Revenue overview");
    expect(r.dashboard.widgets.find((w: Any) => w.id === w0.id).props.title).toBe("Bigger");
    expect(await titleOf(d.id)).toBe("Revenue overview");
  });

  it("a duplicate is not renamed", async () => {
    const d = await mk("Sales (copy)");
    const r = await turn(d.id, "Add a KPI card", { outcome: "changes", text: "Added a KPI card.", title: "Sales dashboard", widgets: [KPI("kpi", "KPI")] });
    expect(r.dashboard.title).toBe("Sales (copy)");
    expect(await titleOf(d.id)).toBe("Sales (copy)");
  });

  it("an answer with the title the dashboard already has changes nothing", async () => {
    const d = await mk("Sales");
    const r = await turn(d.id, "Add a count", { outcome: "changes", text: "Added a count.", title: "Sales", widgets: [KPI("n", "Leads")] });
    expect(r.outcome).toBe("changes");
    expect(r.dashboard.title).toBe("Sales");
  });

  it("a widget is selected and the answer carries a title: rejected as before (repaired, then failed), nothing stored", async () => {
    const d = await mk("Sales");
    const w0 = D.widgets[0] as Any;
    s.script([json({ outcome: "changes", text: "Changed.", title: "Other", widgets: [{ ...w0, props: { ...w0.props, title: "Changed" } }] })]);
    const r = await chat(d.id, { message: "Rename this to Other", baseVersion: d.version, widgetId: w0.id });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("failed");
    expect(await titleOf(d.id)).toBe("Sales");
    expect(await versions(d.id)).toEqual([d.version]);
  });

  it("the pencil and PUT still change the name, whatever it was", async () => {
    const d = await mk("Sales");
    const p = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: { ...D, title: "By hand" } });
    expect(p.status).toBe(200);
    expect(await titleOf(d.id)).toBe("By hand");
  });
});

describe("A restore keeps the dashboard's name (dashboards-api)", () => {
  it("a restore brings back the widgets and layout and keeps the current name", async () => {
    const d = await mk("Revenue overview");
    const p = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: { ...D, title: "Sales", widgets: D.widgets.slice(0, 1) } });
    expect(p.status).toBe(200);
    const r = await rev(d.id, { toVersion: d.version });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const doc = await docOf(d.id, r.body.version);
    expect(doc.title).toBe("Sales");
    expect(doc.widgets).toEqual((await docOf(d.id, d.version)).widgets);
    expect(await titleOf(d.id)).toBe("Sales");
    expect(((await s.api("GET", "/api/v1/dashboards")).body.dashboards as Any[]).find((x) => x.id === d.id).title).toBe("Sales");
  });

  it("undo of a chat rename takes the earlier name back", async () => {
    const d = await mk("Revenue overview");
    const t = await turn(d.id, "Rename this to Sales", { outcome: "changes", text: "Renamed the dashboard to Sales.", title: "Sales", widgets: [SAME] });
    expect(await titleOf(d.id)).toBe("Sales");
    const r = await rev(d.id, { toVersion: d.version, undoTurn: true });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.version).toBe(t.version + 1);
    expect(r.body.dashboard.title).toBe("Revenue overview");
    expect(await titleOf(d.id)).toBe("Revenue overview");
  });

  it("undo of a turn that did not rename keeps the name", async () => {
    const d = await mk("Sales");
    await turn(d.id, "Add a count", { outcome: "changes", text: "Added a count.", title: "Sales", widgets: [KPI("n", "Leads")] });
    const r = await rev(d.id, { toVersion: d.version, undoTurn: true });
    expect(r.status).toBe(200);
    expect(r.body.dashboard.title).toBe("Sales");
    expect(r.body.dashboard.widgets.map((w: Any) => w.id)).not.toContain("n");
  });

  it("undo of the turn that AI named: the widget is gone, the name stays", async () => {
    const d = await mk(UNTITLED, true);
    await turn(d.id, "Revenue per month", { outcome: "changes", text: "Added a chart.", title: "Revenue overview", widgets: [KPI("rev", "Revenue")] });
    const r = await rev(d.id, { toVersion: d.version, undoTurn: true });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.dashboard.widgets).toEqual([]);
    expect(r.body.dashboard.title).toBe("Revenue overview");
    expect(await titleOf(d.id)).toBe("Revenue overview");
  });

  it("undoTurn on a version that is a save (a Restore) changes nothing about the name", async () => {
    const d = await mk("Revenue overview");
    const p = await s.api("PUT", `/api/v1/dashboards/${d.id}`, { baseVersion: d.version, dashboard: { ...D, title: "Sales" } });
    expect(p.status).toBe(200);
    expect((await versions(d.id)).length).toBe(2);
    const r = await rev(d.id, { toVersion: d.version, undoTurn: true });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.dashboard.title).toBe("Sales");
  });

  it("undoTurn is not honoured when toVersion is not the version just before the turn", async () => {
    const d = await mk("Revenue overview");
    await turn(d.id, "Rename this to Sales", { outcome: "changes", text: "Renamed the dashboard to Sales.", title: "Sales", widgets: [SAME] }); // v2
    await turn(d.id, "Add a count", { outcome: "changes", text: "Added a count.", widgets: [KPI("n", "Leads")] }); // v3
    const r = await rev(d.id, { toVersion: d.version, undoTurn: true }); // 1, not 2
    expect(r.status).toBe(200);
    expect(r.body.dashboard.title).toBe("Sales");
  });

  it("undoTurn false is the same as none", async () => {
    const d = await mk("Revenue overview");
    await turn(d.id, "Rename this to Sales", { outcome: "changes", text: "Renamed the dashboard to Sales.", title: "Sales", widgets: [SAME] });
    const r = await rev(d.id, { toVersion: d.version, undoTurn: false });
    expect(r.status).toBe(200);
    expect(r.body.dashboard.title).toBe("Sales");
  });

  it("a bad undoTurn is 400 and nothing is written", async () => {
    const d = await mk("Revenue overview");
    await turn(d.id, "Add a count", { outcome: "changes", text: "Added a count.", widgets: [KPI("n", "Leads")] });
    const before = { versions: await versions(d.id), rows: await q("SELECT version, reason FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [d.id]) };
    for (const bad of ["yes", 1, null, {}, []]) {
      const r = await rev(d.id, { toVersion: d.version, undoTurn: bad });
      expect(r.status, JSON.stringify(bad)).toBe(400);
    }
    expect(await versions(d.id)).toEqual(before.versions);
    expect(await q("SELECT version, reason FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version", [d.id])).toEqual(before.rows);
  });
});
