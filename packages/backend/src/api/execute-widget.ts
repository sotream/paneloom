import type { FastifyReply, FastifyRequest } from "fastify";
import type { Widget } from "@paneloom/catalog";
import { DataError, toSourceSchema, type PlanNode, type QueryResult, type Schema } from "@paneloom/data";
import { dateBounds, filterCompileOptions, filterRunQuery, trimFilterResult } from "./filter-run.js";
import { audit, introspect, wantsRelations, withSource } from "./access.js";
import { takeSourceQuery } from "./budgets.js";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import { getSettings, sourceOfAuthorized, type DashboardRow } from "./store.js";
import type { Runnable } from "./grants.js";
import { applyFilters, type ParsedFilter } from "./dashboard-filters.js";
import { countRefusedExtras, guardLimits, refusal } from "./cost-guard.js";
import { withValueRules } from "./value-rules.js";
import { runExtras, type RunFacts } from "./run-extras.js";
import { joinHints, type JoinHints } from "./join-hints.js";
import type { Actor } from "../auth/roles.js";
import { columnProblem, csvSchema } from "./replace.js";
import { ApiError } from "./util.js";

/** What a widget run may take beyond `QUERY_TIMEOUT` (connect, introspection, the answer): the run's hard maximum is `QUERY_TIMEOUT` plus this. */
const RUN_GRACE_MS = 20_000;

/** Gives up on `work` after `ms`: aborts it (the data layer then drops its sockets) and rejects with `timeout`. */
async function withRunDeadline<T>(ac: AbortController, ms: number, work: () => Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ac.abort();
      reject(new DataError("timeout", "The run took too long."));
    }, ms);
  });
  const running = work();
  running.catch(() => undefined); // when the deadline wins, the late failure is not reported
  try {
    return await Promise.race([running, expired]);
  } finally {
    clearTimeout(timer);
  }
}

/** What `executeWidget` needs of its caller: a route builds it with `callerOf`, a job from its service actor and its shutdown signal. */
export type ExecuteCaller = {
  traceId: string;
  actor: Actor | null;
  /** Registers `cb`, called when the caller goes away (a closed connection, a shutdown) before the work is done. */
  onAbort: (cb: () => void) => void;
};

export const callerOf = (req: FastifyRequest, reply: FastifyReply): ExecuteCaller => ({
  traceId: req.traceId,
  actor: req.actor,
  onAbort: (cb) => {
    reply.raw.once("close", () => {
      if (!reply.raw.writableFinished) cb();
    });
  },
});

export type ExecuteOptions = {
  /** The audit kind, and the metrics kind, of the call. */
  kind: "run" | "export" | "alert" | "report";
  /** The run asks for its extra single-row aggregates; an export runs the one query only. */
  extras: boolean;
  /** An export keeps the run slot until the caller releases it (the file is written while it is held). A run releases it when this returns. */
  holdSlot?: boolean;
  /** No index hints in the answer or the refusal: the caller has no `use` on the source (hints name tables and key columns from its relations). */
  noHints?: boolean;
  /** The `text` of the `ok` audit entry, from the result. */
  okText?: (result: QueryResult, source: SourceRow) => string;
};

export type Executed = {
  source: SourceRow;
  result: QueryResult;
  facts: RunFacts & { dataBounds?: { column: string; min: string | null; max: string | null } };
  effective: ReturnType<typeof applyFilters>;
  compiled: { sql: string; params: readonly unknown[] };
  /** Index hints of a joined run (the run route adds them to its answer); absent for an export and when there is nothing to say. */
  hints?: JoinHints;
  /** Gives the run slot back (the same call is safe twice). Called by this function itself unless `holdSlot` is set and the call succeeded. */
  release: () => void;
};

/**
 * The one place where a widget's query is run for a person: the run route and the export route both come here, so a check added here
 * (the hidden-column refusal, the slots, the source budget, the deadline, the row cap) applies to both. Takes a slot per actor and per source, one unit
 * of the source's hourly budget, applies the dashboard filters, compiles and executes, writes one audit entry of `opts.kind`, and maps a failure to its `ApiError`.
 * A client that closes the connection aborts the work.
 */
export async function executeWidget(
  deps: ApiDeps,
  caller: ExecuteCaller,
  d: Runnable<DashboardRow>,
  widget: Widget,
  filters: readonly ParsedFilter[],
  opts: ExecuteOptions,
): Promise<Executed> {
  const pool = deps.pool;
  const source = await sourceOfAuthorized(pool, d, "run");
  const started = performance.now();
  const ac = new AbortController();
  caller.onAbort(() => ac.abort());
  const entry = { kind: opts.kind, sourceId: source.id, dashboardId: d.id, widgetId: widget.id, traceId: caller.traceId, actor: caller.actor };
  // at most a few runs in flight per person and per source: the browser keeps to 4, this holds when a script does not.
  // A run over a cap is refused at once (it never waits), so the wait costs nothing of the deadline below, which starts with the work.
  const slot = deps.limits.runs.acquire(caller.actor?.id ?? "static", source.id);
  if (!slot.ok) {
    const limit = slot.by === "actor" ? "run_actor" : "run_source";
    deps.metrics.rateLimited(limit);
    deps.log.warn({ limit, actor: caller.actor?.id ?? "unknown" }, "rate limited");
    throw new ApiError(429, "rate_limited", undefined, {}, { "retry-after": "1" });
  }
  let keep = false;
  try {
    await takeSourceQuery(deps, entry);
    const done = (status: string, extra: { sql?: string; params?: unknown; text?: string; reason?: "query_rejected" } = {}) =>
      audit(deps, { ...entry, status, durationMs: performance.now() - started, ...extra });
    let compiled: { sql: string; params: readonly unknown[] } | undefined;
    // hints: only a run of a joined widget, with hints on; the guard reads the nodes of its one estimate (no second EXPLAIN), the extras ask for none
    const hinting = opts.kind === "run" && !opts.noHints && widget.component !== "Filter" && (widget.query.joins ?? []).length > 0 && deps.config.queryJoins.indexHintRows > 0;
    let planNodes: PlanNode[] | undefined;
    let hintContext: { schema: Schema; query: Widget["query"] } | undefined;
    try {
      let effective!: ReturnType<typeof applyFilters>;
      // the whole run, extras included, has a hard maximum: a source that stops answering cannot hold it (audit L5)
      const { result, facts } = await withRunDeadline(ac, deps.config.queryTimeoutMs + RUN_GRACE_MS, async () => {
        const settings = await getSettings(pool);
        // the flag on a hidden column: the compiler refuses a query that touches one (column_hidden)
        // the active value rules of the source, read now, so a rule added or removed changes the next run (value-rules)
        const schema = await withValueRules(deps, source, await introspect(deps, source, { redactColumns: settings.redactColumns, relations: wantsRelations(deps) }));
        const limits = { timeoutMs: deps.config.queryTimeoutMs, maxRows: deps.config.queryMaxRows, signal: ac.signal, ...guardLimits(deps, source.id) };
        const mainLimits = hinting ? { ...limits, ...guardLimits(deps, source.id, (nodes) => void (planNodes ??= nodes)) } : limits;
        // the widget's own query plus the dashboard filters that apply to it; the stored widget is not changed
        effective = applyFilters(widget, filters, schema, settings.redactColumns);
        const ran = effective.query === widget.query ? widget : { ...widget, query: effective.query };
        hintContext = { schema, query: ran.query };
        return withSource(deps, source, async (conn) => {
          const adapter = adapterFor(deps, source);
          compiled = adapter.compile(filterRunQuery(ran, ran.query, settings.redactColumns), schema, { ...filterCompileOptions(ran), maxJoins: deps.config.queryJoins.maxJoins });
          const raw = await adapter.execute(conn, compiled as never, mainLimits);
          const main = trimFilterResult(ran, ran.query.limit, raw);
          const bounds = dateBounds(ran, ran.query, raw, settings.redactColumns);
          // a few more single-row aggregates, in the same source call, within the run's remaining time; they never fail the run
          const extras = opts.extras
            ? await runExtras(countRefusedExtras(deps, adapter), conn, schema, ran, main, limits, { hidden: settings.redactColumns, widgets: d.document.widgets, stored: widget, deadline: started + limits.timeoutMs, ...(effective.dateRange && { dateRange: effective.dateRange }) })
            : {};
          return { result: main, facts: { ...extras, ...(bounds && { dataBounds: bounds }) } };
        });
      });
      await done("ok", { sql: compiled!.sql, params: compiled!.params, ...(opts.okText && { text: opts.okText(result, source) }) });
      keep = opts.holdSlot === true;
      const hints = hinting && hintContext ? joinHints(deps, { sourceType: source.type, schema: hintContext.schema, query: hintContext.query, nodes: planNodes, withView: false }) : undefined;
      return { source, result, facts, effective, compiled: compiled!, release: slot.release, ...(hints && { hints }) };
    } catch (err) {
      const extra = compiled ? { sql: compiled.sql, params: compiled.params } : {};
      if (err instanceof ApiError && err.code === "source_unreachable") {
        await done("unreachable", extra);
        throw err;
      }
      if (err instanceof ApiError && err.code === "query_timeout") {
        await done("timeout", extra);
        throw err;
      }
      if (err instanceof ApiError && err.code === "source_error") {
        await done("rejected", extra);
        throw err;
      }
      if (err instanceof DataError) {
        if (err.code === "timeout") {
          await done("timeout", extra);
          throw new ApiError(504, "query_timeout", "The query took too long.");
        }
        if (err.code === "too_expensive") {
          // the nodes ride in the error's details inside the process; only the suggested texts come out of them
          const nodes = Array.isArray(err.details?.["nodes"]) ? (err.details!["nodes"] as PlanNode[]) : undefined;
          const hints = hinting && hintContext ? joinHints(deps, { sourceType: source.type, schema: hintContext.schema, query: hintContext.query, nodes, withView: true }) : undefined;
          const r = refusal(deps, err, hints);
          deps.metrics.queryGuard("refused");
          await done("refused", { ...extra, text: r.text });
          throw r.error;
        }
        if (err.code === "cancelled") {
          await done("unreachable", extra);
          throw new ApiError(499, "bad_request");
        }
        if (err.code === "connection_failed" || err.code === "connection_closed") {
          await done("unreachable", extra);
          throw new ApiError(502, "source_unreachable", "The data source could not be reached.");
        }
        await done("rejected", { ...extra, reason: "query_rejected" });
        // which column no longer fits (the same check as the preview of a replacement), so the widget can say so; reads no data
        const schema = source.type === "csv" && source.dataset ? csvSchema(source.key, source.dataset.table, source.dataset.columns) : hintContext ? toSourceSchema(source.key, hintContext.schema) : undefined;
        // only for a database rejection (the compile passed) or a compile that found an unknown or retyped column: any other early failure (a hidden column,
        // joins off, an unknown table) says nothing about columns. A hidden column is dropped from the schema checked here, so it is never named, whatever refused the run.
        const columnAnswer = compiled !== undefined || err.code === "unknown_column" || err.code === "type_mismatch";
        let problem = schema && columnAnswer ? columnProblem(widget, schema) : undefined;
        if (problem) {
          // hidden by the Settings list (a bare name or table.column, matched by the column's name) or by the built-in pattern (the schema's own flag)
          const listed = (await getSettings(pool)).redactColumns.some((c) => c.split(".").pop() === problem!.column);
          if (listed || hintContext?.schema.tables.some((t) => t.columns.some((c) => c.redacted === true && c.name === problem!.column))) problem = undefined;
        }
        throw new ApiError(422, "query_rejected", `The query was rejected (${err.code}).`, { ...problem });
      }
      throw err;
    }
  } finally {
    if (!keep) slot.release();
  }
}
