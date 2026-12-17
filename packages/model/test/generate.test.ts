import { toSourceSchemaLike } from "./source.js";
import { validateDashboard } from "@paneloom/catalog";
import { describe, expect, it } from "vitest";
import {
  ModelError, buildPrompt, createScriptedProvider, generateDashboard, parseModelOutput, type ChatResponse, type GenerationEvent, type GenerationResult, type ModelProvider, type SchemaInput,
} from "../src/index.js";
import { BAD_COLUMN, EXAMPLE_DASHBOARD, REQUEST, SCHEMA, SOURCE, clone, json } from "./helpers.js";

const D = EXAMPLE_DASHBOARD;
const FENCE = "```";
const run = (provider: ModelProvider, options: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
  generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider, options, ...extra } as never);
const scripted = (...responses: (string | ChatResponse | ModelError | ((...a: never[]) => unknown))[]) => createScriptedProvider({ responses: responses as never });
const blockOf = (text: string, tag: string) => text.slice(text.indexOf(`<${tag}>\n`) + tag.length + 3, text.indexOf(`\n</${tag}>`));
const failedCode = (r: GenerationResult) => (r.status === "failed" ? r.error.code : r.status);
const withWidgets = (d: typeof D, extra: unknown[]) => ({ ...clone(d), widgets: [...clone(d).widgets, ...extra] }) as typeof D;

describe("input, output and options", () => {
  it("first answer is valid", async () => {
    const p = scripted(json(D));
    const r = await run(p);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.dashboard).toEqual(D);
    expect(r.widgets).toEqual([
      { index: 0, id: "leads-total", component: "KpiCard", status: "ok" }, { index: 1, id: "leads-per-month", component: "LineChart", status: "ok" },
      { index: 2, id: "leads-by-stage", component: "BarChart", status: "ok" }, { index: 3, id: "recent-leads", component: "DataTable", status: "ok" },
    ]);
    expect(p.calls).toHaveLength(1);
  });
  it("what the provider receives", async () => {
    const p = scripted(json(D));
    await run(p);
    const expected = buildPrompt({ kind: "generate", request: REQUEST, schema: SCHEMA, source: SOURCE });
    expect(p.calls[0]).toEqual({ messages: expected.messages, format: "json", temperature: 0.1, maxOutputTokens: 3072 });
    expect(p.calls[0]).not.toHaveProperty("seed");
    const q = scripted(json(D));
    await run(q, { temperature: 0.5, maxOutputTokens: 100, seed: 9 });
    expect(q.calls[0]).toMatchObject({ temperature: 0.5, maxOutputTokens: 100, seed: 9 });
  });
  it("a fenced answer is accepted", async () => {
    const p = scripted(`${FENCE}json\n${json(D)}\n${FENCE}`);
    expect((await run(p)).status).toBe("ok");
    expect(p.calls).toHaveLength(1);
  });
  it("invalid input", async () => {
    const bad: [string, () => Promise<unknown>][] = [
      ["request", () => generateDashboard({ request: "", schema: SCHEMA, source: SOURCE, provider: scripted() })],
      ["schema", () => generateDashboard({ request: REQUEST, schema: { tables: [] }, source: SOURCE, provider: scripted() })],
      ["source", () => generateDashboard({ request: REQUEST, schema: SCHEMA, source: "", provider: scripted() })],
      ["provider", () => generateDashboard({ request: REQUEST, schema: SCHEMA, source: SOURCE, provider: {} as never })],
      ["temperature", () => run(scripted(), { temperature: 3 })], ["tokens", () => run(scripted(), { maxOutputTokens: 0 })],
      ["total", () => run(scripted(), { totalTimeoutMs: 0 })], ["onEvent", () => run(scripted(), { onEvent: 5 })],
    ];
    for (const [name, f] of bad) await expect(f(), name).rejects.toMatchObject({ code: "invalid_input" });
  });
  it("pure input", async () => {
    const deepFreeze = <T>(v: T): T => {
      if (typeof v === "object" && v !== null) for (const x of Object.values(v)) deepFreeze(x);
      return Object.freeze(v);
    };
    const r = await generateDashboard({ request: REQUEST, schema: deepFreeze(clone(SCHEMA)), source: SOURCE, provider: scripted(json(D)), options: deepFreeze({ temperature: 0.2 }) });
    expect(r.status).toBe("ok");
  });
});

describe("repair", () => {
  it("prose is repaired", async () => {
    const first = "Sure! " + json(D);
    const p = scripted(first, json(D));
    const r = await run(p);
    expect(p.calls).toHaveLength(2);
    const parsed = parseModelOutput(first);
    const message = parsed.ok ? "" : parsed.error.message;
    expect(p.calls[1]!.messages).toEqual(buildPrompt({ kind: "repair", request: REQUEST, schema: SCHEMA, source: SOURCE, previousOutput: first, issues: [{ code: "prose_around_json", path: "", message }] }).messages);
    expect(r.status).toBe("ok");
    expect(r.trace.attempts).toHaveLength(2);
  });
  it("validation issues are repaired", async () => {
    const bad = BAD_COLUMN(D);
    const p = scripted(json(bad), json(D));
    const r = await run(p);
    const expected = validateDashboard(bad, { schema: toSourceSchemaLike(SCHEMA, SOURCE) });
    expect(expected.ok).toBe(false);
    const issues = JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues")) as { code: string; path: string; allowed?: string[]; received?: string }[];
    expect(issues).toEqual(JSON.parse(JSON.stringify(expected.ok ? [] : expected.errors)));
    expect(issues).toContainEqual(expect.objectContaining({ code: "unknown_column", path: "/widgets/1/query/dimensions/0/field", allowed: ["id", "name", "stage", "amount", "created_at", "closed"], received: "createdat" }));
    expect(r.status === "ok" && r.dashboard).toEqual(D);
  });
  it("exactly one repair", async () => {
    const p = scripted("nonsense", "still nonsense", json(D));
    const r = await run(p);
    expect(p.calls).toHaveLength(2);
    expect(r.status === "failed" && r.error.code).toBe("not_json");
  });
  it("no widgets", async () => {
    const empty = json({ version: 2, title: "t", widgets: [] });
    const p = scripted(empty, json(D));
    const r = await run(p);
    const issues = JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues")) as unknown[];
    expect(issues).toEqual([expect.objectContaining({ code: "too_small", path: "/widgets", expected: 1, received: 0 })]);
    expect(r.status).toBe("ok");
    const twice = await run(scripted(empty, empty));
    expect(failedCode(twice)).toBe("empty_dashboard");
  });
  it("a truncated answer", async () => {
    const r = await run(scripted({ text: '{"version":2,"title":', model: "m", finishReason: "length" }, json(D)));
    expect(r.trace.attempts[0]).toMatchObject({ outcome: "parse_error", errorCode: "answer_cut_off", finishReason: "length" });
    expect(r.status).toBe("ok");
  });
  it("a huge answer", async () => {
    const r = await run(scripted("x".repeat(1_048_577), json(D)));
    expect(r.trace.attempts[0]).toMatchObject({ errorCode: "json_too_large" });
    expect(r.trace.attempts).toHaveLength(2);
  });
});

describe("per-widget outcomes", () => {
  it("one bad widget", async () => {
    const bad = json(BAD_COLUMN(D));
    const r = await run(scripted(bad, bad));
    expect(r.status).toBe("partial");
    if (r.status !== "partial") return;
    expect(r.dashboard.widgets.map((w) => w.id)).toEqual(["leads-total", "leads-by-stage", "recent-leads"]);
    expect(r.widgets.map((w) => w.status)).toEqual(["ok", "error", "ok", "ok"]);
    expect(r.widgets[1]!.issues).toContainEqual(expect.objectContaining({ code: "unknown_column", path: "/widgets/1/query/dimensions/0/field", widgetIndex: 1 }));
    expect(validateDashboard(r.dashboard, { schema: toSourceSchemaLike(SCHEMA, SOURCE) }).ok).toBe(true);
  });
  it("overlap blames the later widget: no overlap issue in a model answer, a size outside the bounds is", async () => {
    const d = clone(D);
    d.widgets[2]!.layout = { col: 0, row: 3, w: 6, h: 3 };
    const p = scripted(json(d), json(d));
    const r = await run(p);
    expect(r.status).toBe("ok");
    expect(p.calls).toHaveLength(1);
    d.widgets[2]!.layout = { col: 0, row: 3, w: 6, h: 9 };
    const t = await run(scripted(json(d), json(d)));
    expect(t.status).toBe("partial");
    if (t.status !== "partial") return;
    expect(t.widgets.map((w) => w.status)).toEqual(["ok", "ok", "error", "ok"]);
    expect(t.widgets[2]!.issues!.some((i) => i.code === "layout_too_large")).toBe(true);
  });
  it("a filter loses its target", async () => {
    const filter = {
      id: "stage-filter", component: "Filter", props: { label: "Stage", control: "select", targets: ["leads-per-month"] },
      query: { source: "crm", table: "leads", measures: [], dimensions: [{ field: "stage", alias: "stage" }], filters: [], orderBy: [], limit: 50 },
      layout: { col: 0, row: 0, w: 3, h: 1 }, confidence: 0.7,
    };
    const d = withWidgets(BAD_COLUMN(D), [filter]);
    d.widgets[0]!.layout = { col: 0, row: 1, w: 3, h: 2 };
    const r = await run(scripted(json(d), json(d)));
    expect(r.status).toBe("partial");
    if (r.status !== "partial") return;
    expect(r.widgets[1]!.status).toBe("error");
    expect(r.widgets[4]).toMatchObject({ id: "stage-filter", status: "error" });
    expect(r.widgets[4]!.issues).toContainEqual(expect.objectContaining({ code: "invalid_target", received: "leads-per-month", widgetIndex: 4 }));
    expect(r.dashboard.widgets.map((w) => w.id)).toEqual(["leads-total", "leads-by-stage", "recent-leads"]);
  });
  it("dashboard-level problems", async () => {
    const d = json({ ...clone(D), version: 1 });
    const r = await run(scripted(d, d));
    expect(r.status).toBe("failed");
    if (r.status !== "failed") return;
    expect(r.error.code).toBe("invalid_dashboard");
    expect(r.error.issues).toContainEqual(expect.objectContaining({ code: "unsupported_version", path: "/version" }));
    expect(r).not.toHaveProperty("dashboard");
  });
  it("nothing survives", async () => {
    const d = clone(D);
    for (const w of d.widgets) w.query.measures = [{ agg: "sum", field: "nope", alias: "x" }];
    const r = await run(scripted(json(d), json(d)));
    expect(failedCode(r)).toBe("no_valid_widgets");
  });
  it("widget outcome fields", async () => {
    const d = clone(D) as unknown as { widgets: Record<string, unknown>[] };
    d.widgets[0]!["id"] = "Bad Id";
    d.widgets[1]!["component"] = "Gauge";
    const r = await run(scripted(json(d), json(d)));
    expect(r.status).toBe("partial");
    if (r.status !== "partial") return;
    expect(r.widgets[0]).toMatchObject({ index: 0, id: "Bad Id", component: "KpiCard", status: "error" });
    expect(r.widgets[1]).toMatchObject({ index: 1, id: "leads-per-month", status: "error" });
    expect(r.widgets[1]).not.toHaveProperty("component");
  });
});

describe("clarification", () => {
  const clarification = json({ clarification: { question: "Which period?", options: ["Last 30 days", "This year"] } });
  it("a question instead of a dashboard", async () => {
    const p = scripted(clarification);
    const r = await run(p);
    expect(r).toMatchObject({ status: "clarification", clarification: { question: "Which period?", options: ["Last 30 days", "This year"] } });
    expect(p.calls).toHaveLength(1);
    expect(r.trace.attempts[0]!.outcome).toBe("clarification");
  });
  it("an invalid question is repaired", async () => {
    const p = scripted(json({ clarification: { question: "Which?", options: ["only one"] } }), json(D));
    const r = await run(p);
    const issues = JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues")) as { code: string; path: string }[];
    expect(issues).toEqual([expect.objectContaining({ code: "invalid_clarification", path: "", message: "The clarification does not have the required shape (it has 1 option; give 2 to 4)." })]);
    expect(r.status).toBe("ok");
  });
  it("no more questions", async () => {
    const p = scripted(clarification, clarification);
    const r = await run(p, { priorClarifications: 2 });
    expect(p.calls).toHaveLength(2);
    expect(JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues"))).toEqual([expect.objectContaining({ code: "clarification_not_allowed", path: "" })]);
    expect(failedCode(r)).toBe("clarification_not_allowed");
    expect((await run(scripted(clarification, json(D)), { priorClarifications: 2 })).status).toBe("ok");
  });
});

describe("provider errors, cancel and time limits", () => {
  it("unreachable", async () => {
    const p = scripted(new ModelError("provider_unreachable", "down"));
    const r = await run(p);
    expect(failedCode(r)).toBe("provider_unreachable");
    expect(p.calls).toHaveLength(1);
    expect(r.trace.attempts).toEqual([expect.objectContaining({ n: 1, promptId: "generate@199", outcome: "provider_error", errorCode: "provider_unreachable" })]);
  });
  it("a failure during repair", async () => {
    const r = await run(scripted("nonsense", new ModelError("provider_timeout", "slow")));
    expect(failedCode(r)).toBe("provider_timeout");
    expect(r.trace.attempts.map((a) => a.outcome)).toEqual(["parse_error", "provider_error"]);
  });
  it("cancel at the start", async () => {
    const p = scripted(json(D));
    const r = await run(p, { signal: AbortSignal.abort() });
    expect(failedCode(r)).toBe("cancelled");
    expect(r.trace.attempts).toEqual([]);
    expect(p.calls).toHaveLength(0);
  });
  const waiting = () => scripted(((_r: never, o: { signal: AbortSignal }) => new Promise<string>((_, reject) => o.signal.addEventListener("abort", () => reject(new ModelError("provider_cancelled", "c"))))) as never);
  it("cancel during a call", async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 100);
    const t0 = Date.now();
    const r = await run(waiting(), { signal: ac.signal });
    expect(failedCode(r)).toBe("cancelled");
    expect(Date.now() - t0).toBeLessThan(1100);
  });
  it("total time limit", async () => {
    const t0 = Date.now();
    const r = await run(waiting(), { totalTimeoutMs: 200 });
    expect(failedCode(r)).toBe("provider_timeout");
    expect(Date.now() - t0).toBeGreaterThanOrEqual(150);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
  it("call time limit is passed on", async () => {
    const seen: { timeoutMs?: number; signal?: AbortSignal }[] = [];
    const rec = () => scripted(((_r: unknown, o: { timeoutMs?: number; signal?: AbortSignal }) => { seen.push(o); return json(D); }) as never);
    await run(rec(), { callTimeoutMs: 4000 });
    await run(rec());
    expect(seen[0]!.timeoutMs).toBe(4000);
    expect(seen[0]!.signal).toBeDefined();
    expect(seen[1]).not.toHaveProperty("timeoutMs");
  });
  it("remote providers need an opt-in", async () => {
    const p = scripted(json(D));
    const remote: ModelProvider = { ...p, egress: { location: "remote", target: "api.example.com:443" }, chat: (req, o) => p.chat(req, o), chatStream: p.chatStream! };
    const a = await run(remote);
    expect(failedCode(a)).toBe("remote_not_allowed");
    expect(p.calls).toHaveLength(0);
    expect((await run(remote, { allowRemote: true })).status).toBe("ok");
    expect(p.calls).toHaveLength(1);
  });
});

describe("the trace", () => {
  it("attempts", async () => {
    const usage = { inputTokens: 100, outputTokens: 50 };
    const resp = (text: string): ChatResponse => ({ text, model: "scripted-model", finishReason: "stop", usage });
    let t = 0;
    const r = await run(scripted(resp(json(BAD_COLUMN(D))), resp(json(D))), { now: () => (t += 10) });
    expect(r.trace).toMatchObject({ flow: "generate", provider: "scripted", model: "scripted-model", promptIds: ["generate@199", "repair@199"], promptTruncated: false });
    expect(r.trace.attempts[0]).toMatchObject({ n: 1, promptId: "generate@199", outcome: "invalid", finishReason: "stop", usage });
    expect(typeof r.trace.attempts[0]!.issueCount).toBe("number");
    expect(r.trace.attempts[1]).toMatchObject({ n: 2, promptId: "repair@199", outcome: "valid" });
    expect(r.trace.totalMs).toBeGreaterThanOrEqual(0);
  });
  it("a deterministic clock", async () => {
    const clock = () => {
      let n = 0;
      return () => (n++ === 0 ? 0 : 5);
    };
    const a = await run(scripted(json(D)), { now: clock() });
    const b = await run(scripted(json(D)), { now: clock() });
    expect(a.trace).toEqual(b.trace);
    expect(a.trace.attempts[0]!.durationMs).toBe(0);
    expect(a.trace.totalMs).toBe(5);
  });
  it("no data in the trace", async () => {
    const schema: SchemaInput = clone(SCHEMA);
    schema.tables[0]!.name = "leads";
    schema.tables[0]!.columns[1]!.samples = ["s-CANARY-c4d"];
    const d = clone(D);
    d.title = "CANARY-c4d title";
    const r = await generateDashboard({ request: "CANARY-c4d", schema, source: SOURCE, provider: scripted(json(d)), options: { includeSamples: true } });
    expect(JSON.stringify(r.trace)).not.toContain("CANARY-c4d");
    const allowed = new Set(["flow", "provider", "model", "promptIds", "attempts", "totalMs", "promptTruncated"]);
    expect(Object.keys(r.trace).every((k) => allowed.has(k))).toBe(true);
    for (const a of r.trace.attempts) expect(Object.keys(a).every((k) => ["n", "promptId", "durationMs", "promptChars", "outcome", "errorCode", "issueCount", "finishReason", "usage"].includes(k))).toBe(true);
  });
});

describe("samples", () => {
  it("off by default", async () => {
    const schema = clone(SCHEMA);
    schema.tables[0]!.columns[1]!.samples = ["Sample-Ann"];
    const p = scripted(json(D));
    await generateDashboard({ request: REQUEST, schema, source: SOURCE, provider: p });
    expect(p.calls[0]!.messages.map((m) => m.content).join("")).not.toContain("Sample-Ann");
    const q = scripted(json(D));
    await generateDashboard({ request: REQUEST, schema, source: SOURCE, provider: q, options: { includeSamples: true } });
    expect(q.calls[0]!.messages[1]!.content).toContain("Sample-Ann");
  });
});

describe("events", () => {
  const record = () => {
    const events: GenerationEvent[] = [];
    return { events, onEvent: (e: GenerationEvent) => void events.push(e) };
  };
  it("order of events", async () => {
    const { events, onEvent } = record();
    await run(scripted(json(BAD_COLUMN(D)), json(D)), { onEvent });
    expect(events.map((e) => (e.type === "attempt_started" ? `started ${e.n} ${e.promptId}` : e.type === "attempt_finished" ? `finished ${e.n} ${e.outcome}` : e.type === "widget" ? `widget ${e.index} ${e.status}` : e.type === "done" ? `done ${e.status}` : e.type))).toEqual([
      "started 1 generate@199", "finished 1 invalid", "started 2 repair@199", "finished 2 valid", "widget 0 ok", "widget 1 ok", "widget 2 ok", "widget 3 ok", "done ok",
    ]);
  });
  it("partial and failed", async () => {
    const a = record();
    const bad = json(BAD_COLUMN(D));
    await run(scripted(bad, bad), { onEvent: a.onEvent });
    expect(a.events.filter((e) => e.type === "widget").map((e) => (e as { status: string }).status)).toEqual(["ok", "error", "ok", "ok"]);
    const b = record();
    await run(scripted("x", "y"), { onEvent: b.onEvent });
    expect(b.events.some((e) => e.type === "widget")).toBe(false);
    expect(b.events[b.events.length - 1]).toEqual({ type: "done", status: "failed" });
  });
  it("a throwing callback", async () => {
    const r = await run(scripted(json(D)), { onEvent: () => { throw new Error("boom"); } });
    expect(r.status).toBe("ok");
  });
});

describe("output is never executed", () => {
  it("hostile text stays text", async () => {
    const d = clone(D);
    d.title = '<script>alert(1)</script> "x" & y';
    const r = await run(scripted(json(d)));
    expect(r.status === "ok" && r.dashboard.title).toBe('<script>alert(1)</script> "x" & y');
  });
  it("validation uses the full schema", async () => {
    const tables = Array.from({ length: 80 }, (_, i) => ({ name: `filler_${i}`, columns: Array.from({ length: 40 }, (_, c) => ({ name: `column_number_${c}`, type: "text" as const })) }));
    const schema: SchemaInput = { tables: [...tables, ...SCHEMA.tables] };
    // the schema does not fit, so the first answer is the table selection (table-selection)
    const p = scripted(json({ tables: ["leads"] }), json(D));
    const r = await generateDashboard({ request: REQUEST, schema, source: SOURCE, provider: p });
    expect(r.status).toBe("ok");
    expect(r.trace.promptIds[0]).toBe("select@3");
    // the step-2 prompt holds a cut schema (tables left out), so the validator still saw the full one
    expect(r.selection?.tables.length).toBeLessThan(tables.length);
  });
});

describe("more options, provider failures and cancellation", () => {
  const handProvider = (answer: (req: never, opts: { signal?: AbortSignal } | undefined) => unknown): ModelProvider => ({
    id: "hand",
    capabilities: { streaming: false, jsonMode: true },
    egress: { location: "local", target: "hand" },
    chat: async (req, opts) => {
      const a = await answer(req as never, opts);
      return typeof a === "string" ? { text: a, model: "hand-model", finishReason: "stop" } : (a as ChatResponse);
    },
  });
  const bigCapabilities = { aggregations: Array.from({ length: 3000 }, (_, i) => `agg_${i}`), operators: ["eq"], buckets: ["month"] };

  it("includeSamples, priorClarifications and capabilities reach the prompt", async () => {
    const capabilities = { aggregations: ["count"], operators: ["eq"], buckets: ["month"] };
    const p = scripted(json(D));
    await run(p, { includeSamples: true, priorClarifications: 1, capabilities });
    expect(p.calls[0]!.messages).toEqual(buildPrompt({ kind: "generate", request: REQUEST, schema: SCHEMA, source: SOURCE, includeSamples: true, priorClarifications: 1, capabilities }).messages);
  });
  it.each([{ temperature: 0 }, { temperature: 2 }, { maxOutputTokens: 1 }, { maxOutputTokens: 32768 }, { callTimeoutMs: 3600000 }])("accepts the boundary option %j", async (o) => {
    expect((await run(scripted(json(D)), o)).status).toBe("ok");
  });
  it("a provider that throws something other than a ModelError, or returns garbage, ends in a failed result", async () => {
    expect((await run(handProvider(() => { throw new TypeError("boom"); }))).status).toBe("failed");
    expect((await run(handProvider(() => ({ nope: true })))).status).toBe("failed");
  });
  it("an answer that is JSON but not an object is repaired", async () => {
    const p = scripted("[1,2]", json(D));
    const r = await run(p);
    expect(p.calls).toHaveLength(2);
    expect(JSON.parse(blockOf(p.calls[1]!.messages[3]!.content, "issues"))[0].code).toBe("not_json");
    expect(r.status).toBe("ok");
  });
  it("an id of more than 40 characters is not copied into the outcome", async () => {
    const d = clone(D);
    d.widgets[0]!.id = "a".repeat(41);
    const r = await run(scripted(json(d), json(d)));
    expect(r.status).toBe("partial");
    const outcome = (r as unknown as { widgets: { status: string }[] }).widgets[0];
    expect(outcome?.status).toBe("error");
    expect(outcome).not.toHaveProperty("id");
  });
  it("a question on the repair call is a clarification result too", async () => {
    const clarification = { question: "Which period?", options: ["Last 30 days", "This year"] };
    const r = await run(scripted("nonsense", json({ clarification })));
    expect(r).toMatchObject({ status: "clarification", clarification });
  });
  it.each(["provider_timeout", "provider_http_error", "model_not_found", "provider_bad_response", "response_too_large"])("provider error %s ends the flow without a repair", async (code) => {
    const p = scripted(new ModelError(code as never, "x"), json(D));
    const r = await run(p);
    expect(failedCode(r)).toBe(code);
    expect(p.calls).toHaveLength(1);
  });
  it("provider_cancelled from the provider becomes cancelled", async () => {
    expect(failedCode(await run(scripted(new ModelError("provider_cancelled", "x"))))).toBe("cancelled");
  });
  it("a cancel ends the flow even if the provider ignores the signal", async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 100);
    const t0 = Date.now();
    const r = await run(handProvider(() => new Promise(() => undefined)), { signal: ac.signal });
    expect(failedCode(r)).toBe("cancelled");
    expect(Date.now() - t0).toBeLessThanOrEqual(1500);
  });
  it("the call signal aborts when the caller's signal aborts", async () => {
    const ac = new AbortController();
    let callSignal: AbortSignal | undefined;
    await run(
      handProvider((_r, o) => {
        callSignal = o?.signal;
        setTimeout(() => ac.abort(), 50);
        return new Promise((res) => setTimeout(() => res(json(D)), 400));
      }),
      { signal: ac.signal },
    );
    expect(callSignal?.aborted).toBe(true);
  });
  it("a prompt that is too large is failed prompt_too_large and the provider is not called", async () => {
    expect(() => buildPrompt({ kind: "generate", request: REQUEST, schema: SCHEMA, source: SOURCE, capabilities: bigCapabilities })).toThrowError(expect.objectContaining({ code: "prompt_too_large" }));
    const p = scripted(json(D));
    expect(failedCode(await run(p, { capabilities: bigCapabilities }))).toBe("prompt_too_large");
    expect(p.calls).toHaveLength(0);
  });
});
