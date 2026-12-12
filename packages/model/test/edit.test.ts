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
    const p = scripted(json(edited(W2, { layout: { col: 0, row: 3, w: 6, h: 9 } })), json(W2));
    const r = await run(p, "leads-by-stage");
    const issues = JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues")) as { code: string }[];
    expect(issues).toContainEqual(expect.objectContaining({ code: "layout_too_large", path: "/layout" }));
    // the layout overlaps leads-per-month, which is not an issue in a model answer
    expect(issues.some((i) => i.code === "layout_overlap")).toBe(false);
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
    const d = { version: 2, title: "d", widgets: [f, b] };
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
    expect(r.trace.promptIds).toEqual(["edit@135", "edit-repair@135"]);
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
      "started 1 edit@135", "finished 1 invalid", "started 2 edit-repair@135", "finished 2 valid", "widget 1 ok", "done ok",
    ]);
    const text = JSON.stringify(r.trace);
    for (const s of ["Change it", "createdat", "leads-per-month"]) expect(text).not.toContain(s);
  });
});

describe("more edit cases", () => {
  const others = (id: string) => D.widgets.filter((w) => w.id !== id).map((w) => ({ id: w.id, component: w.component, layout: w.layout }));
  const instruction = "Change it";
  const issuesOf = (messages: { content: string }[]) => JSON.parse(blockOf(messages[3]!.content, "issues")) as { code: string }[];
  const bigCapabilities = { aggregations: Array.from({ length: 3000 }, (_, i) => `agg_${i}`), operators: ["eq"], buckets: ["month"] };
  const hang = (): ModelProvider => ({ id: "hand", capabilities: { streaming: false, jsonMode: true }, egress: { location: "local", target: "hand" }, chat: () => new Promise(() => undefined) });

  it("the provider receives the edit prompt with the ids, components and layouts of the others", async () => {
    const p = scripted(json(W0));
    await run(p, "leads-total");
    expect(p.calls[0]!.messages).toEqual(buildPrompt({ kind: "edit", instruction, widget: W0, others: others("leads-total"), schema: SCHEMA, source: SOURCE }).messages);
    expect(p.calls[0]!.format).toBe("json");
  });
  it("options reach the edit prompt and the request", async () => {
    const capabilities = { aggregations: ["count"], operators: ["eq", "gte"], buckets: ["month"] };
    const p = scripted(json(W0));
    await run(p, "leads-total", { temperature: 0.3, includeSamples: true, capabilities, seed: 4 });
    expect(p.calls[0]).toMatchObject({ temperature: 0.3, seed: 4 });
    expect(p.calls[0]!.messages).toEqual(buildPrompt({ kind: "edit", instruction, widget: W0, others: others("leads-total"), schema: SCHEMA, source: SOURCE, includeSamples: true, capabilities }).messages);
  });
  it("the repair call uses the edit-repair prompt with the previous output and the issues", async () => {
    const first = json(edited(W0, { id: "other-id" }));
    const p = scripted(first, json(W0));
    await run(p, "leads-total");
    expect(p.calls[1]!.messages).toEqual(
      buildPrompt({ kind: "edit-repair", instruction, widget: W0, others: others("leads-total"), schema: SCHEMA, source: SOURCE, previousOutput: first, issues: issuesOf(p.calls[1]!.messages) } as never).messages,
    );
  });
  it("a JSON value that is not an object is a not_json issue; twice fails with not_json", async () => {
    const p = scripted("[1,2]", json(W0));
    const r = await run(p, "leads-total");
    expect(issuesOf(p.calls[1]!.messages)[0]!.code).toBe("not_json");
    expect(r.status).toBe("ok");
    expect(code(await run(scripted("[1]", "nonsense"), "leads-total"))).toBe("not_json");
  });
  it("with priorClarifications 2 a question is repaired as clarification_not_allowed", async () => {
    const q = json({ clarification: { question: "Which stage?", options: ["won", "lost"] } });
    const p = scripted(q, json(W0));
    const r = await run(p, "leads-total", { priorClarifications: 2 });
    expect(issuesOf(p.calls[1]!.messages)[0]!.code).toBe("clarification_not_allowed");
    expect(r.status).toBe("ok");
    const p2 = scripted(q, q);
    expect((await run(p2, "leads-total", { priorClarifications: 2 })).status).toBe("failed");
    expect(p2.calls).toHaveLength(2);
  });
  it("a cancel at the start and the total time limit behave as in generation", async () => {
    const ac = new AbortController();
    ac.abort();
    const p = scripted(json(W0));
    expect(code(await run(p, "leads-total", { signal: ac.signal }))).toBe("cancelled");
    expect(p.calls).toHaveLength(0);
    const t0 = Date.now();
    expect(code(await run(hang(), "leads-total", { totalTimeoutMs: 200 }))).toBe("provider_timeout");
    expect(Date.now() - t0).toBeLessThanOrEqual(2000);
  });
  it("a prompt that is too large is prompt_too_large without a call", async () => {
    const p = scripted(json(W0));
    expect(code(await run(p, "leads-total", { capabilities: bigCapabilities }))).toBe("prompt_too_large");
    expect(p.calls).toHaveLength(0);
  });
  it("a failed edit leaves the input dashboard unchanged and returns no dashboard", async () => {
    const d = clone(D);
    const r = await editWidget({ dashboard: d, widgetId: "leads-total", instruction, schema: SCHEMA, source: SOURCE, provider: scripted("x", "y") });
    expect(r.status).toBe("failed");
    expect(d).toEqual(D);
    expect(r).not.toHaveProperty("dashboard");
  });
});

describe("a low-confidence replacement carries a reason", () => {
  it("0.4 without assumptions is repaired with missing_assumptions, and the repair is accepted", async () => {
    const lowNoReason = edited(W0, { confidence: 0.4, assumptions: [] });
    const p = scripted(json(lowNoReason), json(edited(W0, { confidence: 0.4, assumptions: ["Unsure which period is meant."] })));
    const r = await run(p, "leads-total");
    expect(JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues"))).toContainEqual(expect.objectContaining({ code: "missing_assumptions", path: "/assumptions" }));
    expect(r.status).toBe("ok");
  });
  it("an untouched old low-confidence widget does not fail an edit of another widget", async () => {
    const old = clone(D);
    old.widgets[2] = { ...old.widgets[2]!, confidence: 0.2 } as never;
    delete (old.widgets[2] as { assumptions?: unknown }).assumptions;
    const p = scripted(json(W0));
    const r = await run(p, "leads-total", {}, { dashboard: old });
    expect(p.calls).toHaveLength(1);
    expect(r.status).toBe("ok");
  });
});
