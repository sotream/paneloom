import { componentNames, layoutRules, validateDashboard, validateWidget, widgetTitle, type Dashboard, type ValidationIssue } from "@paneloom/catalog";
import { ModelError } from "./errors.js";
import { afterSelection, checkProvider, emptyTrace, fitStepTwo, makeEmit, normalizeOptions, runEngine, runSelection, settleSelection, withSelection, type FlowOptions, type SelectionRun } from "./flow.js";
import { nullsOut } from "./nulls.js";
import { restorePinned, stripPinned } from "./pinned.js";
import { buildPrompt, promptLimits, type BuiltPrompt, type HistoryTurn } from "./prompt.js";
import { sourceSchemaOf } from "./source-schema.js";
import { tablesOfWidget } from "./select.js";
import type { Capabilities, Clarification, FailureError, ModelProvider, SchemaInput, Selection, Trace, TraceSelection } from "./types.js";

export type ChatInput = {
  /** What the person wrote. */
  message: string;
  /** The turns before this message, oldest first; the model sees the last 12. */
  history?: HistoryTurn[];
  dashboard: Dashboard;
  /** The selected widget: the turn may then change only it (pinned fields are restored). */
  widgetId?: string;
  schema: SchemaInput;
  source: string;
  provider: ModelProvider;
  options?: Partial<Omit<FlowOptions, "capabilities">> & { capabilities?: Capabilities };
};

export type ChatChange = { id: string; action: "added" | "replaced"; title: string; type: (typeof componentNames)[number] };
export type ChatRestored = { widgetId: string; paths: string[] };

/** One outcome per turn. `text` is what the panel shows as the answer. */
export type ChatResult =
  | { status: "ok"; outcome: "changes"; text: string; dashboard: Dashboard; changes: ChatChange[]; restored: ChatRestored[]; /** New widgets the answer listed that are not stored (broken, or past the limit). */ dropped: number; trace: Trace; selection?: Selection }
  | { status: "ok"; outcome: "clarify"; text: string; clarification: Clarification; trace: Trace; selection?: Selection }
  | { status: "ok"; outcome: "message"; text: string; trace: Trace; selection?: Selection }
  | { status: "ok"; outcome: "propose_remove"; text: string; widgetIds: string[]; trace: Trace; selection?: Selection }
  | { status: "failed"; error: FailureError; trace: Trace; selection?: Selection };

type Success =
  | { outcome: "changes"; text: string; dashboard: Dashboard; changes: ChatChange[]; restored: ChatRestored[] }
  | { outcome: "message"; text: string }
  | { outcome: "propose_remove"; text: string; widgetIds: string[] };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const bad = (code: ValidationIssue["code"], path: string, message: string): ValidationIssue => ({ code, path, message });
// the same set of characters the prompt refuses in a request
// eslint-disable-next-line no-control-regex
const CONTROL = new RegExp("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200D\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]", "g");
const clean = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(CONTROL, " ").trim().slice(0, max) : "");
export const DASHBOARD_FULL = `A dashboard can hold up to ${layoutRules.maxWidgets} widgets. Remove one to add another.`;
const key = (i: ValidationIssue) => `${i.widgetId ?? ""}|${i.code}|${i.path}`;

/**
 * One turn of the conversation: the model answers with changes (widgets added or replaced), a question, words or a proposal to
 * remove widgets. A change is validated like a generation and an edit are; a pinned field of a replaced widget is put back;
 * with `widgetId` only that widget may change. An invalid answer is repaired once. New widgets past the dashboard's limit are
 * left out; when no answer is valid, the changes of one whose only faults are in new widgets are stored (`dropped`).
 */
export async function chatTurn(input: ChatInput): Promise<ChatResult> {
  if (typeof input !== "object" || input === null) throw new ModelError("invalid_input", "The input must be an object.");
  const provider = checkProvider(input.provider);
  const opts = normalizeOptions(input.options);
  const check = validateDashboard(input.dashboard);
  if (!check.ok) throw new ModelError("invalid_input", "The dashboard is not a valid dashboard.");
  const dashboard = check.value;
  const scope = input.widgetId;
  const target = scope === undefined ? undefined : dashboard.widgets.find((w) => w.id === scope);
  if (scope !== undefined && !target) throw new ModelError("invalid_input", "No widget of the dashboard has this id.");

  const commonFor = (schemaIn: SchemaInput) => ({
    request: input.message, history: input.history ?? [], schema: schemaIn, source: input.source,
    includeSamples: opts.includeSamples, priorClarifications: opts.priorClarifications, ...(opts.capabilities ? { capabilities: opts.capabilities } : {}),
    ...(target
      ? { widget: target, others: dashboard.widgets.filter((w) => w !== target).map((w) => ({ id: w.id, component: w.component, layout: w.layout })) }
      : { dashboardTitle: dashboard.title, widgets: dashboard.widgets }),
  });
  const emit = makeEmit(opts);
  let selection: Selection | undefined;
  const tag = (r: ChatResult): ChatResult => (selection ? ({ ...r, selection } as ChatResult) : r);
  const failedEarly = (code: string, message: string): ChatResult => {
    emit({ type: "done", status: "failed" });
    return { status: "failed", error: { code, message }, trace: emptyTrace("chat", provider) };
  };
  let first: BuiltPrompt;
  try {
    first = buildPrompt({ kind: "chat", ...commonFor(input.schema) });
  } catch (err) {
    if (err instanceof ModelError && err.code === "prompt_too_large") return failedEarly(err.code, err.message);
    throw err;
  }
  if (provider.egress.location === "remote" && !opts.allowRemote) return failedEarly("remote_not_allowed", "This provider is remote; set allowRemote to use it.");

  // the full schema did not fit: choose the tables once, then build every prompt on them. Scoped: the selected widget's tables first, then the
  // dashboard's others. Unscoped: the model's picks first, then the dashboard's tables.
  const clarifyResult = (clarification: Clarification, trace: Trace): ChatResult => {
    const { question, rows } = clarification;
    const options = clarification.options.slice(0, 3);
    return { status: "ok", outcome: "clarify", text: question, clarification: { question, options, ...(rows && { rows: { ...rows, filters: rows.filters.slice(0, 3) } }) }, trace };
  };
  let schemaIn = input.schema;
  let ran: Extract<SelectionRun, { type: "schema" }> | undefined;
  let selTrace: TraceSelection | undefined;
  if (first.stats.tablesOmitted > 0) {
    const widgetTables = dashboard.widgets.map(tablesOfWidget);
    const pinned = target ? [...tablesOfWidget(target), ...widgetTables.flat()] : widgetTables.flat();
    const run = await runSelection(provider, opts, { request: input.message, schema: input.schema, source: input.source, pinned, pinnedAfter: !target });
    selection = run.selection;
    if (run.type !== "schema") {
      const trace = withSelection(emptyTrace("chat", provider), run);
      if (run.type === "clarification") {
        emit({ type: "clarification", clarification: run.clarification });
        emit({ type: "done", status: "clarify" });
        return tag(clarifyResult(run.clarification, trace));
      }
      emit({ type: "done", status: "failed" });
      return tag({ status: "failed", error: run.error, trace });
    }
    ran = run;
    try {
      ({ schema: schemaIn, prompt: first } = fitStepTwo(run, input.message, (s) => buildPrompt({ kind: "chat", ...commonFor(s) })));
    } catch (err) {
      if (err instanceof ModelError && err.code === "prompt_too_large") {
        emit({ type: "done", status: "failed" });
        selection = { ...run.selection, tables: [] };
        return tag({ status: "failed", error: { code: err.code, message: err.message }, trace: withSelection(emptyTrace("chat", provider), { ...run, trace: { ...run.trace, sent: 0 } }) });
      }
      throw err;
    }
    const settled = settleSelection(run, first.stats.tablesIncluded);
    selection = settled.selection;
    selTrace = settled.trace;
  }
  // never a call with a schema that holds no table (the first prompt, or step 2 of a selection)
  const NO_TABLE = "No table fits beside this dashboard.";
  if (first.stats.tablesIncluded === 0) {
    emit({ type: "done", status: "failed" });
    const none = emptyTrace("chat", provider);
    return tag({ status: "failed", error: { code: "prompt_too_large", message: NO_TABLE }, trace: ran && selTrace ? withSelection(none, { ...ran, trace: selTrace }) : none });
  }

  const schema = sourceSchemaOf(input.schema, input.source);
  // problems that the dashboard already has are not the model's to fix
  const before = validateDashboard(dashboard, { schema, positions: "order" });
  const baseline = new Set(before.ok ? [] : before.errors.map(key));
  const known = new Set(dashboard.widgets.map((w) => w.id));
  const capacity = layoutRules.maxWidgets - dashboard.widgets.length;
  // the most new widgets any answer of the turn listed, and the best answer whose only faults are in new widgets
  let listed = 0;
  let salvage: (Extract<Success, { outcome: "changes" }> & { added: number }) | undefined;
  const addedIn = (changes: ChatChange[]) => changes.filter((c) => c.action === "added").length;

  const evaluate = (raw: Record<string, unknown>): { issues: ValidationIssue[]; success?: Success } => {
    // the replacement of a scoped turn is asked for as "widget"; "widgets" (a list) and the widget alone (the shape of an edit) are accepted too
    const single = raw["widget"] !== undefined && raw["widgets"] === undefined;
    const bare = target !== undefined && raw["outcome"] === undefined && raw["widgets"] === undefined && !single && typeof raw["component"] === "string";
    const outcome = raw["outcome"] ?? (Array.isArray(raw["widgets"]) || single || bare ? "changes" : undefined);
    if (outcome === "message") {
      const text = clean(raw["text"], promptLimits.requestChars);
      if (text === "") return { issues: [bad("required", "/text", 'A "message" answer needs a "text".')] };
      return { issues: [], success: { outcome, text: text.slice(0, 400) } };
    }
    if (outcome === "propose_remove") {
      if (target) return { issues: [bad("invalid_value", "/outcome", "One widget is selected: do not propose a removal; answer in words.")] };
      const ids = raw["widgetIds"];
      if (!Array.isArray(ids) || ids.length < 1 || ids.length > known.size || !ids.every((x) => typeof x === "string"))
        return { issues: [bad("invalid_value", "/widgetIds", 'Must list 1 or more ids of widgets of the dashboard.')] };
      const issues = (ids as string[]).flatMap((id, i) => (known.has(id) ? [] : [bad("invalid_value", `/widgetIds/${i}`, "No widget of the dashboard has this id.")]));
      if (new Set(ids).size !== ids.length) issues.push(bad("duplicate_id", "/widgetIds", "An id is listed twice."));
      if (issues.length > 0) return { issues };
      const text = clean(raw["text"], 200) || `Remove ${ids.length === 1 ? "this widget" : `these ${ids.length} widgets`}?`;
      return { issues: [], success: { outcome, text, widgetIds: ids as string[] } };
    }
    if (outcome !== "changes") {
      const got = typeof outcome === "string" && outcome.length <= 40 && /^[\w -]+$/.test(outcome) ? { received: outcome } : {};
      return { issues: [{ ...bad("invalid_value", "/outcome", 'The answer is an object with "outcome" set to "changes", "message" or "propose_remove"; a question is { "clarification": ... } alone.'), ...got }] };
    }

    const list = single ? [raw["widget"]] : bare ? [raw] : raw["widgets"];
    const badList = { issues: [bad("invalid_value", "/widgets", "Must be a list of 1 to 24 widgets.")] };
    if (!Array.isArray(list) || list.length < 1) return badList;
    let fresher = 0; // new widgets listed
    let newFaults = 0; // the issues that belong to them
    const issues: ValidationIssue[] = [];
    const next = [...dashboard.widgets];
    const changes: ChatChange[] = [];
    const restored: ChatRestored[] = [];
    const seen = new Set<string>();
    list.forEach((given, i) => {
      const at = (p: string) => `${single ? "/widget" : `/widgets/${i}`}${p}`;
      // with a selection the widget is known: one that leaves out its id is the selected one
      const item = nullsOut(target && isObject(given) && given["id"] === undefined ? { ...given, id: target.id } : given);
      const isNew = !target && !(isObject(item) && typeof item["id"] === "string" && known.has(item["id"]));
      // new widgets past the limit are left out before anything is checked
      if (isNew && fresher++ >= capacity) return;
      if (!isObject(item) || typeof item["id"] !== "string") {
        issues.push(bad("invalid_type", at(""), "A widget is an object with an id."));
        if (isNew) newFaults++;
        return;
      }
      const before = issues.length;
      const id = item["id"];
      if (target && id !== target.id) issues.push({ ...bad("invalid_value", at("/id"), "Only the selected widget may change; keep its id."), expected: target.id, received: id });
      if (seen.has(id)) issues.push(bad("duplicate_id", at("/id"), "A widget id is listed twice."));
      seen.add(id);
      const old = dashboard.widgets.find((w) => w.id === id);
      // pinned fields go back to their old values before anything is validated; a new widget has none
      const put = old ? restorePinned(old, item) : { widget: stripPinned(item), restored: [] as string[] };
      const w = validateWidget(put.widget, { schema, requireReason: true, positions: "order" });
      if (!w.ok) {
        issues.push(...w.errors.map((e) => ({ ...e, widgetIndex: i, path: at(e.path) })));
        if (isNew) newFaults += issues.length - before;
        return;
      }
      if (isNew && issues.length > before) {
        newFaults += issues.length - before;
        return;
      }
      const index = next.findIndex((x) => x.id === id);
      if (index >= 0) next[index] = w.value;
      else next.push(w.value);
      changes.push({ id, action: old ? "replaced" : "added", title: widgetTitle(w.value), type: w.value.component });
      if (put.restored.length > 0) restored.push({ widgetId: id, paths: put.restored });
    });
    const overflow = Math.max(0, fresher - capacity);
    if (list.length - overflow > layoutRules.maxWidgets) return badList;
    if (!target) listed = Math.max(listed, fresher);
    let title = dashboard.title;
    if (raw["title"] !== undefined) {
      const t = clean(raw["title"], 121);
      if (target) issues.push(bad("invalid_value", "/title", "One widget is selected: do not change the title."));
      else if (t === "" || t.length > 120) issues.push(bad("invalid_value", "/title", "Must be 1 to 120 characters."));
      else title = t;
    }
    // every listed widget was past the limit and nothing else changes: words, not an empty version
    if (issues.length === 0 && changes.length === 0 && title === dashboard.title) return { issues: [], success: { outcome: "message", text: DASHBOARD_FULL } };
    const after: Dashboard = { ...dashboard, title, widgets: next };
    const v = validateDashboard(after, { schema, positions: "order" });
    const fresh = v.ok ? [] : v.errors.filter((e) => !baseline.has(key(e)));
    const text = clean(raw["text"], 200) || `Changed ${changes.length === 1 ? "1 widget" : `${changes.length} widgets`}.`;
    const success = { outcome: "changes" as const, text, dashboard: v.ok ? v.value : after, changes, restored };
    if (issues.length > 0) {
      const added = addedIn(changes);
      if (!target && issues.length === newFaults && changes.length > 0 && fresh.length === 0 && (!salvage || added > salvage.added)) salvage = { ...success, added };
      return { issues: issues.slice(0, 50) };
    }
    if (fresh.length > 0) return { issues: fresh.slice(0, 50) };
    return { issues: [], success };
  };

  /** A change that leaves new widgets out says so in words of the code, not of the model. */
  const stored = ({ outcome, text, dashboard: d, changes, restored }: Extract<Success, { outcome: "changes" }>) => {
    const added = addedIn(changes);
    const dropped = Math.max(0, listed - added);
    const over = Math.max(0, listed - capacity);
    const broken = dropped - over;
    const said = [`Added ${added} of ${listed} widgets.`, ...(broken > 0 ? [`${broken} could not be built.`] : []), ...(over > 0 ? [`A dashboard can hold up to ${layoutRules.maxWidgets}.`] : [])].join(" ");
    return { outcome, text: dropped > 0 ? said : text, dashboard: d, changes, restored, dropped };
  };

  const engine = await runEngine<Success>({
    flow: "chat", provider, opts: ran ? afterSelection(opts, ran) : opts, first, emit,
    repair: (previousOutput, issues) => {
      // a repair has less room (the previous answer): it is fitted on the selection's schema again, so it leaves out no chosen table either
      const build = (s: SchemaInput) => buildPrompt({ kind: "chat-repair", ...commonFor(s), previousOutput, issues });
      const prompt = ran ? fitStepTwo(ran, input.message, build).prompt : build(schemaIn);
      if (prompt.stats.tablesIncluded === 0) throw new ModelError("prompt_too_large", NO_TABLE);
      return prompt;
    },
    evaluate,
  });
  const ended = engine.ended;
  const trace = ran && selTrace ? withSelection(engine.trace, { ...ran, trace: selTrace }) : engine.trace;
  const done = (r: ChatResult): ChatResult => {
    emit({ type: "done", status: r.status === "ok" ? r.outcome : r.status });
    return tag(r);
  };
  // no valid answer, and not because of Stop: keep what can be kept
  if (salvage && (ended.type === "exhausted" || (ended.type === "failed" && ended.error.code !== "cancelled"))) return done({ status: "ok", ...stored(salvage), trace });
  switch (ended.type) {
    case "success":
      return done({ status: "ok", ...(ended.value.outcome === "changes" ? stored(ended.value) : ended.value), trace });
    case "clarification":
      return done(clarifyResult(ended.clarification, trace));
    case "failed":
      return done({ status: "failed", error: ended.error, trace });
    case "exhausted":
      return done({ status: "failed", error: { code: "invalid_answer", message: "The answer is not valid.", issues: ended.issues }, trace });
  }
}
