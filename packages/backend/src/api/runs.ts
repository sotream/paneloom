import type { FastifyInstance } from "fastify";
import { displaySql, mysqlDialect, postgresDialect } from "@paneloom/data";
import { sqlForReading } from "../copy.js";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { invalid, isUuid } from "./util.js";

const KINDS = ["generate", "edit", "run", "delete", "chat", "replace", "export", "alert", "report", "notify", "job", "access", "settings"];
const KIND_LIST = `${KINDS.slice(0, -1).join(", ")} or ${KINDS[KINDS.length - 1]}`;

export function runRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  route("/api/v1/runs", {
    GET: async (req) => {
      const q = req.query as Record<string, unknown>;
      let limit = 50;
      if (q["limit"] !== undefined) {
        if (typeof q["limit"] !== "string" || !/^[0-9]{1,3}$/.test(q["limit"]) || Number(q["limit"]) < 1 || Number(q["limit"]) > 200)
          throw invalid([{ path: "/limit", message: "Must be an integer from 1 to 200." }]);
        limit = Number(q["limit"]);
      }
      const where: string[] = [];
      const params: unknown[] = [];
      if (q["before"] !== undefined) {
        if (!isUuid(q["before"])) throw invalid([{ path: "/before", message: "Must be an entry id." }]);
        const known = await deps.pool.query("SELECT 1 FROM audit WHERE id = $1", [q["before"]]);
        if (known.rowCount === 0) throw invalid([{ path: "/before", message: "Unknown entry." }]);
        params.push(q["before"]);
        where.push(`(at, id) < (SELECT at, id FROM audit WHERE id = $${params.length})`);
      }
      if (q["dashboardId"] !== undefined) {
        if (!isUuid(q["dashboardId"])) throw invalid([{ path: "/dashboardId", message: "Must be a dashboard id." }]);
        params.push(q["dashboardId"]);
        where.push(`dashboard_id = $${params.length}`);
      }
      if (q["sourceId"] !== undefined) {
        if (!isUuid(q["sourceId"])) throw invalid([{ path: "/sourceId", message: "Must be a source id." }]);
        params.push(q["sourceId"]);
        where.push(`source_id = $${params.length}`);
      }
      if (q["kind"] !== undefined) {
        if (typeof q["kind"] !== "string" || !KINDS.includes(q["kind"])) throw invalid([{ path: "/kind", message: `Must be ${KIND_LIST}.` }]);
        params.push(q["kind"]);
        where.push(`kind = $${params.length}`);
      }
      params.push(limit + 1);
      const { rows } = await deps.pool.query(
        // the widget's title: one lateral join for the page (not a read per entry), from the dashboard's current version; no row when either is gone
        `SELECT p.*, t.title AS widget_title
           FROM (SELECT * FROM audit ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY at DESC, id DESC LIMIT $${params.length}) p
           LEFT JOIN LATERAL (
             SELECT w #>> '{props,title}' AS title
               FROM dashboards d
               JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version
               CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.document -> 'widgets') = 'array' THEN v.document -> 'widgets' ELSE '[]'::jsonb END) w
              WHERE d.id = p.dashboard_id AND p.widget_id IS NOT NULL AND w ->> 'id' = p.widget_id LIMIT 1
           ) t ON true
          ORDER BY p.at DESC, p.id DESC`,
        params,
      );
      const page = rows.slice(0, limit);
      // copySql: the entry's source gives the dialect and whether the schema qualifier is technical (csv); a deleted source reads as the default dialect, no qualifier
      const ids = [...new Set(page.filter((r) => r.sql !== null && r.source_id !== null).map((r) => r.source_id as string))];
      const types = new Map<string, string>(ids.length ? (await deps.pool.query<{ id: string; type: string }>("SELECT id, type FROM sources WHERE id = ANY($1)", [ids])).rows.map((x) => [x.id, x.type]) : []);
      // a deleted source is read from the text: a backtick means MySQL, and a qualifier named like a CSV schema (csv_<hex>) is dropped
      const copySql = (r: (typeof page)[number]): string => {
        const type = types.get(r.source_id);
        const mysql = type === undefined ? r.sql.includes("`") : type === "mysql";
        const ns = (mysql ? /FROM `([^`]+)`\./ : /FROM "([^"]+)"\./).exec(r.sql)?.[1];
        const technical = ns !== undefined && (type === "csv" || (type === undefined && /^csv_[0-9a-f]+$/.test(ns)));
        return sqlForReading({ sql: r.sql, params: r.params ?? [] }, technical ? ns : undefined, mysql ? mysqlDialect : postgresDialect);
      };
      return {
        runs: page.map((r) => ({
          id: r.id,
          at: (r.at as Date).toISOString(),
          kind: r.kind,
          status: r.status,
          ...(r.reason !== null ? { reason: r.reason } : {}),
          durationMs: r.duration_ms,
          sourceId: r.source_id,
          dashboardId: r.dashboard_id,
          ...(r.widget_id !== null ? { widgetId: r.widget_id } : {}),
          ...(r.widget_title ? { widgetTitle: r.widget_title } : {}),
          ...(r.text !== null ? { text: r.text } : {}),
          ...(r.sql !== null ? { sql: r.sql, displaySql: displaySql(r.sql), copySql: copySql(r) } : {}),
          ...(r.params !== null ? { params: r.params } : {}),
          ...(r.model !== null ? { model: r.model } : {}),
          ...(r.prompt_ids !== null ? { promptIds: r.prompt_ids } : {}),
          traceId: r.trace_id,
          actor: r.actor_id === null ? null : { id: r.actor_id, kind: r.actor_kind, label: r.actor_label },
        })),
        next: rows.length > limit ? page[page.length - 1]!.id : null,
      };
    },
  });
}
