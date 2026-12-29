/** Row rules (`row-rules`): a person's stored decision about unusual rows of a source, and where a `leave_out` one applies. */
import type { FastifyInstance } from "fastify";
import type { PoolClient } from "pg";
import { isHiddenColumn, type Schema, type SchemaLeaveOut } from "@paneloom/data";
import { insertAudit, inTransaction, introspect, withSource } from "./access.js";
import { adapterFor, type ApiDeps, type SourceRow } from "./context.js";
import type { Route } from "./sources.js";
import { findSource, getSettings, readDocument } from "./store.js";
import { ApiError, isUuid } from "./util.js";
import type { Actor } from "../auth/roles.js";

export type RowTest = "after_today" | "nines";
export type RowRule = {
  id: string;
  table_name: string;
  column_name: string;
  test: RowTest;
  value: number;
  kind: "leave_out" | "keep";
  actor_id: string | null;
  actor_kind: string | null;
  actor_label: string | null;
  created_at: Date;
};

type Q = Pick<PoolClient, "query">;

export const loadRowRules = async (db: Q, sourceId: string): Promise<RowRule[]> =>
  (await db.query<RowRule>("SELECT id, table_name, column_name, test, value, kind, actor_id, actor_kind, actor_label, created_at FROM row_rules WHERE source_id = $1 ORDER BY created_at, id", [sourceId])).rows;

/** The UTC day of now, the limit of `after_today`: read at the time of the run, so a row counts again once its day has come. */
export const utcToday = (): string => new Date().toISOString().slice(0, 10);

/** Whether the column of a rule is still there, not hidden and of a fitting type (else the rule is inactive). */
export function rowRuleActive(schema: Schema, r: Pick<RowRule, "table_name" | "column_name" | "test">): boolean {
  const col = schema.tables.find((t) => t.name === r.table_name)?.columns.find((c) => c.name === r.column_name);
  if (!col || col.redacted === true) return false;
  return r.test === "nines" ? col.type === "number" : col.type === "date" || col.type === "timestamp";
}

/** The active `leave_out` rules as the conditions of the compiler. */
export const leaveOutsOf = (schema: Schema, rules: readonly RowRule[], today: string): SchemaLeaveOut[] =>
  rules.filter((r) => r.kind === "leave_out" && rowRuleActive(schema, r))
    .map((r) => ({ table: r.table_name, column: r.column_name, ...(r.test === "nines" ? { not: [r.value] } : { after: today }) }));

/** The filter that matches the rows of a finding or a rule. */
export const matching = (r: { column: string; test: RowTest; value?: number | undefined }, today: string) =>
  r.test === "nines" ? { field: r.column, op: "eq", value: r.value! } : { field: r.column, op: "gt", value: today };

export const countSpec = (source: string, table: string, filter?: object) =>
  ({ source, table, measures: [{ agg: "count", alias: "n" }], dimensions: [], filters: filter ? [filter] : [], orderBy: [], limit: 1 });

export type Ask = (spec: object) => Promise<Record<string, unknown>[]>;

/** Runs `fn` with a connection to the source: every query it asks shares `ms` in all. */
export function withAsk<T>(deps: ApiDeps, source: SourceRow, schema: Schema, ms: number, fn: (ask: Ask) => Promise<T>): Promise<T> {
  const deadline = performance.now() + ms;
  const adapter = adapterFor(deps, source);
  return withSource(deps, source, (conn) =>
    fn(async (spec) => {
      const left = Math.floor(deadline - performance.now());
      if (left < 1) throw new Error("no time left");
      return (await adapter.execute(conn, adapter.compile(spec, schema), { timeoutMs: left, maxRows: deps.config.queryMaxRows })).rows;
    }));
}

/** How many other dashboards of the source have a current version with a widget whose query reads the table (joins included); every one with no `exceptId`. */
export async function dashboardsReadingTable(db: Q, sourceId: string, table: string, exceptId?: string): Promise<number> {
  const { rows } = await db.query<{ document: unknown }>(
    "SELECT v.document FROM dashboards d JOIN dashboard_versions v ON v.dashboard_id = d.id AND v.version = d.current_version WHERE d.source_id = $1 AND d.id IS DISTINCT FROM $2",
    [sourceId, exceptId ?? null],
  );
  return rows.filter((r) => {
    try {
      return readDocument(r.document).widgets.some(({ query: q }) => q.table === table || (q.joins ?? []).some((j) => j.table === table));
    } catch {
      return false; // a document that cannot be read is not counted
    }
  }).length;
}

/** The one Activity row of a change of a row rule: the column is the only data word, no value and no count. */
export const auditRows = (c: Q, source: Pick<SourceRow, "id" | "name">, actor: Actor | null, traceId: string | undefined, dashboardId: string | null, verb: "excluded" | "kept" | "included again" | "undone", column: string) =>
  insertAudit(c as never, {
    kind: "settings", status: "ok", durationMs: 0, sourceId: source.id, dashboardId, actor, ...(traceId !== undefined && { traceId }),
    text: verb === "undone" ? `Row rule undone in “${column}” (${source.name})` : `Rows ${verb} by “${column}” (${source.name})`,
  });

/** The Undo of a version of reason `merge`: in the revert's transaction, deletes the row rules that version made. */
export async function undoRowRules(c: PoolClient, source: Pick<SourceRow, "id" | "name">, dashboardId: string, version: number, actor: Actor | null, traceId?: string): Promise<void> {
  const { rows } = await c.query<{ column_name: string }>("DELETE FROM row_rules WHERE source_id = $1 AND dashboard_id = $2 AND version = $3 RETURNING column_name", [source.id, dashboardId, version]);
  for (const r of rows) await auditRows(c, source, actor, traceId, dashboardId, "undone", r.column_name);
}

export function rowRuleRoutes(_app: FastifyInstance, deps: ApiDeps, route: Route): void {
  const { pool } = deps;

  route("/api/v1/sources/:id/row-rules", {
    GET: async (req) => {
      const source = await findSource(pool, (req.params as { id: string }).id, { actor: req.actor, need: "use" });
      const rules = (await loadRowRules(pool, source.id)).filter((r) => r.kind === "leave_out");
      if (rules.length === 0) return { rules: [] };
      // a source that cannot be read: every rule is shown as active with no rows
      const hidden = (await getSettings(pool)).redactColumns;
      let schema: Schema | undefined;
      try {
        schema = await introspect(deps, source, { redactColumns: hidden });
      } catch {
        schema = undefined;
      }
      const counts = new Map<string, number>();
      if (schema) {
        const today = utcToday();
        const s = schema;
        await withAsk(deps, source, s, 5000, async (ask) => {
          for (const r of rules) {
            if (!rowRuleActive(s, r)) continue;
            const [row] = await ask(countSpec(source.key, r.table_name, matching({ column: r.column_name, test: r.test, value: r.value }, today)));
            counts.set(r.id, Number(row?.["n"] ?? 0));
          }
        }).catch(() => undefined);
      }
      const dashboards = new Map<string, number>();
      for (const r of rules) if (!dashboards.has(r.table_name)) dashboards.set(r.table_name, await dashboardsReadingTable(pool, source.id, r.table_name));
      return {
        rules: rules.map((r) => ({
          id: r.id,
          table: r.table_name,
          column: r.column_name,
          test: r.test,
          value: r.test === "nines" && !isHiddenColumn(r.table_name, r.column_name, hidden) ? r.value : null,
          active: schema === undefined || rowRuleActive(schema, r),
          actor: r.actor_id === null ? null : { id: r.actor_id, kind: r.actor_kind, label: r.actor_label },
          createdAt: r.created_at.toISOString(),
          // an inactive rule drops nothing; a count that could not be read is unknown
          rows: counts.get(r.id) ?? (schema && !rowRuleActive(schema, r) ? 0 : null),
          dashboards: dashboards.get(r.table_name)!,
        })),
      };
    },
  });

  route("/api/v1/sources/:id/row-rules/:ruleId", {
    DELETE: async (req, reply) => {
      const p = req.params as { id: string; ruleId: string };
      const source = await findSource(pool, p.id, { actor: req.actor, need: "use" });
      await inTransaction(pool, async (c) => {
        const gone = isUuid(p.ruleId) ? (await c.query<{ column_name: string }>("DELETE FROM row_rules WHERE id = $1 AND source_id = $2 AND kind = 'leave_out' RETURNING column_name", [p.ruleId, source.id])).rows[0] : undefined;
        if (!gone) throw new ApiError(404, "rule_not_found", "No such rule.");
        await auditRows(c, source, req.actor, req.traceId, null, "included again", gone.column_name);
      });
      return reply.code(204).send();
    },
  });
}
