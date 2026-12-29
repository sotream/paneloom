import { createPostgresAdapter, defaultLimits, type Connection, type Schema } from "@paneloom/data";
import { chatTurn, generateDashboard, modelErrorCodes, parseSelection, selectionPromptVersions, type ChatResponse, type GenerationResult, type ModelProvider, type Trace } from "@paneloom/model";
import { evaluateCheck, type CheckResult, type ChecksContext, type EvalOutcome } from "./checks.js";
import { categories, checkTables, datasets, tierOf, type EvalCase } from "./cases.js";
import { EvalError } from "./errors.js";
import { errorKey, summarize, type CaseResult, type CaseSelection, type EvalReport } from "./report.js";
import { schemaForCase } from "./schemas.js";
import { loadSeed } from "./seed.js";
import { hasMergedName } from "./merged-names.js";

export type RunOptions = {
  cases: EvalCase[];
  provider: ModelProvider | ((c: EvalCase) => ModelProvider);
  mode?: "static" | "execute";
  databaseUrl?: string;
  deterministic?: boolean;
  model?: string;
  generate?: Record<string, unknown>;
  /** Runs per case, 1 to 20 (default 1). */
  repeat?: number;
  /** Send the category values of the seeds, as the app does by default (default true); false measures the schema as it was before that feature. */
  categoryValues?: boolean;
  /** `false` runs without the data checks (rows, uniqueness, negative and zero flags) in the schema; the default sends them, as the app does. */
  qualitySignals?: boolean;
  /**
   * Debug only (`--debug-raw`): called for every model call of every run (passed ones too), with the model's own answer text.
   * The text goes nowhere else: never into the report.
   */
  onRaw?: (record: RawRecord) => void;
  signal?: AbortSignal;
  now?: () => number;
};

export type RawRecord = {
  case: string;
  /** The run of the case, from 0. */
  run: number;
  /** The call of the run: 0 is the table selection (the id of `selectionPromptVersions`, only when it ran), then the attempts from 1 (2 is the repair call, or a later attempt). */
  attempt: number;
  promptId: string | null;
  /** The outcome of the run: `passed`, `failed` or `error` (a provider failure, or a run that threw). */
  runOutcome: "passed" | "failed" | "error";
  /** The attempt as the flow saw it: valid, invalid, parse_error, clarification, provider_error; for the selection its outcome (tables, invalid, empty, timeout, ...). */
  attemptOutcome: string | null;
  /** The parse error code of the attempt, or the number of validation issues. */
  errorCode: string | null;
  issueCount: number | null;
  /** The failing checks and the issue codes of the run (`check:<type>` for a check). */
  failing: string[];
  /** The text the model answered, null when the call failed before an answer. */
  text: string | null;
};

type FinishReason = ChatResponse["finishReason"];
type Turn = GenerationResult & { chat?: NonNullable<EvalOutcome["chat"]>; /** New widgets the turn left out: the run fails, whatever the checks say. */ dropped?: number };

/** One turn of a chat case, in the shape of a generation, so that the run and its checks are the same code. */
async function chatCase(c: EvalCase, provider: ModelProvider, schema: ReturnType<typeof schemaForCase>, generate: Record<string, unknown>, signal: AbortSignal | undefined): Promise<Turn> {
  const setup = c.chat!;
  const { attempts: _attempts, ...rest } = generate;
  const options = { ...(provider.id === "scripted" ? { callTimeoutMs: 300 } : {}), ...rest };
  void _attempts;
  const r = await chatTurn({
    message: c.prompt, history: setup.history ?? [], dashboard: setup.dashboard, ...(setup.widgetId ? { widgetId: setup.widgetId } : {}), schema, source: c.dataset, provider,
    options: { ...options, ...(c.includeSamples ? { includeSamples: true } : {}), ...(signal ? { signal } : {}) },
  });
  const selection = r.selection ? { selection: r.selection } : {};
  if (r.status === "failed") return { status: "failed", error: r.error, trace: r.trace as Trace, ...selection };
  const before = setup.dashboard;
  const kept = (d: typeof before) => d.widgets.map((w, index) => ({ index, id: w.id, component: w.component, status: "ok" as const }));
  if (r.outcome === "clarify") return { status: "clarification", clarification: r.clarification, trace: r.trace, chat: { outcome: "clarify", changes: [], widgetIds: [], before }, ...selection };
  const after = r.outcome === "changes" ? r.dashboard : before;
  return {
    status: "ok", dashboard: after, widgets: kept(after), trace: r.trace, ...selection, ...(r.outcome === "changes" && r.dropped > 0 ? { dropped: r.dropped } : {}),
    chat: { outcome: r.outcome, changes: r.outcome === "changes" ? r.changes : [], widgetIds: r.outcome === "propose_remove" ? r.widgetIds : [], before },
  };
}

export async function runEvals(options: RunOptions): Promise<EvalReport> {
  const mode = options.mode ?? "static";
  if (mode !== "static" && mode !== "execute") throw new EvalError("invalid_options", "mode must be static or execute.");
  if (mode === "execute" && (typeof options.databaseUrl !== "string" || options.databaseUrl === "")) throw new EvalError("invalid_options", "Execute mode needs databaseUrl.");
  for (const c of options.cases) {
    if (!(datasets as readonly string[]).includes(c.dataset) || !(categories as readonly string[]).includes(c.category) || !Array.isArray(c.checks) || c.checks.length === 0) throw new EvalError("invalid_case", `The case ${String(c.id)} is not valid.`);
    checkTables(c);
  }
  const repeat = options.repeat ?? 1;
  if (!Number.isInteger(repeat) || repeat < 1 || repeat > 20) throw new EvalError("invalid_options", "repeat must be an integer from 1 to 20.");
  const now = options.now ?? (() => performance.now());
  const providerFor = (c: EvalCase) => (typeof options.provider === "function" ? options.provider(c) : options.provider);
  const adapter = createPostgresAdapter();
  const connections = new Map<string, { conn: Connection; schema: Schema }>();

  if (mode === "execute") for (const ds of new Set(options.cases.map((c) => c.dataset))) await loadSeed(options.databaseUrl as string, ds);
  const access = async (ds: string) => {
    let entry = connections.get(ds);
    if (!entry) {
      const conn = await adapter.connect({ url: options.databaseUrl as string, schema: `eval_${ds}` });
      entry = { conn, schema: await adapter.introspect(conn, { relations: true }) };
      connections.set(ds, entry);
    }
    return entry;
  };

  const cases: CaseResult[] = [];
  let providerId = "unknown";
  let model = options.model;
  let deterministic = options.deterministic;
  let aborted = false;
  const skipped: string[] = [];
  const prompts = new Set<string>();
  try {
    for (const c of options.cases) {
      if (options.signal?.aborted) {
        aborted = true;
        break;
      }
      const provider = providerFor(c);
      if (c.offlineOnly && provider.id !== "scripted") {
        skipped.push(c.id);
        continue;
      }
      providerId = provider.id;
      deterministic ??= provider.id === "scripted";
      const runsOf: CaseResult[] = [];
      const issueCodes: Record<string, number> = {};
      const tokens: { input: number; output: number; cacheRead?: number } = { input: 0, output: 0 };
      const selRuns: { sel: NonNullable<Trace["selection"]>; step2: number }[] = [];
      const errorCodes: Record<string, number> = {};
      const count = (code: string) => {
        issueCodes[code] = (issueCodes[code] ?? 0) + 1;
      };
      const started = now();
      for (let run = 0; run < repeat; run++) {
        if (options.signal?.aborted) {
          aborted = true;
          break;
        }
        const ctx: ChecksContext = {};
        if (mode === "execute")
          ctx.execute = async (widget) => {
            const { conn, schema } = await access(c.dataset);
            // a case with value rules runs its widgets through them, as the app does: the compiler's `CASE` is applied
            const rules = c.valueRules?.map(({ table, column, name, values }) => ({ table, column, name, values }));
            const res = await adapter.execute(conn, adapter.compile(widget.query, rules ? { ...schema, valueRules: rules } : schema, { distinct: widget.component === "Filter" }), { ...defaultLimits });
            return { columns: res.columns, rows: res.rows };
          };
        let one: CaseResult;
        const runCodes: string[] = [];
        const note = (code: string) => {
          count(code);
          runCodes.push(code);
        };
        // the answers of this run, one entry per call in the order the calls start (null until the call answers, and when it fails):
        // the table selection's answer, when it ran, is the first; --debug-raw writes them, and selection_chosen_includes reads the first
        const calls: { text: string | null; finishReason?: FinishReason }[] = [];
        // the messages of every call, for `prompt_has` and `prompt_lacks`
        const sent: string[] = [];
        const runProvider: ModelProvider = {
          ...provider,
          chat: async (request, call) => {
            const k = calls.push({ text: null }) - 1;
            sent.push(request.messages.map((m) => m.content).join("\n"));
            const r = await provider.chat(request, call);
            calls[k] = { text: r.text, ...(r.finishReason === undefined ? {} : { finishReason: r.finishReason }) };
            return r;
          },
        };
        // a scripted run lowers the call limit, so a case whose selection call never answers (`selectionTimeout`) does not wait 30 s; scripted calls are instant
        const scriptedLimits = provider.id === "scripted" ? { callTimeoutMs: 300 } : {};
        try {
          const schema = schemaForCase(c, { ...(options.categoryValues === undefined ? {} : { categoryValues: options.categoryValues }), ...(options.qualitySignals === undefined ? {} : { qualitySignals: options.qualitySignals }) });
          const gen: Turn = c.chat
            ? await chatCase(c, runProvider, schema, options.generate ?? {}, options.signal)
            : await generateDashboard({
                request: c.prompt, schema, source: c.dataset, provider: runProvider,
                options: { ...scriptedLimits, ...(options.generate ?? {}), ...(c.includeSamples ? { includeSamples: true } : {}), ...(options.signal ? { signal: options.signal } : {}) },
              });
          model ??= gen.trace.model;
          for (const id of gen.trace.promptIds) prompts.add(id);
          for (const a of gen.trace.attempts) {
            tokens.input += a.usage?.inputTokens ?? 0;
            tokens.output += a.usage?.outputTokens ?? 0;
            if (a.usage?.cacheReadTokens) tokens.cacheRead = (tokens.cacheRead ?? 0) + a.usage.cacheReadTokens;
          }
          const ts = gen.trace.selection;
          if (ts) {
            selRuns.push({ sel: ts, step2: Math.max(0, ...gen.trace.attempts.map((a) => a.promptChars)) });
            tokens.input += ts.usage?.inputTokens ?? 0;
            tokens.output += ts.usage?.outputTokens ?? 0;
            if (ts.usage?.cacheReadTokens) tokens.cacheRead = (tokens.cacheRead ?? 0) + ts.usage.cacheReadTokens;
          }
          // a partial answer with every widget in error is a failure, whatever the generator calls it
          const status = gen.status === "partial" && gen.widgets.every((w) => w.status === "error") ? "failed" : gen.status;
          // the tables the model itself named in its selection answer (not the neighbours, bridges or pinned tables the code adds); the trace keeps counts only
          const chosenOf = (): string[] => {
            const first = calls[0];
            if (ts?.outcome !== "tables" || !first?.text) return [];
            const parsed = parseSelection(first.text, first.finishReason, schema.tables.map((t) => t.name), true);
            return parsed.kind === "tables" ? parsed.chosen : [];
          };
          const outcome: EvalOutcome = { status, prompts: sent, ...(gen.selection ? { selection: { ...gen.selection, chosen: chosenOf() } } : {}) };
          if (gen.status === "ok" || gen.status === "partial") {
            outcome.dashboard = gen.dashboard;
            outcome.widgets = gen.widgets;
          }
          if (gen.status === "clarification") outcome.clarification = gen.clarification;
          if (gen.chat) outcome.chat = gen.chat;
          // a provider failure (the final result only) is an error run, not a model miss: no checks
          const providerFailure = gen.status === "failed" && (modelErrorCodes as readonly string[]).includes(gen.error.code) ? gen.error : undefined;
          const checks: CheckResult[] = [];
          if (!providerFailure) for (const check of c.checks) checks.push(await evaluateCheck(check, outcome, ctx));
          const failedRun = !!gen.dropped || checks.some((k) => k.status === "failed");
          // a signal beside the outcome, never a check: counts only (execute mode, judged runs)
          let merged = false;
          if (mode === "execute" && !providerFailure && outcome.dashboard) {
            const { conn, schema: dbSchema } = await access(c.dataset);
            for (const w of outcome.dashboard.widgets)
              merged ||= await hasMergedName(w, dbSchema, async (q) => {
                const res = await adapter.execute(conn, adapter.compile(q as never, dbSchema), { ...defaultLimits });
                return { columns: res.columns, rows: res.rows };
              });
          }
          one = {
            id: c.id, dataset: c.dataset, category: c.category, outcome: providerFailure ? "error" : failedRun ? "failed" : "passed",
            result: status, attempts: gen.trace.attempts.length, checks, runs: 1, passedRuns: failedRun || providerFailure ? 0 : 1, issueCodes: {},
            ...(providerFailure ? { error: { code: providerFailure.code, message: providerFailure.message, ...(providerFailure.status !== undefined ? { status: providerFailure.status } : {}), ...(providerFailure.providerCode !== undefined ? { providerCode: providerFailure.providerCode } : {}) } } : {}),
            ...(merged ? { mergedNames: 1 } : {}),
          };
          if (providerFailure) {
            const key = errorKey(providerFailure);
            errorCodes[key] = (errorCodes[key] ?? 0) + 1;
          }
          else if (failedRun) {
            if (gen.status === "failed") {
              note(gen.error.code);
              for (const i of gen.error.issues ?? []) note(i.code);
            } else if (gen.status === "partial") {
              for (const w of gen.widgets) for (const i of w.issues ?? []) note(i.code);
            }
            if (gen.dropped) note("widgets_dropped");
            for (const k of checks) if (k.status === "failed") note(`check:${k.type}`);
          }
          if (options.onRaw) {
            const failing = [...new Set([...(providerFailure ? [providerFailure.code] : []), ...runCodes, ...gen.trace.attempts.flatMap((a) => (a.errorCode ? [a.errorCode] : []))])];
            // the selection call is a call of its own, so the attempts start at the second answer; a call with no trace entry has nulls
            const shift = ts ? 1 : 0;
            calls.forEach(({ text }, i) => {
              const sel = ts && i === 0 ? ts : undefined;
              const a = sel ? undefined : gen.trace.attempts[i - shift];
              options.onRaw!({
                case: c.id, run, attempt: sel ? 0 : i + 1 - shift, promptId: (sel ?? a)?.promptId ?? null, runOutcome: one.outcome as RawRecord["runOutcome"],
                attemptOutcome: (sel ?? a)?.outcome ?? null, errorCode: (sel ?? a)?.errorCode ?? null, issueCount: a?.issueCount ?? null, failing, text,
              });
            });
          }
        } catch (err) {
          // no trace here: the medium and heavy tiers always select (their schemas do not fit), so their first call is the selection
          const selected = tierOf(c.dataset) !== "simple";
          calls.forEach(({ text }, i) =>
            options.onRaw?.({
              case: c.id, run, attempt: selected ? i : i + 1, promptId: selected && i === 0 ? `select@${selectionPromptVersions.select}` : null, runOutcome: "error", attemptOutcome: null, errorCode: "run_failed", issueCount: null, failing: ["run_failed"], text,
            }),
          );
          one = { id: c.id, dataset: c.dataset, category: c.category, outcome: "error", result: null, attempts: 0, checks: [], runs: 1, passedRuns: 0, issueCodes: {}, error: { code: "run_failed", message: err instanceof Error ? err.message.slice(0, 200) : "The case could not run." } };
          errorCodes["run_failed"] = (errorCodes["run_failed"] ?? 0) + 1;
        }
        runsOf.push(one);
      }
      if (runsOf.length === 0) continue;
      // one entry per case: the first failed run, else the first errored run, else the last pass (a miss is never hidden behind an error)
      const stand = runsOf.find((r) => r.outcome === "failed") ?? runsOf.find((r) => r.outcome === "error") ?? (runsOf[runsOf.length - 1] as CaseResult);
      const erroredRuns = runsOf.filter((r) => r.outcome === "error").length;
      const result: CaseResult = { ...stand, runs: runsOf.length, passedRuns: runsOf.reduce((a, r) => a + r.passedRuns, 0), issueCodes, tokens };
      const mergedRuns = runsOf.reduce((a, r) => a + (r.mergedNames ?? 0), 0);
      if (mergedRuns > 0) result.mergedNames = mergedRuns;
      if (erroredRuns > 0) {
        result.erroredRuns = erroredRuns;
        result.errorCodes = errorCodes;
      }
      const anyOf = c.checks.flatMap((k, idx) => {
        if (k.type !== "any_of") return [];
        const held: number[] = (Array.isArray(k["of"]) ? (k["of"] as unknown[]) : []).map(() => 0);
        let none = 0;
        let judged = 0;
        for (const r of runsOf) {
          const res = r.outcome === "error" ? undefined : r.checks[idx];
          if (!res) continue;
          judged++;
          if (res.status === "failed") none++;
          else if (res.alternative !== undefined && held[res.alternative - 1] !== undefined) held[res.alternative - 1]!++;
        }
        return judged === 0 ? [] : [{ check: idx + 1, held, none }];
      });
      if (anyOf.length > 0) result.anyOf = anyOf;
      if (!deterministic) result.durationMs = Math.max(0, now() - started);
      if (selRuns.length > 0) {
        const sel: CaseSelection = {
          runs: selRuns.length,
          via: { model: 0, filter: 0, order: 0, clarification: 0 },
          catalogChars: Math.max(...selRuns.map((r) => r.sel.promptChars)),
          catalogTokensEst: Math.ceil(Math.max(...selRuns.map((r) => r.sel.promptChars)) / 3),
          step2Chars: Math.max(...selRuns.map((r) => r.step2)),
          selectionTokens: selRuns.reduce((a, r) => a + (r.sel.usage?.inputTokens ?? 0) + (r.sel.usage?.outputTokens ?? 0), 0),
        };
        for (const r of selRuns) sel.via[r.sel.outcome === "clarification" ? "clarification" : r.sel.via]++;
        if (!deterministic) {
          const d = selRuns.map((r) => r.sel.durationMs).sort((a, b) => a - b);
          sel.medianSelectionMs = d[Math.floor((d.length - 1) / 2)]!;
          sel.maxSelectionMs = d[d.length - 1]!;
        }
        result.selection = sel;
      }
      cases.push(result);
    }
  } finally {
    for (const { conn } of connections.values()) await conn.close().catch(() => undefined);
  }
  const report: EvalReport = {
    reportVersion: 1, provider: providerId, model: model ?? "unknown", mode, deterministic: deterministic ?? false, summary: summarize(cases), cases,
    repeat, promptVersions: [...prompts].sort(), categoryValues: options.categoryValues !== false, qualitySignals: options.qualitySignals !== false,
  };
  if (skipped.length > 0) report.skipped = skipped;
  if (aborted) report.aborted = true;
  return report;
}
