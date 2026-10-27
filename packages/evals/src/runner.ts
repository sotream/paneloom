import { createPostgresAdapter, defaultLimits, type Connection, type Schema } from "@paneloom/data";
import { generateDashboard, type ModelProvider } from "@paneloom/model";
import { evaluateCheck, type CheckResult, type ChecksContext, type EvalOutcome } from "./checks.js";
import type { EvalCase } from "./cases.js";
import { EvalError } from "./errors.js";
import { summarize, type CaseResult, type EvalReport } from "./report.js";
import { seedSchemas } from "./schemas.js";
import { loadSeed } from "./seed.js";

export type RunOptions = {
  cases: EvalCase[];
  provider: ModelProvider | ((c: EvalCase) => ModelProvider);
  mode?: "static" | "execute";
  databaseUrl?: string;
  deterministic?: boolean;
  model?: string;
  generate?: Record<string, unknown>;
  signal?: AbortSignal;
  now?: () => number;
};

export async function runEvals(options: RunOptions): Promise<EvalReport> {
  const mode = options.mode ?? "static";
  if (mode !== "static" && mode !== "execute") throw new EvalError("invalid_options", "mode must be static or execute.");
  if (mode === "execute" && (typeof options.databaseUrl !== "string" || options.databaseUrl === "")) throw new EvalError("invalid_options", "Execute mode needs databaseUrl.");
  for (const c of options.cases) {
    if ((c.dataset !== "crm" && c.dataset !== "infra") || !Array.isArray(c.checks) || c.checks.length === 0) throw new EvalError("invalid_case", `The case ${String(c.id)} is not valid.`);
  }
  const now = options.now ?? (() => performance.now());
  const providerFor = (c: EvalCase) => (typeof options.provider === "function" ? options.provider(c) : options.provider);
  const adapter = createPostgresAdapter();
  const connections = new Map<string, { conn: Connection; schema: Schema }>();

  if (mode === "execute") for (const ds of new Set(options.cases.map((c) => c.dataset))) await loadSeed(options.databaseUrl as string, ds);
  const access = async (ds: string) => {
    let entry = connections.get(ds);
    if (!entry) {
      const conn = await adapter.connect({ url: options.databaseUrl as string, schema: `eval_${ds}` });
      entry = { conn, schema: await adapter.introspect(conn) };
      connections.set(ds, entry);
    }
    return entry;
  };

  const cases: CaseResult[] = [];
  let providerId = "unknown";
  let model = options.model;
  let deterministic = options.deterministic;
  let aborted = false;
  try {
    for (const c of options.cases) {
      if (options.signal?.aborted) {
        aborted = true;
        break;
      }
      const provider = providerFor(c);
      providerId = provider.id;
      deterministic ??= provider.id === "scripted";
      const started = now();
      const ctx: ChecksContext = {};
      if (mode === "execute")
        ctx.execute = async (widget) => {
          const { conn, schema } = await access(c.dataset);
          const res = await adapter.execute(conn, adapter.compile(widget.query, schema), { ...defaultLimits });
          return { columns: res.columns, rows: res.rows };
        };
      let result: CaseResult;
      try {
        const gen = await generateDashboard({
          request: c.prompt, schema: seedSchemas[c.dataset], source: c.dataset, provider,
          options: { ...(options.generate ?? {}), ...(options.signal ? { signal: options.signal } : {}) },
        });
        model ??= gen.trace.model;
        const outcome: EvalOutcome = { status: gen.status };
        if (gen.status === "ok" || gen.status === "partial") {
          outcome.dashboard = gen.dashboard;
          outcome.widgets = gen.widgets;
        }
        if (gen.status === "clarification") outcome.clarification = gen.clarification;
        const checks: CheckResult[] = [];
        for (const check of c.checks) checks.push(await evaluateCheck(check, outcome, ctx));
        result = {
          id: c.id, dataset: c.dataset, outcome: checks.some((k) => k.status === "failed") ? "failed" : "passed",
          result: gen.status, attempts: gen.trace.attempts.length, checks,
        };
      } catch (err) {
        result = { id: c.id, dataset: c.dataset, outcome: "error", result: null, attempts: 0, checks: [], error: { code: "run_failed", message: err instanceof Error ? err.message.slice(0, 200) : "The case could not run." } };
      }
      if (!deterministic) result.durationMs = Math.max(0, now() - started);
      cases.push(result);
    }
  } finally {
    for (const { conn } of connections.values()) await conn.close().catch(() => undefined);
  }
  const report: EvalReport = {
    reportVersion: 1, provider: providerId, model: model ?? "unknown", mode, deterministic: deterministic ?? false, summary: summarize(cases), cases,
  };
  if (aborted) report.aborted = true;
  return report;
}
