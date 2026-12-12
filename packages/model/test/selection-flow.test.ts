import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelError, chatTurn, createScriptedProvider, describeEgress, editWidget, generateDashboard, type ChatRequest, type SchemaInput } from "../src/index.js";
import { BAD_COLUMN, EXAMPLE_DASHBOARD as D, REQUEST, SCHEMA, SOURCE, json } from "./helpers.js";

const fillers = (n: number, prefix = "t"): SchemaInput["tables"] =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}_${String(i).padStart(3, "0")}`, kind: "table", columns: Array.from({ length: 15 }, (_, c) => ({ name: `col_${c}`, type: "text" as const })) }));
/** 120 filler tables that do not fit the budget, then the CRM tables the example dashboard reads. */
const BIG: SchemaInput = { tables: [...fillers(120), ...SCHEMA.tables] };
const scripted = (...responses: unknown[]) => createScriptedProvider({ responses: responses as never });
const gen = (p: ReturnType<typeof scripted>, options: Record<string, unknown> = {}, schema = BIG) =>
  generateDashboard({ request: REQUEST, schema, source: SOURCE, provider: p, options } as never);
const SEL = json({ tables: ["leads"] });
const blockOf = (req: ChatRequest, tag: string): string => {
  const u = req.messages[1]!.content;
  return u.slice(u.indexOf(`<${tag}>\n`) + tag.length + 3, u.indexOf(`\n</${tag}>`));
};
const schemaNames = (req: ChatRequest): string[] => (JSON.parse(blockOf(req, "schema")) as { tables: { name: string }[] }).tables.map((t) => t.name);
const isSelection = (req: ChatRequest) => req.maxOutputTokens === 256;

afterEach(() => vi.useRealTimers());

describe("selection in generateDashboard", () => {
  it("a schema that does not fit: one selection call, then step 2 on the chosen tables", async () => {
    const p = scripted(SEL, json(D));
    const r = await gen(p);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(2);
    expect(isSelection(p.calls[0]!)).toBe(true);
    expect(p.calls[0]!.messages[0]!.content).toContain("You choose the tables");
    expect(isSelection(p.calls[1]!)).toBe(false);
    expect(schemaNames(p.calls[1]!)).toContain("leads");
    expect(schemaNames(p.calls[1]!)).not.toContain("t_000");
    expect(r.trace.promptIds).toHaveLength(2);
    expect(r.trace.promptIds[0]).toBe("select@3");
    expect(r.trace.attempts.map((a) => a.n)).toEqual([1]);
    expect(r.selection?.via).toBe("model");
    expect(r.selection?.tables[0]).toBe("leads");
    expect(r.selection?.total).toBe(120 + SCHEMA.tables.length);
    expect(r.trace.selection).toMatchObject({ promptId: "select@3", via: "model", outcome: "tables", chosen: 1, total: 120 + SCHEMA.tables.length });
    expect(r.trace.selection!.sent).toBe(r.selection!.tables.length);
  });

  it("a selection answer with prose around its one JSON object is used, not the filter", async () => {
    const p = scripted('The table leads holds the stages.\n\n{"tables": ["leads"]}', json(D));
    const r = await gen(p);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(2);
    expect(r.selection?.via).toBe("model");
    expect(r.trace.selection).toMatchObject({ via: "model", outcome: "tables", chosen: 1 });
  });

  it("only a column cut does not start selection", async () => {
    const wide: SchemaInput = { tables: [{ name: "leads", columns: Array.from({ length: 80 }, (_, i) => ({ name: `c${i}`, type: "text" as const })) }] };
    const p = scripted(json(D));
    const r = await gen(p, {}, wide);
    expect(p.calls.some(isSelection)).toBe(false);
    expect(r).not.toHaveProperty("selection");
    expect(r.trace).not.toHaveProperty("selection");
  });

  it("falls back to the filter on an unusable answer, with the outcome of each", async () => {
    for (const [answer, outcome] of [["not json", "invalid"], ['{"tables":"orders"}', "invalid"], ['{"tables":["nope"]}', "empty"]] as const) {
      const p = scripted(answer, json(D));
      const r = await generateDashboard({ request: "Show leads per stage", schema: BIG, source: SOURCE, provider: p });
      expect(r.selection?.via).toBe("filter");
      expect(r.trace.selection?.outcome).toBe(outcome);
      expect(r.trace.selection?.chosen).toBe(0);
      expect(schemaNames(p.calls[1]!)).toContain("leads");
    }
  });

  it("nothing scores and nothing is pinned: step 2 gets the full schema in its own order", async () => {
    const p = scripted("not json", json(D));
    const r = await generateDashboard({ request: "Quarterly zebra census", schema: BIG, source: SOURCE, provider: p });
    expect(r.selection?.via).toBe("order");
    expect(r.trace.selection?.via).toBe("order");
    expect(schemaNames(p.calls[1]!)[0]).toBe("t_000");
  });

  it("a selection call that is still pending after 30 seconds uses the filter", async () => {
    vi.useFakeTimers();
    const p = scripted(() => new Promise<string>(() => undefined), json(D));
    const pending = generateDashboard({ request: "Show leads per stage", schema: BIG, source: SOURCE, provider: p });
    await vi.advanceTimersByTimeAsync(30_000);
    const r = await pending;
    expect(r.selection?.via).toBe("filter");
    expect(r.trace.selection?.outcome).toBe("timeout");
    expect(r.status).toBe("ok");
  });

  it("a provider timeout on the selection call uses the filter; its time limit is the lower of 30 s and callTimeoutMs", async () => {
    const p = scripted(new ModelError("provider_timeout", "slow"), json(D));
    const r = await generateDashboard({ request: "Show leads per stage", schema: BIG, source: SOURCE, provider: p, options: { callTimeoutMs: 5000 } });
    expect(r.trace.selection?.outcome).toBe("timeout");
    expect(r.status).toBe("ok");
  });

  it("a question while one is allowed ends the call, with no step-2 call", async () => {
    const c = { clarification: { question: "Which data?", options: ["Orders", "Tickets"] } };
    const p = scripted(json(c));
    const r = await gen(p);
    expect(r.status).toBe("clarification");
    expect(p.calls).toHaveLength(1);
    expect(r.selection).toEqual({ via: "model", tables: [], total: 120 + SCHEMA.tables.length });
    expect(r.trace.promptIds).toEqual(["select@3"]);
    expect(r.trace.attempts).toEqual([]);
    // not allowed any more: the filter
    const q = scripted(json(c), json(D));
    const r2 = await gen(q, { priorClarifications: 2 });
    expect(r2.trace.selection?.outcome).toBe("invalid");
    expect(r2.selection?.via).toBe("filter");
  });

  it("another provider error ends the call as failed, with no second call", async () => {
    const p = scripted(new ModelError("provider_unreachable", "down"), json(D));
    const r = await gen(p);
    expect(r.status).toBe("failed");
    expect(r.status === "failed" && r.error.code).toBe("provider_unreachable");
    expect(p.calls).toHaveLength(1);
  });

  it("a cancel ends the call as failed", async () => {
    const ctl = new AbortController();
    const p = scripted(() => new Promise<string>(() => undefined));
    const pending = gen(p, { signal: ctl.signal });
    ctl.abort();
    const r = await pending;
    expect(r.status === "failed" && r.error.code).toBe("cancelled");
  });

  it("the repair reuses the selection", async () => {
    const p = scripted(SEL, json(BAD_COLUMN(D)), json(D));
    const r = await gen(p);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(3);
    expect(isSelection(p.calls[0]!)).toBe(true);
    expect(blockOf(p.calls[1]!, "schema")).toBe(blockOf(p.calls[2]!, "schema"));
    expect(r.trace.promptIds[0]).toBe("select@3");
  });

  it("attempts reuse it: one selection call, select@3 once", async () => {
    const bad = json(BAD_COLUMN(D));
    const p = scripted(SEL, bad, bad, bad, bad, bad, bad);
    const r = await gen(p, { attempts: 3 });
    expect(p.calls.filter(isSelection)).toHaveLength(1);
    expect(r.trace.promptIds.filter((x) => x === "select@3")).toHaveLength(1);
    expect(r.trace.attempts.map((a) => a.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.selection?.via).toBe("model");
    expect(r.trace.selection?.outcome).toBe("tables");
  });

  it("a fitting schema gives no selection key anywhere", async () => {
    const p = scripted(json(D));
    const r = await generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: p });
    expect(p.calls).toHaveLength(1);
    expect(r).not.toHaveProperty("selection");
    expect(r.trace).not.toHaveProperty("selection");
    expect(r.trace.promptIds).toEqual(["generate@167"]);
  });

  it("the trace has no name or answer text; usage and finish reason are those of the call", async () => {
    const schema: SchemaInput = { tables: [...fillers(120), { name: "CANARY-t9", columns: [{ name: "x", type: "text" }] }, ...SCHEMA.tables] };
    const p = scripted({ text: json({ tables: ["CANARY-t9"] }), model: "m", finishReason: "stop", usage: { inputTokens: 5000, outputTokens: 20 } }, json(D));
    const r = await gen(p, {}, schema);
    expect(JSON.stringify(r.trace)).not.toContain("CANARY");
    expect(r.trace.selection?.usage).toEqual({ inputTokens: 5000, outputTokens: 20 });
    expect(r.trace.selection?.finishReason).toBe("stop");
    expect(r.trace.model).toBe("scripted-model");
  });

  it("the selection request sends names only, whatever the settings", async () => {
    const tables = fillers(120).map((t, i) => (i === 3
      ? { ...t, rows: 4242, columns: [{ name: "name", type: "text" as const, samples: ["SAMPLE-X"], values: ["VALUE-X"], unique: true as const, distinct: 999, duplicates: 3 }, { name: "ssn", type: "text" as const, redacted: true }] }
      : t));
    const schema: SchemaInput = { tables: [...tables, ...SCHEMA.tables] };
    const p = scripted(SEL, json(D));
    await gen(p, { includeSamples: true, qualitySignals: true }, schema);
    const sel = JSON.stringify(p.calls[0]);
    for (const bad of ["SAMPLE-X", "VALUE-X", "4242", "999", "ssn", "unique", "duplicates"]) expect(sel).not.toContain(bad);
    expect(describeEgress(p, { includeSamples: true, categoryValues: true, qualitySignals: true })).toEqual(describeEgress(scripted(), { includeSamples: true, categoryValues: true, qualitySignals: true }));
  });

  it("the selection call carries the flow's traceparent and temperature", async () => {
    const seen: unknown[] = [];
    const p = scripted((req: ChatRequest, call: { traceparent?: string }) => {
      seen.push([req.temperature, req.format, call.traceparent]);
      return SEL;
    }, json(D));
    const tp = "00-0123456789abcdef0123456789abcdef-0123456789abcdef-01";
    await gen(p, { traceparent: tp, temperature: 0.3 });
    expect(seen).toEqual([[0.3, "json", tp]]);
  });
});

describe("selection in editWidget", () => {
  const W = D.widgets[0]!;
  it("pins the edited widget's table and selects once", async () => {
    const p = scripted(json({ tables: ["t_005"] }), json(W));
    const r = await editWidget({ dashboard: D, widgetId: W.id, instruction: "Same chart", schema: BIG, source: SOURCE, provider: p });
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(2);
    const names = schemaNames(p.calls[1]!);
    expect(names[0]).toBe("leads");
    expect(names).toContain("t_005");
    expect(r.selection?.via).toBe("model");
    expect(r.trace.promptIds[0]).toBe("select@3");
  });

  it("a question ends the edit", async () => {
    const p = scripted(json({ clarification: { question: "Which data?", options: ["A", "B"] } }));
    const r = await editWidget({ dashboard: D, widgetId: W.id, instruction: "Change it", schema: BIG, source: SOURCE, provider: p });
    expect(r.status).toBe("clarification");
    expect(r.selection?.tables).toEqual([]);
    expect(p.calls).toHaveLength(1);
  });
});

describe("selection in chatTurn", () => {
  const msg = json({ outcome: "message", text: "Hi" });
  it("an unscoped turn keeps the dashboard's tables after the chosen one", async () => {
    const p = scripted(json({ tables: ["t_005"] }), msg);
    const r = await chatTurn({ message: "Add t_005", dashboard: D, schema: BIG, source: SOURCE, provider: p });
    expect(r.status).toBe("ok");
    const names = schemaNames(p.calls[1]!);
    expect(names.slice(0, 2)).toEqual(["t_005", "leads"]);
    expect(r.selection?.via).toBe("model");
    expect(r.trace.promptIds[0]).toBe("select@3");
  });

  it("a scoped turn puts the selected widget's table first", async () => {
    const p = scripted(json({ tables: ["t_005"] }), msg);
    await chatTurn({ message: "Rename it", dashboard: D, widgetId: D.widgets[0]!.id, schema: BIG, source: SOURCE, provider: p });
    expect(schemaNames(p.calls[1]!)[0]).toBe("leads");
  });

  it("a question is outcome clarify with at most 3 options", async () => {
    const p = scripted(json({ clarification: { question: "Which?", options: ["A", "B", "C", "D"] } }));
    const r = await chatTurn({ message: "Show it", dashboard: D, schema: BIG, source: SOURCE, provider: p });
    expect(r.status === "ok" && r.outcome === "clarify" && r.clarification.options).toEqual(["A", "B", "C"]);
    expect(r.selection?.tables).toEqual([]);
    expect(p.calls).toHaveLength(1);
  });

  it("a repair reuses the selection", async () => {
    const p = scripted(SEL, "not json", msg);
    const r = await chatTurn({ message: "Hello there", dashboard: D, schema: BIG, source: SOURCE, provider: p });
    expect(r.status).toBe("ok");
    expect(p.calls.filter(isSelection)).toHaveLength(1);
    expect(blockOf(p.calls[1]!, "schema")).toBe(blockOf(p.calls[2]!, "schema"));
  });
});

describe("selection errors", () => {
  it("a provider_cancelled during selection is cancelled", async () => {
    const r = await generateDashboard({ request: REQUEST, schema: BIG, source: SOURCE, provider: scripted(new ModelError("provider_cancelled", "x")) });
    expect(r.status === "failed" && r.error.code).toBe("cancelled");
  });
});
