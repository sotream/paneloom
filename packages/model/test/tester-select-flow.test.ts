// Black-box tests for table-selection: the flows (generate, edit, chat), traces, egress. From the specs only.
// Assumptions: a selection request is recognised by maxOutputTokens 256 (spec); the answer to step 2 may be a question
// (a clarification), which every flow accepts, so no dashboard has to match the step-2 schema; the schema document of
// a prompt is the <schema> block (as in buildPrompt's tests).
import { describe, expect, it } from "vitest";
import { ModelError, buildPrompt, buildSelectionPrompt, chatTurn, describeEgress, editWidget, generateDashboard, type SchemaInput } from "../src/index.js";
import { BAD_COLUMN, REQUEST, SCHEMA, SOURCE, clone, json } from "./helpers.js";
import { D, ask, loose, type Loose, bigSchema, blockOf, isSelection, pick, schemaDoc, scripted, tablesOf, tbl, withHang } from "./tester-select-helpers.js";

const gen = (provider: unknown, schema: SchemaInput, extra: Record<string, unknown> = {}, options: Record<string, unknown> = {}) =>
  loose(generateDashboard({ request: REQUEST, schema, source: SOURCE, provider, options, ...extra } as never));
const sc = (p: { calls: { messages: { content: string }[] }[] }, n: number) => p.calls[n]!.messages;

describe("selection runs only when the full schema does not fit", () => {
  it("a fitting schema: the calls of buildPrompt, no selection key anywhere", async () => {
    const p = scripted(json(D));
    const r = await gen(p, SCHEMA);
    expect(p.calls).toHaveLength(1);
    const full = buildPrompt({ kind: "generate", request: REQUEST, schema: SCHEMA, source: SOURCE });
    expect(p.calls[0]!.messages).toEqual(full.messages);
    expect(r).not.toHaveProperty("selection");
    expect(r.trace).not.toHaveProperty("selection");
    expect(r.trace.promptIds).toEqual([full.id]);
    expect(r.trace.promptIds).not.toContain("select@3");
  });
  it("one table under and one table over the fit: selection starts only at the first omitted table", async () => {
    const mk = (n: number): SchemaInput => ({ tables: Array.from({ length: n }, (_, i) => ({ ...tbl(`tab_${i}`, Array.from({ length: 12 }, (_, c) => `column_${c}`)) })) }) as SchemaInput;
    let n = 1;
    while (n < 400 && buildPrompt({ kind: "generate", request: REQUEST, schema: mk(n), source: SOURCE }).stats.tablesOmitted === 0) n++;
    expect(n).toBeLessThan(400);
    const under = scripted(json(D), json(D));
    const ru = await gen(under, mk(n - 1));
    expect(under.calls.some(isSelection)).toBe(false);
    expect(ru).not.toHaveProperty("selection");
    const over = scripted(pick("tab_0"), ask);
    const ro = await gen(over, mk(n));
    expect(over.calls).toHaveLength(2);
    expect(isSelection(over.calls[0]!)).toBe(true);
    expect(ro).toHaveProperty("selection");
  });
  it("only a column cut does not select", async () => {
    const p = scripted(json(D), json(D));
    const r = await gen(p, { tables: [tbl("leads", Array.from({ length: 80 }, (_, i) => `c${i}`))] });
    expect(p.calls.some(isSelection)).toBe(false);
    expect(r).not.toHaveProperty("selection");
  });
  it("a schema that does not fit: two calls, the first the selection prompt", async () => {
    const schema = bigSchema(120);
    const p = scripted(pick("leads"), json(D));
    const r = await gen(p, schema);
    expect(p.calls).toHaveLength(2);
    expect(p.calls[0]!.maxOutputTokens).toBe(256);
    expect(p.calls[0]!.messages).toEqual(buildSelectionPrompt({ request: REQUEST, schema, source: SOURCE } as never).messages);
    expect(tablesOf(sc(p, 1))).toContain("leads");
    expect(r.trace.promptIds[0]).toBe("select@3");
    expect(r.status).toBe("ok");
    expect(r).toMatchObject({ selection: { via: "model", total: schema.tables.length } });
    expect(r.selection!.tables[0]).toBe("leads");
    expect(r.trace.attempts).toHaveLength(1);
    expect(r.trace.attempts[0]!.n).toBe(1);
  });
});

describe("the validated selection", () => {
  const schema = bigSchema(120, { extra: [tbl("orders", ["id"]), tbl("customers", ["id"])] });
  const tablesOfResult = (r: Loose) => r.selection!.tables;
  it("unknown, differently cased and repeated names are dropped, order kept", async () => {
    const r = await gen(scripted(pick("orders", "Orders", "nope", "orders", "customers"), ask), schema);
    expect(tablesOfResult(r)).toEqual(["orders", "customers"]);
    expect(r.trace.selection).toMatchObject({ outcome: "tables", chosen: 2 });
  });
  it("at most 8 are kept", async () => {
    const names = Array.from({ length: 11 }, (_, i) => `t_${String(i).padStart(3, "0")}`);
    const r = await gen(scripted(pick(...names), ask), schema);
    expect(tablesOfResult(r)).toEqual(names.slice(0, 8));
    expect(r.trace.selection!.chosen).toBe(8);
  });
  it("a fenced answer is read with the JSON extraction", async () => {
    const r = await gen(scripted("```json\n" + pick("orders") + "\n```", ask), schema);
    expect(tablesOfResult(r)[0]).toBe("orders");
    expect(r).toMatchObject({ selection: { via: "model" } });
  });
  it.each([
    ["not json", "not json", "invalid"],
    ["wrong shape", '{"tables":"orders"}', "invalid"],
    ["no known name", '{"tables":["nope"]}', "empty"],
    ["empty list", '{"tables":[]}', "empty"],
  ])("%s uses the filter", async (_n, answer, outcome) => {
    const s = bigSchema(120, { extra: [tbl("wh_shipments", ["id", "carrier_id"]), tbl("wh_carriers", ["id", "carrier_code"])] });
    const p = scripted(answer, ask);
    const r = await gen(p, s, { request: "Shipments by carrier" });
    expect(p.calls).toHaveLength(2); // no repair of a selection answer
    expect(r).toMatchObject({ selection: { via: "filter", total: s.tables.length } });
    expect(tablesOfResult(r).slice(0, 2)).toEqual(["wh_shipments", "wh_carriers"]);
    expect(r.trace.selection).toMatchObject({ via: "filter", outcome });
    expect(tablesOf(sc(p, 1)).slice(0, 2)).toEqual(["wh_shipments", "wh_carriers"]);
  });
  it("a pending selection call falls back to the filter after the call limit", async () => {
    const s = bigSchema(120, { extra: [tbl("wh_shipments", ["id"])] });
    const p = withHang("hang", ask);
    const t0 = Date.now();
    const r = await gen(p, s, { request: "Shipments" }, { callTimeoutMs: 300, totalTimeoutMs: 20000 });
    expect(Date.now() - t0).toBeLessThan(10000);
    expect(p.calls).toHaveLength(2);
    expect(r).toMatchObject({ selection: { via: "filter" } });
    expect(r.trace.selection).toMatchObject({ outcome: "timeout", via: "filter" });
  });
  it("provider_timeout from the selection call falls back to the filter", async () => {
    const p = scripted(new ModelError("provider_timeout", "slow"), ask);
    const r = await gen(p, bigSchema(120, { extra: [tbl("wh_shipments", ["id"])] }), { request: "Shipments" });
    expect(p.calls).toHaveLength(2);
    expect(r).toMatchObject({ selection: { via: "filter" } });
    expect(r.trace.selection!.outcome).toBe("timeout");
  });
  it("nothing scores and nothing is pinned: step 2 gets the full schema in its own order (via order)", async () => {
    const s = bigSchema(60, { cols: 3 });
    const p = scripted("not json", ask);
    const r = await gen(p, s, { request: "Zzzqq xyzzy" });
    expect(r).toMatchObject({ selection: { via: "order", total: s.tables.length } });
    const full = buildPrompt({ kind: "generate", request: "Zzzqq xyzzy", schema: s, source: SOURCE });
    expect(tablesOf(sc(p, 1))).toEqual(tablesOf(full.messages));
  });
  it("a question from the selection step ends the call", async () => {
    const p = scripted(ask, json(D));
    const r = await gen(p, schema);
    expect(r.status).toBe("clarification");
    expect(r).toMatchObject({ clarification: { question: "Which data?", options: ["Orders", "Tickets"] }, selection: { via: "model", tables: [], total: schema.tables.length } });
    expect(p.calls).toHaveLength(1);
    expect(r.trace.selection!.outcome).toBe("clarification");
  });
  it("a question while none is allowed uses the filter", async () => {
    const s = bigSchema(120, { extra: [tbl("wh_shipments", ["id"])] });
    const p = scripted(ask, json(D));
    const r = await gen(p, s, { request: "Shipments" }, { priorClarifications: 2 });
    expect(p.calls).toHaveLength(2);
    expect(r).toMatchObject({ selection: { via: "filter" } });
    expect(r.trace.selection!.chosen).toBe(0);
  });
  it("provider down ends the call; no second call", async () => {
    const p = scripted(new ModelError("provider_unreachable", "down"), json(D));
    const r = await gen(p, schema);
    expect(r).toMatchObject({ status: "failed", error: { code: "provider_unreachable" } });
    expect(p.calls).toHaveLength(1);
  });
  it("a cancel ends the call with no step-2 call", async () => {
    const ac = new AbortController();
    ac.abort();
    const p = scripted(pick("leads"), json(D));
    const r = await gen(p, schema, {}, { signal: ac.signal });
    expect(r).toMatchObject({ status: "failed", error: { code: "cancelled" } });
    expect(p.calls.length).toBeLessThanOrEqual(1);
  });
  it("the total time limit ends the call as today", async () => {
    const r = await gen(withHang("hang"), schema, {}, { totalTimeoutMs: 300 });
    expect(r).toMatchObject({ status: "failed", error: { code: "provider_timeout" } });
  });
});

describe("the schema of step 2", () => {
  const rel = (from: string, to: string) => ({ name: `${from}_${to}_fk`, from, to });
  const shop = bigSchema(120, {
    extra: ["orders", "products", "order_items", "customers", "addresses"].map((n) => tbl(n, ["id", "x"])),
    relations: [rel("order_items", "orders"), rel("order_items", "products"), rel("orders", "customers"), rel("orders", "addresses"), rel("t_001", "t_002")],
  });
  it("chosen, bridges, then neighbours in schema order; cap 12; relations stay within the set", async () => {
    const p = scripted(pick("orders", "products"), ask);
    await gen(p, shop);
    // neighbours of the chosen+bridge set, in schema order: customers and addresses (both one away from orders)
    expect(tablesOf(sc(p, 1))).toEqual(["orders", "products", "order_items", "customers", "addresses"]);
  });
  it("relations to tables that are not in step 2 are not listed", async () => {
    const s = bigSchema(120, { extra: ["orders", "customers", "addresses", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11", "a12"].map((n) => tbl(n, ["id"])), relations: [rel("orders", "customers"), rel("orders", "addresses"), ...["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11", "a12"].map((n) => rel("orders", n))] });
    const p = scripted(pick("orders"), ask);
    await gen(p, s);
    const doc = schemaDoc(sc(p, 1));
    expect(doc.tables.length).toBeLessThanOrEqual(12);
    const names = new Set(doc.tables.map((x) => x.name));
    for (const r of doc.relations ?? []) { expect(names.has(r.from)).toBe(true); expect(names.has(r.to)).toBe(true); }
    expect(doc.relations!.length).toBeGreaterThan(0);
  });
  it("the cap is 12 tables", async () => {
    const many = Array.from({ length: 20 }, (_, i) => `n${String(i).padStart(2, "0")}`);
    const s = bigSchema(60, { extra: [tbl("hub", ["id"]), ...many.map((n) => tbl(n, ["id"]))], relations: many.map((n) => rel("hub", n)) });
    const p = scripted(pick("hub"), ask);
    const r = await gen(p, s);
    expect(tablesOf(sc(p, 1))).toHaveLength(12);
    expect(tablesOf(sc(p, 1)).slice(0, 3)).toEqual(["hub", "n00", "n01"]);
    expect(r.selection!.tables).toHaveLength(12);
  });
  it("a view adds no neighbours and is kept", async () => {
    const s = bigSchema(60, { extra: [tbl("rpt_account_revenue", ["account_id", "segment", "revenue"], "view"), tbl("a", ["id"]), tbl("b", ["id"])], relations: [rel("a", "b")] });
    const p = scripted(pick("rpt_account_revenue"), ask);
    await gen(p, s);
    expect(schemaDoc(sc(p, 1)).tables).toMatchObject([{ name: "rpt_account_revenue", kind: "view" }]);
  });
  it("the request-named wide column comes before the 60-column cut", async () => {
    const cols = Array.from({ length: 150 }, (_, i) => (i === 110 ? "overtime_hours" : i === 120 ? "department" : `col_${String(i).padStart(3, "0")}`));
    const s = bigSchema(60, { extra: [tbl("hr_employee_snapshot", cols)] });
    const p = scripted(pick("hr_employee_snapshot"), ask);
    await gen(p, s, { request: "Average overtime hours by department" });
    const t = schemaDoc(sc(p, 1)).tables.find((x) => x.name === "hr_employee_snapshot")!;
    expect(t.columns.length).toBeLessThanOrEqual(60);
    const names = t.columns.map((c) => c.name);
    expect(names).toContain("overtime_hours");
    expect(names).toContain("department");
    expect(names.slice(0, 2)).toEqual(["overtime_hours", "department"]);
  });
  it("without selection the column order is untouched", async () => {
    const s: SchemaInput = { tables: [tbl("hr", ["a_col", "overtime_hours"])] };
    const p = scripted(json(D));
    await gen(p, s, { request: "Average overtime hours" });
    expect(schemaDoc(sc(p, 0)).tables[0]!.columns.map((c) => c.name)).toEqual(["a_col", "overtime_hours"]);
  });
});

describe("one selection per call", () => {
  const schema = bigSchema(120);
  it("repair reuses the selection and its schema", async () => {
    const p = scripted(pick("leads"), json(BAD_COLUMN(D)), json(D));
    const r = await gen(p, schema);
    expect(p.calls).toHaveLength(3);
    expect(isSelection(p.calls[0]!)).toBe(true);
    expect(blockOf(sc(p, 1)[1]!.content, "schema")).toBe(blockOf(sc(p, 2).find((m) => m.content.includes("<schema>\n"))!.content, "schema"));
    expect(r.trace.promptIds.filter((x) => x === "select@3")).toHaveLength(1);
  });
  it("attempts 3 with every answer invalid: exactly one selection call", async () => {
    const bad = json(BAD_COLUMN(D));
    const p = scripted(pick("leads"), bad, bad, bad, bad, bad, bad, bad);
    const r = await gen(p, schema, {}, { attempts: 3 });
    expect(p.calls.filter((c) => isSelection(c))).toHaveLength(1);
    expect(r.trace.promptIds.filter((x) => x === "select@3")).toHaveLength(1);
    expect(r.trace.promptIds[0]).toBe("select@3");
    expect(r.trace.attempts.map((a) => a.n)).toEqual(r.trace.attempts.map((_, i) => i + 1));
    expect(r.trace.attempts.length).toBeGreaterThan(1);
  });
  it("attempts 1 also selects", async () => {
    const p = scripted(pick("leads"), json(D));
    await gen(p, schema, {}, { attempts: 1 });
    expect(p.calls).toHaveLength(2);
  });
});

describe("the trace", () => {
  it("a trace with selection: ids, fields, usage, no names", async () => {
    const schema = bigSchema(120, { extra: [tbl("CANARY-t9", ["id"])] });
    const p = withHang({ tables: ["CANARY-t9"] }, D);
    const r = await gen(p, schema);
    expect(r.trace.promptIds[0]).toBe("select@3");
    expect(r.trace.promptIds).toHaveLength(2);
    expect(r.trace.attempts).toHaveLength(1);
    expect(r.trace.selection).toMatchObject({ promptId: "select@3", via: "model", outcome: "tables", chosen: 1, total: schema.tables.length });
    const s = r.trace.selection as unknown as Record<string, unknown>;
    expect(Object.keys(s).every((k) => ["promptId", "via", "outcome", "durationMs", "promptChars", "catalogTables", "catalogOmitted", "chosen", "sent", "total", "errorCode", "finishReason", "usage"].includes(k))).toBe(true);
    for (const k of ["durationMs", "promptChars", "catalogTables", "catalogOmitted", "sent"]) expect(typeof s[k], k).toBe("number");
    expect(s["promptChars"]).toBe(buildSelectionPrompt({ request: REQUEST, schema, source: SOURCE } as never).stats.chars);
    expect(JSON.stringify(r.trace)).not.toContain("CANARY-t9");
  });
  it("selection usage is recorded and the selection is not an attempt", async () => {
    const usage = { inputTokens: 5000, outputTokens: 20 };
    const p = scripted({ text: pick("leads"), model: "scripted-model", finishReason: "stop", usage }, { text: json(D), model: "scripted-model", finishReason: "stop", usage: { inputTokens: 4000, outputTokens: 800 } });
    const r = await gen(p, bigSchema(120));
    expect(r.trace.selection!.usage).toEqual(usage);
    expect(r.trace.selection!.finishReason).toBe("stop");
    expect(r.trace.attempts[0]!.usage).toEqual({ inputTokens: 4000, outputTokens: 800 });
  });
  it("a truncated selection prompt does not set promptTruncated", async () => {
    const s = bigSchema(200, { cols: 150 });
    expect(buildSelectionPrompt({ request: REQUEST, schema: s, source: SOURCE } as never).stats.truncated).toBe(true);
    const r = await gen(scripted(pick("leads"), json(D)), s);
    expect(r.trace.promptTruncated).toBe(false);
  });
  it("a deterministic clock gives equal traces", async () => {
    let n = 0;
    const now = () => (n++ === 0 ? 0 : 5);
    const a = await gen(scripted(pick("leads"), json(D)), bigSchema(120), {}, { now });
    n = 0;
    const b = await gen(scripted(pick("leads"), json(D)), bigSchema(120), {}, { now });
    expect(a.trace).toEqual(b.trace);
  });
});

describe("egress: the selection call sends names only", () => {
  it("no sample, value, count, data check or hidden column in the selection request", async () => {
    const cols = [
      { name: "id", type: "number", unique: true, samples: ["CANARY-SAMPLE"], distinct: 424242 },
      { name: "status", type: "text", values: ["CANARY-VALUE"], duplicates: 31337, hasNegative: true },
      { name: "ssn", type: "text", redacted: true, samples: ["CANARY-HIDDEN"], values: ["CANARY-HIDDEN2"] },
    ];
    const base = bigSchema(120);
    const schema = { ...base, tables: [...base.tables, { name: "people", kind: "table", rows: 987654321, columns: cols }], relations: [{ name: "CANARY_fk", from: "people", to: "people" }] } as unknown as SchemaInput;
    const p = scripted(pick("people"), ask);
    await gen(p, schema, {}, { includeSamples: true, categoryValues: true, qualitySignals: true });
    const selection = p.calls.find((c) => isSelection(c))!;
    const text = selection.messages.map((m) => m.content).join("\n");
    for (const c of ["CANARY", "987654321", "424242", "31337", "ssn", '"unique"', '"duplicates"', '"hasNegative"', '"distinct"', '"rows"', '"samples"', '"values"']) expect(text, c).not.toContain(c);
    // step 2 may carry samples (the setting allows) but never the hidden column
    expect(p.calls[1]!.messages.map((m) => m.content).join("")).not.toContain("CANARY-HIDDEN");
    const prov = scripted();
    const o = { includeSamples: true, categoryValues: true, qualitySignals: true };
    expect(describeEgress(prov, o)).toEqual({ provider: "scripted", location: "local", target: "scripted", categories: { schema: true, request: true, samples: true, categoryValues: true, qualitySignals: true } });
  });
});

// ---- edit and chat ----
const widgetOn = (id: string, table: string, joins: string[] = [], y = 0) => ({
  ...clone(D.widgets[0]!), id, layout: { col: 0, row: y, w: 3, h: 2 },
  query: { ...clone(D.widgets[0]!.query), table, ...(joins.length && { joins: joins.map((t) => ({ table: t })) }) },
});
const dash = (...widgets: unknown[]) => ({ ...clone(D), widgets }) as typeof D;
const erp = bigSchema(45, { cols: 12, extra: ["ar_invoices", "customers", "work_orders", "other_a"].map((n) => tbl(n, ["id", "x"])), relations: [{ name: "ar_customer_fk", from: "ar_invoices", to: "customers" }] });

describe("edit and chat pin the tables of the dashboard", () => {
  it("edit: the widget's base and joined tables come first, then the chosen", async () => {
    const d = dash(widgetOn("w1", "ar_invoices", ["customers"]));
    const p = scripted(pick("work_orders"), ask);
    const r = await loose(editWidget({ dashboard: d, widgetId: "w1", instruction: "Count work orders", schema: erp, source: SOURCE, provider: p } as never));
    expect(tablesOf(sc(p, 1)).slice(0, 3)).toEqual(["ar_invoices", "customers", "work_orders"]);
    expect(r).toMatchObject({ selection: { via: "model", total: erp.tables.length } });
    expect(r.status).toBe("clarification");
    expect(r.trace.flow).toBe("edit");
    expect(r.trace.promptIds[0]).toBe("select@3");
  });
  it("edit: a fitting schema has no selection", async () => {
    const p = scripted(json({ ...clone(D.widgets[0]!) }));
    const r = await loose(editWidget({ dashboard: D, widgetId: D.widgets[0]!.id, instruction: "Change it", schema: SCHEMA, source: SOURCE, provider: p } as never));
    expect(r).not.toHaveProperty("selection");
    expect(p.calls).toHaveLength(1);
  });
  it("unscoped chat: the chosen tables come first, then the dashboard's", async () => {
    const d = dash(widgetOn("w1", "ar_invoices", ["customers"]));
    const p = scripted(pick("work_orders"), json({ clarification: { question: "Which?", options: ["a", "b"] } }));
    const r = await loose(chatTurn({ message: "Add open work orders per week", dashboard: d, schema: erp, source: SOURCE, provider: p } as never));
    expect(tablesOf(sc(p, 1)).slice(0, 3)).toEqual(["work_orders", "ar_invoices", "customers"]);
    expect(r).toMatchObject({ selection: { via: "model", total: erp.tables.length } });
    expect(r.trace.flow).toBe("chat");
  });
  it("scoped chat: the selected widget's table is first", async () => {
    const d = dash(widgetOn("w1", "ar_invoices", ["customers"]));
    const p = scripted(pick("work_orders"), json({ clarification: { question: "Which?", options: ["a", "b"] } }));
    await loose(chatTurn({ message: "Change it", dashboard: d, widgetId: "w1", schema: erp, source: SOURCE, provider: p } as never));
    expect(tablesOf(sc(p, 1))[0]).toBe("ar_invoices");
    expect(tablesOf(sc(p, 1))).toContain("work_orders");
  });
  it("scoped chat: the selected widget before the other widgets", async () => {
    const d = dash(widgetOn("w0", "other_a", [], 0), widgetOn("w1", "ar_invoices", [], 2));
    const p = scripted(pick("work_orders"), json({ clarification: { question: "Which?", options: ["a", "b"] } }));
    await loose(chatTurn({ message: "Change it", dashboard: d, widgetId: "w1", schema: erp, source: SOURCE, provider: p } as never));
    const names = tablesOf(sc(p, 1));
    expect(names[0]).toBe("ar_invoices");
    expect(names.indexOf("other_a")).toBeGreaterThan(names.indexOf("ar_invoices"));
  });
  it("chat: a question from the selection step is outcome clarify, no step-2 call", async () => {
    const p = scripted(json({ clarification: { question: "Which data?", options: ["A", "B", "C", "D"] } }), json(D));
    const r = await loose(chatTurn({ message: "Add something", dashboard: dash(widgetOn("w1", "ar_invoices")), schema: erp, source: SOURCE, provider: p } as never));
    expect(p.calls).toHaveLength(1);
    expect(r).toMatchObject({ status: "ok", outcome: "clarify", selection: { via: "model", tables: [], total: erp.tables.length } });
    expect((r["clarification"] as { options: string[] }).options.length).toBeLessThanOrEqual(3);
  });
  it("chat: a fitting schema has no selection key", async () => {
    const p = scripted(json({ outcome: "message", text: "Hi" }));
    const r = await loose(chatTurn({ message: "Hello", dashboard: D, schema: SCHEMA, source: SOURCE, provider: p } as never));
    expect(r).not.toHaveProperty("selection");
    expect(r.trace).not.toHaveProperty("selection");
  });
  it("chat: provider error in the selection call ends the turn as failed", async () => {
    const p = scripted(new ModelError("provider_unreachable", "down"));
    const r = await loose(chatTurn({ message: "Add something", dashboard: dash(widgetOn("w1", "ar_invoices")), schema: erp, source: SOURCE, provider: p } as never));
    expect(r).toMatchObject({ status: "failed", error: { code: "provider_unreachable" } });
    expect(p.calls).toHaveLength(1);
  });
  it("edit and chat make one selection even with a repair", async () => {
    const d = dash(widgetOn("w1", "ar_invoices"));
    const p = scripted(pick("work_orders"), "nonsense", ask);
    await loose(editWidget({ dashboard: d, widgetId: "w1", instruction: "Change it", schema: erp, source: SOURCE, provider: p } as never));
    expect(p.calls.filter((c) => isSelection(c))).toHaveLength(1);
    const q = scripted(pick("work_orders"), "nonsense", json({ outcome: "message", text: "ok" }));
    await loose(chatTurn({ message: "Add", dashboard: d, schema: erp, source: SOURCE, provider: q } as never));
    expect(q.calls.filter((c) => isSelection(c))).toHaveLength(1);
  });
});
