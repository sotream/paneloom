import type { FastifyInstance } from "fastify";
import { DataError, displaySql } from "@paneloom/data";
import { rank } from "../auth/roles.js";
import { buildForAi, sqlForReading, type RequestLine } from "../copy.js";
import { audit, checkDocument, introspect, withSource } from "./access.js";
import { takeSourceQuery } from "./budgets.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { addVersion, dashboardView, findDashboard, findSource, getSettings, insertDashboard, readDocument } from "./store.js";
import { ApiError, bodyObject, invalid, isUuid } from "./util.js";

type Params = { id: string; widgetId?: string; version?: string };

export function dashboardRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const pool = deps.pool;

  route("/api/v1/dashboards", {
    GET: async () => {
      const { rows } = await pool.query(
        "SELECT id, source_id, title, current_version, updated_at FROM dashboards ORDER BY updated_at DESC, id",
      );
      return {
        dashboards: rows.map((r) => ({
          id: r.id, sourceId: r.source_id, title: r.title, version: r.current_version, updatedAt: (r.updated_at as Date).toISOString(),
        })),
      };
    },
    POST: async (req, reply) => {
      const body = bodyObject(req.body, ["sourceId", "dashboard"], ["sourceId", "dashboard"]);
      if (!isUuid(body["sourceId"])) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
      const source = await findSource(pool, body["sourceId"]);
      const doc = await checkDocument(deps, source, body["dashboard"]);
      return reply.code(201).send(dashboardView(await insertDashboard(pool, source.id, doc, "create")));
    },
  });

  route("/api/v1/dashboards/:id", {
    GET: async (req) => dashboardView(await findDashboard(pool, (req.params as Params).id)),
    PUT: async (req) => {
      const id = (req.params as Params).id;
      const body = bodyObject(req.body, ["baseVersion", "dashboard"], ["baseVersion", "dashboard"]);
      const base = body["baseVersion"];
      if (typeof base !== "number" || !Number.isInteger(base) || base < 1) throw invalid([{ path: "/baseVersion", message: "Must be a positive integer." }]);
      const current = await findDashboard(pool, id);
      if (base !== current.current_version)
        throw new ApiError(409, "version_conflict", "The dashboard changed since this version.", { currentVersion: current.current_version });
      const doc = await checkDocument(deps, await findSource(pool, current.source_id), body["dashboard"]);
      if (!(await addVersion(pool, id, base, doc, "save", doc.title))) {
        const now = await findDashboard(pool, id);
        throw new ApiError(409, "version_conflict", "The dashboard changed since this version.", { currentVersion: now.current_version });
      }
      return dashboardView(await findDashboard(pool, id));
    },
    DELETE: async (req, reply) => {
      const d = await findDashboard(pool, (req.params as Params).id);
      await pool.query("DELETE FROM dashboards WHERE id = $1", [d.id]);
      return reply.code(204).send();
    },
  });

  route("/api/v1/dashboards/:id/versions", {
    GET: async (req) => {
      const d = await findDashboard(pool, (req.params as Params).id);
      const { rows } = await pool.query("SELECT version, reason, created_at FROM dashboard_versions WHERE dashboard_id = $1 ORDER BY version DESC", [d.id]);
      return { versions: rows.map((r) => ({ version: r.version, reason: r.reason, createdAt: (r.created_at as Date).toISOString() })) };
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
      const body = bodyObject(req.body, ["toVersion"], ["toVersion"]);
      const to = body["toVersion"];
      if (typeof to !== "number" || !Number.isInteger(to) || to < 1) throw invalid([{ path: "/toVersion", message: "Must be a positive integer." }]);
      for (let attempt = 0; attempt < 3; attempt++) {
        const d = await findDashboard(pool, id);
        const { rows } = await pool.query<{ document: unknown }>("SELECT document FROM dashboard_versions WHERE dashboard_id = $1 AND version = $2", [id, to]);
        if (!rows[0]) throw new ApiError(404, "version_not_found", "No such version.");
        const doc = readDocument(rows[0].document); // an old document is migrated, so the new version is written as version 2
        if (await addVersion(pool, id, d.current_version, doc, "revert", doc.title)) break;
        if (attempt === 2) throw new ApiError(409, "version_conflict", "The dashboard changed during the revert.", { currentVersion: (await findDashboard(pool, id)).current_version });
      }
      return dashboardView(await findDashboard(pool, id));
    },
  });

  // Text for a person or another AI tool. The query is compiled and never executed; only the schema is read from the source.
  route("/api/v1/dashboards/:id/widgets/:widgetId/copy", {
    POST: async (req) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id);
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      const source = await findSource(pool, d.source_id);
      const settings = await getSettings(pool);
      const schema = await introspect(deps, source);
      let compiled;
      try {
        compiled = deps.adapter.compile(widget.query, schema);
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
      const forAi = buildForAi({
        widget, sql, sourceName: source.name, schema, redactColumns: settings.redactColumns, requests,
        includeRequests: rank(req.actor!.role) >= rank("editor"),
      });
      return { forAi, sql };
    },
  });

  route("/api/v1/dashboards/:id/widgets/:widgetId/run", {
    POST: async (req, reply) => {
      const p = req.params as Params;
      const d = await findDashboard(pool, p.id);
      const widget = d.document.widgets.find((w) => w.id === p.widgetId);
      if (!widget) throw new ApiError(404, "widget_not_found", "No such widget.");
      const source = await findSource(pool, d.source_id);
      const started = performance.now();
      const ac = new AbortController();
      reply.raw.once("close", () => {
        if (!reply.raw.writableFinished) ac.abort();
      });
      const entry = { kind: "run" as const, sourceId: source.id, dashboardId: d.id, widgetId: widget.id, traceId: req.traceId, actor: req.actor };
      await takeSourceQuery(deps, entry);
      const done = (status: string, extra: { sql?: string; params?: unknown } = {}) =>
        audit(deps, { ...entry, status, durationMs: performance.now() - started, ...extra });
      let compiled: { sql: string; params: readonly unknown[] } | undefined;
      try {
        const schema = await introspect(deps, source);
        const result = await withSource(deps, source, async (conn) => {
          compiled = deps.adapter.compile(widget.query, schema);
          return deps.adapter.execute(conn, compiled as never, { timeoutMs: deps.config.queryTimeoutMs, maxRows: deps.config.queryMaxRows, signal: ac.signal });
        });
        await done("ok", { sql: compiled!.sql, params: compiled!.params });
        const { columns, rows, rowCount, truncated, durationMs } = result;
        return { widgetId: widget.id, columns, rows, rowCount, truncated, durationMs, sql: compiled!.sql, displaySql: displaySql(compiled!.sql), params: compiled!.params };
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
    },
  });
}
