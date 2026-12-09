import { validateDashboard, validateWidget, type Dashboard, type ValidationIssue, type Widget } from "@paneloom/catalog";
import { ModelError } from "./errors.js";
import { afterSelection, checkProvider, emptyTrace, fitStepTwo, makeEmit, normalizeOptions, runEngine, runSelection, settleSelection, withSelection, type FlowOptions, type SelectionRun } from "./flow.js";
import { buildPrompt, type BuiltPrompt } from "./prompt.js";
import { nullsOut } from "./nulls.js";
import { restorePinned } from "./pinned.js";
import { sourceSchemaOf } from "./source-schema.js";
import { tablesOfWidget } from "./select.js";
import type { Capabilities, EditResult, ModelProvider, SchemaInput, Selection, TraceSelection } from "./types.js";

export type EditInput = {
  dashboard: Dashboard;
  widgetId: string;
  instruction: string;
  schema: SchemaInput;
  source: string;
  provider: ModelProvider;
  options?: Partial<Omit<FlowOptions, "capabilities">> & { capabilities?: Capabilities };
};

/** Replaces one widget of a dashboard by the model's answer; the model sees only that widget. */
export async function editWidget(input: EditInput): Promise<EditResult> {
  if (typeof input !== "object" || input === null) throw new ModelError("invalid_input", "The input must be an object.");
  const provider = checkProvider(input.provider);
  const opts = normalizeOptions(input.options);
  const check = validateDashboard(input.dashboard);
  if (!check.ok) throw new ModelError("invalid_input", "The dashboard is not a valid dashboard.");
  const dashboard = check.value;
  const index = dashboard.widgets.findIndex((w) => w.id === input.widgetId);
  if (index < 0) throw new ModelError("invalid_input", "No widget of the dashboard has this id.");
  const target = dashboard.widgets[index] as Widget;
  const others = dashboard.widgets.filter((_, i) => i !== index);
  const commonFor = (schemaIn: SchemaInput) => ({
    instruction: input.instruction, widget: target, others: others.map((w) => ({ id: w.id, component: w.component, layout: w.layout })),
    schema: schemaIn, source: input.source, includeSamples: opts.includeSamples, priorClarifications: opts.priorClarifications,
    ...(opts.capabilities ? { capabilities: opts.capabilities } : {}),
  });
  const emit = makeEmit(opts);
  let selection: Selection | undefined;
  const tag = (r: EditResult): EditResult => (selection ? ({ ...r, selection } as EditResult) : r);
  let first: BuiltPrompt;
  try {
    first = buildPrompt({ kind: "edit", ...commonFor(input.schema) });
  } catch (err) {
    if (err instanceof ModelError && err.code === "prompt_too_large") {
      emit({ type: "done", status: "failed" });
      return { status: "failed", error: { code: err.code, message: err.message }, trace: emptyTrace("edit", provider) };
    }
    throw err;
  }
  if (provider.egress.location === "remote" && !opts.allowRemote) {
    emit({ type: "done", status: "failed" });
    return { status: "failed", error: { code: "remote_not_allowed", message: "This provider is remote; set allowRemote to use it." }, trace: emptyTrace("edit", provider) };
  }

  // the full schema did not fit: choose the tables once (the edited widget's tables are pinned), then build every prompt on them
  let schemaIn = input.schema;
  let ran: Extract<SelectionRun, { type: "schema" }> | undefined;
  let selTrace: TraceSelection | undefined;
  if (first.stats.tablesOmitted > 0) {
    const run = await runSelection(provider, opts, { request: input.instruction, schema: input.schema, source: input.source, pinned: tablesOfWidget(target) });
    selection = run.selection;
    if (run.type !== "schema") {
      const trace = withSelection(emptyTrace("edit", provider), run);
      if (run.type === "clarification") {
        emit({ type: "clarification", clarification: run.clarification });
        emit({ type: "done", status: "clarification" });
        return tag({ status: "clarification", clarification: run.clarification, trace });
      }
      emit({ type: "done", status: "failed" });
      return tag({ status: "failed", error: run.error, trace });
    }
    ran = run;
    try {
      ({ schema: schemaIn, prompt: first } = fitStepTwo(run, input.instruction, (s) => buildPrompt({ kind: "edit", ...commonFor(s) })));
    } catch (err) {
      if (err instanceof ModelError && err.code === "prompt_too_large") {
        emit({ type: "done", status: "failed" });
        selection = { ...run.selection, tables: [] };
        return tag({ status: "failed", error: { code: err.code, message: err.message }, trace: withSelection(emptyTrace("edit", provider), { ...run, trace: { ...run.trace, sent: 0 } }) });
      }
      throw err;
    }
    const settled = settleSelection(run, first.stats.tablesIncluded);
    selection = settled.selection;
    selTrace = settled.trace;
  }

  const schema = sourceSchemaOf(input.schema, input.source);
  let restored: string[] = [];
  const engine = await runEngine({
    flow: "edit", provider, opts: ran ? afterSelection(opts, ran) : opts, first, emit,
    repair: (previousOutput, issues) => {
      // a repair has less room (the previous answer): it is fitted on the selection's schema again, so it leaves out no chosen table either
      const build = (s: SchemaInput) => buildPrompt({ kind: "edit-repair", ...commonFor(s), previousOutput, issues });
      return ran ? fitStepTwo(ran, input.instruction, build).prompt : build(schemaIn);
    },
    evaluate: (raw) => {
      // pinned fields go back to their old values before anything is validated
      const put = restorePinned(target, nullsOut(raw));
      const candidate = put.widget;
      restored = put.restored;
      const issues: ValidationIssue[] = [];
      if (candidate["id"] !== input.widgetId)
        issues.push({ code: "invalid_value", path: "/id", message: "The widget id must stay the same.", expected: input.widgetId, received: candidate["id"] as string });
      const w = validateWidget(candidate, { schema, others, requireReason: true, positions: "order" });
      if (!w.ok) issues.push(...w.errors);
      if (issues.length > 0) return { issues: issues.slice(0, 50) };
      const widget = (w as { ok: true; value: Widget }).value;
      const next: Dashboard = { ...dashboard, widgets: dashboard.widgets.map((x, i) => (i === index ? widget : x)) };
      const v = validateDashboard(next, { schema, positions: "order" });
      if (!v.ok) return { issues: v.errors };
      return { issues: [], success: v.value };
    },
  });

  const ended = engine.ended;
  const trace = ran && selTrace ? withSelection(engine.trace, { ...ran, trace: selTrace }) : engine.trace;
  const done = (r: EditResult): EditResult => {
    if (r.status === "ok") emit({ type: "widget", index, status: "ok" });
    emit({ type: "done", status: r.status });
    return tag(r);
  };
  switch (ended.type) {
    case "success":
      return done({ status: "ok", widget: ended.value.widgets[index] as Widget, dashboard: ended.value, restored, trace });
    case "clarification":
      return done({ status: "clarification", clarification: ended.clarification, trace });
    case "failed":
      return done({ status: "failed", error: ended.error, trace });
    case "exhausted":
      return done({ status: "failed", error: { code: "invalid_widget", message: "The replacement widget is not valid.", issues: ended.issues }, trace });
  }
}
