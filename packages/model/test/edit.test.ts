import { describe, expect, it } from "vitest";
import { ModelError, buildPrompt, createScriptedProvider, editWidget, type EditResult, type GenerationEvent, type ModelProvider } from "../src/index.js";
import { EXAMPLE_DASHBOARD, SCHEMA, SOURCE, clone, edited, json } from "./helpers.js";

const D = EXAMPLE_DASHBOARD;
const [W0, W1, W2] = D.widgets as [(typeof D.widgets)[0], (typeof D.widgets)[0], (typeof D.widgets)[0]];
const run = (provider: ModelProvider, id: string, options: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
  editWidget({ dashboard: D, widgetId: id, instruction: "Change it", schema: SCHEMA, source: SOURCE, provider, options, ...extra } as never);
const scripted = (...responses: unknown[]) => createScriptedProvider({ responses: responses as never });
const blockOf = (text: string, tag: string) => text.slice(text.indexOf(`<${tag}>\n`) + tag.length + 3, text.indexOf(`\n</${tag}>`));
const code = (r: EditResult) => (r.status === "failed" ? r.error.code : r.status);
const BADCOL = { query: { ...clone(W1.query), dimensions: [{ field: "createdat", bucket: "month", alias: "month" }] } };

describe("input and output", () => {
  it("a simple edit", async () => {
    const p = scripted(json(edited(W0, { props: { title: "Total leads", format: "number" } })));
    const before = clone(D);
    const r = await editWidget({ dashboard: D, widgetId: "leads-total", instruction: "Rename it to Total leads", schema: SCHEMA, source: SOURCE, provider: p });
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.widget.props).toEqual({ title: "Total leads", format: "number" });
    expect(r.dashboard.widgets[0]).toEqual(r.widget);
    expect(r.dashboard.widgets.slice(1)).toEqual(D.widgets.slice(1));
    expect(D).toEqual(before);
    expect(p.calls).toHaveLength(1);
    const expected = buildPrompt({
      kind: "edit", instruction: "Rename it to Total leads", widget: W0,
      others: D.widgets.slice(1).map((w) => ({ id: w.id, component: w.component, layout: w.layout })), schema: SCHEMA, source: SOURCE,
    });
    expect(p.calls[0]!.messages).toEqual(expected.messages);
    expect(p.calls[0]!.format).toBe("json");
  });
  it("other widgets stay out of the prompt", async () => {
    const d = clone(D);
    (d.widgets[2]!.props as Record<string, unknown>)["title"] = "CANARY-OTHER";
    d.widgets[3]!.query.filters = [{ field: "name", op: "eq", value: "CANARY-VALUE" }];
    const p = scripted(json(W0));
    await editWidget({ dashboard: d, widgetId: "leads-total", instruction: "x", schema: SCHEMA, source: SOURCE, provider: p });
    const all = p.calls[0]!.messages.map((m) => m.content).join("\n");
    expect(all).not.toContain("CANARY-OTHER");
    expect(all).not.toContain("CANARY-VALUE");
    for (const t of ["leads-by-stage", "recent-leads"]) expect(all).toContain(t);
    expect(JSON.parse(blockOf(p.calls[0]!.messages[1]!.content, "others"))).toHaveLength(3);
  });
  it("the component may change", async () => {
    const bar = { id: "leads-total", component: "BarChart", props: { title: "Leads" }, query: W2.query, layout: { col: 0, row: 8, w: 4, h: 3 }, confidence: 0.7 };
    const r = await run(scripted(json(bar)), "leads-total");
    expect(r.status === "ok" && r.widget.component).toBe("BarChart");
  });
  it("invalid input", async () => {
    const p = scripted(json(W0));
    const bad: Promise<unknown>[] = [
      run(p, "nope"), editWidget({ dashboard: D, widgetId: "leads-total", instruction: "", schema: SCHEMA, source: SOURCE, provider: p }),
      editWidget({ dashboard: {} as never, widgetId: "x", instruction: "i", schema: SCHEMA, source: SOURCE, provider: p }),
      editWidget({ dashboard: D, widgetId: "leads-total", instruction: "i", schema: SCHEMA, source: SOURCE, provider: {} as never }),
    ];
    for (const b of bad) await expect(b).rejects.toMatchObject({ code: "invalid_input" });
    expect(p.calls).toHaveLength(0);
  });
});

describe("validation of the replacement", () => {
  it("the id must stay", async () => {
    const p = scripted(json(edited(W0, { id: "other-id" })), json(W0));
    const r = await run(p, "leads-total");
    expect(JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues"))).toContainEqual(expect.objectContaining({ code: "invalid_value", path: "/id", expected: "leads-total", received: "other-id" }));
    expect(r.status === "ok" && r.widget).toEqual(W0);
  });
  it("layout is checked against the dashboard", async () => {
    const p = scripted(json(edited(W2, { layout: { col: 0, row: 3, w: 6, h: 3 } })), json(W2));
    const r = await run(p, "leads-by-stage");
    expect(JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues"))).toContainEqual(expect.objectContaining({ code: "layout_overlap", path: "/layout", received: { overlapsWith: "leads-per-month" } }));
    expect(r.status).toBe("ok");
  });
  it("schema is checked", async () => {
    const p = scripted(json(edited(W1, BADCOL)), json(W1));
    const r = await run(p, "leads-per-month");
    expect(JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues"))).toContainEqual(expect.objectContaining({ code: "unknown_column", path: "/query/dimensions/0/field", received: "createdat" }));
    expect(r.status).toBe("ok");
  });
  it("effects on other widgets are caught", async () => {
    const f = { id: "f", component: "Filter", props: { label: "Stage", control: "select", targets: ["b"] }, query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 }, layout: { col: 0, row: 2, w: 3, h: 1 }, confidence: 0.8 };
    const b = { ...clone(W2), id: "b", layout: { col: 0, row: 3, w: 6, h: 3 } };
    const d = { version: 1, title: "d", widgets: [f, b] };
    const moved = json({ ...b, layout: { col: 6, row: 0, w: 6, h: 3 } });
    const r = await editWidget({ dashboard: d as never, widgetId: "b", instruction: "move it", schema: SCHEMA, source: SOURCE, provider: scripted(moved, moved) });
    expect(code(r)).toBe("invalid_widget");
    expect(r.status === "failed" && r.error.issues).toContainEqual(expect.objectContaining({ code: "pairing", path: "/widgets/0/layout/row" }));
  });
});

describe("repair, clarification and failures", () => {
  it("failing twice", async () => {
    const bad = json(edited(W1, BADCOL));
    const p = scripted(bad, bad);
    const r = await run(p, "leads-per-month");
    expect(p.calls).toHaveLength(2);
    expect(code(r)).toBe("invalid_widget");
    expect(r.status === "failed" && r.error.issues).toContainEqual(expect.objectContaining({ code: "unknown_column" }));
    expect(r.trace.promptIds).toEqual(["edit@1", "edit-repair@1"]);
  });
  it("prose is repaired", async () => {
    const p = scripted("Here you go: " + json(W0), json(W0));
    const r = await run(p, "leads-total");
    expect(JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues"))).toEqual([expect.objectContaining({ code: "prose_around_json", path: "" })]);
    expect(r.status).toBe("ok");
  });
  it("a question", async () => {
    const p = scripted(json({ clarification: { question: "Which stage?", options: ["won", "lost"] } }));
    expect((await run(p, "leads-total")).status).toBe("clarification");
    expect(p.calls).toHaveLength(1);
  });
  it("provider error and the remote opt-in", async () => {
    expect(code(await run(scripted(new ModelError("provider_unreachable", "down")), "leads-total"))).toBe("provider_unreachable");
    const p = scripted(json(W0));
    const remote: ModelProvider = { ...p, egress: { location: "remote", target: "x:1" }, chat: (r, o) => p.chat(r, o), chatStream: p.chatStream! };
    expect(code(await run(remote, "leads-total"))).toBe("remote_not_allowed");
  });
  it("trace and events", async () => {
    const events: GenerationEvent[] = [];
    const p = scripted(json(edited(W1, BADCOL)), json(W1));
    const r = await run(p, "leads-per-month", { onEvent: (e: GenerationEvent) => events.push(e) });
    expect(r.trace.flow).toBe("edit");
    expect(r.trace.attempts.map((a) => a.outcome)).toEqual(["invalid", "valid"]);
    expect(events.map((e) => (e.type === "attempt_started" ? `started ${e.n} ${e.promptId}` : e.type === "attempt_finished" ? `finished ${e.n} ${e.outcome}` : e.type === "widget" ? `widget ${e.index} ${e.status}` : e.type === "done" ? `done ${e.status}` : e.type))).toEqual([
      "started 1 edit@1", "finished 1 invalid", "started 2 edit-repair@1", "finished 2 valid", "widget 1 ok", "done ok",
    ]);
    const text = JSON.stringify(r.trace);
    for (const s of ["Change it", "createdat", "leads-per-month"]) expect(text).not.toContain(s);
  });
});
