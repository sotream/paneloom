import type { FastifyInstance, FastifyReply } from "fastify";
import { editWidget, generateDashboard, ModelError } from "@paneloom/model";
import { markUnasked } from "./asked-filters.js";
import { laidOut } from "./model-layout.js";
import { audit, introspect, wantsRelations } from "./access.js";
import { modelTraceparent, reserveModelTokens, settleTokens } from "./budgets.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { addVersion, findDashboard, findSource, getSettings, insertDashboard, sourceOfAuthorized } from "./store.js";
import { withPromptRulesOf } from "./value-rules.js";
import { ApiError, actorOf, bodyObject, invalid, isUuid, type Issue } from "./util.js";

type Params = { id: string; widgetId: string };

function abortOnClose(reply: FastifyReply): AbortSignal {
  const ac = new AbortController();
  reply.raw.once("close", () => {
    if (!reply.raw.writableFinished) ac.abort();
  });
  return ac.signal;
}

function priorOf(body: Record<string, unknown>): number {
  const v = body["priorClarifications"];
  if (v === undefined) return 0;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 2) throw invalid([{ path: "/priorClarifications", message: "Must be an integer from 0 to 2." }]);
  return v;
}

const asInvalid = (err: unknown): never => {
  if (err instanceof ModelError && err.code === "invalid_input") throw invalid([{ path: "", message: err.message }]);
  throw err;
};

export function generateRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;
  const modelOptions = (includeSamples: boolean, prior: number, signal: AbortSignal, traceparent: string) => ({
    includeSamples,
    allowRemote: deps.config.model.allowRemote,
    priorClarifications: prior,
    signal,
    traceparent,
  });

  route("/api/v1/generate", {
    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["sourceId", "request", "priorClarifications"], ["sourceId", "request"]);
      const issues: Issue[] = [];
      if (!isUuid(body["sourceId"])) issues.push({ path: "/sourceId", message: "Must be a source id." });
      if (typeof body["request"] !== "string" || body["request"].trim() === "") issues.push({ path: "/request", message: "Must be a non-empty string." });
      const prior = priorOf(body);
      if (issues.length > 0) throw invalid(issues);
      const source = await findSource(pool, body["sourceId"] as string, { actor: req.actor, need: "use" });
      const reservation = await reserveModelTokens(deps, { kind: "generate", sourceId: source.id, dashboardId: null, text: body["request"] as string, traceId: req.traceId, actor: req.actor });
      const started = performance.now();
      let result: Awaited<ReturnType<typeof generateDashboard>> | undefined;
      try {
        const settings = await getSettings(pool);
        const signal = abortOnClose(reply);
        // `distinct`: how many values each column has, for the rule that a list filter is only for a column with at most 50 (a generation only: a stored dashboard is not re-judged by it)
        const schema = await withPromptRulesOf(deps, source, await introspect(deps, source, { samples: settings.includeSamples ? 5 : 0, values: settings.categoryValues, signals: settings.qualitySignals, distinct: true, redactColumns: settings.redactColumns, relations: wantsRelations(deps) }));
        result = await generateDashboard({
          request: body["request"] as string,
          schema,
          source: source.key,
          provider: deps.provider,
          options: { ...modelOptions(settings.includeSamples, prior, signal, modelTraceparent(req)), attempts: deps.config.model.generateAttempts },
        }).catch(asInvalid);
      } finally {
        await settleTokens(deps, reservation, result?.trace);
      }
      if (result.status === "ok" || result.status === "partial") {
        const typed = [body["request"] as string];
        result.dashboard = laidOut({ ...result.dashboard, widgets: result.dashboard.widgets.map((w) => markUnasked(w, undefined, typed)) });
      }
      let stored: { dashboardId: string; version: number } | undefined;
      if (result.status === "ok" || result.status === "partial") {
        const row = await insertDashboard(pool, source.id, result.dashboard, "generate", { request: body["request"] as string }, actorOf(req), deps.config.resourceAccessDefault);
        stored = { dashboardId: row.id, version: row.current_version };
      }
      await audit(deps, {
        kind: "generate", status: result.status, durationMs: performance.now() - started, sourceId: source.id,
        dashboardId: stored?.dashboardId ?? null, text: body["request"] as string, model: result.trace.model, promptIds: result.trace.promptIds, traceId: req.traceId, actor: req.actor,
      });
      return stored ? { ...result, ...stored } : result;
    },
  });

  route("/api/v1/dashboards/:id/widgets/:widgetId/edit", {
    POST: async (req, reply) => {
      const p = req.params as Params;
      const body = bodyObject(req.body, ["instruction", "priorClarifications"], ["instruction"]);
      if (typeof body["instruction"] !== "string" || body["instruction"].trim() === "") throw invalid([{ path: "/instruction", message: "Must be a non-empty string." }]);
      const prior = priorOf(body);
      const d = await findDashboard(pool, p.id, { actor: req.actor, need: "edit" });
      const source = await sourceOfAuthorized(pool, d, "use", req.actor);
      if (!d.document.widgets.some((w) => w.id === p.widgetId)) throw new ApiError(404, "widget_not_found", "No such widget.");
      const reservation = await reserveModelTokens(deps, { kind: "edit", sourceId: source.id, dashboardId: d.id, widgetId: p.widgetId, text: body["instruction"], traceId: req.traceId, actor: req.actor });
      const started = performance.now();
      let result: Awaited<ReturnType<typeof editWidget>> | undefined;
      try {
        const settings = await getSettings(pool);
        const signal = abortOnClose(reply);
        const schema = await withPromptRulesOf(deps, source, await introspect(deps, source, { samples: settings.includeSamples ? 5 : 0, values: settings.categoryValues, signals: settings.qualitySignals, redactColumns: settings.redactColumns, relations: wantsRelations(deps) }));
        result = await editWidget({
          dashboard: d.document,
          widgetId: p.widgetId,
          instruction: body["instruction"],
          schema,
          source: source.key,
          provider: deps.provider,
          options: modelOptions(settings.includeSamples, prior, signal, modelTraceparent(req)),
        }).catch(asInvalid);
      } finally {
        await settleTokens(deps, reservation, result?.trace);
      }
      let version: number | undefined;
      if (result.status === "ok") {
        const marked = markUnasked(result.widget, d.document.widgets.find((w) => w.id === p.widgetId), [body["instruction"]]);
        result.widget = marked;
        result.dashboard = laidOut({ ...result.dashboard, widgets: result.dashboard.widgets.map((w) => (w.id === marked.id ? marked : w)) }, d.document);
      }
      if (result.status === "ok") {
        // stored only while the layout revision is the one read when the edit began: a layout saved meanwhile is never lost
        if (!(await addVersion(pool, d.id, { version: d.current_version, layoutRevision: d.layout_revision }, result.dashboard, "edit", result.dashboard.title, { request: body["instruction"], widgetId: p.widgetId }, undefined, actorOf(req))))
          throw ((now) => new ApiError(409, "version_conflict", "The dashboard changed during the edit.", { currentVersion: now.current_version, currentLayoutRevision: now.layout_revision }))(await findDashboard(pool, d.id, { actor: req.actor, need: "view" }));
        version = d.current_version + 1;
      }
      await audit(deps, {
        kind: "edit", status: result.status, durationMs: performance.now() - started, sourceId: source.id, dashboardId: d.id,
        widgetId: p.widgetId, text: body["instruction"], model: result.trace.model, promptIds: result.trace.promptIds, traceId: req.traceId, actor: req.actor,
      });
      if (result.status === "ok") return { status: "ok", widget: result.widget, version, dashboard: result.dashboard, restored: result.restored, trace: result.trace, ...(result.selection && { selection: result.selection }) };
      return result;
    },
  });
}

