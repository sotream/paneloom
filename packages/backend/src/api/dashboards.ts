import { dateBounds, filterCompileOptions, filterRunQuery, trimFilterResult } from "./filter-run.js";
import type { FastifyInstance } from "fastify";
import { DataError, displaySql } from "@paneloom/data";
import { buildForAiParts, sqlForReading, type RequestLine } from "../copy.js";
import { audit, checkDocument, insertAudit, introspect, withSource } from "./access.js";
import { takeSourceQuery } from "./budgets.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { addVersion, dashboardView, findDashboard, findSource, getSettings, insertDashboard, layoutSummary, readDocument, type VersionChange } from "./store.js";
import { applyFilters, parseFilters } from "./dashboard-filters.js";
import { countRefusedExtras, guardLimits, refusal } from "./cost-guard.js";
import { runExtras } from "./run-extras.js";
import { ApiError, actorOf, bodyObject, invalid, isRecord, isUuid } from "./util.js";

type Params = { id: string; widgetId?: string; version?: string };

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

/** A request as the history shows it: at most 80 characters. */
const cut = (text: string): string => (text.length > 80 ? `${text.slice(0, 79)}…` : text);

/** Versions read to find who pinned a field. */
const CHOICES_SCAN = 200;

const ACTIONS = ["edit", "pin", "unpin", "undo"] as const;
const WIDGET_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const FIELD = /^(?:title|polarity|sort|polarity:[a-z][a-z0-9_]{0,62})$/;
// eslint-disable-next-line no-control-regex -- rejecting control characters is the point
const UNSAFE = new RegExp("[\\u0000-\\u001F\\u007F\\u2028\\u2029\\u200B-\\u200D\\uFEFF\\u202A-\\u202E\\u2066-\\u2069]");

/** The optional `change` of a save or a revert: a closed shape, a widget of the saved document, or a 400. */
function readChange(value: unknown, doc: { widgets: { id: string }[] }): VersionChange | undefined {
  if (value === undefined) return undefined;
  const bad = (path: string, message: string) => invalid([{ path: `/change${path}`, message }]);
  if (!isRecord(value)) throw bad("", "Must be an object.");
  for (const k of Object.keys(value)) if (!["widgetId", "action", "field", "value"].includes(k)) throw bad(`/${k}`, "Unknown key.");
  const { widgetId, action, field, value: text } = value;
  if (typeof widgetId !== "string" || !WIDGET_ID.test(widgetId) || !doc.widgets.some((w) => w.id === widgetId)) throw bad("/widgetId", "Must be the id of a widget of the dashboard.");
  if (typeof action !== "string" || !(ACTIONS as readonly string[]).includes(action)) throw bad("/action", `Must be one of ${ACTIONS.join(", ")}.`);
  if (field !== undefined && (typeof field !== "string" || !FIELD.test(field))) throw bad("/field", "Must be title, polarity, sort or polarity:<alias>.");
  if (text !== undefined && (typeof text !== "string" || text.length < 1 || text.length > 80 || UNSAFE.test(text))) throw bad("/value", "Must be a text of 1 to 80 characters without control characters.");
  return { widgetId, action: action as VersionChange["action"], ...(field !== undefined && { field: field as string }), ...(text !== undefined && { value: text as string }) };
}

export function dashboardRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;

  route("/api/v1/dashboards", {
    GET: async (req) => {
      const sourceId = (req.query as Record<string, unknown>)["sourceId"];
      if (sourceId !== undefined && !isUuid(sourceId)) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
      const { rows } = await pool.query(
        `SELECT d.id, d.source_id, d.title, d.current_version, d.updated_at, v.document
           FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version
          ${sourceId === undefined ? "" : "WHERE d.source_id = $1"} ORDER BY d.updated_at DESC, d.id`,
        sourceId === undefined ? [] : [sourceId],
      );
      return {
        dashboards: rows.map((r) => {
          // a stored document that no longer reads must not take the whole list down: it is listed with no thumbnail
          let summary: ReturnType<typeof layoutSummary> = { layout: [], widgetCount: 0 };
          try {
            summary = layoutSummary(readDocument(r.document));
          } catch {
            // see above
          }
          return { id: r.id, sourceId: r.source_id, title: r.title, version: r.current_version, updatedAt: (r.updated_at as Date).toISOString(), ...summary };
        }),
      };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["sourceId", "dashboard"], ["sourceId", "dashboard"]);
      if (!isUuid(body["sourceId"])) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
      const source = await findSource(pool, body["sourceId"]);
      const doc = await checkDocument(deps, source, body["dashboard"]);
      return reply.code(201).send(dashboardView(await insertDashboard(pool, source.id, doc, "create", undefined, actorOf(req))));
    },
  });

  route("/api/v1/dashboards/:id", {
    GET: async (req) => dashboardView(await findDashboard(pool, (req.params as Params).id)),
    PUT: async (req) => {
      const id = (req.params as Params).id;
      const body = bodyObject(req.body, ["baseVersion", "dashboard", "change"], ["baseVersion", "dashboard"]);
      const base = body["baseVersion"];
      if (typeof base !== "number" || !Number.isInteger(base) || base < 1) throw invalid([{ path: "/baseVersion", message: "Must be a positive integer." }]);
      const current = await findDashboard(pool, id);
      if (base !== current.current_version)
        throw new ApiError(409, "version_conflict", "The dashboard changed since this version.", { currentVersion: current.current_version });
      const doc = await checkDocument(deps, await findSource(pool, current.source_id), body["dashboard"]);
      const change = readChange(body["change"], doc);
      if (!(await addVersion(pool, id, base, doc, "save", doc.title, undefined, change, actorOf(req)))) {
        const now = await findDashboard(pool, id);
        throw new ApiError(409, "version_conflict", "The dashboard changed since this version.", { currentVersion: now.current_version });
      }
      return dashboardView(await findDashboard(pool, id));
    },
    DELETE: async (req, reply) => {
      const d = await findDashboard(pool, (req.params as Params).id);
      const started = performance.now();
      // the row and its audit entry go together, as when a source is deleted
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const gone = await client.query("DELETE FROM dashboards WHERE id = $1", [d.id]);
        if (gone.rowCount === 0) throw new ApiError(404, "dashboard_not_found", "No such dashboard.");
        await insertAudit(client, { kind: "delete", status: "ok", durationMs: performance.now() - started, sourceId: d.source_id, dashboardId: d.id, text: `Deleted dashboard ${d.title}`, traceId: req.traceId, actor: req.actor });
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
      return reply.code(204).send();
    },
  });

  route("/api/v1/dashboards/:id/versions", {
    GET: async (req) => {
      const d = await findDashboard(pool, (req.params as Params).id);
      const wanted = (req.query as Record<string, unknown>)["widgetId"];
      if (wanted !== undefined && (typeof wanted !== "string" || !WIDGET_ID.test(wanted))) throw invalid([{ path: "/widgetId", message: "Must be a widget id." }]);
      // a widget's versions: those that changed it (a manual change or an AI edit) and the generation that created it
      const { rows } = await pool.query(
        `SELECT version, reason, created_at, request, widget_id, change FROM dashboard_versions
          WHERE dashboard_id = $1
            AND ($2::text IS NULL OR change->>'widgetId' = $2 OR widget_id = $2 OR (reason = 'generate' AND document->'widgets' @> jsonb_build_array(jsonb_build_object('id', $2::text))))
          ORDER BY version DESC`,
        [d.id, wanted ?? null],
      );
      return {
        versions: rows.map((r) => ({
          version: r.version,
          reason: r.reason,
          createdAt: (r.created_at as Date).toISOString(),
          widgetId: ((r.change as VersionChange | null)?.widgetId ?? r.widget_id ?? null) as string | null,
          change: (r.change as VersionChange | null) ?? null,
          ...(r.request !== null && { request: cut(r.request as string) }),
        })),
      };
    },
  });

  route("/api/v1/dashboards/:id/versions/:version", {
    GET: async (req) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id);
      const v = /^[0-9]+$/.test(p.version ?? "") ? Number(p.version) : 0;
      const { rows } = await pool.query("SELECT version, reason, created_at, document FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [d.id, v]);
      if (!rows[0]) throw new ApiError(404, "version_not_found", "No such version.");
      return { version: rows[0].version, reason: rows[0].reason, createdAt: (rows[0].created_at as Date).toISOString(), dashboard: readDocument(rows[0].document) };
    },
  });

  route("/api/v1/dashboards/:id/revert", {
    POST: async (req) => {
      const id = (req.params as Params).id;
      const body = bodyObject(req.body, ["toVersion", "change"], ["toVersion"]);
      const to = body["toVersion"];
      if (typeof to !== "number" || !Number.isInteger(to) || to < 1) throw invalid([{ path: "/toVersion", message: "Must be a positive integer." }]);
      for (let attempt = 0; attempt < 3; attempt++) {
        const d = await findDashboard(pool, id);
        const { rows } = await pool.query<{ document: unknown }>("SELECT document FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, to]);
        if (!rows[0]) throw new ApiError(404, "version_not_found", "No such version.");
        const doc = readDocument(rows[0].document); // an old document is migrated, so the new version is written as version 2
        const change = readChange(body["change"], doc);
        if (await addVersion(pool, id, d.current_version, doc, "revert", doc.title, undefined, change, actorOf(req))) break;
        if (attempt === 2) throw new ApiError(409, "version_conflict", "The dashboard changed during the revert.", { currentVersion: (await findDashboard(pool, id)).current_version });
      }
      return dashboardView(await findDashboard(pool, id));
    },
  });

  // Text for a person or another AI tool. The query is compiled and never executed; only the schema is read from the source.
  // Who pinned each pinned path of a widget: the actor of the oldest version of the unbroken run, ending now, in which the path is pinned.
  // Only `you` and `label` leave the server, never an id.
  route("/api/v1/dashboards/:id/widgets/:widgetId/choices", {
    GET: async (req) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id);
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      const pins = widget.pinned ?? [];
      if (pins.length === 0) return { pinned: [] };
      const { rows } = await pool.query<{ version: number; actor_id: string | null; actor_label: string | null; pinned: unknown }>(
        `SELECT v.version, v.actor_id, v.actor_label,
                (SELECT w->'pinned' FROM jsonb_array_elements(v.document->'widgets') w WHERE w->>'id' = $2 LIMIT 1) AS pinned
           FROM dashboard_versions v WHERE v.dashboard_id = $1 ORDER BY v.version DESC LIMIT ${CHOICES_SCAN}`,
        [d.id, p.widgetId],
      );
      const holds = (r: (typeof rows)[number], path: string) => Array.isArray(r.pinned) && (r.pinned as unknown[]).includes(path);
      return {
        pinned: pins.map((path) => {
          let start = -1;
          while (start + 1 < rows.length && holds(rows[start + 1]!, path)) start++;
          const first = rows[start];
          // the run reaches the oldest version scanned: it began there only if that is version 1
          const known = first !== undefined && (start + 1 < rows.length || first.version === 1);
          const by = known && first.actor_id !== null ? { you: first.actor_id === req.actor?.id, label: first.actor_label ?? "" } : null;
          return { path, by };
        }),
      };
    },
  });

  route("/api/v1/dashboards/:id/widgets/:widgetId/copy", {
    POST: async (req) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id);
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      const filters = parseFilters(req.body, d.document.widgets);
      const source = await findSource(pool, d.source_id);
      const settings = await getSettings(pool);
      const schema = await introspect(deps, source, { redactColumns: settings.redactColumns });
      const effective = applyFilters(widget, filters, schema, settings.redactColumns);
      let compiled;
      try {
        compiled = deps.adapter.compile(filterRunQuery(widget, effective.query, settings.redactColumns), schema, filterCompileOptions(widget));
      } catch (err) {
        if (err instanceof DataError) throw new ApiError(422, "query_rejected", `The query was rejected (${err.code}).`);
        throw err;
      }
      const { rows } = await pool.query<{ request: string; widget_id: string | null }>(
        "SELECT request, widget_id FROM dashboard_versions WHERE dashboard_id = $1 AND version <= $2 AND request IS NOT NULL AND (widget_id IS NULL OR widget_id = $3) ORDER BY version",
        [d.id, d.current_version, widget.id],
      );
      const requests: RequestLine[] = rows.map((r) => ({ kind: r.widget_id === null ? "request" : "edit", text: r.request }));
      const sql = sqlForReading(compiled, source.type === "csv" ? schema.namespace : undefined);
      const { forAi, parts } = buildForAiParts({
        widget, sql, sourceName: source.name, schema, redactColumns: settings.redactColumns, requests,
        dashboardFilters: effective.result?.applied.map((a) => a.text) ?? [],
      });
      return { forAi, sql, parts };
    },
  });

  route("/api/v1/dashboards/:id/widgets/:widgetId/run", {
    POST: async (req, reply) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id);
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      // validated before a budget unit is taken or anything runs
      const filters = parseFilters(req.body, d.document.widgets);
      const source = await findSource(pool, d.source_id);
      const started = performance.now();
      const ac = new AbortController();
      reply.raw.once("close", () => {
        if (!reply.raw.writableFinished) ac.abort();
      });
      const entry = { kind: "run" as const, sourceId: source.id, dashboardId: d.id, widgetId: widget.id, traceId: req.traceId, actor: req.actor };
      // at most a few runs in flight per person and per source: the browser keeps to 4, this holds when a script does not.
      // A run over a cap is refused at once (it never waits), so the wait costs nothing of the deadline below, which starts with the work.
      const slot = deps.limits.runs.acquire(req.actor?.id ?? "static", source.id);
      if (!slot.ok) {
        const limit = slot.by === "actor" ? "run_actor" : "run_source";
        deps.metrics.rateLimited(limit);
        deps.log.warn({ limit, actor: req.actor?.id ?? "unknown" }, "rate limited");
        throw new ApiError(429, "rate_limited", undefined, {}, { "retry-after": "1" });
      }
      try {
        await takeSourceQuery(deps, entry);
        const done = (status: string, extra: { sql?: string; params?: unknown; text?: string } = {}) =>
          audit(deps, { ...entry, status, durationMs: performance.now() - started, ...extra });
        let compiled: { sql: string; params: readonly unknown[] } | undefined;
        try {
          let effective!: ReturnType<typeof applyFilters>;
          // the whole run, extras included, has a hard maximum: a source that stops answering cannot hold it (audit L5)
          const { result, facts } = await withRunDeadline(ac, deps.config.queryTimeoutMs + RUN_GRACE_MS, async () => {
            const settings = await getSettings(pool);
            // the flag on a hidden column: the compiler refuses a query that touches one (column_hidden)
            const schema = await introspect(deps, source, { redactColumns: settings.redactColumns });
            const limits = { timeoutMs: deps.config.queryTimeoutMs, maxRows: deps.config.queryMaxRows, signal: ac.signal, ...guardLimits(deps, source.id) };
            // the widget's own query plus the dashboard filters that apply to it; the stored widget is not changed
            effective = applyFilters(widget, filters, schema, settings.redactColumns);
            const ran = effective.query === widget.query ? widget : { ...widget, query: effective.query };
            return withSource(deps, source, async (conn) => {
              compiled = deps.adapter.compile(filterRunQuery(ran, ran.query, settings.redactColumns), schema, filterCompileOptions(ran));
              const raw = await deps.adapter.execute(conn, compiled as never, limits);
              const main = trimFilterResult(ran, ran.query.limit, raw);
              const bounds = dateBounds(ran, ran.query, raw, settings.redactColumns);
              // a few more single-row aggregates, in the same source call, within the run's remaining time; they never fail the run
              const extras = await runExtras(countRefusedExtras(deps, deps.adapter), conn, schema, ran, main, limits, { hidden: settings.redactColumns, deadline: started + limits.timeoutMs, ...(effective.dateRange && { dateRange: effective.dateRange }) });
              return { result: main, facts: { ...extras, ...(bounds && { dataBounds: bounds }) } };
            });
          });
          await done("ok", { sql: compiled!.sql, params: compiled!.params });
          const { columns, rows, rowCount, truncated, durationMs } = result;
          return { widgetId: widget.id, columns, rows, rowCount, truncated, durationMs, sql: compiled!.sql, displaySql: displaySql(compiled!.sql), params: compiled!.params, currency: source.currency, ...facts, ...(effective.result && { dashboardFilters: effective.result }) };
        } catch (err) {
          const extra = compiled ? { sql: compiled.sql, params: compiled.params } : {};
          if (err instanceof ApiError && err.code === "source_unreachable") {
            await done("unreachable", extra);
            throw err;
          }
          if (err instanceof DataError) {
            if (err.code === "timeout") {
              await done("timeout", extra);
              throw new ApiError(504, "query_timeout", "The query took too long.");
            }
            if (err.code === "too_expensive") {
              const r = refusal(deps, err);
              deps.metrics.queryGuard("refused");
              await done("refused", { ...extra, text: r.text });
              throw r.error;
            }
            if (err.code === "cancelled") {
              await done("unreachable", extra);
              return reply.code(499).send({ error: "bad_request" });
            }
            if (err.code === "connection_failed" || err.code === "connection_closed") {
              await done("unreachable", extra);
              throw new ApiError(502, "source_unreachable", "The data source could not be reached.");
            }
            await done("rejected", extra);
            throw new ApiError(422, "query_rejected", `The query was rejected (${err.code}).`);
          }
          throw err;
        }
      } finally {
        slot.release();
      }
    },
  });
}
