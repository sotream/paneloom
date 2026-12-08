import {
  componentNames, validateDashboard, type Dashboard, type ValidationIssue,
} from "@paneloom/catalog";
import { ModelError } from "./errors.js";
import { afterSelection, checkProvider, emptyTrace, fitStepTwo, makeEmit, normalizeOptions, runEngine, runSelection, settleSelection, withSelection, type FlowOptions, type SelectionRun } from "./flow.js";
import { buildPrompt, type BuiltPrompt } from "./prompt.js";
import { nullsOut } from "./nulls.js";
import { stripPinned } from "./pinned.js";
import { sourceSchemaOf } from "./source-schema.js";
import type { Capabilities, GenerationEvent, GenerationResult, ModelProvider, SchemaInput, Selection, Trace, TraceSelection, WidgetOutcome } from "./types.js";

export type GenerateInput = {
  request: string;
  schema: SchemaInput;
  source: string;
  provider: ModelProvider;
  options?: Partial<Omit<FlowOptions, "capabilities">> & { capabilities?: Capabilities; attempts?: number };
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function outcomeBase(raw: unknown, index: number): WidgetOutcome {
  const o: WidgetOutcome = { index, status: "ok" };
  if (isObject(raw)) {
    if (typeof raw["id"] === "string" && raw["id"].length <= 40) o.id = raw["id"];
    if (typeof raw["component"] === "string" && (componentNames as readonly string[]).includes(raw["component"])) o.component = raw["component"];
  }
  return o;
}

const shift = (issue: ValidationIssue, index: number): ValidationIssue => ({
  ...issue,
  widgetIndex: index,
  path: issue.path.replace(/^\/widgets\/\d+/, `/widgets/${index}`),
});

/** After the repair call: judge the widgets one by one, until the surviving ones validate as a dashboard. */
function judge(
  value: Record<string, unknown>,
  firstIssues: ValidationIssue[],
  schema: ReturnType<typeof sourceSchemaOf>,
): { status: "failed"; error: { code: string; message: string; issues: ValidationIssue[] } } | { status: "partial"; dashboard: Dashboard; widgets: WidgetOutcome[] } {
  const raw = Array.isArray(value["widgets"]) ? (value["widgets"] as unknown[]) : [];
  const all: ValidationIssue[] = [...firstIssues];
  if (firstIssues.some((i) => i.widgetIndex === undefined))
    return { status: "failed", error: { code: "invalid_dashboard", message: "The dashboard itself is not valid.", issues: firstIssues } };
  const bad = new Map<number, ValidationIssue[]>();
  let issues = firstIssues;
  let dashboard: Dashboard | undefined;
  for (let round = 0; round <= raw.length; round++) {
    for (const i of issues) {
      const idx = i.widgetIndex as number;
      bad.set(idx, [...(bad.get(idx) ?? []), i]);
    }
    const keep = raw.map((_, k) => k).filter((k) => !bad.has(k));
    if (keep.length === 0) break;
    const v = validateDashboard({ ...value, widgets: keep.map((k) => raw[k]) }, { schema, requireReason: true, positions: "order" });
    if (v.ok) {
      dashboard = v.value;
      break;
    }
    if (v.errors.some((e) => e.widgetIndex === undefined))
      return { status: "failed", error: { code: "invalid_dashboard", message: "The dashboard itself is not valid.", issues: v.errors } };
    issues = v.errors.map((e) => shift(e, keep[e.widgetIndex as number] as number));
    all.push(...issues);
  }
  if (!dashboard) return { status: "failed", error: { code: "no_valid_widgets", message: "No widget of the answer is valid.", issues: all } };
  const widgets = raw.map((w, index) => {
    const o = outcomeBase(w, index);
    const own = bad.get(index);
    if (own) {
      o.status = "error";
      o.issues = own;
    }
    return o;
  });
  return { status: "partial", dashboard, widgets };
}

/** The selection of one `generateDashboard` call: made by the first attempt, reused by the others (table-selection, "One selection per call"). */
type Shared = { run?: Extract<SelectionRun, { type: "schema" }>; selection?: Selection; trace?: TraceSelection };

async function generateOnce(input: GenerateInput, shared: Shared = {}): Promise<GenerationResult> {
  if (typeof input !== "object" || input === null) throw new ModelError("invalid_input", "The input must be an object.");
  const provider = checkProvider(input.provider);
  const opts = normalizeOptions(input.options);
  const commonFor = (schemaIn: SchemaInput) => ({
    schema: schemaIn, source: input.source, includeSamples: opts.includeSamples, priorClarifications: opts.priorClarifications,
    ...(opts.capabilities ? { capabilities: opts.capabilities } : {}),
  });
  const emit = makeEmit(opts);
  let selection: Selection | undefined = shared.selection;
  const done = (r: GenerationResult): GenerationResult => {
    if ("widgets" in r) for (const w of r.widgets) emit({ type: "widget", index: w.index, status: w.status });
    emit({ type: "done", status: r.status });
    return selection ? ({ ...r, selection } as GenerationResult) : r;
  };
  let first: BuiltPrompt;
  try {
    first = buildPrompt({ kind: "generate", request: input.request, ...commonFor(input.schema) });
  } catch (err) {
    if (err instanceof ModelError && err.code === "prompt_too_large") {
      emit({ type: "done", status: "failed" });
      return { status: "failed", error: { code: err.code, message: err.message }, trace: emptyTrace("generate", provider) };
    }
    throw err;
  }
  const failed = (code: string, message: string, trace: Trace): GenerationResult => done({ status: "failed", error: { code, message }, trace });
  if (provider.egress.location === "remote" && !opts.allowRemote)
    return failed("remote_not_allowed", "This provider is remote; set allowRemote to use it.", emptyTrace("generate", provider));

  // the full schema did not fit: choose the tables once, then build every prompt of the call on them
  let madeHere = false;
  let schemaIn = input.schema;
  if (shared.run === undefined && first.stats.tablesOmitted > 0) {
    const run = await runSelection(provider, opts, { request: input.request, schema: input.schema, source: input.source, pinned: [] });
    if (run.type !== "schema") {
      selection = run.selection;
      const trace = withSelection(emptyTrace("generate", provider), run);
      if (run.type === "clarification") {
        emit({ type: "clarification", clarification: run.clarification });
        return done({ status: "clarification", clarification: run.clarification, trace });
      }
      return done({ status: "failed", error: run.error, trace });
    }
    shared.run = run;
    madeHere = true;
  }
  const ran = shared.run;
  let selTrace: TraceSelection | undefined = shared.trace;
  if (ran) {
    try {
      ({ schema: schemaIn, prompt: first } = fitStepTwo(ran, input.request, (s) => buildPrompt({ kind: "generate", request: input.request, ...commonFor(s) })));
    } catch (err) {
      if (err instanceof ModelError && err.code === "prompt_too_large") {
        selection = { ...ran.selection, tables: [] };
        return failed(err.code, err.message, madeHere ? withSelection(emptyTrace("generate", provider), { ...ran, trace: { ...ran.trace, sent: 0 } }) : emptyTrace("generate", provider));
      }
      throw err;
    }
    if (shared.selection === undefined) {
      const settled = settleSelection(ran, first.stats.tablesIncluded);
      shared.selection = settled.selection;
      shared.trace = settled.trace;
    }
    selection = shared.selection;
    selTrace = shared.trace;
  }

  const schema = sourceSchemaOf(input.schema, input.source);
  const engine = await runEngine({
    flow: "generate", provider, opts: madeHere && ran ? afterSelection(opts, ran) : opts, first, emit,
    repair: (previousOutput, issues) => {
      // a repair has less room (the previous answer): it is fitted on the selection's schema again, so it leaves out no chosen table either
      const build = (s: SchemaInput) => buildPrompt({ kind: "repair", request: input.request, ...commonFor(s), previousOutput, issues });
      return ran ? fitStepTwo(ran, input.request, build).prompt : build(schemaIn);
    },
    evaluate: (value) => {
      // only people pin fields; strip in place so the per-widget judgement after a failed repair sees the same widgets
      if (Array.isArray(value["widgets"])) value["widgets"] = value["widgets"].map((w) => nullsOut(stripPinned(w)));
      const v = validateDashboard(value, { schema, requireReason: true, positions: "order" });
      if (!v.ok) return { issues: v.errors };
      if (v.value.widgets.length === 0)
        return { issues: [{ code: "too_small", path: "/widgets", message: "The dashboard needs at least one widget.", expected: 1, received: 0 }] };
      return { issues: [], success: v.value };
    },
  });
  const ended = engine.ended;
  const trace = madeHere && ran && selTrace ? withSelection(engine.trace, { ...ran, trace: selTrace }) : engine.trace;

  switch (ended.type) {
    case "success":
      return done({
        status: "ok", dashboard: ended.value,
        widgets: ended.value.widgets.map((w, index) => ({ index, id: w.id, component: w.component, status: "ok" as const })),
        trace,
      });
    case "clarification":
      return done({ status: "clarification", clarification: ended.clarification, trace });
    case "failed":
      return done({ status: "failed", error: ended.error, trace });
    case "exhausted": {
      const raw = ended.value["widgets"];
      if (Array.isArray(raw) && raw.length === 0 && ended.issues.some((i) => i.code === "too_small" && i.path === "/widgets"))
        return failed("empty_dashboard", "The dashboard has no widget.", trace);
      const j = judge(ended.value, ended.issues, schema);
      if (j.status === "failed") return done({ status: "failed", error: j.error, trace });
      const anyError = j.widgets.some((w) => w.status === "error");
      return done({ status: anyError ? "partial" : "ok", dashboard: j.dashboard, widgets: j.widgets, trace } as GenerationResult);
    }
  }
}

/** Failures a new try can fix: the answer was unusable. A provider error, a cancel or a refusal is not one. */
const RETRYABLE = new Set(["invalid_dashboard", "no_valid_widgets", "empty_dashboard"]);
const validWidgets = (r: GenerationResult): number => ("widgets" in r ? r.widgets.filter((w) => w.status === "ok").length : 0);
const allValid = (r: GenerationResult): boolean => r.status === "ok";

function mergeTraces(traces: Trace[], chosen: Trace): Trace {
  const attempts = traces.flatMap((t) => t.attempts);
  const numbered = attempts.map((a, i) => ({ ...a, n: i + 1 }));
  const promptIds = [...new Set(traces.flatMap((t) => t.promptIds))];
  const model = [...traces].reverse().find((t) => t.model !== "unknown")?.model ?? chosen.model;
  const selection = traces.find((t) => t.selection)?.selection;
  return { ...chosen, model, promptIds, attempts: numbered, totalMs: traces.reduce((sum, t) => sum + t.totalMs, 0), promptTruncated: traces.some((t) => t.promptTruncated), ...(selection ? { selection } : {}) };
}

/**
 * A generation, tried again (up to `options.attempts`, 1 to 5, default 1) while a widget does not validate. The
 * attempt with the most valid widgets is returned, the earlier one on a tie. A provider error, a cancel and a
 * clarification end the loop at once. Every attempt stays in the trace.
 */
export async function generateDashboard(input: GenerateInput): Promise<GenerationResult> {
  if (typeof input !== "object" || input === null) throw new ModelError("invalid_input", "The input must be an object.");
  const attempts = input.options?.attempts ?? 1;
  if (typeof attempts !== "number" || !Number.isInteger(attempts) || attempts < 1 || attempts > 5) throw new ModelError("invalid_input", "attempts must be an integer from 1 to 5.");
  const shared: Shared = {};
  if (attempts === 1) return generateOnce(input, shared);

  const outer = input.options?.onEvent;
  const results: GenerationResult[] = [];
  let buffered: GenerationEvent[] = [];
  let offset = 0;
  for (let k = 0; k < attempts; k++) {
    buffered = [];
    const base = offset;
    const onEvent = (e: GenerationEvent) => {
      if (e.type === "attempt_started" || e.type === "attempt_finished") outer?.({ ...e, n: e.n + base });
      else if (e.type === "clarification") outer?.(e);
      else buffered.push(e);
    };
    const r = await generateOnce({ ...input, options: { ...input.options, onEvent } }, shared);
    results.push(r);
    offset += r.trace.attempts.length;
    if (allValid(r) || r.status === "clarification") break;
    if (r.status === "failed" && !RETRYABLE.has(r.error.code)) break;
  }
  const last = results[results.length - 1] as GenerationResult;
  // a later attempt that failed for a reason a retry cannot fix does not throw away an earlier usable answer
  const usable = results.filter((r) => validWidgets(r) > 0 || r.status === "clarification");
  let chosen: GenerationResult;
  if (last.status === "failed" && !RETRYABLE.has(last.error.code) && results.length === 1) chosen = last;
  else if (last.status === "failed" && !RETRYABLE.has(last.error.code) && last.error.code === "cancelled") chosen = last;
  else {
    const pool = usable.length > 0 ? usable : results;
    chosen = pool.reduce((best, r) => (validWidgets(r) > validWidgets(best) ? r : best), pool[0] as GenerationResult);
    if (usable.length === 0 && last.status === "failed" && !RETRYABLE.has(last.error.code)) chosen = last;
  }
  const merged = { ...chosen, trace: mergeTraces(results.map((r) => r.trace), chosen.trace) } as GenerationResult;
  if (outer) {
    if ("widgets" in merged) for (const w of merged.widgets) outer({ type: "widget", index: w.index, status: w.status });
    outer({ type: "done", status: merged.status });
  }
  return merged;
}
