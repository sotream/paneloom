import type { FastifyInstance } from "fastify";
import { displaySql } from "@paneloom/data";
import type { ApiDeps } from "./context.js";
import type { Route } from "./sources.js";
import { invalid, isUuid } from "./util.js";

const KINDS = ["generate", "edit", "run", "delete", "chat", "replace", "export", "alert", "report", "notify", "job", "access"];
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
      if (q["kind"] !== undefined) {
        if (typeof q["kind"] !== "string" || !KINDS.includes(q["kind"])) throw invalid([{ path: "/kind", message: `Must be ${KIND_LIST}.` }]);
        params.push(q["kind"]);
        where.push(`kind = $${params.length}`);
      }
      params.push(limit + 1);
      const { rows } = await deps.pool.query(
        `SELECT * FROM audit ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY at DESC, id DESC LIMIT $${params.length}`,
        params,
      );
      const page = rows.slice(0, limit);
      return {
        runs: page.map((r) => ({
          id: r.id,
          at: (r.at as Date).toISOString(),
          kind: r.kind,
          status: r.status,
          durationMs: r.duration_ms,
          sourceId: r.source_id,
          dashboardId: r.dashboard_id,
          ...(r.widget_id !== null ? { widgetId: r.widget_id } : {}),
          ...(r.text !== null ? { text: r.text } : {}),
          ...(r.sql !== null ? { sql: r.sql, displaySql: displaySql(r.sql) } : {}),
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
